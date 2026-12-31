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
import { htmlHojaMesas } from './generar-mesas.mjs';
import { ponerAgendaAlDia } from './generar-paginas.mjs';
import { ponerSugerenciasAlDia } from './generar-sugerencias.mjs';
import {
  ajustesCambiados, cambiarPrivados, cambiarPublicos, contactoAvisos, enmascararEmail, esPublico, faltaEnLegal, PRIVADOS_INICIALES,
} from './lib/ajustes.mjs';
import { crearAlmacen } from './lib/almacen.mjs';
import { conSitioNuevo, vistaTelegram } from './lib/avisos.mjs';
import {
  anadirPlato, cambiarAlergenos, cartaSinFotos, contarCambios, describirFotoDeSecciones, eliminarPlato, modificarPlato, ponerFoto,
  seccionesDistintas, usaFoto, vistaPanel,
} from './lib/carta.mjs';
import {
  afectadasPor, cierreDe, contarAfectadas, exigirAbiertoParaWeb, nuevoCierre, reabrir, serviciosCerrados, verCierres,
} from './lib/cierres.mjs';
import {
  anotarCliente, clientesEnCsv, conNotas, esCorreoDe, esDe, listarClientes, prepararBorrado, quitarNota, seguirNota, verFicha,
} from './lib/clientes.mjs';
import { componerCalendario } from './lib/calendario.mjs';
import { leerPuerto, salir } from './lib/cli.mjs';
import { buscarPorCodigo, nuevoCodigo } from './lib/codigos.mjs';
import { guardarContacto, leerCumple, quitarContacto } from './lib/contactos.mjs';
import { crearBandeja, crearCorreo } from './lib/correo.mjs';
import {
  cambiarEmail, cambiarFirma, componer, EMAIL_EJEMPLO, firmaActual, restaurarEmail, restaurarFirma, rotulosDe, validarFirma,
  validarMensaje, valoresEjemplo, vistaEmails,
} from './lib/emails.mjs';
import { ErrorDatos } from './lib/errores.mjs';
import { calcularEstadisticas, leerPeriodo, reservasEnCsv } from './lib/estadisticas.mjs';
import { ahoraEnElBar, fechaLarga } from './lib/fechas.mjs';
import {
  anadirFoto, buscarFoto, comprobarHueco, contarCambiosGaleria, describirFoto, fotoDeImagen, fotosDeBloques, GRANDE, MAXIMO_FOTOS,
  MINIATURA, ordenarFotos, quitarFoto, revisarFichero, subidasSinPublicar, vistaGaleria,
} from './lib/galeria.mjs';
import { comprobarMes, loPendiente, resumenMes, verEsperas, verServicio } from './lib/hoy.mjs';
import { CASTELLANO, errorWeb, idiomasDeLaWeb, mensajeEn } from './lib/idiomas.mjs';
import { carpetaDe, encendidosEn, nombreIdioma, TRADUCCIONES } from './lib/idiomas/lista.mjs';
import { buscarMensaje, contarSinLeer, marcarMensaje, nuevoMensaje, verMensajes } from './lib/mensajes.mjs';
import { faltaParaQr } from './lib/mesas.mjs';
import {
  cambiarPagina, estaEncendida, loQueFalta, MAXIMO_ENTRADAS, MAXIMO_OFERTAS, PAGINAS, paginasCambiadas, paginasConFoto,
  paginasSinFotos, seVe,
} from './lib/paginas.mjs';
import { marcaRecordatorio } from './lib/pendientes.mjs';
import { cancelarProgramada, momentoDe, programar } from './lib/programacion.mjs';
import {
  apuntarReserva, caducarEsperas, cancelarDesdeBar, cancelarReserva, comprobarFecha, comprobarIdReserva, comprobarServicio,
  decidirReserva, editarReserva, enEspera, fijarLimite, haySitio, marcarAsistencia, nuevaReserva, plazasQueFaltan, SERVICIOS,
  serviciosConPendientes, situacion, vaAlCalendario, validarAforo, vistaCliente,
} from './lib/reservas.mjs';
import {
  buscarSolicitud, cambiarSolicitud, contarNuevas, convertirSolicitud, exigirSinConvertir, nuevaSolicitud, verSolicitudes,
} from './lib/solicitudes.mjs';
import {
  anadirSugerencia, borrarSugerencia, cambiarSugerencia, repetirSugerencia, retirarSugerencia, verSugerencias,
} from './lib/sugerencias.mjs';
import { API_OFICIAL, crearAvisos } from './lib/telegram.mjs';
import {
  cambiarBloque, cambiarPresentacion, textosCambiados, textosSinFotos, textosUsanFoto,
} from './lib/textos.mjs';
import { soloEs } from './lib/traducible.mjs';
import { contarRevisados, otraTraduccion, traducir, verTraducciones } from './lib/traducciones.mjs';
import { separarTrampas } from './lib/trampas.mjs';
import { exigirCampos } from './lib/validar.mjs';
import { crearPublicacion } from './publicar.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEB = realpathSync(join(RAIZ, 'web'));
const CLAVE_MINIMA = 8;
const CUERPO_MAXIMO = 100 * 1024;
const SESION_MS = 8 * 60 * 60 * 1000;
const FALLOS_MAXIMOS = 5;
const ESPERA_MS = 30 * 1000;
const RESERVAS_POR_MINUTO = 20; // Por dirección IP, contando también las solicitudes de grupo y los mensajes.
const ENLACES_POR_MINUTO = 20; // Consultas y pulsaciones de los enlaces de los emails, por dirección IP.
const CADA_HORA = 60 * 60 * 1000;
const DIAS_CERRADOS = 90; // Los que se dicen a la web, contando hoy.
const ULTIMOS_EMAILS = 10;
const COOKIE = 'palante_sesion';

const puerto = leerPuerto(process.argv.slice(2));
const almacen = crearAlmacen(RAIZ);
// La dirección de los enlaces de los emails es fija: tomarla de la petición permitiría colar otra web.
const correo = crearCorreo({ almacen, transporte: crearBandeja(almacen), base: `http://127.0.0.1:${puerto}` });
const avisos = crearAvisos({ almacen, base: baseTelegram() });

// PALANTE_TELEGRAM_URL es solo para las pruebas, con un Telegram falso en este mismo ordenador. Otra dirección no se admite:
// recibiría el token del bot.
function baseTelegram() {
  const url = process.env.PALANTE_TELEGRAM_URL;
  if (!url) return API_OFICIAL;
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(url)) salir('PALANTE_TELEGRAM_URL solo vale para pruebas, como http://127.0.0.1:9000.');
  return url;
}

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

// ---------- Lo publicado y su borrador ----------
// Las seis partes de la web que pasan por Publicar, cada una con su borrador: publicar.mjs.
const {
  TODAS, leerParte, partesDesfasadas, deParte, exigirVigente, guardarParte, paraTraducir, contextoTraducciones, verPendientes, publicar, publicarSiToca,
} = crearPublicacion(almacen);

// ---------- Ajustes ----------
const leerAjustes = () => leerParte('ajustes');
const leerPrivados = () => ({ ...PRIVADOS_INICIALES, ...almacen.leerPrivados() });

const verAjustes = () => {
  const { borrador, publicado } = leerAjustes();
  return {
    ...verPendientes(), cambiados: ajustesCambiados(borrador, publicado), ...borrador, ...verPrivados(),
    traducciones: contarTraducidos(), // De cada idioma, lo que falta por revisar: para avisar al encenderlo.
    falta_legal: faltaEnLegal(borrador.legal), // Sin eso no hay página de aviso legal.
    falta_qr: faltaParaQr(leerPrivados().mesas),
  };
};
// Al panel, los ajustes privados van siempre por aquí: el token de Telegram no sale del servidor.
function verPrivados() {
  const privados = leerPrivados();
  return { ...privados, telegram: vistaTelegram(privados.telegram, almacen.leerFalloTelegram()) };
}

function cambiarAjustes({ id: bloque, datos }) {
  if (!esPublico(bloque)) {
    almacen.guardarPrivados(cambiarPrivados(leerPrivados(), bloque, datos));
    return verAjustes();
  }
  const { borrador, publicado } = leerAjustes();
  const nuevos = cambiarPublicos(borrador, bloque, datos);
  guardarParte('ajustes', ajustesCambiados(nuevos, publicado).length ? nuevos : null);
  return verAjustes();
}

async function probarTelegram() {
  try {
    await avisos.prueba(leerAjustes().publicado.bar.nombre);
  } catch (error) {
    throw new ErrorDatos(error.message, { estado: 502 }); // Los mensajes de telegram.mjs son propios y no llevan el token.
  }
  return { enviada: true };
}

