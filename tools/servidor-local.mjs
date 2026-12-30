// Servidor local de la demo: la web, el panel (/panel/) y las reservas. Solo módulos nativos de Node.
//
//   node tools/servidor-local.mjs                  (desde la raíz del repo; http://localhost:8000)
//   node tools/servidor-local.mjs --puerto 8080
//
// La contraseña del panel se toma de la variable de entorno PALANTE_CLAVE o se pide al arrancar.
// Vive solo en memoria: no se guarda en ningún fichero. Al parar el servidor se cierran las sesiones.

import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, sep } from 'node:path';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { generarPaginas, paginasDe } from './generar-sitio.mjs';
import {
  ajustesCambiados, cambiarPrivados, cambiarPublicos, contactoAvisos, enmascararEmail, esPublico, PRIVADOS_INICIALES,
  validarPublicos,
} from './lib/ajustes.mjs';
import { crearAlmacen } from './lib/almacen.mjs';
import { anadirPlato, contarCambios, eliminarPlato, modificarPlato, serializarCarta, vistaPanel } from './lib/carta.mjs';
import { ErrorDatos } from './lib/errores.mjs';
import {
  ahoraEnElBar, comprobarFecha, comprobarIdReserva, comprobarServicio, decidirReserva, fijarLimite,
  nuevaReserva, resumenServicio, serviciosConPendientes, validarAforo,
} from './lib/reservas.mjs';
import { cambiarBloque, cambiarPresentacion, textosCambiados, validarTextos } from './lib/textos.mjs';
import { exigirCampos } from './lib/validar.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEB = realpathSync(join(RAIZ, 'web'));
const CLAVE_MINIMA = 8;
const CUERPO_MAXIMO = 100 * 1024;
const SESION_MS = 8 * 60 * 60 * 1000;
const FALLOS_MAXIMOS = 5;
const ESPERA_MS = 30 * 1000;
const RESERVAS_POR_MINUTO = 20; // Por dirección IP.
const COOKIE = 'palante_sesion';

const almacen = crearAlmacen(RAIZ);

// ---------- Contraseña y sesiones ----------
const secreto = randomBytes(32);
const huella = (valor) => createHmac('sha256', secreto).update(valor).digest();
let huellaClave;
const sesiones = new Map(); // token -> momento en que caduca
let fallos = 0;
let bloqueadoHasta = 0;

function tokenDe(req) {
  const par = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return par?.slice(COOKIE.length + 1);
}

function haySesion(req) {
  const token = tokenDe(req);
  const caduca = token && sesiones.get(token);
  if (!caduca) return false;
  if (caduca > Date.now()) return true;
  sesiones.delete(token);
  return false;
}

function cookie(req, valor, segundos) {
  // Por un túnel la página va con https: ahí la cookie se marca también como Secure.
  const segura = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `${COOKIE}=${valor}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${segundos}${segura}`;
}

function abrirSesion({ req, res, datos }) {
  const espera = Math.ceil((bloqueadoHasta - Date.now()) / 1000);
  if (espera > 0) {
    res.setHeader('Retry-After', espera);
    throw new ErrorDatos(`Demasiados intentos. Espera ${espera} segundos y vuelve a probar.`, { estado: 429 });
  }
  exigirCampos(datos, ['clave']);
  if (typeof datos.clave !== 'string') throw new ErrorDatos('Escribe la contraseña.', { campo: 'clave' });
  if (!timingSafeEqual(huella(datos.clave), huellaClave)) {
    fallos += 1;
    if (fallos >= FALLOS_MAXIMOS) {
      fallos = 0;
      bloqueadoHasta = Date.now() + ESPERA_MS;
    }
    throw new ErrorDatos('La contraseña no es correcta.', { estado: 401, campo: 'clave' });
  }
  fallos = 0;
  for (const [token, caduca] of sesiones) if (caduca <= Date.now()) sesiones.delete(token);
  const token = randomBytes(32).toString('base64url');
  sesiones.set(token, Date.now() + SESION_MS);
  res.setHeader('Set-Cookie', cookie(req, token, SESION_MS / 1000));
  return { sesion: true };
}

function cerrarSesion({ req, res }) {
  sesiones.delete(tokenDe(req));
  res.setHeader('Set-Cookie', cookie(req, '', 0));
  return { sesion: false };
}

// ---------- Ajustes ----------
const leerAjustes = () => {
  const publicados = validarPublicos(almacen.leerAjustes());
  return { publicados, borrador: almacen.leerBorradorAjustes() ?? publicados };
};
const leerPrivados = () => ({ ...PRIVADOS_INICIALES, ...almacen.leerPrivados() });

