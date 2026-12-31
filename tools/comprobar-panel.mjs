// Comprueba el panel con un servidor de verdad: quién puede usar cada dirección de la API, las sesiones, las contraseñas, el registro,
// deshacer una publicación y los fichajes. No toca tus datos: copia web/ y tools/ a una carpeta temporal, arranca allí y la borra al acabar.
//
//   node tools/comprobar-panel.mjs
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { puede, ROLES } from './lib/permisos.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');
const RAIZ = mkdtempSync(join(tmpdir(), 'palante-'));
const CLAVES = { dueno: 'clave-del-dueno-1', encargado: 'clave-encargado-2', sala: 'clave-de-sala-3', nueva: 'otra-clave-nueva-4' };
for (const carpeta of ['tools', 'web']) cpSync(join(REPO, carpeta), join(RAIZ, carpeta), { recursive: true });
// El reloj del servidor se puede adelantar, para ver caducar una sesión o cambiar de día sin esperar.
const RELOJ = join(RAIZ, 'adelanto.txt');
const MODULO = join(RAIZ, 'reloj.mjs');
writeFileSync(RELOJ, '0');
writeFileSync(MODULO, `import { readFileSync } from 'node:fs';
const Real = Date;
const ahora = () => Real.now() + Number(readFileSync(${JSON.stringify(RELOJ)}, 'utf8') || 0);
globalThis.Date = class extends Real { constructor(...a) { super(...(a.length ? a : [ahora()])); } static now() { return ahora(); } };
`);
const HORA = 3_600_000;
const adelantar = (ms) => writeFileSync(RELOJ, String(ms));
const instante = () => new Date(Date.now() + Number(readFileSync(RELOJ, 'utf8')));

const puerto = await new Promise((listo) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => listo(port)); });
});
let ventana = '';
let servidor;
async function arrancar(teclado = '') {
  const inicio = ventana.length;
  servidor = spawn(process.execPath, ['--import', pathToFileURL(MODULO).href, join(RAIZ, 'tools', 'servidor-local.mjs'), '--puerto', String(puerto)], { cwd: RAIZ });
  for (const salida of [servidor.stdout, servidor.stderr]) salida.on('data', (d) => { ventana += d; });
  servidor.stdin.end(teclado);
  for (let i = 0; !ventana.slice(inicio).includes('Para parar'); i += 1) {
    if (i > 200 || servidor.exitCode !== null) throw new Error(`El servidor no arranca:\n${ventana}`);
    await new Promise((r) => { setTimeout(r, 50); });
  }
  return ventana.slice(inicio);
}
const parar = () => new Promise((listo) => { servidor.once('exit', listo); servidor.kill(); });

let total = 0;
async function caso(nombre, comprobar) {
  await comprobar();
  total += 1;
  console.log(`bien: ${nombre}`);
}

// ---------- Un navegador de mentira ----------
const respuestas = []; // Todo lo que ha contestado la API, para buscar contraseñas al final.
async function pedir(metodo, ruta, { cookie, datos, cabeceras = {}, cuerpo } = {}) {
  const r = await fetch(`http://127.0.0.1:${puerto}${ruta}`, {
    method: metodo, redirect: 'manual',
    headers: { ...(cookie && { cookie }), ...(datos !== undefined && { 'content-type': 'application/json' }), ...cabeceras },
    body: datos !== undefined ? JSON.stringify(datos) : cuerpo,
  });
  const texto = await r.text();
  respuestas.push(texto, JSON.stringify([...r.headers]));
  let json = null;
  try { json = JSON.parse(texto); } catch { /* CSV o HTML. */ }
  return { estado: r.status, json, texto, puesta: r.headers.get('set-cookie'), espera: r.headers.get('retry-after') };
}
const entrar = async (usuario, clave, cabeceras) => {
  const r = await pedir('POST', '/api/sesion', { datos: { usuario, clave }, cabeceras });
  return { ...r, cookie: r.puesta?.split(';')[0] };
};
const datosDe = (nombre) => readFileSync(join(RAIZ, 'datos', nombre), 'utf8');
const registro = () => datosDe('registro.jsonl').trim().split('\n').map((l) => JSON.parse(l));
const ultima = () => registro().at(-1);
const web = () => {
  const todo = {};
  const mirar = (carpeta) => {
    for (const f of readdirSync(carpeta)) {
      const ruta = join(carpeta, f);
      if (statSync(ruta).isDirectory()) mirar(ruta);
      else if (!ruta.includes(`${sep}panel${sep}`)) todo[relative(RAIZ, ruta)] = readFileSync(ruta).toString('base64');
    }
  };
  mirar(join(RAIZ, 'web'));
  return todo;
};