// ---------- Textos de "Sobre nosotros" ----------
const leerTextos = () => leerParte('textos');

const verTextos = () => {
  const { borrador, publicado } = leerTextos();
  const fotos = fotosDeBloques(leerGaleria().borrador, borrador);
  return {
    ...verPendientes(),
    cambiados: textosCambiados(borrador, publicado),
    // El panel escribe en castellano; las traducciones van aparte, en su pestaña. "foto" es el id en la galería.
    ...soloEs({ presentacion: borrador.presentacion, bloques: borrador.bloques.map((b, i) => ({ ...b, ...fotos[i] })) }),
  };
};

const ponerTextos = (nuevos, publicado) =>
  guardarParte('textos', textosCambiados(nuevos, publicado).length || otraTraduccion('textos', nuevos, publicado) ? nuevos : null);

function guardarTextos(cambiar) {
  const { borrador, publicado } = leerTextos();
  const nuevos = cambiar(borrador);
  ponerTextos(nuevos, publicado);
  asentarGaleria(); // La foto que deja de usarse puede ser una subida que ya se quitó de la galería.
  return verTextos();
}

const guardarPresentacion = ({ datos }) => guardarTextos((textos) => cambiarPresentacion(textos, datos));
const guardarBloque = ({ id, datos }) => {
  exigirCampos(datos, ['foto', 'imagen_alt', 'antetitulo', 'titulo', 'texto', 'visible']);
  const foto = datos.foto === undefined ? null : buscarFoto(leerGaleria().borrador, datos.foto);
  return guardarTextos((textos) => cambiarBloque(textos, Number(id), datos, foto));
};

// ---------- Páginas que se encienden y se apagan ----------
const leerPropias = () => leerParte('paginas');

const verPaginas = () => {
  const { borrador, publicado } = leerPropias();
  const galeria = leerGaleria().borrador;
  const hoy = ahoraEnElBar().fecha;
  const conFoto = (elemento) => ({ ...elemento, ...fotoDeImagen(galeria, elemento.imagen) }); // "foto" es el id en la galería.
  return {
    ...verPendientes(),
    cambiadas: paginasCambiadas(borrador, publicado),
    maximos: { menus: MAXIMO_OFERTAS, bonos: MAXIMO_OFERTAS, entradas: MAXIMO_ENTRADAS },
    paginas: Object.fromEntries(Object.entries(PAGINAS).map(([clave, { nombre, fichero }]) => {
      const { entradas, ...pagina } = soloEs(borrador[clave]);
      return [clave, {
        ...('imagen' in pagina ? conFoto(pagina) : pagina),
        ...(entradas && { entradas: entradas.map((e) => ({ ...conFoto(e), se_ve: seVe(e, hoy) })) }),
        nombre, fichero, en_web: estaEncendida(publicado, clave), falta: loQueFalta(clave, borrador[clave]),
      }];
    })),
  };
};

const ponerPaginas = (nuevas, publicado) =>
  guardarParte('paginas', paginasCambiadas(nuevas, publicado).length || otraTraduccion('paginas', nuevas, publicado) ? nuevas : null);

// La página entera, con su lista en orden. Encenderla sin lo mínimo da un error que dice qué falta.
function guardarPagina({ id: clave, datos }) {
  const { borrador, publicado } = leerPropias();
  const nuevas = cambiarPagina(borrador, clave, datos, {
    buscarFoto: (id) => buscarFoto(leerGaleria().borrador, id), nuevoId: () => randomBytes(6).toString('hex'), instante: new Date(),
  });
  ponerPaginas(nuevas, publicado);
  asentarGaleria(); // Como en los textos: la foto que deja de usarse puede ser una subida que ya no está en la galería.
  return verPaginas();
}

// ---------- Galería ----------
const leerGaleria = () => leerParte('galeria');

const verGaleria = () => {
  const { borrador, publicado } = leerGaleria();
  return {
    ...verPendientes(),
    maximo: MAXIMO_FOTOS,
    ...vistaGaleria(borrador, publicado, leerCarta().borrador, leerTextos().borrador),
    // Qué páginas usan cada foto, para decirlo al borrarla.
    paginas: Object.fromEntries(borrador.fotos.map((f) => [f.id, paginasConFoto(leerPropias().borrador, f.imagen).map((c) => PAGINAS[c].nombre)])),
  };
};

// Si los borradores usan esa foto en una sección de la carta, en "Sobre nosotros" o en una de las páginas.
const fotoEnUso = (ruta) => usaFoto(leerCarta().borrador, ruta) || textosUsanFoto(leerTextos().borrador, ruta)
  || paginasConFoto(leerPropias().borrador, ruta).length > 0;

function guardarGaleria(galeria) {
  const { publicado } = leerGaleria();
  const nuevas = subidasSinPublicar(galeria, publicado);
  if (contarCambiosGaleria(galeria, publicado).total || nuevas.some(fotoEnUso) || otraTraduccion('galeria', galeria, publicado)) {
    guardarParte('galeria', galeria);
  } else {
    guardarParte('galeria', null);
    almacen.borrarFotos(nuevas); // Se subieron y se quitaron sin publicar.
  }
  return verGaleria();
}

// Tras cambiar qué fotos usan la carta, los textos o las páginas. Un borrador desfasado de la galería no se toca.
function asentarGaleria() {
  const { borrador, desfasado } = leerGaleria();
  if (!desfasado) guardarGaleria(borrador);
}

// El cuerpo son los bytes de la miniatura seguidos de los de la foto; "?miniatura=" dice cuántos son de la miniatura.
// El nombre del fichero original no se envía: el que se guarda lo pone el servidor.
function tamanoMiniatura(consulta) {
  const bytes = consulta.get('miniatura') ?? '';
  if (!/^[1-9]\d{0,8}$/.test(bytes)) throw new ErrorDatos('Falta la miniatura de la foto.');
  if (Number(bytes) > MINIATURA.peso) throw new ErrorDatos('La miniatura ocupa demasiado.', { estado: 413 });
  return Number(bytes);
}

function comprobarSubida({ consulta }) {
  tamanoMiniatura(consulta);
  exigirVigente('galeria');
  comprobarHueco(leerGaleria().borrador);
}

function subirFoto({ res, consulta, datos: bytes }) {
  const corte = tamanoMiniatura(consulta);
  const mini = revisarFichero(bytes.subarray(0, corte), MINIATURA);
  const grande = revisarFichero(bytes.subarray(corte), GRANDE);
  exigirVigente('galeria');
  const { borrador, publicado } = leerGaleria();
  const { foto, galeria } = anadirFoto(borrador, publicado, randomBytes(8).toString('hex'), grande, mini);
  try {
    almacen.guardarFoto(foto.miniatura, bytes.subarray(0, corte));
    almacen.guardarFoto(foto.imagen, bytes.subarray(corte));
    res.statusCode = 201;
    return { id: foto.id, ...guardarGaleria(galeria) };
  } catch (error) {
    almacen.borrarFotos([foto.miniatura, foto.imagen]);
    throw error;
  }
}

function cambiarFoto({ id, datos }) {
  exigirVigente('galeria');
  const { borrador } = leerGaleria();
  const antes = buscarFoto(borrador, id);
  const galeria = describirFoto(borrador, id, datos);
  if (usaFoto(leerCarta().borrador, antes.imagen)) {
    guardarCarta(describirFotoDeSecciones(leerCarta().borrador, antes, buscarFoto(galeria, id).descripcion));
  }
  return guardarGaleria(galeria);
}

const cambiarOrden = ({ datos }) => guardarGaleria(ordenarFotos(leerGaleria().borrador, datos));

function borrarFoto({ id }) {
  const { borrador } = leerGaleria();
  return guardarGaleria(quitarFoto(borrador, id, fotoEnUso(buscarFoto(borrador, id).imagen)));
}

function elegirFoto({ id, datos }) {
  exigirCampos(datos, ['foto']);
  const foto = datos.foto === null ? null : buscarFoto(leerGaleria().borrador, datos.foto);
  guardarCarta(ponerFoto(leerCarta().borrador, id, foto));
  asentarGaleria();
  return verGaleria();
}

// ---------- Publicar y descartar ----------
function publicarAhora() {
  const publicados = publicar();
  armarReloj();
  return { publicados, ...verCarta() };
}