const verAjustes = () => {
  const { borrador, publicados } = leerAjustes();
  return { ...verPendientes(), cambiados: ajustesCambiados(borrador, publicados), ...borrador, ...leerPrivados() };
};

function cambiarAjustes({ id: bloque, datos }) {
  if (!esPublico(bloque)) {
    almacen.guardarPrivados(cambiarPrivados(leerPrivados(), bloque, datos));
    return verAjustes();
  }
  const { borrador, publicados } = leerAjustes();
  const nuevos = cambiarPublicos(borrador, bloque, datos);
  if (ajustesCambiados(nuevos, publicados).length) almacen.guardarBorradorAjustes(nuevos);
  else almacen.borrarBorradorAjustes();
  return verAjustes();
}

// ---------- Textos de "Sobre nosotros" ----------
const leerTextos = () => {
  const publicados = validarTextos(almacen.leerTextos());
  return { publicados, borrador: almacen.leerBorradorTextos() ?? publicados };
};

const verTextos = () => {
  const { borrador, publicados } = leerTextos();
  return { ...verPendientes(), cambiados: textosCambiados(borrador, publicados), ...borrador };
};

function guardarTextos(cambiar) {
  const { borrador, publicados } = leerTextos();
  const nuevos = cambiar(borrador);
  if (textosCambiados(nuevos, publicados).length) almacen.guardarBorradorTextos(nuevos);
  else almacen.borrarBorradorTextos();
  return verTextos();
}

const guardarPresentacion = ({ datos }) => guardarTextos((textos) => cambiarPresentacion(textos, datos));
const guardarBloque = ({ id, datos }) => guardarTextos((textos) => cambiarBloque(textos, Number(id), datos));

// ---------- Publicar: la carta, los ajustes públicos y los textos van juntos ----------
function verPendientes() {
  const cartas = leerCartas();
  const ajustes = leerAjustes();
  const { total, ...platos } = contarCambios(cartas.borrador, cartas.publicada);
  const deAjustes = ajustesCambiados(ajustes.borrador, ajustes.publicados).length;
  const textos = leerTextos();
  const deTextos = textosCambiados(textos.borrador, textos.publicados).length;
  return { cambios: total + deAjustes + deTextos, detalle: { ...platos, ajustes: deAjustes, textos: deTextos } };
}

function borrarBorradores() {
  almacen.borrarBorrador();
  almacen.borrarBorradorAjustes();
  almacen.borrarBorradorTextos();
}

function publicar() {
  const { cambios } = verPendientes();
  if (cambios) {
    const ajustes = leerAjustes().borrador;
    const textos = leerTextos().borrador;
    const carta = { ...leerCartas().borrador, bar: ajustes.bar.nombre };
    // Las páginas se generan antes de escribir nada: si algo falla, la web se queda como estaba.
    const paginas = generarPaginas({ carta, ajustes, textos }, almacen.leerPaginas(paginasDe(carta)));
    almacen.publicar({ textoCarta: serializarCarta(carta), ajustes, textos, paginas });
    borrarBorradores();
    console.log(`Web publicada: ${cambios} ${cambios === 1 ? 'cambio' : 'cambios'}.`);
  }
  return { publicados: cambios, ...verCarta() };
}

function descartar() {
  borrarBorradores();
  return verCarta();
}

// ---------- Carta ----------
const leerCartas = () => {
  const publicada = almacen.leerPublicada();
  return { publicada, borrador: almacen.leerBorrador() ?? publicada };
};

function guardarBorrador(carta, publicada) {
  if (contarCambios(carta, publicada).total) almacen.guardarBorrador(carta);
  else almacen.borrarBorrador();
  return verCarta();
}

const verCarta = () => {
  const { borrador, publicada } = leerCartas();
  return { ...verPendientes(), ...vistaPanel(borrador, publicada) };
};

function crearPlato({ res, datos }) {
  const { borrador, publicada } = leerCartas();
  const { id, carta } = anadirPlato(borrador, publicada, datos);
  res.statusCode = 201;
  return { id, ...guardarBorrador(carta, publicada) };
}

function cambiarPlato({ id, datos }) {
  const { borrador, publicada } = leerCartas();
  return { id, ...guardarBorrador(modificarPlato(borrador, publicada, id, datos), publicada) };
}