try {
  // ---------- Primer arranque ----------
  await caso('arranque: la primera vez crea al dueño, sin enseñar la contraseña, y la segunda no pregunta nada', async () => {
    const primera = await arrancar(`Persona Uno\ncon espacios\nduena\ncorta\n${CLAVES.dueno}\nno-coincide-9\n${CLAVES.dueno}\n${CLAVES.dueno}\n`);
    assert.match(primera, /Es la primera vez/);
    assert.match(primera, /No coinciden/);
    assert.ok(!primera.includes(CLAVES.dueno));
    await parar();
    assert.doesNotMatch(await arrancar(), /primera vez|Contraseña/);
  });

  const dueno = await entrar('duena', CLAVES.dueno);
  await caso('entrar: la cookie es HttpOnly y SameSite=Strict, y Secure si se llega por https', async () => {
    assert.equal(dueno.estado, 200);
    assert.match(dueno.puesta, /HttpOnly; SameSite=Strict; Path=\/; Max-Age=28800$/);
    assert.equal(dueno.json.trabajador.rol, 'dueno');
    const porTunel = await entrar('DUENA ', CLAVES.dueno, { 'x-forwarded-proto': 'https' });
    assert.match(porTunel.puesta, /; Secure$/);
  });
  const crear = (datos) => pedir('POST', '/api/trabajadores', { cookie: dueno.cookie, datos });
  const ids = {};
  await caso('trabajadores: alta de cada rol; ni usuario repetido, ni contraseña corta, ni rol inventado', async () => {
    for (const rol of ['encargado', 'sala']) {
      const r = await crear({ nombre: `Persona ${rol}`, usuario: rol, rol, clave: CLAVES[rol] });
      assert.equal(r.estado, 201);
      ids[rol] = r.json.id;
    }
    assert.deepEqual([(await crear({ nombre: 'X', usuario: 'SALA', rol: 'sala', clave: 'x'.repeat(8) })).json.campo, (await crear({ nombre: 'X', usuario: 'otro', rol: 'sala', clave: 'x'.repeat(7) })).json.campo,
      (await crear({ nombre: 'X', usuario: 'otro', rol: 'admin', clave: 'x'.repeat(8) })).json.campo], ['usuario', 'clave', 'rol']);
    const lista = (await pedir('GET', '/api/trabajadores', { cookie: dueno.cookie })).json.trabajadores;
    ids.dueno = lista.find((t) => t.rol === 'dueno').id;
    assert.ok(lista.length === 3 && lista.every((t) => !('clave' in t)));
  });
  const sesion = { dueno: dueno.cookie, encargado: (await entrar('encargado', CLAVES.encargado)).cookie, sala: (await entrar('sala', CLAVES.sala)).cookie };

  // ---------- Permisos, dirección por dirección ----------
  // La lista sale del propio servidor: una dirección nueva entra sola en esta comprobación.
  const fuente = readFileSync(join(RAIZ, 'tools', 'servidor-local.mjs'), 'utf8');
  const lineas = fuente.slice(fuente.indexOf('const RUTAS = ['), fuente.indexOf('\n];', fuente.indexOf('const RUTAS = ['))).split('\n').filter((l) => l.startsWith("  ['"));
  const RUTAS = lineas.map((linea) => {
    const [, metodo, patron, resto] = /^ {2}\['(\w+)', \/\^(.+?)\$\/, (.+)$/.exec(linea);
    const ruta = patron.replaceAll('\\/', '/').replaceAll('\\.', '.').replace('(\\d+)', '9').replace('([0-9a-f-]{36})', '00000000-0000-4000-8000-000000000000')
      .replace('([0-9a-f]{24})', '0'.repeat(24)).replace(/\(\.\+\)|\(\[\^\/\]\+\)/, 'nada').replace(/\((\w+)\|[^)]*\)/, '$1');
    return { metodo, ruta, publica: /publica: true/.test(resto), permiso: /permiso: '(\w+)'/.exec(resto)?.[1] };
  });
  await caso(`permisos: las ${RUTAS.length} direcciones dicen quién puede usarlas`, () => {
    assert.ok(RUTAS.length > 90);
    assert.deepEqual(RUTAS.filter((r) => !r.publica && !r.permiso), []);
    assert.deepEqual(RUTAS.filter((r) => r.publica).map((r) => `${r.metodo} ${r.ruta}`), [
      'GET /api/sesion', 'POST /api/sesion', 'DELETE /api/sesion', 'GET /api/cancelacion/nada', 'POST /api/cancelacion/nada', 'GET /api/baja/nada',
      'POST /api/baja/nada', 'GET /api/reservas/estado', 'POST /api/reservas', 'POST /api/solicitudes', 'POST /api/mensajes',
    ]);
  });
  const privadas = RUTAS.filter((r) => !r.publica);
  // Las escrituras van con un campo que no existe y a cosas que no existen: a quien puede, le contestan 400 o 404, y no cambia nada.
  const probar = ({ metodo, ruta }, cookie) => pedir(metodo, ruta, { cookie, ...(['POST', 'PUT'].includes(metodo) && { datos: { nada: 1 } }) });
  const SIN_CUERPO = ['/api/carta/publicar', '/api/carta/descartar', '/api/telegram/prueba']; // Actúan sin datos: se prueban aparte.
  await caso(`permisos: sin sesión, ${privadas.length} direcciones contestan 401`, async () => {
    for (const r of privadas) assert.equal((await probar(r)).estado, 401, `${r.metodo} ${r.ruta}`);
    assert.equal((await pedir('GET', '/api/hoy', { cookie: 'palante_sesion=inventada' })).estado, 401);
  });
  for (const rol of Object.keys(ROLES)) {
    const cuenta = { si: 0, no: 0 };
    await caso(`permisos: ${ROLES[rol]}, cada dirección como toca`, async () => {
      for (const r of privadas) {
        if (puede(rol, r.permiso) && SIN_CUERPO.includes(r.ruta)) continue;
        const { estado } = await probar(r, sesion[rol]);
        const donde = `${rol}: ${r.metodo} ${r.ruta} contesta ${estado}`;
        if (puede(rol, r.permiso)) assert.ok([200, 400, 404, 409, 415].includes(estado), donde);
        else assert.equal(estado, 403, donde);
        cuenta[puede(rol, r.permiso) ? 'si' : 'no'] += 1;
      }
    });
    console.log(`      ${cuenta.si} permitidas y ${cuenta.no} con 403`);
  }
  await caso('permisos: a Sala, Hoy no le cuenta lo que está por publicar; y sus pestañas son cuatro', async () => {
    assert.deepEqual((await pedir('GET', '/api/sesion', { cookie: sesion.sala })).json.pestanas, ['hoy', 'reservas', 'clientes', 'fichajes']);
    await pedir('POST', '/api/platos', { cookie: sesion.encargado, datos: { nombre: 'Plato de prueba', precio: 5, categoria: JSON.parse(datosPublicados('carta')).categorias[0].id } });
    assert.equal((await pedir('GET', '/api/hoy', { cookie: sesion.encargado })).json.pendiente.cambios, 1);
    assert.equal((await pedir('GET', '/api/hoy', { cookie: sesion.sala })).json.pendiente.cambios, 0);
    assert.equal((await pedir('POST', '/api/carta/publicar', { cookie: sesion.sala })).estado, 403);
    assert.equal((await pedir('POST', '/api/carta/descartar', { cookie: sesion.encargado })).estado, 200);
  });
  await caso('origen: una escritura que viene de otra web se rechaza, con Sec-Fetch-Site o con Origin', async () => {
    const con = (cabeceras) => pedir('POST', '/api/carta/descartar', { cookie: dueno.cookie, cabeceras });
    assert.equal((await con({ 'sec-fetch-site': 'cross-site' })).estado, 403);
    assert.equal((await con({ 'sec-fetch-site': 'same-site' })).estado, 403);
    assert.equal((await con({ origin: 'https://otra.example' })).estado, 403);
    assert.equal((await con({ origin: 'null' })).estado, 403);
    assert.equal((await con({ origin: `http://127.0.0.1:${puerto}` })).estado, 200);
  });

  // ---------- Contraseñas y sesiones ----------
  await caso('entrar: el mismo error si falla la contraseña, si no existe o si está desactivado; lo escrito no se apunta', async () => {
    const malas = [await entrar('sala', 'no-es-esta-0'), await entrar('no-existe', 'secreto-en-usuario')];
    await pedir('POST', `/api/trabajadores/${ids.sala}/desactivar`, { cookie: dueno.cookie });
    malas.push(await entrar('sala', CLAVES.sala));
    for (const m of malas) assert.deepEqual([m.estado, m.json, m.puesta], [401, { error: 'Usuario o contraseña incorrectos.' }, null]);
    assert.ok(!datosDe('registro.jsonl').includes('no-existe'));
  });
  await caso('desactivar: su sesión abierta deja de valer al momento, y al reactivar no vuelve', async () => {
    assert.equal((await pedir('GET', '/api/hoy', { cookie: sesion.sala })).estado, 401);
    await pedir('POST', `/api/trabajadores/${ids.sala}/reactivar`, { cookie: dueno.cookie });
    assert.equal((await pedir('GET', '/api/hoy', { cookie: sesion.sala })).estado, 401);
    sesion.sala = (await entrar('sala', CLAVES.sala)).cookie;
    assert.equal((await pedir('GET', '/api/hoy', { cookie: sesion.sala })).estado, 200);
  });
  await caso('contraseña nueva puesta por el dueño: cierra las sesiones y la de antes no vale', async () => {
    assert.equal((await pedir('PUT', `/api/trabajadores/${ids.sala}/clave`, { cookie: dueno.cookie, datos: { clave: CLAVES.nueva } })).estado, 200);
    assert.equal((await pedir('GET', '/api/hoy', { cookie: sesion.sala })).estado, 401);
    assert.equal((await entrar('sala', CLAVES.sala)).estado, 401);
    sesion.sala = (await entrar('sala', CLAVES.nueva)).cookie;
  });
  await caso('mi contraseña: pide la actual; las otras sesiones se cierran y la que la cambia sigue', async () => {
    const otra = (await entrar('sala', CLAVES.nueva)).cookie;
    const cambiar = (actual, nueva) => pedir('PUT', '/api/mi-clave', { cookie: sesion.sala, datos: { actual, nueva } });
    assert.equal((await cambiar('no-es-esta-0', CLAVES.sala)).json.campo, 'actual');
    assert.equal((await cambiar(CLAVES.nueva, 'corta')).json.campo, 'nueva');
    const r = await cambiar(CLAVES.nueva, CLAVES.sala);
    assert.equal(r.estado, 200);
    assert.equal((await pedir('GET', '/api/hoy', { cookie: otra })).estado, 401);
    sesion.sala = r.puesta.split(';')[0];
    assert.equal((await pedir('GET', '/api/hoy', { cookie: sesion.sala })).estado, 200);
  });
  await caso('cambio de rol: vale en la petición siguiente, sin volver a entrar', async () => {
    const poner = (rol) => pedir('PUT', `/api/trabajadores/${ids.encargado}`, { cookie: dueno.cookie, datos: { nombre: 'Persona encargado', rol } });
    await poner('sala');
    assert.equal((await pedir('GET', '/api/carta', { cookie: sesion.encargado })).estado, 403);
    await poner('encargado');
    assert.equal((await pedir('GET', '/api/carta', { cookie: sesion.encargado })).estado, 200);
  });
  await caso('último dueño: no se puede desactivar ni bajar de rol', async () => {
    assert.equal((await pedir('POST', `/api/trabajadores/${ids.dueno}/desactivar`, { cookie: dueno.cookie })).estado, 409);
    assert.equal((await pedir('PUT', `/api/trabajadores/${ids.dueno}`, { cookie: dueno.cookie, datos: { nombre: 'Persona Uno', rol: 'sala' } })).estado, 409);
    assert.equal((await pedir('GET', '/api/trabajadores', { cookie: dueno.cookie })).estado, 200);
  });
  await caso('intentos: al quinto fallo seguido hay que esperar, también con la contraseña buena y aunque el usuario no exista', async () => {
    for (const usuario of ['encargado', 'nadie']) {
      for (let i = 0; i < 5; i += 1) assert.equal((await entrar(usuario, 'no-es-esta-0')).estado, 401);
      const r = await entrar(usuario, CLAVES.encargado);
      assert.equal(r.estado, 429);
      assert.ok(Number(r.espera) > 0 && Number(r.espera) <= 60);
    }
    adelantar(61_000);
    assert.equal((await entrar('encargado', CLAVES.encargado)).estado, 200);
  });
  await caso('intentos: muchas pruebas a la vez no se cuelan, y con muchos usuarios se frena la dirección', async () => {
    adelantar(20 * 60_000);
    const juntas = await Promise.all(Array.from({ length: 12 }, () => entrar('sala', 'no-es-esta-0')));
    assert.deepEqual([401, 429].map((e) => juntas.filter((r) => r.estado === e).length), [5, 7]);
    for (let i = 0; i < 15; i += 1) await entrar(`usuario${i}`, 'no-es-esta-0');
    assert.equal((await entrar('duena', CLAVES.dueno)).estado, 429);
    assert.equal((await pedir('GET', '/api/hoy', { cookie: dueno.cookie })).estado, 200); // Quien ya estaba dentro sigue.
  });
  await caso('sesión: caduca a las ocho horas', async () => {
    adelantar(7.9 * HORA);
    assert.equal((await pedir('GET', '/api/hoy', { cookie: dueno.cookie })).estado, 200);
    adelantar(8.1 * HORA);
    assert.equal((await pedir('GET', '/api/hoy', { cookie: dueno.cookie })).estado, 401);
    adelantar(0);
    for (const [rol, usuario] of [['dueno', 'duena'], ['encargado', 'encargado'], ['sala', 'sala']]) {
      adelantar(9 * HORA);
      sesion[rol] = (await entrar(usuario, CLAVES[rol])).cookie;
      assert.ok(sesion[rol]);
    }
  });
  await caso('salir: esa sesión deja de valer', async () => {
    const { cookie } = await entrar('duena', CLAVES.dueno);
    await pedir('DELETE', '/api/sesion', { cookie });
    assert.equal((await pedir('GET', '/api/hoy', { cookie })).estado, 401);
    assert.equal(ultima().accion, 'salida');
  });

  // ---------- Reservas: de la web al panel ----------
  const en = (dias) => new Date(instante().getTime() + dias * 24 * HORA).toISOString().slice(0, 10);
  const CLIENTE = { nombre: 'Clienta Inventada', telefono: '600 987 654', email: 'clienta@ejemplo.com' };
  let reserva;
  await caso('reserva: se pide en la web, se acepta en el panel y se cancela con el enlace; el registro lo dice sin sus datos', async () => {
    const pedida = { fecha: en(5), servicio: 'cena', comensales: 4, hora: '21:00', ...CLIENTE, comentario: 'Alergia inventada', consentimiento: true, web: '', tardanza: 5000 };
    assert.deepEqual((await pedir('POST', '/api/reservas', { datos: { ...pedida, tardanza: 100 } })).json, { recibida: true, en_espera: false });
    assert.ok(!existsSync(join(RAIZ, 'datos', 'reservas.json'))); // En menos de tres segundos, es un robot.
    assert.equal((await pedir('POST', '/api/reservas', { datos: pedida })).estado, 201);
    reserva = JSON.parse(datosDe('reservas.json'))[0];
    assert.equal((await pedir('PUT', `/api/reservas/${reserva.id}`, { cookie: sesion.sala, datos: { estado: 'aceptada', peso: 1 } })).estado, 200);
    assert.equal((await pedir('POST', `/api/cancelacion/${reserva.codigo}`, { datos: {} })).json.situacion, 'cancelada');
    assert.deepEqual(registro().slice(-3).map((e) => [e.quien, e.accion]), [['web', 'reserva_web'], [ids.sala, 'reserva_aceptada'], ['web', 'reserva_cancelada_web']]);
  });
  const leerRegistro = async (cookie = sesion.dueno) => (await pedir('GET', '/api/registro', { cookie })).json.entradas;
  await caso('registro: enseña el nombre del cliente mientras existe; al borrarlo, "cliente borrado"', async () => {
    assert.match((await leerRegistro())[0].texto, /Clienta Inventada/);
    const cliente = (await pedir('GET', '/api/clientes', { cookie: sesion.sala })).json.clientes[0];
    await pedir('PUT', `/api/clientes/${cliente.id}/nota`, { cookie: sesion.sala, datos: { nota: 'Nota inventada', habitual: true } });
    // Sala ve a los clientes y les pone notas, pero ni los borra ni se lleva la lista.
    assert.equal((await pedir('DELETE', `/api/clientes/${cliente.id}`, { cookie: sesion.sala })).estado, 403);
    assert.equal((await pedir('GET', '/api/clientes.csv', { cookie: sesion.sala })).estado, 403);
    assert.deepEqual((await pedir('GET', '/api/sesion', { cookie: sesion.sala })).json.botones, { borrar_cliente: false, descargar_clientes: false });
    assert.equal((await pedir('DELETE', `/api/clientes/${cliente.id}`, { cookie: sesion.encargado })).estado, 200);
    const textos = (await leerRegistro()).slice(0, 5).map((e) => e.texto);
    assert.match(textos[0], /borró un cliente y sus datos \(1 reserva\)/);
    assert.match(textos[1], /cambió la nota y marcó como habitual a cliente borrado/);
    assert.match(textos[2], /cliente borrado/);
    const todos = readdirSync(join(RAIZ, 'datos'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath ?? f.path, f.name), 'utf8')).join();
    for (const dato of [...Object.values(CLIENTE), 'Clienta', '600987654', 'Alergia inventada', 'Nota inventada', cliente.id]) assert.ok(!todos.includes(dato), dato);
  });

  // ---------- Carta, publicar y deshacer ----------
  const inicial = web();
  const carta = () => JSON.parse(datosPublicados('carta'));
  const plato = carta().categorias[0].platos[0];
  const precio = (valor, cookie = sesion.encargado) => pedir('PUT', `/api/platos/${plato.id}`, { cookie, datos: { precio: valor } });
  const publicar = () => pedir('POST', '/api/carta/publicar', { cookie: sesion.encargado });
  const deshacer = async (cookie = sesion.encargado) => pedir('POST', '/api/publicacion/deshacer', { cookie, datos: { version: (await verCarta()).deshacer?.version ?? 'ninguna' } });
  const verCarta = async () => (await pedir('GET', '/api/carta', { cookie: sesion.encargado })).json;
  await caso('registro: un cambio de precio se lee "de X € a Y €"; guardar lo mismo no apunta nada', async () => {
    await precio(99.5);
    const [entrada] = await leerRegistro(sesion.encargado);
    const euros = (n) => `${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')} €`;
    assert.equal(`${entrada.nombre} ${entrada.texto}`, `Persona encargado cambió el precio de ${plato.nombre.es ?? plato.nombre} de ${euros(plato.precio)} a 99,50 €`);
    const cuantas = registro().length;
    await precio(99.5);
    assert.equal(registro().length, cuantas);
  });
  await caso('deshacer: la web, sus datos y todas sus páginas vuelven a quedar idénticos', async () => {
    assert.equal((await publicar()).json.publicados, 1);
    const publicada = web();
    assert.ok(Object.keys(inicial).some((f) => inicial[f] !== publicada[f]));
    const r = await deshacer();
    assert.deepEqual([r.estado, r.json.deshechos, r.json.cambios], [200, 1, 0]);
    assert.deepEqual(web(), inicial);
    assert.equal(ultima().accion, 'deshecha');
    assert.equal((await deshacer()).estado, 409); // No hay nada más atrás.
  });
  await caso('deshacer: un borrador hecho sobre lo deshecho queda como antiguo y no se puede publicar; el de otra parte sigue', async () => {
    await precio(50);
    await publicar();
    await precio(60);
    const { presentacion } = (await pedir('GET', '/api/textos', { cookie: sesion.encargado })).json;
    await pedir('PUT', '/api/textos/presentacion', { cookie: sesion.encargado, datos: { texto: `${presentacion} Más.` } });
    await pedir('POST', '/api/publicacion', { cookie: sesion.encargado, datos: { fecha: en(2), hora: '09:00' } });
    const r = await deshacer();
    assert.equal(r.json.programacion_quitada, true);
    assert.deepEqual([r.json.desfasados.map((d) => d.parte), r.json.cambios, r.json.programacion.programada], [['carta'], 1, null]);
    assert.equal((await publicar()).estado, 409);
    assert.deepEqual(web(), inicial);
    assert.equal((await precio(70)).estado, 409);
    await pedir('POST', '/api/borradores/carta/descartar', { cookie: sesion.encargado });
    assert.equal((await publicar()).json.publicados, 1);
    assert.equal(carta().categorias[0].platos[0].precio, plato.precio);
    await deshacer();
    assert.deepEqual(web(), inicial);
  });
  await caso('deshacer: varias seguidas, de una en una, y como mucho diez', async () => {
    for (let i = 1; i <= 12; i += 1) {
      await precio(100 + i);
      await publicar();
    }
    assert.equal((await precio(1)).estado, 200);
    await pedir('POST', '/api/carta/descartar', { cookie: sesion.encargado });
    for (let i = 11; i >= 2; i -= 1) {
      assert.equal((await deshacer()).estado, 200);
      assert.equal(carta().categorias[0].platos[0].precio, 100 + i);
    }
    assert.equal((await deshacer()).estado, 409);
  });
  await caso('deshacer: si lo publicado ha cambiado por otro lado, no se deja; y no vale con una versión que ya no es la última', async () => {
    await precio(20);
    await publicar();
    const ruta = join(RAIZ, 'web', 'data', 'carta.json');
    const buena = readFileSync(ruta, 'utf8');
    const { version } = (await verCarta()).deshacer;
    writeFileSync(ruta, buena.replace('20.0', '21.0'));
    assert.equal((await verCarta()).deshacer, null);
    assert.equal((await pedir('POST', '/api/publicacion/deshacer', { cookie: sesion.encargado, datos: { version } })).estado, 409);
    writeFileSync(ruta, buena.replaceAll('\n', '\r\n')); // Los saltos de línea de Windows no cuentan como cambio.
    assert.equal((await verCarta()).deshacer.version, version);
    writeFileSync(ruta, buena);
    await precio(22);
    await publicar();
    assert.equal((await pedir('POST', '/api/publicacion/deshacer', { cookie: sesion.encargado, datos: { version } })).estado, 409);
    await deshacer();
    await deshacer();
  });
  await caso('deshacer: una foto subida que se quitó vuelve, y una que se añadió sale de la web', async () => {
    const [grande, mini] = [webpDe(800, 600), webpDe(400, 300)];
    const subir = async () => (await pedir('POST', `/api/galeria/fotos?miniatura=${mini.length}`, {
      cookie: sesion.encargado, cabeceras: { 'content-type': 'application/octet-stream' }, cuerpo: Buffer.concat([mini, grande]),
    })).json.id;
    const fichero = (id) => join(RAIZ, 'web', 'img', 'galeria', `${id}.webp`);
    const antes = web();
    const foto = await subir();
    await publicar();
    assert.ok(existsSync(fichero(foto)));
    const conFoto = web();
    await pedir('DELETE', `/api/galeria/fotos/${foto}`, { cookie: sesion.encargado });
    await publicar();
    assert.ok(!existsSync(fichero(foto)));
    assert.equal((await deshacer()).estado, 200);
    assert.deepEqual(web(), conFoto);
    // Un borrador de la carta que la usa vuelve a la foto publicada: si no, se publicaría una sección sin foto.
    await pedir('PUT', `/api/carta/categorias/${carta().categorias[0].id}/foto`, { cookie: sesion.encargado, datos: { foto } });
    const r = await deshacer();
    assert.deepEqual([r.estado, r.json.cambios, r.json.desfasados], [200, 0, []]);
    assert.deepEqual(web(), antes);
  });

  // ---------- Fichajes ----------
  const fichar = (marca, cookie = sesion.sala) => pedir('POST', '/api/fichajes', { cookie, datos: { marca } });
  const mios = async (cookie = sesion.sala) => (await pedir('GET', '/api/fichajes', { cookie })).json;
  await caso('fichar: la hora es la del servidor; ni dos entradas seguidas, ni una salida sin entrada, ni una hora del navegador', async () => {
    assert.equal((await fichar('salida')).estado, 409);
    assert.equal((await pedir('POST', '/api/fichajes', { cookie: sesion.sala, datos: { marca: 'entrada', cuando: '2020-01-01T00:00:00Z' } })).estado, 400);
    const r = await fichar('entrada');
    assert.equal(r.json.fichaje.dentro, true);
    assert.ok(Math.abs(Date.parse(r.json.fichaje.desde) - instante()) < 5000);
    assert.equal((await fichar('entrada')).estado, 409);
    assert.equal((await fichar('salida')).json.fichaje.dentro, false);
    assert.equal((await mios()).dias[0].tramos.length, 1);
  });
  await caso('fichajes: el encargado solo ve los suyos; el dueño, los de todos', async () => {
    assert.equal((await mios(sesion.encargado)).dias.length, 0);
    assert.equal((await pedir('GET', '/api/fichajes/todos', { cookie: sesion.encargado })).estado, 403);
    const { trabajadores } = (await pedir('GET', '/api/fichajes/todos', { cookie: sesion.dueno })).json;
    assert.equal(trabajadores.find((t) => t.id === ids.sala).dias.length, 1);
  });
  await caso('corregir: hace falta un motivo; el fichero solo crece y lo fichado sigue ahí', async () => {
    const antes = datosDe('fichajes.jsonl');
    const { salida } = (await mios()).dias[0].tramos[0];
    const corregir = (datos, cookie = sesion.dueno) => pedir('POST', '/api/fichajes/correcciones', { cookie, datos: { trabajador: ids.sala, ...datos } });
    assert.equal((await corregir({ que: 'anular', sobre: salida.id, motivo: ' ' })).json.campo, 'motivo');
    assert.equal((await corregir({ que: 'anular', sobre: salida.id, motivo: 'Prueba' }, sesion.sala)).estado, 403);
    assert.equal((await corregir({ que: 'anular', sobre: salida.id, motivo: 'Prueba' })).estado, 201);
    assert.ok(datosDe('fichajes.jsonl').startsWith(antes));
    assert.equal((await mios()).dias[0].anuladas[0].correcciones[0].motivo, 'Prueba');
    assert.equal(ultima().accion, 'fichaje_corregido');
    const csv = await pedir('GET', `/api/fichajes.csv?trabajador=${ids.sala}`, { cookie: sesion.dueno });
    assert.match(csv.texto, /Trabajador;Día;Entrada;Salida/);
    assert.match(csv.texto, /Anulado: no cuenta/);
  });

  // ---------- Recuperar el acceso ----------
  await caso('cambiar-clave.mjs: con el servidor en marcha, cambia la del dueño y cierra sus sesiones', async () => {
    const proceso = spawn(process.execPath, [join(RAIZ, 'tools', 'cambiar-clave.mjs')], { cwd: RAIZ });
    let dicho = '';
    for (const salida of [proceso.stdout, proceso.stderr]) salida.on('data', (d) => { dicho += d; });
    proceso.stdin.end(`sala\nduena\n${CLAVES.nueva}\n${CLAVES.nueva}\n`);
    assert.equal(await new Promise((r) => { proceso.once('exit', r); }), 0, dicho);
    assert.ok(!dicho.includes(CLAVES.nueva));
    ventana += dicho;
    assert.equal((await pedir('GET', '/api/hoy', { cookie: sesion.dueno })).estado, 401);
    assert.equal((await entrar('duena', CLAVES.dueno)).estado, 401);
    assert.equal((await entrar('duena', CLAVES.nueva)).estado, 200);
    assert.deepEqual([...new Set(registro().filter((e) => e.quien === 'terminal').map((e) => e.accion))], ['trabajador_alta', 'clave_puesta']);
  });
  await caso(`contraseñas: ninguna en claro en datos/, ni en la ventana, ni en ${respuestas.length / 2} respuestas de la API`, () => {
    const ficheros = readdirSync(join(RAIZ, 'datos'), { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath ?? f.path, f.name));
    const todo = [ventana, ...respuestas, ...ficheros.map((f) => readFileSync(f, 'utf8'))].join('\n');
    for (const clave of [...Object.values(CLAVES), 'no-es-esta-0', 'secreto-en-usuario']) assert.ok(!todo.includes(clave), clave);
    for (const { clave } of JSON.parse(datosDe('trabajadores.json'))) for (const texto of [ventana, ...respuestas]) assert.ok(!texto.includes(clave.derivada) && !texto.includes(clave.sal));
  });
  await caso('ventana: el servidor no ha dado ningún error interno', () => assert.doesNotMatch(ventana, /Error interno|No se ha podido/));
  console.log(`\n${total} comprobaciones, todas bien.`);
} catch (error) {
  console.error(error);
  console.error(`\nÚltimas líneas del servidor:\n${ventana.split('\n').slice(-15).join('\n')}`);
  process.exitCode = 1;
} finally {
  if (servidor.exitCode === null) await parar();
  rmSync(RAIZ, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
}

function datosPublicados(parte) {
  return readFileSync(join(RAIZ, 'web', 'data', `${parte}.json`), 'utf8');
}

// Lo justo para que el servidor lo reconozca como una foto WebP de esas medidas (lib/imagen.mjs).
function webpDe(ancho, alto) {
  const b = Buffer.alloc(30);
  b.write('RIFF', 0);
  b.writeUInt32LE(22, 4);
  b.write('WEBPVP8X', 8);
  b.writeUInt32LE(10, 16);
  b.writeUIntLE(ancho - 1, 24, 3);
  b.writeUIntLE(alto - 1, 27, 3);
  return b;
}