// Los cambios de ahora. Los desfasados no los ha visto quien pulsa este botón: tienen el suyo.
function descartar() {
  for (const parte of TODAS) {
    const { borrador, publicado, desfasado } = leerParte(parte);
    if (desfasado) continue;
    almacen.borrarBorrador(parte);
    if (parte === 'galeria') almacen.borrarFotos(subidasSinPublicar(borrador, publicado));
  }
  const estado = almacen.leerProgramacion();
  if (estado.programada) almacen.guardarProgramacion(cancelarProgramada(estado)); // Ya no queda nada que publicar a esa hora.
  armarReloj();
  return verCarta();
}

// ---------- Publicación programada ----------
// La tarea de cada hora publica lo que toque. Con el servidor encendido se afina: si falta menos, un temporizador lo hace a su hora.
let reloj;
function armarReloj() {
  clearTimeout(reloj);
  const { programada } = almacen.leerProgramacion();
  const falta = programada && momentoDe(programada) - Date.now();
  if (programada && falta <= CADA_HORA) reloj = setTimeout(publicarProgramada, Math.max(0, falta));
}

function publicarProgramada() {
  try {
    publicarSiToca();
  } catch (error) {
    console.error(`No se ha podido mirar la publicación programada: ${error.message}`);
  }
  armarReloj();
}

function programarPublicacion({ res, datos }) {
  almacen.guardarProgramacion(programar(almacen.leerProgramacion(), datos, { instante: new Date(), cambios: verPendientes().cambios }));
  armarReloj();
  res.statusCode = 201;
  return verPendientes();
}

function cancelarPublicacion() {
  almacen.guardarProgramacion(cancelarProgramada(almacen.leerProgramacion()));
  armarReloj();
  return verPendientes();
}

// El panel ya ha enseñado cómo acabó la última.
function olvidarUltima() {
  almacen.guardarProgramacion({ ...almacen.leerProgramacion(), ultima: null });
  return verPendientes();
}

function descartarDesfasado({ id: parte }) {
  const { publicado, desfasado } = leerParte(parte);
  if (!desfasado) throw new ErrorDatos('Esos cambios ya no están.', { estado: 404 });
  if (parte === 'galeria') {
    // Sus fotos subidas se borran del disco: antes, los otros borradores que las usen vuelven a la foto publicada.
    const perdidas = subidasSinPublicar({ subidas: desfasado.subidas ?? [] }, publicado);
    const [carta, textos, propias] = [leerCarta(), leerTextos(), leerPropias()];
    if (!carta.desfasado) guardarCarta(cartaSinFotos(carta.borrador, carta.publicado, perdidas));
    if (!textos.desfasado) {
      ponerTextos(textosSinFotos(textos.borrador, textos.publicado, perdidas), textos.publicado);
    }
    if (!propias.desfasado) {
      ponerPaginas(paginasSinFotos(propias.borrador, propias.publicado, perdidas), propias.publicado);
    }
    almacen.borrarBorrador(parte);
    almacen.borrarFotos(perdidas);
  } else {
    almacen.borrarBorrador(parte);
    asentarGaleria();
  }
  return verPendientes();
}

// ---------- Carta ----------
const leerCarta = () => leerParte('carta');

function guardarCarta(carta) {
  const { publicado } = leerCarta();
  const hayCambios = contarCambios(carta, publicado).total || seccionesDistintas(carta, publicado) || otraTraduccion('carta', carta, publicado);
  guardarParte('carta', hayCambios ? carta : null);
  return verCarta();
}

const verCarta = () => {
  const { borrador, publicado } = leerCarta();
  return { ...verPendientes(), ...vistaPanel(borrador, publicado) };
};

function crearPlato({ res, datos }) {
  const { borrador, publicado } = leerCarta();
  const { id, carta } = anadirPlato(borrador, publicado, datos);
  const vista = guardarCarta(carta);
  res.statusCode = 201;
  return { id, ...vista };
}

function cambiarPlato({ id, datos }) {
  const { borrador, publicado } = leerCarta();
  return { id, ...guardarCarta(modificarPlato(borrador, publicado, id, datos)) };
}

const guardarAlergenos = ({ datos }) => guardarCarta(cambiarAlergenos(leerCarta().borrador, datos));

const quitarPlato = ({ id }) => guardarCarta(eliminarPlato(leerCarta().borrador, id));

// ---------- Fuera de carta ----------
// Valen al guardar, no pasan por Publicar: un borrador desfasado no las para, ni ellas cambian ninguno.
const listarSugerencias = () => verSugerencias(almacen.leerSugerencias(), new Date());

function guardarSugerencias(nuevas) {
  const antes = almacen.leerSugerencias();
  almacen.guardarSugerencias(nuevas);
  try {
    ponerSugerenciasAlDia(almacen);
  } catch (error) {
    almacen.guardarSugerencias(antes); // Que el panel no diga una cosa y la web otra.
    throw error;
  }
  return listarSugerencias();
}

function crearSugerencia({ res, datos }) {
  const id = randomUUID();
  const vista = guardarSugerencias(anadirSugerencia(almacen.leerSugerencias(), datos, { id, instante: new Date() }));
  res.statusCode = 201;
  return { id, ...vista };
}
const corregirSugerencia = ({ id, datos }) => ({ id, ...guardarSugerencias(cambiarSugerencia(almacen.leerSugerencias(), id, datos, new Date())) });
const volverAOfrecer = ({ id }) => ({ id, ...guardarSugerencias(repetirSugerencia(almacen.leerSugerencias(), id, new Date())) });
const dejarDeOfrecer = ({ id }) => guardarSugerencias(retirarSugerencia(almacen.leerSugerencias(), id, new Date()));
const olvidarSugerencia = ({ id }) => guardarSugerencias(borrarSugerencia(almacen.leerSugerencias(), id));

// ---------- Traducciones ----------
// Una lista, para pintar los idiomas en su orden: [{ codigo, nombre, encendido, total, revisados }].
function contarTraducidos() {
  const cuentas = contarRevisados(paraTraducir(), contextoTraducciones());
  const { idiomas } = ajustesPublicados();
  return TRADUCCIONES.map((codigo) => ({ codigo, nombre: nombreIdioma(codigo), encendido: idiomas[codigo], ...cuentas[codigo] }));
}
// El panel trabaja un idioma cada vez: lo dice con "?idioma=fr".
function idiomaPedido(consulta) {
  const codigo = consulta.get('idioma') ?? TRADUCCIONES[0];
  if (!TRADUCCIONES.includes(codigo)) throw new ErrorDatos('La web no se traduce a ese idioma.', { estado: 404 });
  return codigo;
}
const enTraduccion = (codigo) => ({
  ...verPendientes(), idioma: codigo, idiomas: contarTraducidos(), textos: verTraducciones(codigo, paraTraducir(), contextoTraducciones()),
});
const verIdioma = ({ consulta }) => enTraduccion(idiomaPedido(consulta));

const ordenadas = ({ textos }) => Object.entries(textos).sort(([a], [b]) => (a < b ? -1 : 1));
const PONER = {
  carta: guardarCarta,
  galeria: guardarGaleria,
  textos: (nuevos) => ponerTextos(nuevos, leerTextos().publicado),
  paginas: (nuevas) => ponerPaginas(nuevas, leerPropias().publicado),
  traducciones(nuevas) {
    const igual = JSON.stringify(ordenadas(nuevas)) === JSON.stringify(ordenadas(leerParte('traducciones').publicado));
    guardarParte('traducciones', igual ? null : nuevas);
  },
};
// Un texto de foto puede estar en varias partes: antes de escribir ninguna se mira que todas se puedan cambiar. Contesta solo con
// los textos cambiados: el panel tiene los demás.
function guardarTraducciones({ consulta, datos }) {
  const codigo = idiomaPedido(consulta);
  exigirCampos(datos, ['textos']);
  const nuevas = traducir(codigo, paraTraducir(), contextoTraducciones(), datos.textos);
  const { sugerencias, ...deBorrador } = nuevas;
  Object.keys(deBorrador).forEach(exigirVigente);
  for (const [parte, contenido] of Object.entries(deBorrador)) PONER[parte](contenido);
  if (sugerencias) guardarSugerencias(almacen.leerSugerencias().map((s) => sugerencias.find((x) => x.id === s.id) ?? s));
  const { textos, ...vista } = enTraduccion(codigo);
  return { ...vista, textos: textos.filter((t) => Object.hasOwn(datos.textos, t.id)) };
}

// Un idioma apagado es como si no existiera: todo va en castellano. El de quien usa la web lo dicen las páginas de cada carpeta con
// "?idioma=eu".
const idiomaPublicado = (codigo) =>
  idiomasDeLaWeb(ajustesPublicados(), leerParte('traducciones').publicado.textos).find((i) => i.codigo === codigo) ?? CASTELLANO;
const idiomaDeLaWeb = (consulta) => idiomaPublicado(consulta.get('idioma'));