function quitarPlato({ id }) {
  const { borrador, publicada } = leerCartas();
  return guardarBorrador(eliminarPlato(borrador, id), publicada);
}

// ---------- Reservas ----------
const peticiones = new Map(); // ip -> momentos de sus peticiones del último minuto

function limitarPeticiones({ req, res }) {
  const ahora = Date.now();
  for (const [ip, momentos] of peticiones) {
    const recientes = momentos.filter((t) => t > ahora - 60_000);
    if (recientes.length) peticiones.set(ip, recientes);
    else peticiones.delete(ip);
  }
  const ip = req.socket.remoteAddress;
  const mias = peticiones.get(ip) ?? [];
  if (mias.length >= RESERVAS_POR_MINUTO) {
    res.setHeader('Retry-After', 60);
    throw new ErrorDatos('Hay demasiadas peticiones seguidas. Espera un minuto o llámanos.', { estado: 429 });
  }
  peticiones.set(ip, [...mias, ahora]);
}

const verServicio = (fecha, servicio) => {
  const reservas = almacen.leerReservas();
  return {
    ...resumenServicio(reservas, { aforo: almacen.leerAforo(), normal: leerPrivados().reservas.aforo }, fecha, servicio),
    pendientes: serviciosConPendientes(reservas, ahoraEnElBar().fecha),
  };
};

const verEstado = () => ({ admite: leerPrivados().reservas.admitir });

function pedirReserva({ res, datos }) {
  const { publicados } = leerAjustes();
  if (!verEstado().admite) {
    throw new ErrorDatos(
      `Ahora mismo no admitimos reservas por la web. Llámanos al ${publicados.contacto.telefono}.`,
      { estado: 503 },
    );
  }
  const reserva = nuevaReserva(datos, { id: randomUUID(), instante: new Date() });
  almacen.guardarReservas([...almacen.leerReservas(), reserva]);
  const { fecha, servicio, hora, comensales, nombre, telefono } = reserva;
  const avisarA = enmascararEmail(contactoAvisos(leerPrivados(), publicados).email);
  console.log(
    `Aviso al bar (iría a ${avisarA}): nueva petición de reserva de ${nombre}, ${fecha}, ${servicio}, ${hora}, ` +
    `${comensales} ${comensales === 1 ? 'comensal' : 'comensales'}, teléfono acabado en ${telefono.replace(/\D/g, '').slice(-3)}.`,
  );
  res.statusCode = 201;
  return { recibida: true };
}

const verReservas = ({ consulta }) =>
  verServicio(comprobarFecha(consulta.get('fecha')), comprobarServicio(consulta.get('servicio')));

function cambiarReserva({ id, datos }) {
  comprobarIdReserva(id);
  const reservas = almacen.leerReservas();
  const reserva = reservas.find((r) => r.id === id);
  if (!reserva) throw new ErrorDatos('Esa reserva no existe.', { estado: 404 });
  const cambiada = decidirReserva(reserva, datos);
  almacen.guardarReservas(reservas.map((r) => (r.id === id ? cambiada : r)));
  return verServicio(cambiada.fecha, cambiada.servicio);
}

function cambiarAforo({ datos }) {
  const cambio = validarAforo(datos);
  almacen.guardarAforo(fijarLimite(almacen.leerAforo(), leerPrivados().reservas.aforo, cambio));
  return verServicio(cambio.fecha, cambio.servicio);
}

// ---------- Rutas de la API ----------
// "publica": no necesita sesión. "antes": se ejecuta sin haber leído todavía el cuerpo.
const RUTAS = [
  ['GET', /^\/api\/sesion$/, ({ req }) => ({ sesion: haySesion(req) }), { publica: true }],
  ['POST', /^\/api\/sesion$/, abrirSesion, { publica: true }],
  ['DELETE', /^\/api\/sesion$/, cerrarSesion, { publica: true }],
  ['GET', /^\/api\/carta$/, verCarta],
  ['POST', /^\/api\/carta\/publicar$/, publicar, { sinCuerpo: true }],
  ['POST', /^\/api\/carta\/descartar$/, descartar, { sinCuerpo: true }],
  ['POST', /^\/api\/platos$/, crearPlato],
  ['PUT', /^\/api\/platos\/(.+)$/, cambiarPlato],
  ['DELETE', /^\/api\/platos\/(.+)$/, quitarPlato],
  ['GET', /^\/api\/ajustes$/, verAjustes],
  ['PUT', /^\/api\/ajustes\/(contacto|bar|horario|avisos|reservas)$/, cambiarAjustes],
  ['GET', /^\/api\/textos$/, verTextos],
  ['PUT', /^\/api\/textos\/presentacion$/, guardarPresentacion],
  ['PUT', /^\/api\/textos\/bloques\/(\d+)$/, guardarBloque],
  ['GET', /^\/api\/reservas$/, verReservas],
  ['GET', /^\/api\/reservas\/estado$/, verEstado, { publica: true }],
  ['POST', /^\/api\/reservas$/, pedirReserva, { publica: true, antes: limitarPeticiones }],
  ['PUT', /^\/api\/reservas\/(.+)$/, cambiarReserva],
  ['PUT', /^\/api\/aforo$/, cambiarAforo],
];