// ---------- Reservas ----------
// Cada límite lleva su propia cuenta por dirección IP y minuto.
function crearLimite(maximo) {
  const peticiones = new Map(); // ip -> momentos de sus peticiones del último minuto
  return ({ req, res }) => {
    const ahora = Date.now();
    for (const [ip, momentos] of peticiones) {
      const recientes = momentos.filter((t) => t > ahora - 60_000);
      if (recientes.length) peticiones.set(ip, recientes);
      else peticiones.delete(ip);
    }
    const ip = req.socket.remoteAddress;
    const mias = peticiones.get(ip) ?? [];
    if (mias.length >= maximo) {
      res.setHeader('Retry-After', 60);
      throw errorWeb('muchas_peticiones', { estado: 429 });
    }
    peticiones.set(ip, [...mias, ahora]);
  };
}
const limitarPeticiones = crearLimite(RESERVAS_POR_MINUTO);
const limitarEnlaces = crearLimite(ENLACES_POR_MINUTO);

// Siempre por aquí: quien seguía en la lista de espera al pasar el servicio sale ya como caducado.
const leerReservas = () => caducarEsperas(almacen.leerReservas(), new Date());
const leerLimites = () => ({ aforo: almacen.leerAforo(), normal: leerPrivados().reservas.aforo });
const leerContexto = () => ({
  limites: leerLimites(), cierres: almacen.leerCierres(), horario: leerAjustes().publicado.horario,
});

// Un servicio con sus reservas, y en cada una la nota que tiene el bar de ese cliente.
function servicioConNotas(reservas, contexto, fecha, servicio) {
  const visto = verServicio(reservas, contexto, fecha, servicio);
  return { ...visto, reservas: conNotas(visto.reservas, almacen.leerNotas()) };
}

const responderServicio = (fecha, servicio) => {
  const reservas = leerReservas();
  return {
    ...servicioConNotas(reservas, leerContexto(), fecha, servicio),
    idiomas: encendidosEn(ajustesPublicados()), // En qué idiomas se puede escribir a cada cliente.
    // Para decirle al gerente si el cliente recibirá un email con su respuesta.
    emails: {
      aceptada: correo.estaActivo('reserva_confirmada'),
      rechazada: correo.estaActivo('reserva_rechazada'),
      cancelada: correo.estaActivo('reserva_cancelada'),
      en_espera: correo.estaActivo('lista_espera'),
    },
    pendientes: serviciosConPendientes(reservas, ahoraEnElBar().fecha),
  };
};

const admiteReservas = () => leerPrivados().reservas.admitir;
// Pública: lo justo para que el formulario avise antes de enviar.
const verEstado = () => ({
  admite: admiteReservas(),
  cerrados: serviciosCerrados(leerContexto(), ahoraEnElBar().fecha, DIAS_CERRADOS),
});

// Lo que atrapan las trampas (trampas.mjs) recibe la misma respuesta que lo bueno. En la ventana queda dicho, por si alguna vez
// cayera una persona, pero sin sus datos.
function fingirRecibido(res, que, datos) {
  console.log(`Descartado: ${que} que parece de un robot.`);
  res.statusCode = 201;
  return { recibida: true, ...datos };
}

function pedirReserva({ res, consulta, datos }) {
  const { publicado } = leerAjustes();
  if (!admiteReservas()) {
    throw errorWeb('sin_reservas', { estado: 503 }, () => ({ telefono: publicado.contacto.telefono }));
  }
  const { datos: sinTrampas, atrapado } = separarTrampas(datos);
  if (atrapado) return fingirRecibido(res, 'una reserva', { en_espera: false });
  const instante = new Date();
  const { lista_espera: quiereEsperar = false, ...pedida } = sinTrampas ?? {};
  if (typeof quiereEsperar !== 'boolean') throw new ErrorDatos('Lista de espera: tiene que ser sí o no.');
  const idioma = idiomaDeLaWeb(consulta).codigo;
  const peticion = nuevaReserva(pedida, { id: randomUUID(), codigo: nuevoCodigo(), instante, idioma });
  exigirAbiertoParaWeb(leerContexto(), peticion, publicado.contacto.telefono);
  // Sin sitio no se rechaza: se le ofrece esperar. Si mientras tanto ha quedado un hueco, entra como una petición normal.
  const cabe = haySitio(leerReservas(), leerLimites(), peticion);
  const cumple = leerCumple(pedida, peticion.email);
  if (!cabe && !quiereEsperar) {
    throw errorWeb('completo', { estado: 409, datos: { completo: true } }, (i) => ({
      servicio: i.t(`formularios.la_${peticion.servicio}`),
      dia: i.fecha(peticion.fecha, { en: true }),
      personas: i.t(peticion.comensales === 1 ? 'formularios.una_persona' : 'formularios.personas', { n: peticion.comensales }),
    }));
  }
  const reserva = cabe ? peticion : enEspera(peticion);
  almacen.guardarReservas([...leerReservas(), reserva]);
  if (cumple) {
    const contacto = { email: reserva.email, nombre: reserva.nombre, idioma, ...cumple };
    almacen.guardarContactos(guardarContacto(almacen.leerContactos(), contacto, { id: randomUUID(), codigo: nuevoCodigo(), instante }));
  }
  const { fecha, servicio, hora, comensales, nombre, telefono } = reserva;
  console.log(
    `${cabe ? 'Nueva petición de reserva' : 'Nueva petición en lista de espera'} de ${nombre}, ${fecha}, ${servicio}, ${hora}, ` +
    `${comensales} ${comensales === 1 ? 'comensal' : 'comensales'}, teléfono acabado en ${telefono.replace(/\D/g, '').slice(-3)}.`,
  );
  // No se espera a los emails ni a Telegram: si tardan o fallan, la petición ya está guardada.
  correo.alBar('reserva_nueva', reserva);
  avisos.reservaNueva(reserva);
  correo.alCliente(cabe ? 'peticion_recibida' : 'lista_espera', reserva);
  res.statusCode = 201;
  return { recibida: true, en_espera: !cabe };
}

const verReservas = ({ consulta }) =>
  responderServicio(comprobarFecha(consulta.get('fecha')), comprobarServicio(consulta.get('servicio')));

function buscarReserva(id) {
  comprobarIdReserva(id);
  const reserva = leerReservas().find((r) => r.id === id);
  if (!reserva) throw new ErrorDatos('Esa reserva no existe.', { estado: 404 });
  return reserva;
}

const reemplazarReserva = (nueva) =>
  almacen.guardarReservas(leerReservas().map((r) => (r.id === nueva.id ? nueva : r)));

function cambiarReserva({ id, datos }) {
  const reserva = buscarReserva(id);
  const cambiada = decidirReserva(reserva, datos, new Date());
  reemplazarReserva(cambiada);
  // Solo se escribe cuando cambia la respuesta, no al corregir cuántas plazas ocupa.
  const plantilla = { aceptada: 'reserva_confirmada', rechazada: 'reserva_rechazada' }[cambiada.estado];
  if (plantilla && cambiada.estado !== reserva.estado) correo.alCliente(plantilla, cambiada);
  return responderServicio(cambiada.fecha, cambiada.servicio);
}

// El gerente manda: si no cabe, se le dice cuántas plazas faltan y puede repetir la petición con "aunque_supere".
function exigirSitio(reserva) {
  const { faltan, total, limite } = plazasQueFaltan(leerReservas(), leerLimites(), reserva);
  if (!faltan) return;
  const plazas = faltan === 1 ? 'Falta 1 plaza' : `Faltan ${faltan.toLocaleString('es-ES')} plazas`;
  throw new ErrorDatos(
    `${plazas}: el servicio quedaría en ${total.toLocaleString('es-ES')} de ${limite}.`,
    { estado: 409, campo: 'comensales', datos: { faltan, total, limite } },
  );
}

// Igual con un servicio cerrado, que puede ser para un evento privado: se avisa y se repite con "aunque_cerrado".
function exigirAbierto({ fecha, servicio }) {
  const cierre = cierreDe(leerContexto(), fecha, servicio);
  if (!cierre) return;
  const porque = cierre.tipo === 'semanal' ? 'según el horario de Ajustes' : cierre.motivo || 'lo cerraste tú';
  throw new ErrorDatos(
    `La ${servicio} del ${fechaLarga(fecha)} está cerrada (${porque}).`,
    { estado: 409, campo: 'fecha', datos: { cerrado: true } },
  );
}

// Con "solicitud", el id de la solicitud de grupo que se convierte en esta reserva.
function apuntar({ res, datos }) {
  const { solicitud: idSolicitud, ...pedida } = datos ?? {};
  const solicitud = idSolicitud === undefined ? null : exigirSinConvertir(buscarSolicitud(almacen.leerSolicitudes(), idSolicitud));
  const { reserva, avisar, aunqueSupere, aunqueCerrado } = apuntarReserva(pedida, { id: randomUUID(), codigo: nuevoCodigo(), instante: new Date() });
  if (!aunqueCerrado) exigirAbierto(reserva);
  if (!aunqueSupere) exigirSitio(reserva);
  almacen.guardarReservas([...leerReservas(), reserva]);
  if (solicitud) reemplazarSolicitud(convertirSolicitud(solicitud, reserva.id));
  if (avisar) correo.alCliente(reserva.estado === 'en_espera' ? 'lista_espera' : 'reserva_confirmada', reserva);
  res.statusCode = 201;
  return { id: reserva.id, ...responderServicio(reserva.fecha, reserva.servicio) };
}

function corregirReserva({ id, datos }) {
  const previa = buscarReserva(id);
  const { reserva, avisar, aunqueSupere, aunqueCerrado, otroServicio, otroDia } = editarReserva(previa, datos, new Date());
  if (otroServicio && !aunqueCerrado) exigirAbierto(reserva);
  if (!aunqueSupere) exigirSitio(reserva);
  reemplazarReserva(reserva);
  almacen.guardarNotas(seguirNota(almacen.leerNotas(), previa, reserva, leerReservas()));
  if (otroDia) almacen.soltarEnvio(marcaRecordatorio(id)); // Si ya se le recordó el día de antes, toca recordarle el nuevo.
  if (avisar) correo.alCliente('reserva_confirmada', reserva);
  return { id, ...responderServicio(reserva.fecha, reserva.servicio) };
}

function cancelarDesdePanel({ id, datos }) {
  const { reserva, avisar } = cancelarDesdeBar(buscarReserva(id), datos, new Date());
  reemplazarReserva(reserva);
  if (avisar) correo.alCliente('reserva_cancelada', reserva);
  return responderServicio(reserva.fecha, reserva.servicio);
}

function cambiarAsistencia({ id, datos }) {
  const reserva = marcarAsistencia(buscarReserva(id), datos, new Date());
  reemplazarReserva(reserva);
  return responderServicio(reserva.fecha, reserva.servicio);
}

function cambiarAforo({ datos }) {
  const cambio = validarAforo(datos);
  almacen.guardarAforo(fijarLimite(almacen.leerAforo(), leerPrivados().reservas.aforo, cambio));
  return responderServicio(cambio.fecha, cambio.servicio);
}

// ---------- Solicitudes de presupuesto para grupos ----------
// Van aparte de las reservas: no ocupan plazas.
const reemplazarSolicitud = (nueva) =>
  almacen.guardarSolicitudes(almacen.leerSolicitudes().map((s) => (s.id === nueva.id ? nueva : s)));

const listarSolicitudes = () => verSolicitudes(almacen.leerSolicitudes(), leerContexto(), new Date());

function pedirPresupuesto({ res, consulta, datos }) {
  const { publicado } = leerPropias();
  if (!estaEncendida(publicado, 'grupos')) {
    throw errorWeb('sin_grupos', { estado: 503 });
  }
  const { datos: sinTrampas, atrapado } = separarTrampas(datos);
  if (atrapado) return fingirRecibido(res, 'una solicitud de grupo', { cerrado: false });
  const solicitud = nuevaSolicitud(sinTrampas, {
    id: randomUUID(), instante: new Date(), grupos: publicado.grupos, idioma: idiomaDeLaWeb(consulta).codigo,
  });
  almacen.guardarSolicitudes([...almacen.leerSolicitudes(), solicitud]);
  const { fecha, servicio, comensales, nombre } = solicitud;
  console.log(`Nueva solicitud de grupo de ${nombre}, ${fecha}, ${servicio}, ${comensales} personas.`);
  correo.solicitudDeGrupo(solicitud);
  avisos.solicitudGrupo(solicitud);
  res.statusCode = 201;
  return { recibida: true, cerrado: Boolean(cierreDe(leerContexto(), fecha, servicio)) }; // Cerrado no lo impide: se avisa.
}

function cambiarEstadoSolicitud({ id, datos }) {
  reemplazarSolicitud(cambiarSolicitud(buscarSolicitud(almacen.leerSolicitudes(), id), datos));
  return listarSolicitudes();
}

// Con sus emails: quien pide un presupuesto y no llega a reservar no sale en Clientes, y también puede pedir que se borre.
function borrarSolicitudes(ids) {
  almacen.borrarCorreos(({ referencia }) => ids.includes(referencia));
  almacen.guardarSolicitudes(almacen.leerSolicitudes().filter((s) => !ids.includes(s.id)));
}
function borrarSolicitud({ id }) {
  borrarSolicitudes([buscarSolicitud(almacen.leerSolicitudes(), id).id]);
  return listarSolicitudes();
}

// ---------- Mensajes de la página Contacto ----------
// El bar contesta por su cuenta, por email o por teléfono: desde aquí no se responde.
const listarMensajes = () => ({ mensajes: verMensajes(almacen.leerMensajes()) });

function escribirMensaje({ res, consulta, datos }) {
  const { datos: sinTrampas, atrapado } = separarTrampas(datos);
  if (atrapado) return fingirRecibido(res, 'un mensaje', {});
  const mensaje = nuevoMensaje(sinTrampas, { id: randomUUID(), instante: new Date(), idioma: idiomaDeLaWeb(consulta).codigo });
  almacen.guardarMensajes([...almacen.leerMensajes(), mensaje]);
  console.log(`Nuevo mensaje de ${mensaje.nombre} desde la página Contacto.`);
  correo.mensajeDeContacto(mensaje);
  res.statusCode = 201;
  return { recibida: true };
}

function cambiarMensaje({ id, datos }) {
  const nuevo = marcarMensaje(buscarMensaje(almacen.leerMensajes(), id), datos);
  almacen.guardarMensajes(almacen.leerMensajes().map((m) => (m.id === id ? nuevo : m)));
  return listarMensajes();
}

// Con sus emails guardados, como las solicitudes.
function borrarMensajes(ids) {
  almacen.borrarCorreos(({ referencia }) => ids.includes(referencia));
  almacen.guardarMensajes(almacen.leerMensajes().filter((m) => !ids.includes(m.id)));
}
function borrarMensaje({ id }) {
  borrarMensajes([buscarMensaje(almacen.leerMensajes(), id).id]);
  return listarMensajes();
}

// ---------- QR de las mesas ----------
// Con la sesión abierta y sin guardarla en web/: no es una página pública.
function verHojaMesas({ res }) {
  const html = htmlHojaMesas(leerPrivados().mesas, ajustesPublicados(), leerParte('traducciones').publicado.textos);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy', POLITICA_PANEL);
  res.end(html);
}

// ---------- Aviso de que hay sitio para quien espera ----------
// El sitio puede salir de muchas acciones (cancelar, rechazar, ampliar el aforo, reabrir un día...). En vez de avisar en cada
// una, se mira la lista de espera antes y después de cualquiera de ellas: ver atenderApi.
const verEsperasAhora = () => (avisos.quiere('hay_sitio') ? verEsperas(leerReservas(), leerContexto()) : null);

function avisarDeSitio(antes) {
  if (!antes?.length) return;
  try {
    const ahora = verEsperasAhora() ?? [];
    const sitio = (lista) => Object.fromEntries(lista.map((r) => [r.id, r.hay_sitio]));
    const nuevas = conSitioNuevo(sitio(antes), sitio(ahora));
    if (nuevas.length) avisos.haySitio(ahora.filter((r) => nuevas.includes(r.id)));
  } catch (error) {
    console.error(`No se ha podido mirar la lista de espera: ${error.message}`);
  }
}

// ---------- Hoy, calendario y cierres ----------
function verHoy() {
  const instante = new Date();
  const { fecha } = ahoraEnElBar(instante);
  const reservas = leerReservas();
  const contexto = leerContexto();
  const { cambios, desfasados, programacion } = verPendientes();
  return {
    fecha,
    servicios: SERVICIOS.map((s) => servicioConNotas(reservas, contexto, fecha, s)),
    pendiente: {
      ...loPendiente(reservas, contexto, instante),
      solicitudes: contarNuevas(almacen.leerSolicitudes(), instante),
      mensajes: contarSinLeer(almacen.leerMensajes()),
      programacion,
      cambios,
      desfasados: desfasados.length,
      // A qué pestaña ir en cada caso.
      parte: TODAS.find((p) => almacen.leerBorrador(p) && !desfasados.some((d) => d.parte === p)) ?? null,
      parte_desfasada: desfasados[0]?.parte ?? null,
    },
  };
}