function decodificar(valor) {
  try {
    return decodeURIComponent(valor);
  } catch {
    throw new ErrorDatos('La dirección no es válida.');
  }
}

async function leerCuerpo(req, res) {
  const demasiado = () => {
    res.setHeader('Connection', 'close');
    return new ErrorDatos('Los datos enviados ocupan demasiado (máximo 100 KB).', { estado: 413 });
  };
  if (Number(req.headers['content-length']) > CUERPO_MAXIMO) throw demasiado();
  const trozos = [];
  let total = 0;
  // Sin destroyOnReturn, dejar de leer cerraría la conexión antes de poder responder.
  for await (const trozo of req.iterator({ destroyOnReturn: false })) {
    total += trozo.length;
    if (total > CUERPO_MAXIMO) throw demasiado();
    trozos.push(trozo);
  }
  return Buffer.concat(trozos).toString('utf8');
}

async function leerDatos(req, res) {
  // Exigir JSON impide además que un formulario de otra web escriba aquí.
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw new ErrorDatos('Los datos tienen que enviarse como JSON.', { estado: 415 });
  }
  const cuerpo = await leerCuerpo(req, res);
  try {
    return JSON.parse(cuerpo);
  } catch {
    throw new ErrorDatos('Los datos enviados no son un JSON válido.');
  }
}

function responderJson(res, datos) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(datos));
}

async function atenderApi(req, res, ruta, consulta) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const coinciden = RUTAS.filter(([, patron]) => patron.test(ruta));
    if (!coinciden.length) throw new ErrorDatos('Esa dirección no existe.', { estado: 404 });
    const elegida = coinciden.find(([metodo]) => metodo === req.method);
    if (!elegida) {
      res.setHeader('Allow', coinciden.map(([metodo]) => metodo).join(', '));
      throw new ErrorDatos('Método no admitido en esta dirección.', { estado: 405 });
    }
    const [metodo, patron, accion, { publica, antes, sinCuerpo } = {}] = elegida;
    const origen = req.headers['sec-fetch-site'];
    if (metodo !== 'GET' && origen && !['same-origin', 'none'].includes(origen)) {
      throw new ErrorDatos('Petición rechazada: viene de otra web.', { estado: 403 });
    }
    if (!publica && !haySesion(req)) throw new ErrorDatos('Entra en el panel para continuar.', { estado: 401 });
    antes?.({ req, res });
    const id = patron.exec(ruta)[1];
    const conDatos = ['POST', 'PUT'].includes(metodo) && !sinCuerpo;
    const datos = conDatos ? await leerDatos(req, res) : undefined;
    responderJson(res, await accion({ req, res, consulta, datos, id: id && decodificar(id) }));
  } catch (error) {
    if (!(error instanceof ErrorDatos)) console.error('Error interno:', error);
    const previsto = error instanceof ErrorDatos;
    res.statusCode = previsto ? error.estado : 500;
    responderJson(res, {
      error: previsto ? error.message : 'Algo ha fallado en el servidor. Mira la ventana donde está arrancado.',
      ...(previsto && error.campo && { campo: error.campo }),
    });
  }
}

// ---------- Ficheros de web/ ----------
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