const verMes = ({ consulta }) => resumenMes(leerReservas(), leerContexto(), comprobarMes(consulta.get('mes')));

const listarCierres = () => ({ cierres: verCierres(almacen.leerCierres(), leerReservas(), new Date()) });

// Valen al guardar, no pasan por Publicar. Si hay reservas en lo que se cierra, primero se dice cuáles son.
function cerrarDias({ res, datos }) {
  const instante = new Date();
  const cierres = almacen.leerCierres();
  const { cierre, aunqueHaya } = nuevoCierre(datos, cierres, { id: randomUUID(), instante });
  const afectadas = afectadasPor(leerReservas(), cierre, instante);
  if (afectadas.length && !aunqueHaya) {
    throw new ErrorDatos(`Hay ${contarAfectadas(afectadas)} en lo que vas a cerrar.`, { estado: 409, datos: { afectadas } });
  }
  almacen.guardarCierres([...cierres, cierre]);
  res.statusCode = 201;
  return listarCierres();
}

function quitarCierre({ id }) {
  almacen.guardarCierres(reabrir(almacen.leerCierres(), id));
  return listarCierres();
}

// ---------- Clientes ----------
// Salen de las reservas cada vez que se piden. Solo con sesión: ninguna ruta pública los enseña.
const verClientes = () => ({ clientes: listarClientes(leerReservas(), almacen.leerContactos(), almacen.leerNotas(), new Date()) });
const verCliente = ({ id }) => verFicha(leerReservas(), almacen.leerContactos(), almacen.leerNotas(), id, new Date());

function guardarNota({ id, datos }) {
  almacen.guardarNotas(anotarCliente(almacen.leerNotas(), leerReservas(), id, datos));
  return verCliente({ id });
}

function borrarCliente({ id }) {
  const reservas = leerReservas();
  const contactos = almacen.leerContactos();
  const borrado = prepararBorrado(reservas, contactos, id, new Date());
  const suyos = [...borrado.reservas, ...borrado.contactos];
  almacen.borrarCorreos((email) => esCorreoDe(email, borrado));
  for (const marca of almacen.leerEnviados()) if (suyos.some((suyo) => marca.includes(suyo))) almacen.soltarEnvio(marca);
  const deGrupo = almacen.leerSolicitudes().filter((s) => esDe(s, borrado)).map((s) => s.id);
  if (deGrupo.length) borrarSolicitudes(deGrupo);
  const mensajes = almacen.leerMensajes().filter((m) => esDe(m, borrado)).map((m) => m.id);
  if (mensajes.length) borrarMensajes(mensajes);
  almacen.guardarNotas(quitarNota(almacen.leerNotas(), borrado.clave));
  almacen.guardarContactos(contactos.filter((c) => !borrado.contactos.includes(c.id)));
  almacen.guardarReservas(reservas.filter((r) => !borrado.reservas.includes(r.id))); // Lo último: si algo falla, se puede repetir.
  return verClientes();
}

function descargarClientes({ res }) {
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="clientes-${ahoraEnElBar().fecha}.csv"`);
  res.end(clientesEnCsv(verClientes().clientes));
}

// ---------- Estadísticas ----------
// Todo en una petición, sacado de las reservas cada vez. Solo con sesión, como Clientes.
const periodoPedido = (consulta) => leerPeriodo(Object.fromEntries(['periodo', 'desde', 'hasta'].map((c) => [c, consulta.get(c)])), new Date());

const verEstadisticas = ({ consulta }) => calcularEstadisticas({
  reservas: leerReservas(), solicitudes: almacen.leerSolicitudes(), contexto: leerContexto(), periodo: periodoPedido(consulta), instante: new Date(),
});

function descargarReservas({ res, consulta }) {
  const periodo = periodoPedido(consulta);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="reservas-${periodo.desde}-a-${periodo.hasta}.csv"`);
  res.end(reservasEnCsv(leerReservas(), periodo));
}

// ---------- Enlaces de los emails ----------
// Consultar (GET) nunca cambia nada: muchos programas de correo abren los enlaces solos. Solo actúa el botón (POST).
const errorEnlace = (clave, estado) => new ErrorDatos(CASTELLANO.t(clave), { estado, enIdioma: (i) => i.t(clave) });
const noValido = () => errorEnlace('enlaces_avisos.no_valido', 404);

function reservaDelEnlace(codigo) {
  const reserva = buscarPorCodigo(leerReservas(), codigo);
  if (!reserva) throw noValido();
  return reserva;
}

const verEnlaceReserva = (reserva, i) => {
  const actual = situacion(reserva, new Date());
  return {
    situacion: actual,
    espera: ['en_espera', 'caducada'].includes(reserva.estado) || Boolean(reserva.de_espera), // Está, o estaba, en la lista de espera.
    calendario: reserva.estado === 'aceptada' && actual === 'cancelable', // La página ofrece guardarla en el calendario.
    reserva: { ...vistaCliente(reserva), dia: i.fecha(reserva.fecha) },
  };
};
const consultarCancelacion = ({ id: codigo, consulta }) => verEnlaceReserva(reservaDelEnlace(codigo), idiomaDeLaWeb(consulta));

function cancelarDesdeEnlace({ id: codigo, consulta, datos }) {
  exigirCampos(datos, []);
  const reserva = reservaDelEnlace(codigo);
  const ahora = new Date();
  const actual = situacion(reserva, ahora);
  if (actual === 'cancelada') return verEnlaceReserva(reserva, idiomaDeLaWeb(consulta)); // Dos pulsaciones seguidas: ya está hecho y avisado.
  if (actual !== 'cancelable') throw errorEnlace('enlaces_avisos.no_cancelable', 409);
  const cancelada = cancelarReserva(reserva, ahora, 'cliente');
  reemplazarReserva(cancelada);
  correo.cancelacionAlBar(cancelada);
  avisos.cancelacion(cancelada);
  return verEnlaceReserva(cancelada, idiomaDeLaWeb(consulta));
}

// GET /calendario.ics?r=<código>. El enlace se abre directamente desde el email: si no vale, contesta con un texto, y siempre
// el mismo, para no decir si la reserva existe.
function servirCalendario(req, res, codigo) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const responder = (estado, tipo, contenido) => {
    res.writeHead(estado, { 'Content-Type': `${tipo}; charset=utf-8`, 'Content-Length': Buffer.byteLength(contenido) });
    res.end(req.method === 'HEAD' ? undefined : contenido);
  };
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    responder(405, 'text/plain', 'Método no admitido.');
    return;
  }
  try {
    limitarEnlaces({ req, res });
  } catch (error) {
    responder(error.estado, 'text/plain', error.message);
    return;
  }
  const reserva = buscarPorCodigo(leerReservas(), codigo);
  const ahora = new Date();
  const { publicado: ajustes } = leerAjustes();
  if (!reserva || !vaAlCalendario(reserva, ahora)) {
    // En castellano siempre: decirlo en el idioma de la reserva sería decir que existe.
    responder(404, 'text/plain', CASTELLANO.t('enlaces_avisos.calendario_mal', { telefono: ajustes.contacto.telefono }));
    return;
  }
  res.setHeader('Content-Disposition', 'attachment; filename="reserva-el-palante.ics"');
  responder(200, 'text/calendar', componerCalendario(reserva, ajustes, ahora, idiomaPublicado(reserva.idioma)));
}

function contactoDelEnlace(codigo) {
  const contacto = buscarPorCodigo(almacen.leerContactos(), codigo);
  if (!contacto) throw noValido();
  return contacto;
}

function consultarBaja({ id: codigo }) {
  contactoDelEnlace(codigo);
  return { apuntado: true };
}

function darDeBaja({ id: codigo, datos }) {
  exigirCampos(datos, []);
  almacen.guardarContactos(quitarContacto(almacen.leerContactos(), contactoDelEnlace(codigo).id));
  return { apuntado: false };
}

// ---------- Emails: textos y bandeja de salida ----------
const ajustesPublicados = () => leerAjustes().publicado;

const verEmails = () => ({ ...vistaEmails(almacen.leerEmails(), ajustesPublicados()), envia: correo.envia, ultimos: verCorreos() });

function guardarEmails(cambiar) {
  almacen.guardarEmails(cambiar(almacen.leerEmails()));
  return verEmails();
}

const guardarEmail = ({ id, datos }) => guardarEmails((cambios) => cambiarEmail(cambios, id, datos, ajustesPublicados()));
const guardarFirma = ({ datos }) => guardarEmails((cambios) => cambiarFirma(cambios, datos, ajustesPublicados()));

// Lo que se está escribiendo, comprobado y todavía sin guardar. Sin "firma", vale la guardada.
function leerEscrito(clave, datos) {
  exigirCampos(datos, ['asunto', 'texto', 'firma']);
  const firma = datos.firma === undefined ? firmaActual(almacen.leerEmails(), ajustesPublicados()) : validarFirma(datos.firma);
  return { ...validarMensaje(clave, datos), rotulos: rotulosDe(clave), firma };
}

function previsualizar({ id, datos }) {
  const { base } = correo;
  const { asunto, bloques, firma } = componer(leerEscrito(id, datos), valoresEjemplo(base, id), { base, ajustes: ajustesPublicados() });
  const { destino } = verEmails().emails.find((e) => e.clave === id);
  const delBar = () => enmascararEmail(contactoAvisos(leerPrivados(), ajustesPublicados()).email);
  return {
    de: ajustesPublicados().bar.nombre, para: destino === 'bar' ? delBar() : EMAIL_EJEMPLO,
    asunto, firma, bloques: bloques.map(({ url, ...bloque }) => bloque),
  };
}

async function enviarPrueba({ id, datos }) {
  const escrito = leerEscrito(id, datos);
  try {
    await correo.prueba(escrito, valoresEjemplo(correo.base, id));
  } catch (error) {
    console.error(`No se ha podido enviar la prueba: ${error.message}`);
    throw new ErrorDatos('No se ha podido enviar la prueba. Vuelve a intentarlo.', { estado: 502 });
  }
  return { ultimos: verCorreos() };
}

const resumenCorreo = ({ id, para, asunto, fecha }) => ({ id, para: enmascararEmail(para), asunto, fecha });
function verCorreos() {
  return almacen.ultimosCorreos(ULTIMOS_EMAILS).map(resumenCorreo);
}

function leerCorreo(id) {
  const email = almacen.leerCorreo(id);
  if (!email) throw new ErrorDatos('Ese email ya no está guardado.', { estado: 404 });
  return email;
}
const verCorreo = ({ id }) => ({ ...resumenCorreo(leerCorreo(id)), texto: leerCorreo(id).texto });

// El email tal como se enviaría, para verlo en un marco del panel. Aislado: no puede ejecutar nada ni cargar nada de fuera.
function verCorreoHtml({ id, res }) {
  const { html } = leerCorreo(id);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', [
    "default-src 'none'", `img-src 'self' ${correo.base}`, "style-src 'unsafe-inline'", "base-uri 'none'", "form-action 'none'",
    "frame-ancestors 'self'", 'sandbox allow-popups allow-popups-to-escape-sandbox',
  ].join('; '));
  res.end(html);
}

// Al arrancar y cada hora: la publicación programada, los emails, lo que ha caducado de la agenda y lo que hoy va fuera de carta.
function tareaHoraria() {
  publicarProgramada();
  try {
    if (ponerAgendaAlDia(almacen)) console.log('Agenda puesta al día: lo que ha caducado ya no se ve.');
  } catch (error) {
    console.error(`No se ha podido poner al día la agenda: ${error.message}`);
  }
  try {
    if (ponerSugerenciasAlDia(almacen)) console.log('Fuera de carta: puesto al día.');
  } catch (error) {
    console.error(`No se ha podido poner al día lo de fuera de carta: ${error.message}`);
  }
  correo.enviarPendientes()
    .catch((error) => console.error(`No se han podido enviar los emails programados: ${error.message}`));
}

// ---------- Rutas de la API ----------
// "publica": no necesita sesión. "antes": se ejecuta sin haber leído todavía el cuerpo.
// "binario": el cuerpo no es JSON sino los bytes de un fichero, con ese máximo.
const RUTAS = [
  ['GET', /^\/api\/sesion$/, ({ req }) => ({ sesion: haySesion(req) }), { publica: true }],
  ['POST', /^\/api\/sesion$/, abrirSesion, { publica: true }],
  ['DELETE', /^\/api\/sesion$/, cerrarSesion, { publica: true }],
  ['GET', /^\/api\/carta$/, verCarta],
  ['POST', /^\/api\/carta\/publicar$/, publicarAhora, { sinCuerpo: true }],
  ['POST', /^\/api\/publicacion$/, programarPublicacion],
  ['DELETE', /^\/api\/publicacion$/, cancelarPublicacion],
  ['DELETE', /^\/api\/publicacion\/ultima$/, olvidarUltima],
  ['POST', /^\/api\/carta\/descartar$/, descartar, { sinCuerpo: true }],
  ['POST', /^\/api\/borradores\/(carta|galeria|textos|ajustes|paginas|traducciones)\/descartar$/, descartarDesfasado, { sinCuerpo: true }],
  ['POST', /^\/api\/platos$/, crearPlato],
  ['PUT', /^\/api\/platos\/(.+)$/, cambiarPlato],
  ['DELETE', /^\/api\/platos\/(.+)$/, quitarPlato],
  ['PUT', /^\/api\/carta\/alergenos$/, guardarAlergenos],
  ['PUT', /^\/api\/carta\/categorias\/([^/]+)\/foto$/, elegirFoto],
  ['GET', /^\/api\/sugerencias$/, listarSugerencias],
  ['POST', /^\/api\/sugerencias$/, crearSugerencia],
  ['PUT', /^\/api\/sugerencias\/([0-9a-f-]{36})$/, corregirSugerencia],
  ['POST', /^\/api\/sugerencias\/([0-9a-f-]{36})\/repetir$/, volverAOfrecer, { sinCuerpo: true }],
  ['POST', /^\/api\/sugerencias\/([0-9a-f-]{36})\/retirar$/, dejarDeOfrecer, { sinCuerpo: true }],
  ['DELETE', /^\/api\/sugerencias\/([0-9a-f-]{36})$/, olvidarSugerencia],
  ['GET', /^\/api\/galeria$/, verGaleria],
  ['POST', /^\/api\/galeria\/fotos$/, subirFoto, { antes: comprobarSubida, binario: GRANDE.peso + MINIATURA.peso }],
  ['PUT', /^\/api\/galeria\/fotos\/(.+)$/, cambiarFoto],
  ['DELETE', /^\/api\/galeria\/fotos\/(.+)$/, borrarFoto],
  ['PUT', /^\/api\/galeria\/orden$/, cambiarOrden],
  ['GET', /^\/api\/ajustes$/, verAjustes],
  ['GET', /^\/api\/traducciones$/, verIdioma],
  ['PUT', /^\/api\/traducciones$/, guardarTraducciones],
  ['PUT', /^\/api\/ajustes\/(contacto|bar|horario|idiomas|legal|avisos|reservas|telegram|mesas)$/, cambiarAjustes],
  ['GET', /^\/api\/mesas\/hoja$/, verHojaMesas],
  ['POST', /^\/api\/telegram\/prueba$/, probarTelegram, { sinCuerpo: true }],
  ['GET', /^\/api\/textos$/, verTextos],
  ['PUT', /^\/api\/textos\/presentacion$/, guardarPresentacion],
  ['PUT', /^\/api\/textos\/bloques\/(\d+)$/, guardarBloque],
  ['GET', /^\/api\/paginas$/, verPaginas],
  ['PUT', /^\/api\/paginas\/(grupos|agenda|bonos)$/, guardarPagina],
  ['GET', /^\/api\/emails$/, verEmails],
  ['PUT', /^\/api\/emails\/([^/]+)$/, guardarEmail],
  ['DELETE', /^\/api\/emails\/([^/]+)\/texto$/, ({ id }) => guardarEmails((cambios) => restaurarEmail(cambios, id))],
  ['POST', /^\/api\/emails\/([^/]+)\/vista$/, previsualizar],
  ['POST', /^\/api\/emails\/([^/]+)\/prueba$/, enviarPrueba],
  ['PUT', /^\/api\/firma$/, guardarFirma],
  ['DELETE', /^\/api\/firma$/, () => guardarEmails(restaurarFirma)],
  ['GET', /^\/api\/correo\/([^/]+)$/, verCorreo],
  ['GET', /^\/api\/correo\/([^/]+)\/html$/, verCorreoHtml],
  ['GET', /^\/api\/cancelacion\/([^/]+)$/, consultarCancelacion, { publica: true, antes: limitarEnlaces }],
  ['POST', /^\/api\/cancelacion\/([^/]+)$/, cancelarDesdeEnlace, { publica: true, antes: limitarEnlaces }],
  ['GET', /^\/api\/baja\/([^/]+)$/, consultarBaja, { publica: true, antes: limitarEnlaces }],
  ['POST', /^\/api\/baja\/([^/]+)$/, darDeBaja, { publica: true, antes: limitarEnlaces }],
  ['GET', /^\/api\/reservas$/, verReservas],
  ['GET', /^\/api\/reservas\/estado$/, verEstado, { publica: true }],
  ['POST', /^\/api\/reservas$/, pedirReserva, { publica: true, antes: limitarPeticiones }],
  ['POST', /^\/api\/reservas\/apuntar$/, apuntar],
  ['PUT', /^\/api\/reservas\/([^/]+)$/, cambiarReserva],
  ['PUT', /^\/api\/reservas\/([^/]+)\/datos$/, corregirReserva],
  ['PUT', /^\/api\/reservas\/([^/]+)\/asistencia$/, cambiarAsistencia],
  ['POST', /^\/api\/reservas\/([^/]+)\/cancelar$/, cancelarDesdePanel],
  // El mismo límite por dirección IP que las reservas: cuentan juntas, también los mensajes.
  ['POST', /^\/api\/solicitudes$/, pedirPresupuesto, { publica: true, antes: limitarPeticiones }],
  ['GET', /^\/api\/solicitudes$/, listarSolicitudes],
  ['PUT', /^\/api\/solicitudes\/([0-9a-f-]{36})$/, cambiarEstadoSolicitud],
  ['DELETE', /^\/api\/solicitudes\/([0-9a-f-]{36})$/, borrarSolicitud],
  ['POST', /^\/api\/mensajes$/, escribirMensaje, { publica: true, antes: limitarPeticiones }],
  ['GET', /^\/api\/mensajes$/, listarMensajes],
  ['PUT', /^\/api\/mensajes\/([0-9a-f-]{36})$/, cambiarMensaje],
  ['DELETE', /^\/api\/mensajes\/([0-9a-f-]{36})$/, borrarMensaje],
  ['GET', /^\/api\/hoy$/, verHoy],
  ['GET', /^\/api\/mes$/, verMes],
  ['GET', /^\/api\/cierres$/, listarCierres],
  ['POST', /^\/api\/cierres$/, cerrarDias],
  ['DELETE', /^\/api\/cierres\/([0-9a-f-]{36})$/, quitarCierre],
  ['GET', /^\/api\/clientes$/, verClientes],
  ['GET', /^\/api\/clientes\.csv$/, descargarClientes],
  ['GET', /^\/api\/clientes\/([0-9a-f]{24})$/, verCliente],
  ['PUT', /^\/api\/clientes\/([0-9a-f]{24})\/nota$/, guardarNota],
  ['DELETE', /^\/api\/clientes\/([0-9a-f]{24})$/, borrarCliente],
  ['GET', /^\/api\/estadisticas$/, verEstadisticas],
  ['GET', /^\/api\/estadisticas\.csv$/, descargarReservas],
  ['PUT', /^\/api\/aforo$/, cambiarAforo],
];