const POLITICA_PANEL = [
  "default-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com',
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// Ruta real dentro de web/, o null si no existe, está oculta o se sale de la carpeta.
function localizar(ruta) {
  let partes;
  try {
    partes = decodeURIComponent(ruta).split('/').filter(Boolean);
  } catch {
    return null;
  }
  // Sin nombres ocultos ni "..", barras invertidas, unidades de Windows o caracteres de control.
  if (partes.some((p) => p.startsWith('.') || /[\\:\p{Cc}]/u.test(p))) return null;
  try {
    const real = realpathSync(join(WEB, ...partes));
    if (real !== WEB && !real.startsWith(WEB + sep)) return null;
    return { real, partes, carpeta: statSync(real).isDirectory() };
  } catch {
    return null;
  }
}

function servirFichero(req, res, ruta, busqueda) {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }).end('Método no admitido.');
    return;
  }
  let destino = localizar(ruta);
  if (destino?.carpeta) {
    if (!ruta.endsWith('/')) {
      const direccion = `/${destino.partes.map(encodeURIComponent).join('/')}/${busqueda}`;
      res.writeHead(301, { Location: direccion }).end();
      return;
    }
    destino = localizar(`${ruta}index.html`);
  } else if (destino && ruta.endsWith('/')) {
    destino = null;
  }
  if (!destino || destino.carpeta) {
    res.statusCode = 404;
    destino = { real: join(WEB, '404.html'), partes: [] };
  }
  const contenido = readFileSync(destino.real);
  res.setHeader('Content-Type', TIPOS[extname(destino.real).toLowerCase()] ?? 'application/octet-stream');
  res.setHeader('Content-Length', contenido.length);
  res.setHeader('Cache-Control', 'no-cache'); // Siempre la última versión: se está enseñando y cambiando.
  if (destino.partes[0]?.toLowerCase() === 'panel') res.setHeader('Content-Security-Policy', POLITICA_PANEL);
  res.end(req.method === 'HEAD' ? undefined : contenido);
}

// ---------- Arranque ----------
function leerPuerto(argumentos) {
  const i = argumentos.findIndex((a) => a === '--puerto' || a.startsWith('--puerto='));
  if (i === -1) return 8000;
  const puerto = Number(argumentos[i].split('=')[1] ?? argumentos[i + 1]);
  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) salir('El puerto tiene que ser un número entre 1 y 65535.');
  return puerto;
}

function salir(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

// Pide un texto por teclado sin mostrar lo que se escribe.
function preguntarOculto(pregunta) {
  return new Promise((resolver) => {
    process.stdout.write(pregunta);
    const mudo = new Writable({ write: (_trozo, _codificacion, listo) => listo() });
    const lector = createInterface({ input: process.stdin, output: mudo, terminal: Boolean(process.stdin.isTTY) });
    let respuesta = null;
    lector.on('line', (linea) => {
      respuesta = linea;
      lector.close();
    });
    lector.on('close', () => {
      process.stdout.write('\n');
      resolver(respuesta); // null: se ha cancelado con Ctrl+C.
    });
  });
}

async function obtenerClave() {
  const deEntorno = process.env.PALANTE_CLAVE;
  delete process.env.PALANTE_CLAVE;
  if (deEntorno) {
    if (deEntorno.length < CLAVE_MINIMA) salir(`PALANTE_CLAVE tiene que tener al menos ${CLAVE_MINIMA} caracteres.`);
    return deEntorno;
  }
  for (;;) {
    const clave = await preguntarOculto(`Contraseña para el panel (mínimo ${CLAVE_MINIMA} caracteres; no se ve al escribir): `);
    if (clave === null) salir('Arranque cancelado: sin contraseña no hay panel.');
    if (clave.length >= CLAVE_MINIMA) return clave;
    console.log(`Muy corta: hacen falta al menos ${CLAVE_MINIMA} caracteres.`);
  }
}

const puerto = leerPuerto(process.argv.slice(2));
huellaClave = huella(await obtenerClave());

const servidor = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  const corte = req.url.indexOf('?');
  const ruta = corte === -1 ? req.url : req.url.slice(0, corte);
  const busqueda = corte === -1 ? '' : req.url.slice(corte);
  if (ruta === '/api' || ruta.startsWith('/api/')) {
    atenderApi(req, res, ruta, new URLSearchParams(busqueda));
    return;
  }
  try {
    servirFichero(req, res, ruta, busqueda);
  } catch (error) {
    console.error('Error interno:', error);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Algo ha fallado en el servidor.');
  }
});

servidor.on('error', (error) => {
  if (error.code === 'EADDRINUSE') salir(`El puerto ${puerto} ya está en uso. Prueba con: node tools/servidor-local.mjs --puerto ${puerto + 1}`);
  salir(`No se ha podido arrancar: ${error.message}`);
});

servidor.listen(puerto, '127.0.0.1', () => {
  console.log(`Web:    http://127.0.0.1:${puerto}/`);
  console.log(`Panel:  http://127.0.0.1:${puerto}/panel/`);
  console.log('Para parar: Ctrl+C');
});