function decodificar(valor) {
  try {
    return decodeURIComponent(valor);
  } catch {
    throw new ErrorDatos('La dirección no es válida.');
  }
}

async function leerCuerpo(req, res, maximo) {
  const demasiado = () => {
    res.setHeader('Connection', 'close');
    return new ErrorDatos(`Los datos enviados ocupan demasiado (máximo ${Math.floor(maximo / 1024)} KB).`, { estado: 413 });
  };
  if (Number(req.headers['content-length']) > maximo) throw demasiado();
  const trozos = [];
  let total = 0;
  // Sin destroyOnReturn, dejar de leer cerraría la conexión antes de poder responder.
  for await (const trozo of req.iterator({ destroyOnReturn: false })) {
    total += trozo.length;
    if (total > maximo) throw demasiado();
    trozos.push(trozo);
  }
  return Buffer.concat(trozos);
}

async function leerDatos(req, res) {
  // Exigir JSON impide además que un formulario de otra web escriba aquí.
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw new ErrorDatos('Los datos tienen que enviarse como JSON.', { estado: 415 });
  }
  const cuerpo = (await leerCuerpo(req, res, CUERPO_MAXIMO)).toString('utf8');
  try {
    return JSON.parse(cuerpo);
  } catch {
    throw new ErrorDatos('Los datos enviados no son un JSON válido.');
  }
}

async function leerBinario(req, res, maximo) {
  // Como con el JSON, este tipo impide que lo envíe un formulario de otra web.
  if (!/^application\/octet-stream\b/i.test(req.headers['content-type'] ?? '')) {
    throw new ErrorDatos('La foto tiene que enviarse como application/octet-stream.', { estado: 415 });
  }
  return leerCuerpo(req, res, maximo);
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
    const [metodo, patron, accion, { publica, antes, sinCuerpo, binario } = {}] = elegida;
    const origen = req.headers['sec-fetch-site'];
    if (metodo !== 'GET' && origen && !['same-origin', 'none'].includes(origen)) {
      throw new ErrorDatos('Petición rechazada: viene de otra web.', { estado: 403 });
    }
    if (!publica && !haySesion(req)) throw new ErrorDatos('Entra en el panel para continuar.', { estado: 401 });
    antes?.({ req, res, consulta });
    const id = patron.exec(ruta)[1];
    const conDatos = ['POST', 'PUT'].includes(metodo) && !sinCuerpo;
    const leer = () => (binario ? leerBinario(req, res, binario) : leerDatos(req, res));
    const datos = conDatos ? await leer() : undefined;
    const esperando = metodo === 'GET' ? null : verEsperasAhora();
    const tarea = accion({ req, res, consulta, datos, id: id && decodificar(id) });
    avisarDeSitio(esperando); // Las acciones que guardan reservas acaban antes de llegar aquí: no esperan a nada.
    const resultado = await tarea;
    if (!res.writableEnded) responderJson(res, resultado); // Alguna acción responde ella misma, sin JSON.
  } catch (error) {
    if (!(error instanceof ErrorDatos)) console.error('Error interno:', error);
    const previsto = error instanceof ErrorDatos;
    res.statusCode = previsto ? error.estado : 500;
    responderJson(res, {
      error: previsto ? mensajeEn(idiomaDeLaWeb(consulta), error) : 'Algo ha fallado en el servidor. Mira la ventana donde está arrancado.',
      ...(previsto && error.campo && { campo: error.campo }),
      ...(previsto && error.datos),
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
  "img-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// Páginas que se abren con un código secreto en la dirección: no cargan nada de fuera ni dicen a nadie de dónde vienen.
const CON_CODIGO = ['cancelar.html', 'baja.html'];
const POLITICA_CON_CODIGO = [
  "default-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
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
    // Con un idioma apagado, los enlaces de los emails que ya se enviaron en él siguen valiendo en castellano.
    const enlace = /^\/([a-z]{2})\/((?:cancelar|baja)\.html)$/.exec(ruta);
    if (enlace && TRADUCCIONES.includes(enlace[1])) {
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.writeHead(302, { Location: `/${enlace[2]}${busqueda}` }).end();
      return;
    }
    res.statusCode = 404;
    const suya = TRADUCCIONES.map((codigo) => `/${carpetaDe(codigo)}`).find((carpeta) => ruta.startsWith(carpeta));
    destino = { real: (suya && localizar(`${suya}404.html`)?.real) ?? join(WEB, '404.html'), partes: [] };
  }
  const contenido = readFileSync(destino.real);
  res.setHeader('Content-Type', TIPOS[extname(destino.real).toLowerCase()] ?? 'application/octet-stream');
  res.setHeader('Content-Length', contenido.length);
  res.setHeader('Cache-Control', 'no-cache'); // Siempre la última versión: se está enseñando y cambiando.
  const [primera, segunda] = destino.partes.map((p) => p.toLowerCase());
  if (primera === 'panel') res.setHeader('Content-Security-Policy', POLITICA_PANEL);
  if (CON_CODIGO.includes(TRADUCCIONES.includes(primera) ? segunda : primera)) {
    res.setHeader('Content-Security-Policy', POLITICA_CON_CODIGO);
    res.setHeader('Referrer-Policy', 'no-referrer');
  }
  res.end(req.method === 'HEAD' ? undefined : contenido);
}

// ---------- Arranque ----------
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
    if (ruta === '/calendario.ics') servirCalendario(req, res, new URLSearchParams(busqueda).get('r') ?? '');
    else servirFichero(req, res, ruta, busqueda);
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
  console.log('Emails: no se envían, se guardan en datos/correo/ y se ven en el panel.');
  console.log('Para parar: Ctrl+C');
  tareaHoraria();
  setInterval(tareaHoraria, CADA_HORA);
});
