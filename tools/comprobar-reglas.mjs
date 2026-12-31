// Comprueba las reglas de los borradores desfasados, los alérgenos, el aforo, la lista de espera, los cierres, el calendario del
// panel, los clientes, las estadísticas, las sugerencias fuera de carta, la galería, las páginas que se apagan, las solicitudes de grupo, los
// códigos QR, la publicación programada, los mensajes, las trampas para robots, los datos legales, los idiomas, los avisos de Telegram,
// los permisos de cada rol, las contraseñas, las sesiones, el registro, el historial de publicaciones y los fichajes. No lee ni escribe datos ni sale a internet: Telegram es un
// servidor falso que levanta aquí mismo. Con un servidor de verdad, las direcciones del panel las comprueba comprobar-panel.mjs.
//
//   node tools/comprobar-reglas.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generarCarta } from './generar-carta.mjs';
import { conEnlaces, generarPropias, ponerAgendaAlDia } from './generar-paginas.mjs';
import { formasGaleria } from './generar-sitio.mjs';
import { htmlHojaMesas } from './generar-mesas.mjs';
import { conSugerencias, ponerSugerenciasAlDia } from './generar-sugerencias.mjs';
import { cambiarPublicos, faltaEnLegal, validarPublicos } from './lib/ajustes.mjs';
import {
  avisoCancelacion, avisoHaySitio, avisoReservaNueva, avisoSolicitudGrupo, conSitioNuevo, nombreDePila, quiereAviso, TELEGRAM_INICIAL, validarTelegram, vistaTelegram,
} from './lib/avisos.mjs';
import { abrirBorrador, cerrarBorrador } from './lib/borradores.mjs';
import { cambiarAlergenos, contarCambios, modificarPlato, resumirCarta, serializarCarta, textoAlergenos } from './lib/carta.mjs';
import { afectadasPor, cierreDe, contarAfectadas, nuevoCierre, reabrir, serviciosCerrados, verCierres } from './lib/cierres.mjs';
import {
  anotarCliente, clientesEnCsv, conNotas, listarClientes, normalizarTelefono, prepararBorrado, quitarNota, seguirNota, verFicha,
} from './lib/clientes.mjs';
import { casiLleno, comprobarMes, loPendiente, resumenMes, verServicio } from './lib/hoy.mjs';
import { comprobarClave, protegerClave, validarClave } from './lib/claves.mjs';
import { calcularEstadisticas, contarDias, leerPeriodo, reservasEnCsv } from './lib/estadisticas.mjs';
import { conZona } from './lib/fechas.mjs';
import { corregir, fichajesEnCsv, fichar, situacionDe, turnosPorRevisar, verMesDeTodos, verMesFichajes } from './lib/fichajes.mjs';
import { huellaDe, sobrantes, ultimaPublicacion } from './lib/historial.mjs';
import { CLAVES, crearIdioma, mensajeEn, textoFijo, variablesDe } from './lib/idiomas.mjs';
import en from './lib/idiomas/en.mjs';
import es from './lib/idiomas/es.mjs';
import eu from './lib/idiomas/eu.mjs';
import fr from './lib/idiomas/fr.mjs';
import { TRADUCCIONES } from './lib/idiomas/lista.mjs';
import { contarSinLeer, marcarMensaje, nuevoMensaje, verMensajes } from './lib/mensajes.mjs';
import { faltaParaQr, MESAS_INICIALES, tarjetasDeMesas, validarMesas } from './lib/mesas.mjs';
import { cambiarPagina, entradasVigentes, loQueFalta, paginasCambiadas, paginasSinFotos, validarPaginas } from './lib/paginas.mjs';
import { decidirAcceso, PERMISOS, pestanasDe, puede, ROLES } from './lib/permisos.mjs';
import { cancelarProgramada, programar, SIN_PROGRAMAR, yaToca } from './lib/programacion.mjs';
import { capacidad, codificarQr, colocar, correccion, entrelazar, formato, informacionVersion, trazoQr } from './lib/qr.mjs';
import { cambiosDeAjustes, cambiosDeCarta, cambiosDeReserva, deMesa, leerFechas, nuevaEntrada, verRegistro } from './lib/registro.mjs';
import {
  apuntarReserva, caducarEsperas, cancelarDesdeBar, cancelarReserva, decidirReserva, editarReserva, enEspera, haySitio,
  marcarAsistencia, plazas, plazasQueFaltan, resumenServicio, situacion,
} from './lib/reservas.mjs';
import { crearIntentos, crearSesiones, ESPERA_MS, FALLOS, SESION_MS } from './lib/sesiones.mjs';
import { cambiarSolicitud, contarNuevas, convertirSolicitud, nuevaSolicitud, verSolicitudes } from './lib/solicitudes.mjs';
import {
  activas, anadirSugerencia, cambiarSugerencia, MAXIMO_ACTIVAS, repetirSugerencia, retirarSugerencia, seOfrece, verSugerencias,
} from './lib/sugerencias.mjs';
import { enviarTelegram } from './lib/telegram.mjs';
import { cambiarBloque } from './lib/textos.mjs';
import {
  activar, anadirTrabajador, buscarUsuario, cambiarTrabajador, ponerClave, validarUsuario, verTrabajadores,
} from './lib/trabajadores.mjs';
import { alDia, huella } from './lib/traducible.mjs';
import { contarRevisados, contarTraducciones, otraTraduccion, resumirTraducciones, traducir, validarTraducciones, verTraducciones } from './lib/traducciones.mjs';
import { separarTrampas, TARDANZA_MINIMA } from './lib/trampas.mjs';
import { crearPublicacion } from './publicar.mjs';

let total = 0;
function caso(nombre, comprobar) {
  comprobar();
  total += 1;
  console.log(`bien: ${nombre}`);
}

const AHORA = new Date('2027-01-05T12:00:00Z'); // 13:00 en Madrid
const DATOS = {
  fecha: '2027-01-09', servicio: 'cena', hora: '21:00', comensales: 2, nombre: 'Maite', telefono: '', email: '', comentario: '', peso: 1,
};
const apuntar = (cambios, id = 'r1') => apuntarReserva({ ...DATOS, ...cambios }, { id, codigo: 'x', instante: AHORA });
const reserva = (cambios, id) => apuntar(cambios, id).reserva;

// ---------- Borradores ----------
caso('borrador: vale mientras no cambie lo publicado', () => {
  const guardado = cerrarBorrador({ a: 2 }, { a: 1 });
  assert.deepEqual(abrirBorrador(guardado, { a: 1 }), { vigente: { a: 2 }, desfasado: null });
  assert.deepEqual(abrirBorrador(guardado, { a: 3 }), { vigente: null, desfasado: { a: 2 } });
});
caso('borrador: uno antiguo, sin base, siempre está desfasado', () => {
  assert.deepEqual(abrirBorrador({ a: 1 }, { a: 1 }), { vigente: null, desfasado: { a: 1 } });
  assert.deepEqual(abrirBorrador(null, { a: 1 }), { vigente: null, desfasado: null });
});
caso('borrador: el resumen dice con nombres qué se perdería', () => {
  const plato = (id) => ({ id, nombre: { es: id }, precio: 1, alergenos: [], disponible: true });
  const categoria = (id, ...platos) => ({ id, nombre: { es: id }, imagen: null, platos: platos.map(plato) });
  const publicada = { categorias: [categoria('Vinos', 'tinto', 'blanco'), categoria('Bokatas', 'uno', 'dos')] };
  const antigua = { categorias: [categoria('Vinos', 'tinto')] };
  assert.deepEqual(resumirCarta(antigua, publicada).filter(Boolean), [
    'Quitaría la categoría Bokatas y sus 2 platos.', 'Quitaría un plato: blanco.',
  ]);
});

// ---------- Alérgenos ----------
const CARTA = {
  bar: 'Bar',
  moneda: 'EUR',
  categorias: [{
    id: 'pintxos', nombre: { es: 'Pintxos' }, imagen: null,
    platos: ['uno', 'dos', 'tres'].map((id) => ({ id, nombre: { es: id }, descripcion: { es: '' }, precio: 1, formato: null, alergenos: [], disponible: true })),
  }],
};
const PAGINA = ['menu-jsonld', 'indice', 'carta'].map((m) => `<!-- ${m}:inicio -->\n<!-- ${m}:fin -->`).join('\n');
caso('alérgenos: sin revisar no dice nada; revisado y vacío dice que ninguno', () => {
  assert.equal(textoAlergenos({ alergenos: [] }), '');
  assert.equal(textoAlergenos({ alergenos: ['gluten'] }), '');
  assert.equal(textoAlergenos({ alergenos: ['gluten'], revisado: 'si' }), '');
  assert.equal(textoAlergenos({ alergenos: [], revisado: true }), 'Sin ninguno de los 14 alérgenos declarables');
  assert.equal(textoAlergenos({ alergenos: ['lacteos', 'gluten'], revisado: true }), 'Contiene: gluten, lácteos');
});
caso('alérgenos: una clave mal escrita en carta.json no acaba en "sin ninguno"', () => {
  assert.throws(() => textoAlergenos({ id: 'x', alergenos: ['huevos'], revisado: true }), /huevos/);
  assert.throws(() => textoAlergenos({ id: 'x', revisado: true }));
});
caso('alérgenos: el lote cuenta un cambio por plato, vale entero o nada, y deshacerlo deja la carta igual', () => {
  const nueva = cambiarAlergenos(CARTA, { platos: { uno: { alergenos: ['huevo', 'gluten'], revisado: true }, dos: { alergenos: [], revisado: true } } });
  assert.equal(contarCambios(nueva, CARTA).total, 2);
  assert.deepEqual(nueva.categorias[0].platos[0].alergenos, ['gluten', 'huevo']);
  const vuelta = cambiarAlergenos(nueva, { platos: { uno: { alergenos: [], revisado: false }, dos: { alergenos: [], revisado: false } } });
  assert.equal(serializarCarta(vuelta), serializarCarta(CARTA));
  assert.throws(() => cambiarAlergenos(CARTA, { platos: { uno: { alergenos: ['huevos'], revisado: true } } }), { campo: 'alergenos' });
  assert.throws(() => cambiarAlergenos(CARTA, { platos: { uno: { alergenos: [] } } }), { campo: 'revisado' });
  assert.throws(() => cambiarAlergenos(CARTA, { platos: { nada: { alergenos: [], revisado: true } } }), { estado: 404 });
});
caso('alérgenos: el filtro y los textos solo salen si hay algún plato revisado a la vista', () => {
  const html = (carta) => generarCarta(carta, PAGINA);
  assert.ok(!/filtro|contiene|data-alergenos/.test(html(CARTA)));
  const marcado = cambiarAlergenos(CARTA, { platos: { uno: { alergenos: ['gluten'], revisado: false } } });
  assert.equal(html(marcado), html(CARTA)); // Marcado sin revisar: la web, igual.
  const uno = html(cambiarAlergenos(CARTA, { platos: { uno: { alergenos: ['gluten'], revisado: true } } }));
  assert.ok(uno.includes('id="filtro"') && uno.includes('data-alergenos="gluten"') && uno.includes('Contiene: gluten'));
  assert.equal(uno.match(/data-alergenos/g).length, 1); // Los otros dos no se dan por revisados.
});

// ---------- Reservas a mano ----------
caso('aforo: 40 enteras y 30 a medias son 55; con 10 más faltan 5', () => {
  const limites = { aforo: {}, normal: 60 };
  const lista = [reserva({ comensales: 40 }, 'a'), reserva({ comensales: 30, peso: 0.5 }, 'b')];
  assert.deepEqual(plazasQueFaltan(lista, limites, reserva({ comensales: 5 }, 'c')), { faltan: 0, total: 60, limite: 60 });
  const grande = reserva({ comensales: 10 }, 'c');
  assert.deepEqual(plazasQueFaltan(lista, limites, grande), { faltan: 5, total: 65, limite: 60 });
  // Ya guardada: corregir otra cosa no vuelve a avisar, y crecer sí.
  assert.equal(plazasQueFaltan([...lista, grande], limites, { ...grande, telefono: '600123123' }).faltan, 0);
  assert.equal(plazasQueFaltan([...lista, grande], limites, { ...grande, comensales: 11 }).faltan, 6);
});
caso('a mano: hoy sí, aunque la hora haya pasado; ayer no', () => {
  assert.equal(reserva({ fecha: '2027-01-05', hora: '12:00' }).origen, 'bar');
  assert.throws(() => reserva({ fecha: '2027-01-04' }), { campo: 'fecha' });
});
caso('a mano: solo se avisa a quien tiene email y a las aceptadas', () => {
  assert.equal(apuntar({ avisar: true }).avisar, false);
  assert.equal(apuntar({ avisar: true, email: 'a@b.es' }).avisar, true);
  assert.equal(apuntar({ avisar: true, email: 'a@b.es', estado: 'pendiente' }).avisar, false);
});
caso('editar: avisa solo si cambia el día o la hora; ni canceladas ni rechazadas', () => {
  const previa = reserva({ email: 'a@b.es' });
  const editar = (cambios) => editarReserva(previa, { ...DATOS, email: 'a@b.es', avisar: true, ...cambios }, AHORA);
  assert.equal(editar({ comensales: 5 }).avisar, false);
  assert.equal(editar({ hora: '22:00' }).avisar, true);
  for (const estado of ['cancelada', 'rechazada']) assert.throws(() => editarReserva({ ...previa, estado }, DATOS, AHORA), { estado: 409 });
});
caso('cancelar desde el panel: queda dicho quién y libera las plazas', () => {
  const { reserva: cancelada } = cancelarDesdeBar(reserva(), {}, AHORA);
  assert.deepEqual([cancelada.estado, cancelada.cancelada_por, cancelada.peso], ['cancelada', 'bar', null]);
  assert.throws(() => cancelarDesdeBar(cancelada, {}, AHORA), { estado: 409 });
});

// ---------- Clientes ----------
caso('clientes: el mismo teléfono escrito de varias formas es una persona', () => {
  for (const t of ['600 123 123', '+34600123123', '600123123', '0034 600-123-123']) assert.equal(normalizarTelefono(t), '600123123');
  assert.equal(normalizarTelefono('+33 6 12 34 56 78'), '33612345678');
  const lista = [
    reserva({ telefono: '600 123 123' }, 'a'), reserva({ telefono: '+34600123123', comensales: 3 }, 'b'),
    reserva({ email: 'A@b.es' }, 'c'), reserva({ email: 'a@B.es' }, 'd'), reserva({}, 'e'), reserva({}, 'f'),
  ];
  const clientes = listarClientes(lista, [], {}, AHORA);
  assert.deepEqual(clientes.map((c) => c.reservas).sort(), [1, 1, 2, 2]);
});
caso('clientes: una mesa aceptada que no ha pasado impide borrar', () => {
  const lista = [reserva({ telefono: '600123123' })];
  const [{ id }] = listarClientes(lista, [], {}, AHORA);
  assert.throws(() => prepararBorrado(lista, [], id, AHORA), { estado: 409 });
  assert.deepEqual(prepararBorrado(lista, [], id, new Date('2027-01-10T12:00:00Z')).reservas, ['r1']);
});
caso('CSV: BOM, punto y coma, comillas y sin fórmulas', () => {
  const lista = [reserva({ nombre: '=1+1;"x"', telefono: '+34600123123' })];
  const csv = clientesEnCsv(listarClientes(lista, [], {}, AHORA));
  assert.ok(csv.startsWith('\uFEFFNombre;'));
  assert.ok(csv.includes('"\'=1+1;""x""";\'+34600123123;'));
});

caso('notas: siguen al cliente, tienen límite y se borran con él', () => {
  const lista = [reserva({ telefono: '600 123 123' }, 'a'), reserva({ telefono: '+34600123123' }, 'b'), reserva({ email: 'A@b.es' }, 'c')];
  const con600 = listarClientes(lista, [], {}, AHORA).find((c) => c.telefono);
  const notas = anotarCliente({}, lista, con600.id, { nota: ' Mesa junto\r\na la ventana ', habitual: true });
  assert.deepEqual(notas, { 'telefono 600123123': { nota: 'Mesa junto\na la ventana', habitual: true } });
  assert.deepEqual(conNotas(lista, notas).map((r) => r.habitual), [true, true, false]);
  assert.equal(verFicha(lista, [], notas, con600.id, AHORA).nota, 'Mesa junto\na la ventana');
  assert.throws(() => anotarCliente({}, lista, con600.id, { nota: 'x'.repeat(501), habitual: false }), { campo: 'nota' });
  assert.equal(anotarCliente({}, lista, con600.id, { nota: 'x'.repeat(500), habitual: false })['telefono 600123123'].nota.length, 500);
  assert.deepEqual(anotarCliente(notas, lista, con600.id, { nota: '', habitual: false }), {}); // Vacía, no se guarda nada.
  const { clave } = prepararBorrado(lista, [], con600.id, new Date('2027-01-10T12:00:00Z'));
  assert.deepEqual(quitarNota(notas, clave), {});
});
caso('notas: al corregir el teléfono de su única reserva, la nota se va con ella', () => {
  const [antes, despues] = [reserva({ telefono: '600123123' }), reserva({ telefono: '600123124' })];
  const notas = { 'telefono 600123123': { nota: 'Terraza', habitual: true } };
  assert.deepEqual(seguirNota(notas, antes, despues, [despues]), { 'telefono 600123124': { nota: 'Terraza', habitual: true } });
  assert.equal(seguirNota(notas, antes, despues, [despues, { ...antes, id: 'r2' }]), notas); // Le quedan otras reservas.
});
caso('no se presentó: solo aceptadas de hoy o de antes, se corrige y se cuenta', () => {
  const hoy = { ...reserva({ fecha: '2027-01-05', telefono: '600123123' }), id: 'h' };
  assert.throws(() => marcarAsistencia(reserva(), { asistencia: 'vino' }, AHORA), { estado: 409 });
  for (const estado of ['pendiente', 'rechazada', 'cancelada', 'en_espera', 'caducada']) {
    assert.throws(() => marcarAsistencia({ ...hoy, estado }, { asistencia: 'vino' }, AHORA), { estado: 409 });
  }
  const falto = marcarAsistencia(hoy, { asistencia: 'no_presentado' }, AHORA);
  assert.equal(falto.estado, 'aceptada');
  const [cliente] = listarClientes([falto], [], {}, AHORA);
  assert.equal(cliente.no_presentados, 1);
  assert.ok(clientesEnCsv([cliente]).split('\r\n')[1].includes(';0;1;No;'));
  assert.equal(marcarAsistencia(falto, { asistencia: 'vino' }, AHORA).asistencia, 'vino');
  assert.ok(!('asistencia' in marcarAsistencia(falto, { asistencia: null }, AHORA)));
  assert.ok(!('asistencia' in editarReserva(falto, { ...DATOS, fecha: '2027-01-08' }, AHORA).reserva)); // Otro día: vuelve a empezar.
});

// ---------- Lista de espera ----------
const LIMITES = { aforo: {}, normal: 60 };
const ABIERTO = { limites: LIMITES, cierres: [], horario: null };
const LLENO = [reserva({ comensales: 40 }, 'a'), reserva({ comensales: 26, peso: 0.5 }, 'b'), reserva({ comensales: 4, peso: 0.5 }, 'c')];
const espera = (cambios, id = 'e') => reserva({ estado: 'en_espera', telefono: '600123123', ...cambios }, id);
caso('espera: 40 + 30 a medias dejan 5 plazas; 6 no caben, 5 sí, y esperar no ocupa', () => {
  assert.equal(haySitio(LLENO, LIMITES, { ...DATOS, id: 'n', comensales: 6 }), false);
  assert.equal(haySitio(LLENO, LIMITES, { ...DATOS, id: 'n', comensales: 5 }), true);
  const servicio = verServicio([...LLENO, espera({ comensales: 6 })], ABIERTO, DATOS.fecha, 'cena');
  assert.deepEqual([servicio.ocupadas, servicio.libres], [55, 5]);
  assert.equal(servicio.reservas.find((r) => r.id === 'e').hay_sitio, false);
});
caso('espera: hay sitio al cancelar, al ser menos o al ampliar el aforo, nunca con el servicio cerrado', () => {
  const lista = [...LLENO, espera({ comensales: 6 })];
  const avisa = (reservas, contexto = ABIERTO) => loPendiente(reservas, contexto, AHORA).espera;
  assert.equal(avisa(lista), null);
  const aviso = { total: 1, fecha: DATOS.fecha, servicio: 'cena' };
  const sinLaDeCuatro = lista.map((r) => (r.id === 'c' ? cancelarReserva(r, AHORA, 'cliente') : r));
  assert.deepEqual(avisa(sinLaDeCuatro), aviso);
  assert.deepEqual(avisa(lista.map((r) => (r.id === 'e' ? { ...r, comensales: 5 } : r))), aviso);
  assert.deepEqual(avisa(lista, { ...ABIERTO, limites: { aforo: { [`${DATOS.fecha} cena`]: 61 }, normal: 60 } }), aviso);
  const cierres = [{ desde: DATOS.fecha, hasta: DATOS.fecha, que: 'cena', motivo: '' }];
  assert.equal(avisa(sinLaDeCuatro, { ...ABIERTO, cierres }), null);
  assert.equal(decidirReserva(lista.at(-1), { estado: 'aceptada', peso: 1 }).estado, 'aceptada');
});
caso('espera: caduca al pasar el servicio, en hora de Madrid', () => {
  const estado = (r, cuando) => caducarEsperas([r], new Date(cuando))[0].estado;
  const comida = espera({ servicio: 'comida', hora: '14:00' });
  assert.equal(estado(comida, '2027-01-09T15:59:00Z'), 'en_espera'); // 16:59
  assert.equal(estado(comida, '2027-01-09T16:00:00Z'), 'caducada'); // 17:00
  assert.equal(estado(espera(), '2027-01-09T22:59:00Z'), 'en_espera'); // 23:59
  assert.equal(estado(espera(), '2027-01-09T23:00:00Z'), 'caducada'); // Ya es el día 10
  assert.equal(estado(espera({ fecha: '2027-07-10', servicio: 'comida', hora: '14:00' }), '2027-07-10T15:00:00Z'), 'caducada'); // 17:00 en verano
  assert.equal(estado(reserva(), '2027-02-01T12:00:00Z'), 'aceptada');
  assert.throws(() => decidirReserva({ ...espera(), estado: 'caducada' }, { estado: 'aceptada', peso: 1 }), { estado: 409 });
  assert.throws(() => apuntar({ estado: 'en_espera', fecha: '2027-01-05', servicio: 'comida', hora: '14:00' }) && apuntarReserva(
    { ...DATOS, estado: 'en_espera', fecha: '2027-01-05', servicio: 'comida', hora: '14:00' }, { id: 'x', codigo: 'x', instante: new Date('2027-01-05T17:00:00Z') },
  ), { campo: 'fecha' });
});
caso('espera: se sale con el enlace hasta el final, sin contar como cancelación', () => {
  assert.equal(situacion(espera(), new Date('2027-01-09T19:00:00Z')), 'cancelable'); // Una hora antes: no hay plazo.
  assert.equal(situacion(espera(), new Date('2027-01-09T23:00:00Z')), 'pasada');
  const fuera = cancelarReserva(espera(), AHORA, 'cliente');
  assert.equal(fuera.estado, 'cancelada');
  assert.equal(listarClientes([fuera], [], {}, AHORA)[0].cancelaciones, 0);
  assert.equal(enEspera(reserva()).peso, null);
});

// ---------- Cierres ----------
const cerrar = (datos, cierres = []) => nuevoCierre({ que: 'dia', motivo: '', ...datos }, cierres, { id: 'k', instante: AHORA });
caso('cierres: un día, un rango, el cambio de año y las fechas que no valen', () => {
  assert.equal(cerrar({ desde: '2027-01-10' }).cierre.hasta, '2027-01-10');
  const { cierre } = cerrar({ desde: '2027-12-30', hasta: '2028-01-02', que: 'cena' });
  const contexto = { cierres: [cierre], horario: null };
  assert.deepEqual(serviciosCerrados(contexto, '2027-12-28', 8).map((d) => [d.fecha.slice(5), d.servicios.join()]),
    [['12-30', 'cena'], ['12-31', 'cena'], ['01-01', 'cena'], ['01-02', 'cena']]);
  assert.throws(() => cerrar({ desde: '2027-01-04' }), { campo: 'desde' });
  assert.throws(() => cerrar({ desde: '2027-01-10', hasta: '2027-01-09' }), { campo: 'hasta' });
  assert.throws(() => cerrar({ desde: '2027-01-10', hasta: '2028-01-06' }), { campo: 'hasta' });
  assert.throws(() => cerrar({ desde: '2027-02-29' }), { campo: 'desde' });
  assert.throws(() => cerrar({ desde: '2027-01-10', que: 'toString' }), { campo: 'que' });
});
caso('cierres: no se repiten, se reabren y no dicen el motivo a la web', () => {
  const { cierre } = cerrar({ desde: '2027-01-10', hasta: '2027-01-12', motivo: 'Vacaciones' });
  assert.throws(() => cerrar({ desde: '2027-01-11', que: 'cena' }, [cierre]), { estado: 409 });
  cerrar({ desde: '2027-01-11', hasta: '2027-01-13' }, [cierre]); // Este añade un día: vale.
  const contexto = { cierres: [cierre], horario: null };
  assert.deepEqual(cierreDe(contexto, '2027-01-11', 'cena'), { tipo: 'puntual', motivo: 'Vacaciones' });
  assert.ok(!JSON.stringify(serviciosCerrados(contexto, '2027-01-05', 90)).includes('Vacaciones'));
  assert.deepEqual(reabrir([cierre], 'k'), []);
  assert.throws(() => reabrir([], 'k'), { estado: 404 });
  assert.equal(verCierres([cierre], [], new Date('2027-01-12T22:59:00Z')).length, 1);
  assert.equal(verCierres([cierre], [], new Date('2027-01-12T23:00:00Z')).length, 0); // Ya es el 13 en Madrid.
});
caso('cierres: cuenta las reservas que siguen en pie, sin tocarlas', () => {
  const lista = [
    reserva({}, 'a'), reserva({ servicio: 'comida', hora: '14:00', estado: 'pendiente' }, 'b'), espera(),
    cancelarReserva(reserva({}, 'd'), AHORA, 'bar'), reserva({ fecha: '2027-01-10' }, 'f'),
  ];
  const { cierre } = cerrar({ desde: '2027-01-09' });
  const afectadas = afectadasPor(lista, cierre, AHORA);
  assert.deepEqual(afectadas.map((r) => r.id), ['b', 'a', 'e']);
  assert.equal(contarAfectadas(afectadas), '1 reserva aceptada, 1 petición sin responder y 1 persona en lista de espera');
  assert.deepEqual(afectadasPor(lista, { ...cierre, que: 'comida' }, AHORA).map((r) => r.id), ['b']);
});
const DIA = { cerrado: false, comida: { abre: '13:00', cierra: '16:00' }, cena: { abre: '20:00', cierra: '23:30' } };
const HORARIO = {
  lunes: { cerrado: true, comida: null, cena: null }, martes: { ...DIA, cena: null }, miercoles: DIA, jueves: DIA, viernes: DIA, sabado: DIA, domingo: DIA,
};
caso('cierre semanal: sale del horario; sin rellenar no cierra nada', () => {
  const contexto = { cierres: [cerrar({ desde: '2027-01-11', motivo: 'Obras' }).cierre], horario: HORARIO };
  assert.equal(cierreDe(contexto, '2027-01-11', 'comida').tipo, 'semanal'); // Lunes: manda sobre el puntual.
  assert.equal(cierreDe(contexto, '2027-01-12', 'comida'), null); // Martes: solo cierra la cena.
  assert.equal(cierreDe(contexto, '2027-01-12', 'cena').tipo, 'semanal');
  assert.equal(cierreDe(contexto, '2027-01-17', 'cena'), null); // Domingo
  assert.deepEqual(serviciosCerrados({ cierres: [], horario: null }, '2027-01-05', 90), []);
});

// ---------- Calendario del panel ----------
caso('mes: semanas enteras de lunes a domingo, empiece como empiece', () => {
  const extremos = (mes) => {
    const { dias } = resumenMes([], ABIERTO, mes);
    assert.equal(new Set(dias.map((d) => d.fecha)).size, dias.length);
    return [dias[0].fecha, dias.at(-1).fecha, dias.length];
  };
  assert.deepEqual(extremos('2027-02'), ['2027-02-01', '2027-02-28', 28]); // Febrero que empieza en lunes y acaba en domingo
  assert.deepEqual(extremos('2027-08'), ['2027-07-26', '2027-09-05', 42]); // Empieza en domingo
  assert.deepEqual(extremos('2027-03'), ['2027-03-01', '2027-04-04', 35]); // Empieza en lunes; en medio cambia la hora
  assert.deepEqual(extremos('2028-02'), ['2028-01-31', '2028-03-05', 35]); // Bisiesto
  assert.deepEqual(extremos('2027-12'), ['2027-11-29', '2028-01-02', 35]); // Cambio de año
  assert.deepEqual(extremos('2027-01'), ['2026-12-28', '2027-01-31', 35]);
  for (const mal of ['2027-13', '2027-1', '', null, '2027-01-01']) assert.throws(() => comprobarMes(mal), { campo: 'mes' });
});
caso('mes: ocupación, peticiones, nombres y cierres de cada servicio', () => {
  const lista = [...LLENO, espera({ comensales: 6 }), reserva({ estado: 'pendiente', comensales: 2 }, 'p'), cancelarReserva(reserva({}, 'x'), AHORA, 'bar')];
  const contexto = { ...ABIERTO, cierres: [cerrar({ desde: '2027-01-09', que: 'comida' }).cierre] };
  const dia = resumenMes(lista, contexto, '2027-01').dias.find((d) => d.fecha === '2027-01-09');
  assert.deepEqual([dia.cena.ocupadas, dia.cena.limite, dia.cena.lleno, dia.cena.pendientes], [57, 60, true, 1]);
  assert.equal(dia.cena.reservas.length, 5); // Sin la cancelada.
  assert.equal(dia.comida.cierre.tipo, 'puntual');
  assert.ok(!('telefono' in dia.cena.reservas[0]));
  assert.equal(casiLleno({ ocupadas: 57, limite: 60 }), true); // Justo el 95 %
  assert.equal(casiLleno({ ocupadas: 56.5, limite: 60 }), false);
});
caso('pendiente: futuras sin responder, y de ayer sin marcar, según el día de Madrid', () => {
  const lista = [
    reserva({ estado: 'pendiente' }, 'a'), reserva({ estado: 'pendiente', fecha: '2027-01-08', servicio: 'comida', hora: '14:00' }, 'b'),
    reserva({ fecha: '2027-01-05' }, 'c'),
  ];
  assert.deepEqual(loPendiente(lista, ABIERTO, AHORA), {
    peticiones: { total: 2, fecha: '2027-01-08', servicio: 'comida' }, espera: null, sin_marcar: null,
  });
  const pasada = new Date('2027-01-05T23:30:00Z'); // En Madrid ya es el día 6.
  assert.deepEqual(loPendiente(lista, ABIERTO, pasada).sin_marcar, { total: 1, fecha: '2027-01-05', servicio: 'cena' });
  const marcadas = lista.map((r) => (r.id === 'c' ? marcarAsistencia(r, { asistencia: 'vino' }, pasada) : r));
  assert.equal(loPendiente(marcadas, ABIERTO, pasada).sin_marcar, null);
});

// ---------- Galería ----------
caso('galería: destacan la 1, la 8, la 15... y las filas acaban completas con cualquier número de fotos', () => {
  const grandes = formasGaleria(29).flatMap((forma, i) => (forma === 'grande' ? [i + 1] : []));
  assert.deepEqual(grandes, [1, 8, 15, 22]);
  const celdas = (formas, medidas) => formas.reduce((suma, forma) => suma + (medidas[forma] ?? 1), 0);
  for (let n = 1; n <= 80; n += 1) {
    const formas = formasGaleria(n);
    assert.equal(formas.length, n);
    assert.equal(celdas(formas, { grande: 4, panoramica: 4, doble: 2, remate: 2 }) % 4, 0, `${n} fotos, cuatro columnas`);
    assert.equal(celdas(formas, { grande: 2, panoramica: 2, remate: 2 }) % 2, 0, `${n} fotos, móvil`);
  }
});

// ---------- Páginas que se encienden y se apagan ----------
const VACIAS = {
  grupos: { visible: false, titulo: '', presentacion: '', imagen: null, imagen_alt: '', menus: [], condiciones: '', minimo: 10 },
  agenda: { visible: false, titulo: '', presentacion: '', entradas: [] },
  bonos: { visible: false, titulo: '', presentacion: '', imagen: null, imagen_alt: '', bonos: [], como: '', condiciones: '' },
};
const AJUSTES = {
  contacto: { telefono: '+34 600 000 000', email: 'bar@ejemplo.com' }, horario: null,
  bar: { nombre: 'El Bar', calle: 'Calle Uno, 1', codigo_postal: '20100', localidad: 'Errenteria', provincia: 'Gipuzkoa' },
};
let contador = 0;
const AYUDA = { buscarFoto: (id) => ({ imagen: `img/galeria/${id}.webp` }), nuevoId: () => `n${contador += 1}`, instante: AHORA };
const MENU = { nombre: 'Uno', precio: 32, incluye: 'Pan\nVino', minimo: null, nota: '' };
const GRUPOS = { visible: true, titulo: 'Grupos', presentacion: 'Hola', foto: '8', imagen_alt: '', menus: [MENU], condiciones: '', minimo: 10 };
const entrada = (datos) => ({ id: 'e', tipo: 'evento', titulo: 'x', texto: 'x', fecha: '', hora: '20:00', visible_hasta: '', creada: '2026-12-01T10:00:00.000Z', ...datos });
const noticia = (titulo, datos) => entrada({ titulo, tipo: 'noticia', hora: '', ...datos });

caso('páginas: apagada puede estar a medias; encendida necesita lo mínimo y dice qué falta', () => {
  assert.deepEqual(validarPaginas(VACIAS), VACIAS);
  assert.deepEqual(loQueFalta('grupos', VACIAS.grupos), ['el titular', 'la presentación', 'la foto', 'al menos un menú']);
  assert.throws(() => cambiarPagina(VACIAS, 'grupos', { ...GRUPOS, foto: null, menus: [] }, AYUDA), (e) => /falta: la foto y al menos un menú/.test(e.message) && e.campo === 'foto');
  assert.throws(() => cambiarPagina(VACIAS, 'bonos', { visible: true, titulo: 'a', presentacion: 'b', foto: '8', bonos: [{ nombre: 'B', precio: 10, incluye: 'x' }] }, AYUDA), { campo: 'como' });
  const agenda = cambiarPagina(VACIAS, 'agenda', { visible: true, titulo: 'a', presentacion: 'b', entradas: [] }, AYUDA);
  assert.equal(agenda.agenda.visible, true); // Sin entradas también: dice que no hay nada anunciado.
});
caso('páginas: los errores dicen en qué elemento están, y cada página cuenta como un cambio', () => {
  assert.throws(() => cambiarPagina(VACIAS, 'grupos', { ...GRUPOS, menus: [MENU, { ...MENU, precio: 0 }] }, AYUDA), { campo: 'menus.1.precio' });
  const nuevas = cambiarPagina(VACIAS, 'grupos', GRUPOS, AYUDA);
  assert.deepEqual(paginasCambiadas(nuevas, VACIAS), ['grupos']);
  const { id } = nuevas.grupos.menus[0];
  assert.deepEqual(cambiarPagina(nuevas, 'grupos', { ...GRUPOS, menus: [{ id, ...MENU }] }, AYUDA), nuevas);
});
caso('páginas: si desaparece la foto que necesita, vuelve la publicada o se apaga', () => {
  const nuevas = cambiarPagina(VACIAS, 'grupos', GRUPOS, AYUDA);
  const sinFoto = paginasSinFotos(nuevas, VACIAS, ['img/galeria/8.webp']);
  assert.deepEqual([sinFoto.grupos.imagen, sinFoto.grupos.visible], [null, false]);
  validarPaginas(sinFoto);
  const otra = cambiarPagina(nuevas, 'grupos', { ...GRUPOS, foto: '9', menus: [], visible: false }, AYUDA);
  assert.equal(paginasSinFotos(otra, nuevas, ['img/galeria/9.webp']).grupos.imagen, 'img/galeria/8.webp');
});

caso('agenda: un evento se ve hasta su día y una noticia hasta su "visible hasta", ambos incluidos', () => {
  const lista = [entrada({ fecha: '2026-12-31' }), noticia('n', { visible_hasta: '2027-01-01' }), noticia('siempre')];
  const cuantas = (hoy) => entradasVigentes(lista, hoy).length;
  assert.deepEqual(['2026-12-31', '2027-01-01', '2027-01-02'].map(cuantas), [3, 2, 1]);
});
caso('agenda: primero los eventos por fecha y hora, también entre dos años, y luego las noticias por recientes', () => {
  const lista = [
    noticia('vieja'), entrada({ titulo: 'enero', fecha: '2027-01-02' }), noticia('nueva', { creada: '2026-12-20T10:00:00.000Z' }),
    entrada({ titulo: 'tarde', fecha: '2026-12-31', hora: '23:00' }), entrada({ titulo: 'pronto', fecha: '2026-12-31', hora: '12:00' }),
  ];
  assert.deepEqual(entradasVigentes(lista, '2026-12-30').map((e) => e.titulo), ['pronto', 'tarde', 'enero', 'nueva', 'vieja']);
});
caso('agenda: caduca con la medianoche de Madrid, en invierno, en verano y en fin de año, y repetir no escribe', () => {
  for (const [fecha, antes, despues] of [
    ['2026-12-31', '2026-12-31T22:59:00Z', '2026-12-31T23:00:00Z'], ['2027-07-10', '2027-07-10T21:59:00Z', '2027-07-10T22:00:00Z'],
  ]) {
    const paginas = { ...VACIAS, agenda: { visible: true, titulo: 'a', presentacion: 'b', entradas: [entrada({ titulo: 'Fiesta', fecha })] } };
    let html = generarPropias(paginas, AJUSTES, '2026-12-01')['agenda.html'];
    let escrituras = 0;
    const almacen = {
      leerPropias: () => paginas, leerTraducciones: () => ({ textos: {} }), leerAjustes: () => AJUSTES, leerPaginas: () => ({ 'agenda.html': html }),
      guardarPagina: (_, nueva) => { html = nueva; escrituras += 1; },
    };
    assert.equal(ponerAgendaAlDia(almacen, new Date(antes)), false);
    assert.ok(html.includes('Fiesta') && html.includes('"Event"'));
    assert.equal(ponerAgendaAlDia(almacen, new Date(despues)), true);
    assert.ok(!html.includes('Fiesta') && !html.includes('"Event"') && html.includes('Ahora mismo no hay nada anunciado.'));
    assert.equal(ponerAgendaAlDia(almacen, new Date(despues)), false);
    assert.equal(escrituras, 1);
  }
});
caso('agenda: la fecha para los buscadores lleva la diferencia horaria de Madrid', () => {
  assert.equal(conZona('2027-01-09', '21:00'), '2027-01-09T21:00:00+01:00');
  assert.equal(conZona('2027-07-10', '21:00'), '2027-07-10T21:00:00+02:00');
});
caso('páginas: los enlaces se ponen al encender y al apagar no queda rastro', () => {
  const html = '<ul>\n          <li><a class="reservar" href="reservar.html">R</a></li>\n</ul>\n        <a href="reservar.html">Reservar</a>\n';
  const encendidas = { ...VACIAS, agenda: { ...VACIAS.agenda, visible: true } };
  const con = conEnlaces(html, 'carta.html', encendidas);
  assert.equal(con.split('href="agenda.html"').length, 3);
  assert.equal(conEnlaces(con, 'carta.html', encendidas), con);
  assert.equal(conEnlaces(con, 'carta.html', VACIAS), html);
  assert.deepEqual(Object.values(generarPropias(VACIAS, AJUSTES, '2027-01-05')).slice(0, 3), [null, null, null]);
});

// ---------- Solicitudes de grupo ----------
const PEDIDA = {
  fecha: '2027-01-09', servicio: 'cena', comensales: 25, celebracion: 'empresa', menu: 'm1', nombre: 'Maite Etxeberria', telefono: '600 111 222',
  email: 'maite@ejemplo.com', comentario: 'terraza', consentimiento: true,
};
const solicitar = (cambios, id = 's1') =>
  nuevaSolicitud({ ...PEDIDA, ...cambios }, { id, instante: AHORA, grupos: { minimo: 10, menus: [{ ...MENU, id: 'm1' }] } });
caso('grupos: la solicitud guarda el menú con su precio de hoy, y se comprueba entera', () => {
  assert.deepEqual(solicitar().menu, { nombre: 'Uno', precio: 32 });
  assert.equal(solicitar({ menu: '' }).menu, null);
  for (const [campo, valor] of [['comensales', 9], ['comensales', 101], ['celebracion', 'boda'], ['menu', 'otro'], ['telefono', ''], ['fecha', '2027-01-04'], ['consentimiento', false]]) {
    assert.throws(() => solicitar({ [campo]: valor }), { campo });
  }
});
caso('grupos: una solicitud no ocupa aforo; la reserva en que se convierte, sí', () => {
  const mesas = [reserva({ comensales: 40 }, 'a'), reserva({ comensales: 30, peso: 0.5 }, 'b')];
  const { ocupadas, libres } = resumenServicio(mesas, { aforo: {}, normal: 60 }, '2027-01-09', 'cena');
  assert.deepEqual([ocupadas, libres], [55, 5]);
  assert.equal(plazas(solicitar()), 0);
  const convertida = convertirSolicitud(solicitar(), 'r9');
  assert.deepEqual([convertida.estado, convertida.reserva], ['convertida', 'r9']);
  assert.throws(() => convertirSolicitud(convertida, 'r10'), { estado: 409 });
  assert.throws(() => cambiarSolicitud(solicitar(), { estado: 'convertida' }), { campo: 'estado' });
});
caso('grupos: el panel separa las abiertas de las anteriores y dice si el día está cerrado', () => {
  const lista = [solicitar(), { ...solicitar({}, 's2'), estado: 'descartada' }, { ...solicitar({}, 's3'), fecha: '2027-01-04' }, cambiarSolicitud(solicitar({}, 's4'), { estado: 'contestada' })];
  const vista = verSolicitudes(lista, { cierres: [{ desde: '2027-01-09', hasta: '2027-01-09', que: 'cena', motivo: 'x' }], horario: null }, AHORA);
  assert.deepEqual(vista.abiertas.map((s) => s.id), ['s1', 's4']);
  assert.equal(vista.abiertas[0].cierre.tipo, 'puntual');
  assert.equal(vista.anteriores.length, 2);
  assert.equal(contarNuevas(lista, AHORA), 1);
});
caso('grupos: el aviso de Telegram no lleva contacto, apellidos ni comentario', () => {
  assert.equal(avisoSolicitudGrupo(solicitar()), 'Solicitud de grupo, sin contestar\nSábado 9 de enero, cena\n25 personas, Maite\nÁbrela en el panel.');
  const { solicitud_grupo: _, ...antiguos } = TELEGRAM_INICIAL.avisos; // Guardado antes de que existiera este aviso.
  assert.equal(quiereAviso({ activo: true, token: 'x', chat: '1', avisos: antiguos }, 'solicitud_grupo'), true);
});

// ---------- Idiomas ----------
const [EU, EN, FR] = ['eu', 'en', 'fr'].map((codigo) => crearIdioma(codigo));
caso('idiomas: los cuatro diccionarios tienen las mismas claves, y cada texto los mismos datos entre llaves', () => {
  const claves = (d) => Object.entries(d).flatMap(([s, textos]) => Object.keys(textos).map((c) => `${s}.${c}`));
  for (const diccionario of [eu, en, fr]) assert.deepEqual(claves(diccionario), claves(es));
  for (const codigo of TRADUCCIONES) {
    for (const clave of CLAVES) {
      assert.ok(textoFijo(codigo, clave).trim(), `${codigo} ${clave}`);
      assert.deepEqual(variablesDe(textoFijo(codigo, clave)), variablesDe(textoFijo('es', clave)), `${codigo} ${clave}`);
    }
  }
});
caso('idiomas: fechas en euskera, sueltas y dentro de una frase', () => {
  for (const [fecha, suelta, dentro] of [
    ['2027-01-09', 'urtarrilaren 9a, larunbata', 'larunbatean, urtarrilaren 9an'],
    ['2027-02-01', 'otsailaren 1a, astelehena', 'astelehenean, otsailaren 1ean'],
    ['2027-03-05', 'martxoaren 5a, ostirala', 'ostiralean, martxoaren 5ean'],
    ['2027-05-11', 'maiatzaren 11, asteartea', 'asteartean, maiatzaren 11n'],
    ['2027-06-10', 'ekainaren 10a, osteguna', 'ostegunean, ekainaren 10ean'],
    ['2027-08-31', 'abuztuaren 31, asteartea', 'asteartean, abuztuaren 31n'],
    ['2027-09-15', 'irailaren 15a, asteazkena', 'asteazkenean, irailaren 15ean'],
    ['2027-10-31', 'urriaren 31, igandea', 'igandean, urriaren 31n'],
    ['2027-11-20', 'azaroaren 20a, larunbata', 'larunbatean, azaroaren 20an'],
    ['2028-12-25', 'abenduaren 25a, astelehena', 'astelehenean, abenduaren 25ean'],
  ]) assert.deepEqual([EU.fecha(fecha), EU.fecha(fecha, { en: true })], [suelta, dentro]);
  assert.deepEqual(['2027-01-09', '2025-01-09', '2030-01-09', '2031-01-09'].map(EU.mesYAno), ['2027ko urtarrila', '2025eko urtarrila', '2030eko urtarrila', '2031ko urtarrila']);
  assert.deepEqual([[0, 4], [5, 6], [1, 1], [0, 6], [1, 6]].map(([a, b]) => EU.dias(a, b)),
    ['Astelehenetik ostiralera', 'Larunbata eta igandea', 'Asteartea', 'Egunero', 'Asteartetik igandera']);
  assert.deepEqual([3, 20, 31, 50, 63, 99, 100].map(EU.enLetra), ['Hiru', 'Hogei', 'Hogeita hamaika', 'Berrogeita hamar', 'Hirurogeita hiru', 'Laurogeita hemeretzi', '100']);
});
caso('idiomas: fechas, números y precios en inglés y en francés', () => {
  assert.deepEqual(['2027-01-09', '2027-08-01'].map((f) => EN.fecha(f)), ['Saturday 9 January', 'Sunday 1 August']);
  assert.deepEqual(['2027-01-09', '2027-08-01'].map((f) => FR.fecha(f, { en: true })), ['samedi 9 janvier', 'dimanche 1er août']);
  assert.deepEqual([EN, FR].map((i) => i.mesYAno('2027-02-01')), ['February 2027', 'février 2027']);
  assert.deepEqual([[0, 4], [5, 6], [1, 1], [0, 6]].map(([a, b]) => EN.dias(a, b)), ['Monday to Friday', 'Saturday and Sunday', 'Tuesday', 'Every day']);
  assert.deepEqual([[0, 4], [5, 6], [1, 1], [0, 6]].map(([a, b]) => FR.dias(a, b)), ['Du lundi au vendredi', 'Samedi et dimanche', 'Mardi', 'Tous les jours']);
  assert.deepEqual([3, 20, 63, 100].map(EN.enLetra), ['Three', 'Twenty', 'Sixty-three', '100']);
  assert.deepEqual([21, 61, 70, 71, 77, 80, 81, 90, 91, 99].map(FR.enLetra), [
    'Vingt et un', 'Soixante et un', 'Soixante-dix', 'Soixante et onze', 'Soixante-dix-sept', 'Quatre-vingts', 'Quatre-vingt-un', 'Quatre-vingt-dix', 'Quatre-vingt-onze', 'Quatre-vingt-dix-neuf',
  ]);
  assert.deepEqual([crearIdioma('es'), EU, FR, EN].map((i) => i.euros(7.9)), ['7,90\u00a0€', '7,90\u00a0€', '7,90\u00a0€', '€7.90']);
  assert.deepEqual([FR, EN].map((i) => i.euros(32, { corto: true })), ['32\u00a0€', '€32']);
});
caso('idiomas: en francés, el espacio de delante de los signos dobles y de dentro de las comillas no parte la línea', () => {
  assert.equal(FR.campo({ es: 'x', fr: { texto: '« Oui ! » ; non ? 10 € : 20 %' } }).texto, '«\u00a0Oui\u00a0!\u00a0»\u00a0; non\u00a0? 10\u00a0€\u00a0: 20\u00a0%');
  assert.ok(CLAVES.every((clave) => !/ [:;!?»€%]|« /.test(FR.t(clave))));
  assert.equal(EN.campo({ es: 'x', en: { texto: 'So : what' } }).texto, 'So : what');
});
caso('idiomas: las fechas que escribe el navegador son las del servidor', () => {
  for (const i of [crearIdioma('es'), EU, EN, FR]) {
    const { patron, semana, dia, mes } = i.fechasDelNavegador();
    for (const fecha of ['2027-01-09', '2027-05-11', '2027-08-31', '2027-10-10', '2027-12-01']) {
      const d = new Date(`${fecha}T00:00:00Z`);
      const partes = { semana: semana[(d.getUTCDay() + 6) % 7], dia: dia[d.getUTCDate() - 1], mes: mes[d.getUTCMonth()] };
      assert.equal(patron.replace(/\{(\w+)\}/g, (_, p) => partes[p]), i.fecha(fecha, { en: true }));
    }
  }
});
caso('idiomas: a quien pide desde eu/ los errores le llegan en euskera, también los que no tienen texto propio', () => {
  const error = (cambios) => { try { solicitar(cambios); return null; } catch (e) { return mensajeEn(EU, e); } };
  assert.equal(error({ fecha: '2027-01-04' }), 'Eguna ezin da gaur baino lehenagokoa izan.');
  assert.equal(error({ comensales: 9 }), 'Taldeak 10 lagunetik gorakoak dira. Gutxiago bazarete, eskatu erreserba arrunta.');
  assert.equal(error({ email: 'x' }), eu.formularios.email_mal);
  assert.equal(error({ nombre: '' }), eu.formularios.revisa);
  const enOtro = (i, cambios) => { try { solicitar(cambios); return null; } catch (e) { return mensajeEn(i, e); } };
  assert.equal(enOtro(EN, { fecha: '2027-01-04' }), 'The date cannot be earlier than today.');
  assert.equal(enOtro(FR, { email: 'x' }), fr.formularios.email_mal);
});
caso('idiomas: la solicitud guarda su idioma, y las reservas a mano van en castellano si no se dice otra cosa', () => {
  assert.equal(nuevaSolicitud(PEDIDA, { id: 's', instante: AHORA, idioma: 'eu', grupos: { minimo: 10, menus: [{ ...MENU, id: 'm1' }] } }).idioma, 'eu');
  const menus = [{ ...MENU, id: 'm1', nombre: { es: 'Uno', eu: 'Bat', de: 'x', fr: { texto: 'Un', de: 'x' } } }];
  const pedirEn = (idioma) => nuevaSolicitud({ ...PEDIDA, menu: 'm1' }, { id: 's', instante: AHORA, idioma, grupos: { minimo: 10, menus } }).menu;
  assert.deepEqual(['eu', 'fr', 'en', 'es'].map((idioma) => pedirEn(idioma).nombre_traducido), ['Bat', 'Un', undefined, undefined]);
  assert.deepEqual([reserva().idioma, reserva({ idioma: 'eu' }).idioma], ['es', 'eu']);
  assert.deepEqual([reserva({ idioma: 'en' }).idioma, reserva({ idioma: 'fr' }).idioma], ['en', 'fr']);
  assert.throws(() => reserva({ idioma: 'de' }), { campo: 'idioma' });
  assert.equal(editarReserva(reserva({ idioma: 'eu' }), DATOS, AHORA).reserva.idioma, 'eu');
});

// ---------- Traducciones ----------
const bilingue = (castellano, euskera) => ({ es: castellano, eu: { texto: euskera, de: huella(castellano) } });
const FOTO = bilingue('Una foto', 'Argazki bat');
const PARTES = {
  carta: { ...CARTA, categorias: [{ ...CARTA.categorias[0], imagen: 'img/a.webp', imagen_alt: FOTO, platos: [{ ...CARTA.categorias[0].platos[0], nombre: bilingue('uno', 'bat') }] }] },
  galeria: { fotos: [{ id: 'a', imagen: 'img/a.webp', descripcion: FOTO }], solo_secciones: [], subidas: [] },
  textos: { presentacion: 'Hola', bloques: [{ imagen: 'img/a.webp', imagen_alt: FOTO, antetitulo: 'a', titulo: 'b', texto: 'c', visible: true }] },
  paginas: VACIAS, traducciones: { textos: {} },
};
const CONTEXTO = { emails: {}, ajustes: AJUSTES };
const verTexto = (partes, id, codigo = 'eu') => verTraducciones(codigo, partes, CONTEXTO).find((t) => t.id === id);
const cambiarTexto = (partes, id, cambio, codigo = 'eu') => ({ ...partes, ...traducir(codigo, partes, CONTEXTO, { [id]: { de: verTexto(partes, id).de, ...cambio } }) });
const cambiosEn = (partes, codigo = 'eu') => contarTraducciones(partes, PARTES, CONTEXTO)[codigo];
const PLATO = 'plato:uno.nombre';
caso('traducciones: todo empieza pendiente; se revisa, y al cambiar el castellano vuelve a pendiente y lo dice', () => {
  assert.equal(TRADUCCIONES.flatMap((codigo) => verTraducciones(codigo, PARTES, CONTEXTO)).filter((t) => t.revisado).length, 0);
  const revisado = cambiarTexto(PARTES, PLATO, { revisado: true });
  assert.deepEqual([verTexto(revisado, PLATO).revisado, cambiosEn(revisado)], [true, 1]);
  const cambiado = { ...revisado, carta: modificarPlato(revisado.carta, PARTES.carta, 'uno', { nombre: 'uno y medio' }) };
  const { texto, revisado: sigue, cambiado: aviso } = verTexto(cambiado, PLATO);
  assert.deepEqual([texto, sigue, aviso], ['bat', false, true]);
  const alDia = verTexto(cambiarTexto(cambiado, PLATO, { texto: 'bat eta erdi' }), PLATO);
  assert.deepEqual([alDia.cambiado, alDia.revisado], [false, false]); // Corregirlo quita el aviso; darlo por bueno es aparte.
});
caso('traducciones: deshacer un cambio deja los datos igual que lo publicado', () => {
  const vuelta = cambiarTexto(cambiarTexto(PARTES, PLATO, { texto: 'x', revisado: true }), PLATO, { texto: 'bat', revisado: false });
  assert.equal(JSON.stringify(vuelta.carta), JSON.stringify(PARTES.carta));
  assert.equal(otraTraduccion('carta', vuelta.carta, PARTES.carta), false);
  const fijo = cambiarTexto(cambiarTexto(PARTES, 'fijo:comun.carta', { revisado: true }), 'fijo:comun.carta', { revisado: false });
  assert.deepEqual(fijo.traducciones, { textos: {} });
});
caso('traducciones: una foto repetida se traduce una vez y cambia en todos sus sitios, y cuenta como un cambio', () => {
  const nuevas = cambiarTexto(PARTES, `foto:${huella('Una foto')}`, { texto: 'Beste bat' });
  assert.deepEqual([nuevas.carta.categorias[0].imagen_alt, nuevas.galeria.fotos[0].descripcion, nuevas.textos.bloques[0].imagen_alt].map((t) => t.eu.texto), Array(3).fill('Beste bat'));
  assert.equal(cambiosEn(nuevas), 1);
});
caso('traducciones: al elegir otra foto no se quedan las de la anterior', () => {
  const otra = { imagen: 'img/b.webp', descripcion: bilingue('Otra', 'Beste bat') };
  assert.deepEqual(cambiarBloque(PARTES.textos, 1, { imagen_alt: 'Otra' }, otra).bloques[0].imagen_alt, otra.descripcion);
  assert.equal(cambiarBloque(PARTES.textos, 1, { imagen_alt: 'Escrita a mano' }, otra).bloques[0].imagen_alt, 'Escrita a mano');
  assert.equal(cambiarBloque(PARTES.textos, 1, { imagen_alt: 'Una foto mejor' }).bloques[0].imagen_alt.eu.texto, 'Argazki bat');
});
caso('traducciones: no se pierden datos entre llaves, no se revisa lo vacío ni se da por bueno un castellano que ya es otro', () => {
  const mal = (id, cambio) => () => cambiarTexto(PARTES, id, cambio);
  assert.throws(mal('fijo:comun.o_llama', { texto: 'edo deitu' }), { campo: 'texto' });
  assert.throws(mal('fijo:comun.carta', { texto: '{bar}' }), { campo: 'texto' });
  assert.throws(mal('nosotros:presentacion', { revisado: true }), { campo: 'texto' });
  assert.throws(mal(PLATO, { texto: 'x'.repeat(81) }), { campo: 'texto' });
  assert.throws(mal(PLATO, { revisado: true, de: 'otro' }), { estado: 409 });
  assert.deepEqual(cambiarTexto(PARTES, PLATO, { texto: '' }).carta.categorias[0].platos[0].nombre, { es: 'uno' });
  assert.equal(verTexto(cambiarTexto(PARTES, 'fijo:comun.carta', { texto: '' }), 'fijo:comun.carta').texto, 'Karta'); // Vuelve al borrador.
});
caso('traducciones: el precio y el formato no arrastran una traducción que ya no vale', () => {
  const con = (formato) => ({ ...PARTES.carta, categorias: [{ ...PARTES.carta.categorias[0], platos: [{ ...PARTES.carta.categorias[0].platos[0], formato }] }] });
  const carta = con(bilingue('copa', 'kopa'));
  assert.deepEqual(modificarPlato(carta, carta, 'uno', { formato: 'jarra' }).categorias[0].platos[0].formato, { es: 'jarra' });
  assert.deepEqual(modificarPlato(carta, carta, 'uno', { precio: 2 }).categorias[0].platos[0].formato, bilingue('copa', 'kopa'));
});

caso('traducciones: cada idioma lleva su estado y sus cambios, y al cambiar el castellano vuelven a pendiente los tres', () => {
  let partes = PARTES;
  for (const [codigo, texto] of [['eu', 'bat'], ['en', 'one'], ['fr', 'un']]) partes = cambiarTexto(partes, PLATO, { texto, revisado: true }, codigo);
  partes = cambiarTexto(partes, 'fijo:comun.carta', { texto: 'La carte' }, 'fr');
  assert.deepEqual(contarTraducciones(partes, PARTES, CONTEXTO), { eu: 1, en: 1, fr: 2 });
  assert.deepEqual(Object.values(contarRevisados(partes, CONTEXTO)).map((c) => c.revisados), [1, 1, 1]);
  assert.deepEqual(partes.traducciones.textos, { 'fijo:comun.carta': { fr: { texto: 'La carte', de: huella('Carta') } } });
  assert.deepEqual(Object.keys(partes.carta.categorias[0].platos[0].nombre), ['es', 'eu', 'en', 'fr']);
  const cambiado = { ...partes, carta: modificarPlato(partes.carta, PARTES.carta, 'uno', { nombre: 'uno y medio' }) };
  assert.deepEqual(TRADUCCIONES.map((c) => verTexto(cambiado, PLATO, c)).map((t) => [t.texto, t.revisado, t.cambiado]), [['bat', false, true], ['one', false, true], ['un', false, true]]);
  const sinUna = cambiarTexto(partes, PLATO, { texto: '' }, 'en').carta.categorias[0].platos[0].nombre;
  assert.deepEqual(Object.keys(sinUna), ['es', 'eu', 'fr']);
});
caso('traducciones: lo guardado cuando solo había euskera se lee igual, y se pasa a la forma de ahora', () => {
  const antes = { es: 'uno', eu: 'bat', de: huella('uno'), revisado: true };
  const viejas = { ...PARTES, carta: { ...PARTES.carta, categorias: [{ ...PARTES.carta.categorias[0], platos: [{ ...PARTES.carta.categorias[0].platos[0], nombre: antes }] }] } };
  const { texto, revisado, cambiado } = verTexto(viejas, PLATO);
  assert.deepEqual([texto, revisado, cambiado, verTexto(viejas, PLATO, 'en').texto], ['bat', true, false, '']);
  assert.deepEqual(alDia(antes), { es: 'uno', eu: { texto: 'bat', de: huella('uno'), revisado: true } });
  assert.deepEqual(EU.campo(antes), EU.campo(alDia(antes)));
  assert.equal(EN.campo(antes).marca, ' lang="es"');
  const { es: _, ...suelto } = antes;
  assert.deepEqual(validarTraducciones({ textos: { 'fijo:comun.carta': suelto } }).textos, { 'fijo:comun.carta': { eu: { texto: 'bat', de: huella('uno'), revisado: true } } });
  assert.deepEqual(resumirTraducciones({ textos: { x: suelto } }, { textos: {} }).filter(Boolean), ['Cambiaría un texto en euskera: bat.']);
  assert.deepEqual(validarPublicos({ ...AJUSTES, idiomas: { euskera: true } }).idiomas, { eu: true, en: false, fr: false });
  assert.deepEqual(validarPublicos({ ...AJUSTES, idiomas: undefined }).idiomas, { eu: false, en: false, fr: false });
  assert.throws(() => cambiarPublicos(AJUSTES, 'idiomas', { en: 'sí' }), { campo: 'en' });
});

// ---------- Avisos de Telegram ----------
const TOKEN = '123456789:AAFalso_falso-FALSOfalsoFALSOfalso12'; // Inventado.
const AVISOS = { activo: true, token: TOKEN, chat: '-1001234567890', reserva_nueva: true, cancelacion: true, hay_sitio: false, solicitud_grupo: false };
caso('telegram: token y chat se comprueban, y el error no repite lo escrito', () => {
  const guardado = validarTelegram(AVISOS);
  assert.equal(guardado.token, TOKEN);
  assert.equal(validarTelegram({ ...AVISOS, token: '' }, guardado).token, TOKEN); // Vacío: vale el que había.
  for (const token of ['hola', `${TOKEN}/../x`, `${TOKEN}?a=1`, '123456789', `${TOKEN} x`]) {
    assert.throws(() => validarTelegram({ ...AVISOS, token }), (e) => e.campo === 'token' && !e.message.includes(token));
  }
  for (const chat of ['@canal', '12a', '-', '0', '']) assert.throws(() => validarTelegram({ ...AVISOS, chat }), { campo: 'chat' });
  assert.throws(() => validarTelegram({ ...AVISOS, token: '' }), { campo: 'token' });
  assert.throws(() => validarTelegram({ ...AVISOS, reserva_nueva: false, cancelacion: false }), { campo: 'reserva_nueva' });
  assert.equal(validarTelegram({ ...AVISOS, activo: false, token: '', chat: '' }).activo, false);
});
caso('telegram: el panel solo ve el final del token', () => {
  const vista = vistaTelegram(validarTelegram(AVISOS), null);
  assert.equal(vista.token_final, 'so12');
  assert.ok(!JSON.stringify(vista).includes('AAFalso'));
  assert.equal(vistaTelegram(TELEGRAM_INICIAL, null).token_final, null);
  assert.deepEqual(['reserva_nueva', 'hay_sitio'].map((t) => quiereAviso(validarTelegram(AVISOS), t)), [true, false]);
});
caso('telegram: el mensaje lleva lo justo, sin contacto, apellidos ni comentario', () => {
  const pedida = reserva({ nombre: 'Maite Etxeberria', telefono: '600 111 222', email: 'maite@ejemplo.com', comentario: 'alergia', estado: 'pendiente' });
  assert.equal(avisoReservaNueva(pedida), 'Reserva nueva, sin responder\nSábado 9 de enero, cena, 21:00\n2 personas, Maite\nÁbrela en el panel.');
  for (const texto of [avisoReservaNueva(pedida), avisoCancelacion(pedida), avisoHaySitio([pedida]), avisoHaySitio([pedida, pedida])]) {
    assert.ok(!/600|@|Etxeberria|alergia/.test(texto));
  }
  assert.deepEqual(['600111222 Ana', 'ana@x.com', 'Ana-Belén Ruiz', '', "N'Diaye"].map(nombreDePila), ['sin nombre', 'sin nombre', 'Ana-Belén', 'sin nombre', "N'Diaye"]);
  assert.ok(avisoHaySitio(Array(40).fill(pedida)).length <= 600);
});
caso('telegram: hay sitio se avisa solo cuando cambia', () =>
  assert.deepEqual(conSitioNuevo({ a: false, b: true, c: false }, { a: true, b: true, c: false, nueva: true }), ['a']));

// ---------- Estadísticas ----------
// Ocho reservas en la semana del cambio de año, con las cuentas hechas a mano.
const MESA = { servicio: 'cena', comensales: 2, nombre: 'Ane', telefono: '', email: '', comentario: '', origen: 'bar', estado: 'aceptada', peso: 1, creada: '2026-12-28T09:00:00.000Z' };
const mesa = (id, fecha, hora, cambios = {}) => ({ ...MESA, id, fecha, hora, ...cambios });
const SEMANA = [
  mesa('a', '2026-12-28', '14:00', { servicio: 'comida', telefono: '600 111 222', origen: 'web', asistencia: 'vino', respondida: '2026-12-28T09:30:00.000Z' }),
  mesa('b', '2026-12-28', '21:00', { comensales: 4, peso: 0.5, telefono: '611000000', asistencia: 'no_presentado' }),
  mesa('c', '2026-12-31', '21:45', { comensales: 10, telefono: '+34600111222', origen: 'web', asistencia: 'vino', respondida: '2026-12-28T10:30:00.000Z' }),
  mesa('d', '2026-12-31', '22:00', { estado: 'cancelada', peso: null, cancelada_por: 'cliente' }),
  mesa('e', '2027-01-02', '21:00', { comensales: 3, estado: 'rechazada', peso: null, origen: 'web', respondida: '2026-12-28T13:00:00.000Z' }),
  mesa('f', '2027-01-02', '13:45', { servicio: 'comida', comensales: 1 }),
  mesa('g', '2027-01-03', '21:00', { estado: 'caducada', peso: null, origen: 'web' }),
  mesa('h', '2027-01-03', '14:00', { servicio: 'comida', estado: 'cancelada', peso: null, cancelada_por: 'cliente', de_espera: true }),
];
const AFORO = { limites: { normal: 10, aforo: { '2026-12-31 cena': 20 } }, cierres: [{ id: 'k', desde: '2027-01-01', hasta: '2027-01-01', que: 'dia', motivo: '' }], horario: null };
const calcular = (reservas, desde, hasta, mas = {}) => calcularEstadisticas({ reservas, contexto: AFORO, periodo: { desde, hasta }, instante: AHORA, ...mas });
const sinNaN = (e) => assert.ok(!/NaN|Infinity/.test(JSON.stringify(e, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? 'NaN' : v))));

caso('estadísticas: las cifras de una semana conocida, a caballo de dos años', () => {
  const e = calcular(SEMANA, '2026-12-28', '2027-01-03', { solicitudes: [{ id: 's', reserva: 'c' }, { id: 't', reserva: null }] });
  const { aceptadas, comensales, ocupacion, cancelaciones, ausencias, respuesta, clientes } = e.cifras;
  assert.equal(e.total, 8);
  assert.equal(e.pocas, true);
  assert.equal(e.anterior, null);
  assert.equal(aceptadas.valor, 4);
  assert.equal(comensales.valor, 13); // 2 + 10 + 1: quien no se presentó no cuenta.
  assert.deepEqual([ocupacion.valor, ocupacion.casos], [8.3, 12]); // (20 + 20 + 50 + 10) / 12: siete días menos el cerrado.
  assert.deepEqual([cancelaciones.valor, cancelaciones.casos], [20, 5]); // Salir de la espera no es cancelar.
  assert.deepEqual([ausencias.valor, ausencias.casos], [33.3, 3]);
  assert.deepEqual([respuesta.valor, respuesta.mediana, respuesta.casos], [120, 90, 3]); // 30, 90 y 240 minutos.
  assert.deepEqual([clientes.valor, clientes.casos, clientes.repiten, clientes.sin_identificar], [1, 1, 0, 1]);
  assert.deepEqual(e.por_dia.tramos.map((t) => [t.desde.slice(5), t.comida, t.cena]),
    [['12-28', 2, 0], ['12-29', 0, 0], ['12-30', 0, 0], ['12-31', 0, 10], ['01-01', 0, 0], ['01-02', 1, 0], ['01-03', 0, 0]]);
  assert.deepEqual(e.horas.map((h) => [h.hora, h.total]), [['13:30', 1], ['14:00', 2], ['21:00', 3], ['21:30', 1], ['22:00', 1]]);
  assert.deepEqual(e.origenes.map((o) => o.total), [1, 2, 0, 1]); // web, bar, espera, grupos
  assert.deepEqual(e.tamanos.map((t) => t.total), [2, 1, 0, 1]);
  assert.deepEqual(e.rejilla.find((c) => c.dia === 3 && c.servicio === 'cena'), { dia: 3, servicio: 'cena', casos: 1, ocupacion: 50 });
  assert.equal(e.rejilla.find((c) => c.dia === 4 && c.servicio === 'cena').ocupacion, null); // El viernes estuvo cerrado.
  assert.deepEqual(e.clientes, [{ nombre: 'Ane', visitas: 2, comensales: 12, ultima: '2026-12-31' }]);
  assert.deepEqual(e.sin_atender.map((d) => [d.fecha, d.rechazadas, d.caducadas, d.comensales]), [['2027-01-02', 1, 0, 3], ['2027-01-03', 0, 1, 2]]);
});
caso('estadísticas: sin reservas y con una sola, sin dividir por cero', () => {
  const nada = calcular([], '2026-12-28', '2027-01-03');
  sinNaN(nada);
  assert.equal(nada.total, 0);
  assert.deepEqual(['ocupacion', 'cancelaciones', 'ausencias', 'respuesta'].map((c) => nada.cifras[c].valor), [null, null, null, null]);
  const una = calcular([SEMANA[0]], '2026-12-28', '2026-12-28');
  sinNaN(una);
  assert.deepEqual([una.cifras.aceptadas.valor, una.cifras.ocupacion.valor, una.cifras.ausencias.valor], [1, 10, 0]); // 20 % en la comida y 0 % en la cena.
});
caso('estadísticas: hoy solo cuenta lo que ya ha pasado', () => {
  const hoy = [mesa('x', '2027-01-05', '12:30', { servicio: 'comida' }), mesa('y', '2027-01-05', '21:00')]; // Son las 13:00.
  const e = calcular(hoy, '2027-01-05', '2027-01-05');
  assert.deepEqual([e.cifras.aceptadas.valor, e.cifras.comensales.valor, e.cifras.ocupacion.valor], [2, 2, null]);
  const tarde = calcular(hoy, '2027-01-05', '2027-01-05', { instante: new Date('2027-01-05T16:00:00Z') });
  assert.deepEqual([tarde.cifras.ocupacion.valor, tarde.cifras.ocupacion.casos], [20, 1]); // La comida ya ha acabado; la cena, no.
});
caso('estadísticas: el cambio de hora no quita ni añade días ni minutos', () => {
  assert.equal(contarDias('2026-10-24', '2026-10-26'), 3);
  assert.equal(contarDias('2027-03-27', '2027-03-29'), 3);
  // De las 02:30 de verano a las 02:30 de invierno pasa una hora.
  const r = mesa('x', '2026-10-25', '21:00', { origen: 'web', creada: '2026-10-25T00:30:00.000Z', respondida: '2026-10-25T01:30:00.000Z' });
  const e = calcular([r], '2026-10-24', '2026-10-26');
  assert.equal(e.cifras.respuesta.valor, 60);
  assert.deepEqual(e.por_dia.tramos.map((t) => t.cena), [0, 2, 0]);
  assert.deepEqual([e.cifras.ocupacion.casos, e.cifras.ocupacion.valor], [4, 5]); // Desde el 25, el primer día con reservas.
});
caso('estadísticas: compara con los mismos días de antes, y distingue quién repite', () => {
  const antes = mesa('z', '2026-12-22', '21:00', { telefono: '600111222', comensales: 5, creada: '2026-12-20T09:00:00.000Z' });
  const e = calcular([...SEMANA, antes], '2026-12-28', '2027-01-03');
  assert.deepEqual(e.anterior, { desde: '2026-12-21', hasta: '2026-12-27', incompleto: false });
  assert.deepEqual(e.cifras.comensales.antes, { valor: 5, casos: 1 });
  assert.equal(e.cifras.ausencias.antes, null); // Nada marcado entonces.
  assert.deepEqual([e.cifras.clientes.valor, e.cifras.clientes.repiten], [0, 1]);
  assert.equal(calcular([...SEMANA, { ...antes, creada: '2026-12-22T09:00:00.000Z' }], '2026-12-28', '2027-01-03').anterior.incompleto, true);
});
caso('estadísticas: periodos y sus límites', () => {
  assert.deepEqual(leerPeriodo({}, AHORA), { desde: '2026-12-07', hasta: '2027-01-05' });
  assert.deepEqual(leerPeriodo({ periodo: '7' }, AHORA), { desde: '2026-12-30', hasta: '2027-01-05' });
  assert.deepEqual(leerPeriodo({ periodo: 'ano' }, AHORA), { desde: '2027-01-01', hasta: '2027-01-05' });
  assert.deepEqual(leerPeriodo({ periodo: 'meses' }, new Date('2027-05-31T12:00:00Z')), { desde: '2027-03-01', hasta: '2027-05-31' });
  assert.equal(leerPeriodo({ periodo: '7' }, new Date('2027-01-05T23:30:00Z')).hasta, '2027-01-06'); // En Madrid ya es mañana.
  assert.throws(() => leerPeriodo({ desde: '2027-01-01', hasta: '2027-01-06' }, AHORA), { campo: 'hasta' });
  assert.throws(() => leerPeriodo({ desde: '2027-01-03', hasta: '2027-01-01' }, AHORA), { campo: 'hasta' });
  assert.throws(() => leerPeriodo({ desde: '2020-01-01', hasta: '2027-01-01' }, AHORA), { campo: 'desde' });
  assert.throws(() => leerPeriodo({ desde: '2027-02-30', hasta: '' }, AHORA), { campo: 'desde' });
  assert.throws(() => leerPeriodo({ periodo: 'constructor' }, AHORA), { campo: 'periodo' });
  const largo = calcular(SEMANA, '2026-09-01', '2027-01-03');
  assert.equal(largo.por_dia.cada, 'semana');
  assert.equal(largo.por_dia.tramos.reduce((n, t) => n + t.comida + t.cena, 0), 13);
});
caso('estadísticas: el CSV lleva solo el periodo, sin comentarios, y neutraliza las fórmulas', () => {
  const csv = reservasEnCsv([mesa('x', '2027-01-02', '21:00', { nombre: '=1+1', telefono: '+34600', peso: 0.5, comensales: 3, comentario: 'alergia' }), ...SEMANA.slice(0, 3)],
    { desde: '2027-01-01', hasta: '2027-01-03' });
  assert.ok(csv.startsWith('\uFEFFFecha;Servicio;Hora;Comensales;Plazas;Nombre;'));
  assert.equal(csv.trim().split('\r\n').length, 2);
  assert.ok(csv.includes("02/01/2027;Cena;21:00;3;1,5;'=1+1;'+34600;"));
  assert.ok(!csv.includes('alergia'));
});
caso('estadísticas: al responder se apunta cuándo, solo la primera vez, y si venía de la espera', () => {
  const pedida = { ...reserva({ estado: 'pendiente' }), origen: 'web' };
  const uno = decidirReserva(pedida, { estado: 'rechazada' }, AHORA);
  assert.equal(uno.respondida, AHORA.toISOString());
  const dos = decidirReserva(decidirReserva(uno, { estado: 'pendiente' }, new Date()), { estado: 'aceptada', peso: 1 }, new Date());
  assert.equal(dos.respondida, AHORA.toISOString());
  const deEspera = decidirReserva({ ...pedida, estado: 'en_espera' }, { estado: 'aceptada', peso: 1 }, AHORA);
  assert.deepEqual([deEspera.tras_espera, deEspera.respondida], [true, undefined]); // Lo que se tarda en tener sitio no es tardar en responder.
});

// ---------- Fuera de carta ----------
const SUGERENCIA = { nombre: 'Rodaballo', descripcion: 'A la brasa', precio: 24, cuando: 'hoy' };
let cuenta = 0;
const sugerir = (lista, cambios = {}, instante = AHORA) => anadirSugerencia(lista, { ...SUGERENCIA, ...cambios }, { id: `s${cuenta += 1}`, instante });
const seVeEn = (lista, momento) => conSugerencias(CARTA_VACIA, 'carta.html', lista, diaEnMadrid(momento)) !== CARTA_VACIA;
const diaEnMadrid = (momento) => new Date(momento).toLocaleDateString('sv-SE', { timeZone: 'Europe/Madrid' });
const CARTA_VACIA = '<main>\n  <!-- Este bloque lo escribe tools/generar-carta.mjs -->\n</main>\n';
caso('fuera de carta: solo hoy, hasta la medianoche de Madrid', () => {
  const lista = sugerir([]); // Es martes 5.
  assert.ok(seVeEn(lista, '2027-01-05T22:59:00Z')); // 23:59
  assert.ok(!seVeEn(lista, '2027-01-05T23:00:00Z')); // 00:00
  // En verano, la medianoche de Madrid son las 22:00 en UTC.
  const verano = sugerir([], {}, new Date('2027-07-06T21:59:00Z'));
  assert.equal(verano[0].hasta, '2027-07-06');
  assert.ok(!seVeEn(verano, '2027-07-06T22:00:00Z'));
});
caso('fuera de carta: hasta un día, incluido, y algunos días de la semana', () => {
  const [hasta] = sugerir([], { cuando: 'hasta', hasta: '2027-01-07' });
  assert.deepEqual(['2027-01-04', '2027-01-05', '2027-01-07', '2027-01-08'].map((d) => seOfrece(hasta, d)), [false, true, true, false]);
  const [jueves] = sugerir([], { cuando: 'dias', dias: [3] });
  assert.deepEqual(['2027-01-05', '2027-01-07', '2027-01-08', '2028-06-01'].map((d) => seOfrece(jueves, d)), [false, true, false, true]);
  const lista = sugerir([], { cuando: 'dias', dias: [3], hasta: '2027-01-13' });
  assert.deepEqual([activas(lista, '2027-01-07').length, activas(lista, '2027-01-08').length], [1, 0]); // El jueves 14 ya no entra.
  assert.throws(() => sugerir([], { cuando: 'dias', dias: [3], hasta: '2027-01-06' }), { campo: 'hasta' });
  for (const dias of [[], [7], ['3'], undefined]) assert.throws(() => sugerir([], { cuando: 'dias', dias }), { campo: 'dias' });
  assert.throws(() => sugerir([], { cuando: 'hasta', hasta: '2027-01-04' }), { campo: 'hasta' });
  assert.throws(() => sugerir([], { cuando: 'hasta' }), { campo: 'hasta' });
  assert.throws(() => sugerir([], { cuando: 'siempre' }), { campo: 'cuando' });
});
caso('fuera de carta: repetir, retirar y el máximo a la vez', () => {
  const ayer = sugerir([], { alergenos: ['pescado'], revisado: true }, new Date('2027-01-04T12:00:00Z'));
  assert.equal(verSugerencias(ayer, AHORA).anteriores.length, 1);
  const otraVez = repetirSugerencia(ayer, ayer[0].id, AHORA);
  assert.equal(otraVez.length, 1);
  assert.deepEqual([otraVez[0].desde, otraVez[0].revisado, verSugerencias(otraVez, AHORA).hoy.length], ['2027-01-05', true, 1]);
  assert.throws(() => repetirSugerencia(otraVez, otraVez[0].id, AHORA), { estado: 409 });
  const retirada = retirarSugerencia(otraVez, otraVez[0].id, AHORA);
  assert.deepEqual([verSugerencias(retirada, AHORA).hoy.length, verSugerencias(retirada, AHORA).anteriores.length], [0, 1]);
  assert.equal(verSugerencias(repetirSugerencia(retirada, retirada[0].id, AHORA), AHORA).hoy.length, 1);
  let llena = ayer;
  for (let i = 0; i < MAXIMO_ACTIVAS; i += 1) llena = sugerir(llena);
  assert.throws(() => sugerir(llena), { estado: 409 });
  assert.throws(() => repetirSugerencia(llena, ayer[0].id, AHORA), { estado: 409 });
  let vieja = [];
  for (let i = 0; i < 60; i += 1) vieja = sugerir(vieja, {}, new Date(AHORA.getTime() + i * 864e5));
  assert.equal(vieja.length, 41); // La de hoy y las 40 últimas.
});
caso('fuera de carta: sin revisar no dice nada de alérgenos, y todo va escapado', () => {
  const pagina = (cambios) => conSugerencias(CARTA_VACIA, 'carta.html', sugerir([], cambios), '2027-01-05');
  assert.ok(!/contiene|alérgenos/i.test(pagina({ alergenos: ['pescado'] })));
  assert.ok(pagina({ alergenos: ['pescado'], revisado: true }).includes('Contiene: pescado'));
  assert.ok(pagina({ revisado: true }).includes('Sin ninguno de los 14'));
  const malo = pagina({ nombre: '<script>alert(1)</script>', descripcion: '<!-- fuera-de-carta:fin -->' });
  assert.ok(!malo.includes('<script') && malo.includes('&lt;script&gt;'));
  assert.equal(conSugerencias(malo, 'carta.html', [], '2027-01-05'), CARTA_VACIA); // Al quitarla no queda ni rastro.
  assert.throws(() => pagina({ alergenos: ['nada'] }), { campo: 'alergenos' });
  assert.throws(() => pagina({ precio: 0 }), { campo: 'precio' });
});
caso('fuera de carta: las traducciones, con el mismo estado que los platos', () => {
  const sugerencias = sugerir([]);
  const id = `sugerencia:${sugerencias[0].id}.nombre`;
  const { sugerencias: [traducida] } = traducir('eu', { sugerencias, traducciones: { textos: {} } }, CONTEXTO, { [id]: { texto: 'Erreboiloa', revisado: true, de: huella('Rodaballo') } });
  assert.deepEqual(traducida.nombre, { es: 'Rodaballo', eu: { texto: 'Erreboiloa', de: huella('Rodaballo'), revisado: true } });
  const i = crearIdioma('eu');
  const enEu = conSugerencias(CARTA_VACIA, 'carta.html', [traducida], '2027-01-05', i);
  assert.ok(enEu.includes('<h3>Erreboiloa</h3>') && enEu.includes('<p lang="es">A la brasa</p>'));
  const [cambiada] = cambiarSugerencia([traducida], traducida.id, { ...SUGERENCIA, nombre: 'Lubina' }, AHORA);
  const [ficha] = verTraducciones('eu', { sugerencias: [cambiada], traducciones: { textos: {} } }, CONTEXTO).filter((t) => t.id === id);
  assert.deepEqual([ficha.texto, ficha.revisado, ficha.cambiado], ['Erreboiloa', false, true]);
});
caso('fuera de carta: poner la web al día no escribe si no hay cambios', () => {
  const paginas = { 'carta.html': CARTA_VACIA.replaceAll('\n', '\r\n'), 'index.html': '<main>\n    <section class="la-carta contenedor" x>\n</main>\n' };
  let escrituras = 0;
  const lista = sugerir([]);
  const almacen = {
    leerSugerencias: () => lista, leerTraducciones: () => ({ textos: {} }), leerAjustes: () => AJUSTES, leerPaginas: ([p]) => ({ [p]: paginas[p] ?? null }),
    guardarPagina: (p, html) => { escrituras += 1; paginas[p] = html; },
  };
  const antes = { ...paginas };
  assert.deepEqual([ponerSugerenciasAlDia(almacen, AHORA), ponerSugerenciasAlDia(almacen, AHORA), escrituras], [true, false, 2]);
  assert.ok(paginas['carta.html'].includes('Rodaballo') && !/[^\r]\n/.test(paginas['carta.html']));
  assert.ok(paginas['index.html'].includes('Rodaballo'));
  assert.equal(ponerSugerenciasAlDia(almacen, new Date('2027-01-05T23:00:00Z')), true);
  assert.deepEqual(paginas, antes);
});

// ---------- Códigos QR ----------
// El ejemplo de la norma (ISO/IEC 18004, anexo I): "01234567" en la versión 1, nivel M, máscara 2. La norma lo escribe en modo
// numérico, así que se parte de sus códigos; la matriz coincide con la de dos codificadores independientes (segno y python-qrcode).
const DATOS_NORMA = [0x10, 0x20, 0x0c, 0x56, 0x61, 0x80, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11, 0xec, 0x11];
const MATRIZ_NORMA = [
  '#######..#.##.#######',
  '#.....#..####.#.....#',
  '#.###.#.#.....#.###.#',
  '#.###.#.##....#.###.#',
  '#.###.#.#.###.#.###.#',
  '#.....#.#...#.#.....#',
  '#######.#.#.#.#######',
  '........#..##........',
  '#.#####..#..#.#####..',
  '...#.#.##.#.#..#.##..',
  '..#...##.#.#.#..#####',
  '....#....#.....####..',
  '...######..#.#..#....',
  '........#.#####..##..',
  '#######..##.#.##.....',
  '#.....#.#.#####...#.#',
  '#.###.#.#...#..#.##..',
  '#.###.#.##..#..#.....',
  '#.###.#.#.##.#..#.#..',
  '#.....#........##.##.',
  '#######.####.#..#.#..',
];
const enTexto = (matriz) => matriz.map((fila) => fila.map((v) => (v ? '#' : '.')).join(''));
caso('qr: la corrección, el formato, la versión y la matriz del ejemplo de la norma', () => {
  assert.deepEqual(correccion(DATOS_NORMA, 10), [0xa5, 0x24, 0xd4, 0xc1, 0xed, 0x36, 0xc7, 0x87, 0x2c, 0x55]);
  assert.equal(formato(5), 0b100000011001110);
  assert.equal(informacionVersion(7), 0b000111110010010100);
  assert.deepEqual(enTexto(colocar(entrelazar(DATOS_NORMA, 1), 1, 2)), MATRIZ_NORMA);
});
caso('qr: cada versión admite lo que dice la norma, y más de eso no cabe', () => {
  assert.deepEqual(Array.from({ length: 10 }, (_, i) => capacidad(i + 1)), [14, 26, 42, 62, 84, 106, 122, 152, 180, 213]);
  for (let v = 1; v <= 10; v += 1) {
    const { version, matriz } = codificarQr('a'.repeat(capacidad(v)));
    assert.deepEqual([version, matriz.length, matriz[0].length], [v, 17 + 4 * v, 17 + 4 * v]);
  }
  assert.throws(() => codificarQr('a'.repeat(214)), /No cabe/);
});
caso('qr: se elige la máscara con menos puntos, y el trazo pinta solo los oscuros', () => {
  const elegido = codificarQr('https://www.elpalante.example/carta.html?mesa=80');
  const todas = Array.from({ length: 8 }, (_, mascara) => codificarQr('https://www.elpalante.example/carta.html?mesa=80', { mascara }).puntos);
  assert.equal(elegido.puntos, Math.min(...todas));
  const area = [...trazoQr(elegido.matriz).matchAll(/h(\d+)v1/g)].reduce((suma, [, n]) => suma + Number(n), 0);
  assert.equal(area, elegido.matriz.flat().filter(Boolean).length);
});
caso('qr: la dirección pública se comprueba y se deja limpia; sin ella no hay códigos', () => {
  const con = (direccion) => validarMesas({ direccion, numero: 3, nombres: {} }).direccion;
  assert.equal(con(' https://www.ejemplo.com/ '), 'https://www.ejemplo.com');
  assert.equal(con('https://usuario.ejemplo.com/bar/index.html'), 'https://usuario.ejemplo.com/bar');
  assert.match(con('https://www.cañón.es'), /^https:\/\/www\.xn--[a-z0-9-]+\.es$/);
  for (const mala of ['www.ejemplo.com', 'ftp://ejemplo.com', 'http://localhost:8000', 'http://127.0.0.1:8000', 'https://a.com/?x=1', 'https://a.com/#x', 'https://u:c@a.com', 'https://bar', 'javascript:alert(1)']) {
    assert.throws(() => con(mala), (e) => e.campo === 'direccion', mala);
  }
  assert.match(faltaParaQr(MESAS_INICIALES), /dirección pública/);
  assert.throws(() => tarjetasDeMesas(MESAS_INICIALES), (e) => e.estado === 409);
  for (const numero of [0, 81, 2.5, '3']) assert.throws(() => validarMesas({ direccion: '', numero, nombres: {} }), (e) => e.campo === 'numero');
});
caso('qr: una tarjeta por mesa, con su nombre propio si lo tiene y como mucho en castellano y en euskera', () => {
  const mesas = validarMesas({ direccion: 'https://a.com', numero: 10, nombres: { 2: ' Barra <1> ', 4: '', 80: 'Ya no cabe' } });
  assert.deepEqual(mesas.nombres, { 2: 'Barra <1>' });
  assert.deepEqual(tarjetasDeMesas(mesas)[1], { numero: 2, nombre: 'Barra <1>', url: 'https://a.com/carta.html?mesa=2' });
  const hoja = (eu, en = false) => htmlHojaMesas(mesas, { ...AJUSTES, idiomas: { eu, en, fr: en } });
  assert.equal(hoja(false).match(/<svg class="qr"/g).length, 10);
  assert.equal(hoja(false).match(/<section class="hoja">/g).length, 2);
  assert.ok(hoja(false).includes('EL BAR') && hoja(false).includes('Barra &lt;1&gt;') && hoja(false).includes('>Mesa 3<') && !hoja(false).includes('mahaia'));
  assert.ok(hoja(true).includes('>Mesa 3 <span aria-hidden="true">·</span> 3. mahaia<') && hoja(true).includes('Karta'));
  assert.equal(hoja(true, true), hoja(true)); // Con cuatro idiomas la tarjeta no se llena.
  assert.equal(hoja(false, true), hoja(false));
});

// ---------- Publicación programada ----------
const VIERNES = { fecha: '2027-01-08', hora: '09:00' };
caso('programar: ni en el pasado, ni dos a la vez, ni sin cambios, ni a una hora que no existe', () => {
  const poner = (datos, estado = SIN_PROGRAMAR, cambios = 1) => programar(estado, { ...VIERNES, ...datos }, { instante: AHORA, cambios });
  assert.deepEqual(poner().programada, { ...VIERNES, creada: AHORA.toISOString() });
  assert.throws(() => poner({ fecha: '2027-01-04' }), (e) => e.campo === 'fecha');
  assert.throws(() => poner({ fecha: '2027-01-05', hora: '13:00' }), (e) => e.campo === 'hora'); // Ahora mismo, en Madrid.
  assert.ok(poner({ fecha: '2027-01-05', hora: '13:01' }).programada);
  assert.throws(() => poner({ fecha: '2027-03-28', hora: '02:30' }), /no existe/); // Se adelanta el reloj.
  assert.throws(() => poner({ fecha: '2027-02-30' }), (e) => e.campo === 'fecha');
  assert.throws(() => poner({ fecha: '2028-02-01' }), /un año/);
  assert.throws(() => poner({}, poner()), (e) => e.estado === 409);
  assert.throws(() => poner({}, SIN_PROGRAMAR, 0), /No hay cambios/);
  assert.equal(cancelarProgramada(poner()).programada, null);
  assert.throws(() => cancelarProgramada(SIN_PROGRAMAR), (e) => e.estado === 404);
});
caso('programar: toca a su hora de Madrid, en invierno y en verano', () => {
  assert.equal(yaToca(VIERNES, new Date('2027-01-08T07:59:59Z')), false);
  assert.equal(yaToca(VIERNES, new Date('2027-01-08T08:00:00Z')), true);
  assert.equal(yaToca({ fecha: '2027-07-08', hora: '09:00' }, new Date('2027-07-08T07:00:00Z')), true);
  assert.equal(yaToca(null, AHORA), false);
});
// Un almacén en memoria con lo justo para publicar. Las fotos son las del repo.
function almacenDePrueba() {
  const vacias = { grupos: PAGINA_VACIA, agenda: { visible: false, titulo: '', presentacion: '', entradas: [] }, bonos: PAGINA_BONOS_VACIA };
  const web = { ajustes: AJUSTES, textos: { presentacion: 'Hola', bloques: [] }, galeria: { fotos: [], solo_secciones: [] }, paginas: vacias, traducciones: { textos: {} } };
  const borradores = {};
  let estado = SIN_PROGRAMAR;
  let publicadas = 0;
  let fallo = null;
  const registro = [];
  return {
    // Sin historial: deshacer se comprueba con ficheros de verdad, en comprobar-panel.mjs.
    registro, anadirRegistro: (entrada) => registro.push(entrada), leerTrabajadores: () => [], leerHistorial: () => [], leerPublicado: () => ({ galeria: '{}' }),
    guardarVersion: () => 'v', apartarFotos: () => [], borrarVersion: () => {},
    web, borradores, cuantas: () => publicadas, estropear: (error) => { fallo = error; },
    leerPublicada: () => CARTA_DE_PRUEBA, leerAjustes: () => web.ajustes, leerTextos: () => web.textos, leerGaleria: () => web.galeria, leerPropias: () => web.paginas,
    leerTraducciones: () => web.traducciones, leerEmails: () => ({}), leerSugerencias: () => [], leerPaginas: () => ({ 'js/comun.js': '/* textos:inicio */\n/* textos:fin */' }),
    leerBorrador: (parte) => borradores[parte] ?? null, guardarBorrador: (parte, b) => { borradores[parte] = b; }, borrarBorrador: (parte) => { delete borradores[parte]; },
    borrarFotos: () => {}, leerProgramacion: () => estado, guardarProgramacion: (nuevo) => { estado = nuevo; },
    publicar: ({ ajustes }) => { if (fallo) throw fallo; publicadas += 1; web.ajustes = ajustes; },
  };
}
const CARTA_DE_PRUEBA = { bar: 'El Bar', moneda: 'EUR', categorias: [{ id: 'uno', nombre: 'Uno', imagen: null, imagen_alt: '', platos: [{ id: 'p', nombre: 'Plato', descripcion: '', precio: 3, formato: '', disponible: true }] }] };
const PAGINA_VACIA = { visible: false, titulo: '', presentacion: '', imagen: null, imagen_alt: '', menus: [], condiciones: '', minimo: 10 };
const PAGINA_BONOS_VACIA = { visible: false, titulo: '', presentacion: '', imagen: null, imagen_alt: '', bonos: [], como: '', condiciones: '' };
function conCambio() {
  const almacen = almacenDePrueba();
  const publicacion = crearPublicacion(almacen);
  const cambiar = (telefono) => publicacion.guardarParte('ajustes', cambiarPublicos(publicacion.leerParte('ajustes').borrador, 'contacto', { telefono, email: 'bar@ejemplo.com' }));
  cambiar('600 111 111');
  almacen.guardarProgramacion(programar(SIN_PROGRAMAR, VIERNES, { instante: AHORA, cambios: 1 }));
  return { almacen, publicacion, cambiar };
}
const enSilencio = (tarea) => {
  const [log, error] = [console.log, console.error];
  console.log = () => {};
  console.error = () => {};
  try { return tarea(); } finally { [console.log, console.error] = [log, error]; }
};
caso('programar: publica una sola vez, y lo que haya en ese momento', () => {
  const { almacen, publicacion, cambiar } = conCambio();
  assert.equal(publicacion.publicarSiToca(new Date('2027-01-08T07:59:00Z')), null);
  cambiar('600 222 222');
  const ultima = enSilencio(() => publicacion.publicarSiToca(new Date('2027-01-08T08:00:10Z')));
  assert.deepEqual([ultima.estado, ultima.cambios, ultima.tarde, almacen.web.ajustes.contacto.telefono], ['publicada', 1, false, '600 222 222']);
  cambiar('600 333 333');
  assert.equal(publicacion.publicarSiToca(new Date('2027-01-08T09:00:00Z')), null);
  assert.deepEqual([almacen.cuantas(), almacen.web.ajustes.contacto.telefono], [1, '600 222 222']);
});
caso('programar: con el servidor apagado a esa hora publica al arrancar, y lo dice', () => {
  const { almacen, publicacion } = conCambio();
  const ultima = enSilencio(() => publicacion.publicarSiToca(new Date('2027-01-10T18:00:00Z')));
  assert.deepEqual([ultima.estado, ultima.tarde, almacen.cuantas()], ['publicada', true, 1]);
});
caso('programar: con cambios desfasados o un fallo no publica, lo deja apuntado y no lo vuelve a intentar solo', () => {
  const uno = conCambio();
  uno.almacen.web.ajustes = { ...AJUSTES, contacto: { telefono: '600 999 999', email: 'bar@ejemplo.com' } }; // Alguien lo cambia por otro lado.
  const ultima = enSilencio(() => uno.publicacion.publicarSiToca(new Date('2027-01-08T08:00:00Z')));
  assert.deepEqual([ultima.estado, uno.almacen.cuantas()], ['fallida', 0]);
  assert.match(ultima.motivo, /versión antigua de los ajustes/);
  assert.equal(uno.publicacion.publicarSiToca(new Date('2027-01-08T09:00:00Z')), null);
  const otro = conCambio();
  otro.almacen.estropear(new Error('ENOSPC /ruta/secreta'));
  const mal = enSilencio(() => otro.publicacion.publicarSiToca(new Date('2027-01-08T08:00:00Z')));
  assert.deepEqual([mal.estado, mal.motivo.includes('ruta'), Boolean(otro.almacen.leerBorrador('ajustes'))], ['fallida', false, true]);
});
caso('programar: publicar a mano la quita, y sin cambios a su hora no publica nada', () => {
  const uno = conCambio();
  enSilencio(() => uno.publicacion.publicar());
  assert.deepEqual(uno.almacen.leerProgramacion(), SIN_PROGRAMAR);
  const otro = conCambio();
  otro.almacen.borrarBorrador('ajustes');
  assert.equal(enSilencio(() => otro.publicacion.publicarSiToca(new Date('2027-01-08T08:00:00Z'))).estado, 'vacia');
});

// ---------- Mensajes y trampas para robots ----------
const MENSAJE = { nombre: 'Maite', email: 'maite@ejemplo.com', telefono: '', mensaje: 'Hola\r\n\r\n\r\nAdiós', consentimiento: true };
const escribir = (cambios = {}, id = 'm1', instante = AHORA) => nuevoMensaje({ ...MENSAJE, ...cambios }, { id, instante });
caso('mensajes: basta el email o el teléfono, y sin casilla no se guarda', () => {
  assert.equal(escribir().mensaje, 'Hola\n\nAdiós');
  assert.equal(escribir({ email: '', telefono: '600 123 123' }).telefono, '600 123 123');
  const falla = (cambios, campo) => assert.throws(() => escribir(cambios), (e) => e.campo === campo);
  falla({ email: '' }, 'email');
  falla({ email: 'maite@' }, 'email');
  falla({ telefono: '12' }, 'telefono');
  falla({ nombre: ' ' }, 'nombre');
  falla({ mensaje: ' \n ' }, 'mensaje');
  falla({ mensaje: 'a'.repeat(1001) }, 'mensaje');
  falla({ consentimiento: false }, 'consentimiento');
  assert.throws(() => escribir({ comentario: 'x' }), /Campo no admitido/);
});
caso('mensajes: primero los que faltan por leer, y se cuentan', () => {
  const [uno, dos, tres] = [escribir({}, 'm1', new Date('2027-01-01T10:00:00Z')), escribir({}, 'm2', new Date('2027-01-03T10:00:00Z')), escribir({}, 'm3', new Date('2027-01-02T10:00:00Z'))];
  const lista = [uno, marcarMensaje(dos, { leido: true }), tres];
  assert.deepEqual(verMensajes(lista).map((m) => m.id), ['m3', 'm1', 'm2']);
  assert.equal(contarSinLeer(lista), 2);
  assert.ok(!('consentimiento' in verMensajes(lista)[0]));
});
caso('trampas: cae quien rellena el campo oculto o envía al instante, y los datos salen sin ellas', () => {
  const datos = { nombre: 'Maite' };
  assert.deepEqual(separarTrampas({ ...datos, web: '', tardanza: TARDANZA_MINIMA }), { datos, atrapado: false });
  assert.equal(separarTrampas({ ...datos, web: 'http://x', tardanza: 60_000 }).atrapado, true);
  assert.equal(separarTrampas({ ...datos, web: '', tardanza: TARDANZA_MINIMA - 1 }).atrapado, true);
  assert.deepEqual(separarTrampas(datos), { datos, atrapado: false }); // Sin trampas, como una página abierta desde antes: no se pierde.
  assert.deepEqual(separarTrampas(null), { datos: null, atrapado: false });
});

// ---------- Datos legales ----------
const LEGAL = { titular: 'Titular De Muestra', nif: '12.345.678-z', domicilio: 'Calle Uno, 1', email: '', registro: '' };
caso('legal: el NIF se comprueba y se deja limpio, y se dice qué falta para el aviso legal', () => {
  const con = (cambios) => cambiarPublicos(validarPublicos(AJUSTES), 'legal', { ...LEGAL, ...cambios }).legal;
  assert.equal(con({}).nif, '12345678Z');
  for (const nif of ['X1234567L', 'A58818501', 'P2006700E', '']) assert.equal(con({ nif }).nif, nif);
  for (const nif of ['12345678A', 'B12345678', '1234', 'X1234567A']) assert.throws(() => con({ nif }), (e) => e.campo === 'nif', nif);
  assert.deepEqual(faltaEnLegal(con({})), []);
  assert.deepEqual(faltaEnLegal(con({ nif: '', domicilio: ' ' })), ['el NIF', 'el domicilio']);
  assert.deepEqual(faltaEnLegal(validarPublicos(AJUSTES).legal), ['el titular', 'el NIF', 'el domicilio']);
});

// ---------- Roles y permisos ----------
caso('permisos: cada rol tiene sus pestañas, y el dueño todas', () => {
  assert.deepEqual(pestanasDe('sala'), ['hoy', 'reservas', 'clientes', 'fichajes']);
  const [todas, encargado] = [pestanasDe('dueno'), pestanasDe('encargado')];
  assert.equal(todas.length, 14);
  assert.deepEqual(todas.filter((p) => !encargado.includes(p)), ['ajustes', 'trabajadores']);
  assert.ok(Object.keys(PERMISOS).every((p) => puede('dueno', p) && Object.keys(ROLES).some((rol) => puede(rol, p))));
  assert.deepEqual(['ajustes', 'trabajadores', 'fichajes_todos'].filter((p) => puede('encargado', p)), []);
});
caso('permisos: lo que no está dicho está cerrado para todos, también para el dueño', () => {
  const dueno = { rol: 'dueno', activo: true };
  assert.deepEqual([decidirAcceso({}, dueno), decidirAcceso(undefined, dueno), decidirAcceso({ permiso: 'nada' }, dueno), decidirAcceso({ permiso: 'constructor' }, dueno)], [403, 403, 403, 403]);
  assert.deepEqual([decidirAcceso({}, null), decidirAcceso({ permiso: 'hoy' }, null), decidirAcceso({ publica: true }, null)], [401, 401, 200]);
  assert.deepEqual([decidirAcceso({ permiso: 'hoy' }, { rol: 'jefe', activo: true }), decidirAcceso({ permiso: 'hoy' }, { rol: 'sala', activo: false })], [403, 403]);
  assert.deepEqual([decidirAcceso({ permiso: 'hoy' }, { rol: 'sala', activo: true }), decidirAcceso({ permiso: 'carta' }, { rol: 'sala', activo: true })], [200, 403]);
});

// ---------- Contraseñas ----------
const [protegida, otraIgual] = [await protegerClave('contraseña-1'), await protegerClave('contraseña-1')];
const pruebas = await Promise.all([
  comprobarClave('contraseña-1', protegida), comprobarClave('contraseña-1'.normalize('NFD'), protegida), comprobarClave('contraseña-2', protegida),
  comprobarClave('', protegida), comprobarClave(undefined, protegida), comprobarClave('contraseña-1', undefined),
]);
caso('contraseñas: solo vale la buena, y no se guarda; dos iguales no se parecen', () => {
  assert.deepEqual(pruebas, [true, true, false, false, false, false]);
  assert.ok(!JSON.stringify(protegida).includes('contraseña'));
  assert.ok(protegida.sal !== otraIgual.sal && protegida.derivada !== otraIgual.derivada);
  assert.throws(() => validarClave('1234567'), (e) => e.campo === 'clave');
  assert.throws(() => validarClave(12345678), (e) => e.campo === 'clave');
  assert.equal(validarClave('12345678'), '12345678');
});

// ---------- Trabajadores ----------
const alta = (lista, usuario, rol) => anadirTrabajador(lista, { nombre: usuario.toUpperCase(), usuario, rol }, { sal: `sal-${usuario}`, derivada: 'x' }, { id: `id-${usuario}`, instante: AHORA });
const EQUIPO = alta(alta(alta([], 'ana', 'dueno'), 'berta', 'encargado'), 'carlos', 'sala');
caso('trabajadores: siempre queda un dueño activo', () => {
  assert.throws(() => activar(EQUIPO, 'id-ana', false, AHORA), (e) => e.estado === 409);
  assert.throws(() => cambiarTrabajador(EQUIPO, 'id-ana', { nombre: 'Ana', rol: 'sala' }, AHORA), (e) => e.estado === 409);
  const dos = cambiarTrabajador(EQUIPO, 'id-berta', { nombre: 'Berta', rol: 'dueno' }, AHORA);
  const sinAna = activar(dos, 'id-ana', false, AHORA);
  assert.throws(() => activar(sinAna, 'id-berta', false, AHORA), (e) => e.estado === 409); // La otra ya no cuenta: está desactivada.
});
caso('trabajadores: el usuario no se repite, ni con mayúsculas ni si es de alguien desactivado', () => {
  const conBaja = activar(EQUIPO, 'id-carlos', false, AHORA);
  assert.throws(() => alta(conBaja, 'Carlos', 'sala'), (e) => e.campo === 'usuario');
  assert.equal(buscarUsuario(EQUIPO, ' ANA ').id, 'id-ana');
  for (const mal of ['an', 'con espacio', 'ñandú', '-ana', '', null]) assert.throws(() => validarUsuario(mal), (e) => e.campo === 'usuario', String(mal));
  assert.ok(verTrabajadores(conBaja).every((t) => !('clave' in t)));
  assert.equal(verTrabajadores(conBaja).at(-1).id, 'id-carlos');
});

// ---------- Sesiones e intentos ----------
caso('sesiones: caducan, y dejan de valer al desactivar, al cambiar la contraseña o al salir', () => {
  let ahora = 0;
  let lista = EQUIPO;
  const sesiones = crearSesiones({ ahora: () => ahora });
  const abrir = () => sesiones.abrir(lista[2]);
  const quien = (token) => sesiones.quien(token, () => lista)?.id ?? null;
  const [una, otra] = [abrir(), abrir()];
  assert.ok(una !== otra && una.length > 40);
  assert.deepEqual([quien(una), quien('x'), quien(undefined)], ['id-carlos', null, null]);
  sesiones.cerrar(otra);
  assert.equal(quien(otra), null);
  lista = ponerClave(lista, 'id-carlos', { sal: 'otra' }, AHORA);
  assert.equal(quien(una), null);
  const tercera = abrir();
  lista = activar(lista, 'id-carlos', false, AHORA);
  assert.equal(quien(tercera), null);
  lista = activar(lista, 'id-carlos', true, AHORA);
  assert.equal(quien(tercera), null);
  const cuarta = abrir();
  ahora = SESION_MS - 1;
  assert.equal(quien(cuarta), 'id-carlos');
  ahora = SESION_MS;
  assert.equal(quien(cuarta), null);
});
caso('intentos: por usuario y por dirección; acertar borra la cuenta del usuario pero no regala intentos a la dirección', () => {
  let ahora = 0;
  const intentos = crearIntentos({ ahora: () => ahora });
  const frenado = (ip, usuario) => { try { intentos.empezar(ip, usuario); return false; } catch (e) { return e.estado === 429; } };
  for (let i = 0; i < FALLOS.usuario; i += 1) assert.equal(frenado('1', 'ana'), false);
  assert.deepEqual([frenado('1', 'ana'), frenado('2', 'ana'), frenado('1', 'berta')], [true, true, false]);
  ahora = ESPERA_MS + 1;
  assert.equal(frenado('1', 'ana'), false);
  const nuevos = crearIntentos({ ahora: () => ahora });
  for (let i = 1; i < FALLOS.ip; i += 1) nuevos.empezar('1', `u${i}`);
  nuevos.empezar('1', 'ana');
  nuevos.acertar('1', 'ana');
  nuevos.empezar('1', 'otro'); // El último que queda.
  assert.throws(() => nuevos.empezar('1', 'ana'), (e) => e.estado === 429);
});

// ---------- Registro ----------
const NOMBRES = { trabajadores: EQUIPO, reservas: [{ id: 'r1', nombre: 'Maite' }], solicitudes: [], mensajes: [] };
const contar = (quien, accion, datos, nombres = NOMBRES) => {
  const [e] = verRegistro([nuevaEntrada({ quien, accion, datos }, AHORA)], nombres, { desde: '2027-01-05', hasta: '2027-01-05' }).entradas;
  return `${e.nombre} ${e.texto}`;
};
caso('registro: el precio de antes y el de después, plato a plato', () => {
  const carta = (platos) => ({ ...CARTA, categorias: [{ ...CARTA.categorias[0], platos }] });
  const [uno, dos, tres] = CARTA.categorias[0].platos;
  const antes = carta([{ ...uno, precio: 9.5 }, dos, tres]);
  const [cambio, ...resto] = cambiosDeCarta(antes, carta([{ ...uno, precio: 10 }, dos, tres]));
  assert.equal(resto.length, 0);
  assert.equal(contar('id-berta', cambio.accion, cambio.datos), 'BERTA cambió el precio de uno de 9,50 € a 10 €');
  assert.deepEqual(cambiosDeCarta(antes, antes), []);
  const varios = cambiosDeCarta(antes, carta([{ ...uno, precio: 10, disponible: false }, { ...dos, alergenos: ['gluten'], revisado: true }, { ...tres, id: 'cuatro' }]));
  assert.deepEqual(varios.map((c) => c.accion), ['plato_alta', 'plato_cambio', 'plato_cambio', 'plato_baja']);
  assert.match(contar('id-ana', varios[1].accion, varios[1].datos), /cambió uno: precio de 9,50 € a 10 €; disponible de sí a no$/);
  assert.match(contar('id-ana', varios[2].accion, varios[2].datos), /alérgenos de ninguno a gluten; alérgenos revisados de no a sí$/);
});
caso('registro: de un cliente solo se apunta su reserva; el nombre se busca al enseñarlo', () => {
  const [antes, despues] = [reserva({ nombre: 'Maite Zubiri', telefono: '600 123 123' }), reserva({ nombre: 'Maite Otra', telefono: '600 999 999', comentario: 'Celiaca', hora: '21:30' })];
  const datos = { ...deMesa(antes), cambios: cambiosDeReserva(antes, despues) };
  for (const dato of ['Maite', 'Zubiri', '600', 'Celiaca']) assert.ok(!JSON.stringify(datos).includes(dato), dato);
  assert.match(contar('id-carlos', 'reserva_cambio', datos), /^CARLOS cambió la reserva de Maite \(sábado 9 de enero, cena, 21:00, 2 personas\): hora de 21:00 a 21:30; nombre; teléfono; comentario$/);
  assert.match(contar('web', 'reserva_web', datos, { ...NOMBRES, reservas: [] }), /^Cliente \(web\) pidió mesa: cliente borrado/);
});
caso('registro: de los ajustes con datos de personas o secretos se dice qué cambió, no los valores', () => {
  const legal = cambiosDeAjustes('legal', { titular: 'Persona', nif: '12345678Z' }, { titular: 'Otra', nif: '12345678Z' });
  const telegram = cambiosDeAjustes('telegram', { token: 'secreto-1' }, { token: 'secreto-2' });
  assert.deepEqual([legal.cambios, telegram.cambios], [[{ campo: 'titular' }], []]);
  assert.ok(!JSON.stringify([legal, telegram]).match(/Persona|Otra|secreto/));
  assert.equal(contar('id-ana', 'ajuste', cambiosDeAjustes('reservas', { admitir: true, aforo: 60 }, { admitir: true, aforo: 50 })), 'ANA cambió las reservas: aforo por servicio de 60 a 50');
  assert.equal(cambiosDeAjustes('reservas', { aforo: 60 }, { aforo: 60 }), null);
});
caso('registro: el día es el de Madrid, lo último va primero y una acción desconocida no rompe la lista', () => {
  const entradas = [
    { cuando: '2027-01-04T22:59:59.000Z', quien: 'web', accion: 'baja_cumple', datos: {} }, { cuando: '2027-01-04T23:00:00.000Z', quien: 'id-ana', accion: 'entrada', datos: {} },
    { cuando: '2027-01-05T22:59:59.000Z', quien: 'id-ana', accion: 'del_futuro', datos: {} }, { cuando: '2027-01-05T23:00:00.000Z', quien: 'id-ana', accion: 'salida', datos: {} },
  ];
  const vistas = verRegistro(entradas, NOMBRES, { desde: '2027-01-05', hasta: '2027-01-05' }).entradas;
  assert.deepEqual(vistas.map((e) => [e.hora, e.texto]), [['23:59', 'hizo un cambio (del_futuro)'], ['00:00', 'entró en el panel']]);
  assert.throws(() => nuevaEntrada({ quien: null, accion: 'no-existe' }, AHORA));
  assert.deepEqual(leerFechas({}, AHORA), { desde: '2026-12-07', hasta: '2027-01-05' });
  assert.throws(() => leerFechas({ desde: '2027-01-05', hasta: '2027-01-04' }, AHORA), (e) => e.campo === 'hasta');
});
caso('registro: lo publicado a su hora se apunta, y dice quién lo programó', () => {
  const { almacen, publicacion } = conCambio();
  almacen.guardarProgramacion(programar(SIN_PROGRAMAR, VIERNES, { instante: AHORA, cambios: 1, quien: 'id-berta' }));
  enSilencio(() => publicacion.publicarSiToca(new Date('2027-01-08T08:00:10Z')));
  const [{ quien, accion, datos }] = almacen.registro;
  assert.deepEqual([quien, accion, datos], ['sistema', 'publicada_a_su_hora', { cambios: 1, programo: 'id-berta' }]);
  assert.equal(contar(quien, accion, datos), 'A la hora programada se publicó la web: 1 cambio. Lo programó BERTA');
});

// ---------- Historial de publicaciones ----------
caso('historial: se deshace la última publicación, se guardan diez y los saltos de línea no cuentan como cambio', () => {
  const versiones = Array.from({ length: 13 }, (_, i) => ({ id: String(i), clase: i === 0 ? 'deshecha' : 'publicacion' }));
  assert.equal(ultimaPublicacion(versiones).id, '1');
  assert.equal(ultimaPublicacion([]), null);
  assert.deepEqual(sobrantes(versiones), ['11', '12']);
  assert.deepEqual(sobrantes([{ id: 'a-medias' }]), ['a-medias']);
  assert.equal(huellaDe({ carta: 'a\nb' }), huellaDe({ carta: 'a\r\nb' }));
  assert.notEqual(huellaDe({ carta: 'a\nb' }), huellaDe({ carta: 'a\nc' }));
});

// ---------- Fichajes ----------
const enMadrid = (fecha, hora) => new Date(conZona(fecha, hora));
// Ficha lo que se le diga: "2027-01-04 12:00 entrada".
function fichando(...marcas) {
  const apuntes = [];
  for (const [i, m] of marcas.entries()) {
    const [fecha, hora, marca] = m.split(' ');
    apuntes.push(fichar(apuntes, { marca }, { id: `f${i}`, trabajador: 'id-carlos', instante: enMadrid(fecha, hora) }));
  }
  return apuntes;
}
const TARDE = enMadrid('2027-01-31', '23:00');
const verMes = (apuntes, ahora = TARDE, mes = '2027-01') => verMesFichajes(apuntes, 'id-carlos', mes, ahora, (id) => id);
const arreglar = (apuntes, datos, instante = TARDE) =>
  [...apuntes, corregir(apuntes, { trabajador: 'id-carlos', motivo: 'Se olvidó', ...datos }, { id: `c${apuntes.length}`, autor: 'id-ana', instante })];
caso('fichajes: turno partido, con los tramos y el total del día', () => {
  const { dias, minutos, incidencias } = verMes(fichando('2027-01-04 12:00 entrada', '2027-01-04 16:05 salida', '2027-01-04 20:00 entrada', '2027-01-04 23:30 salida'));
  assert.deepEqual([dias.length, dias[0].tramos.map((t) => t.minutos), dias[0].minutos, minutos, incidencias], [1, [245, 210], 455, 455, 0]);
});
caso('fichajes: quien sale pasada la medianoche cuenta en el día en que entró, también al cambiar de mes', () => {
  const apuntes = fichando('2027-01-31 19:00 entrada', '2027-02-01 01:30 salida');
  const [dia] = verMes(apuntes, enMadrid('2027-02-02', '12:00')).dias;
  assert.deepEqual([dia.fecha, dia.minutos, dia.tramos[0].salida.otro_dia], ['2027-01-31', 390, '2027-02-01']);
  assert.equal(verMes(apuntes, enMadrid('2027-02-02', '12:00'), '2027-02').dias.length, 0);
});
caso('fichajes: la noche del cambio de hora se cuenta el tiempo de verdad', () => {
  const [dia] = verMes(fichando('2027-03-27 22:00 entrada', '2027-03-28 04:00 salida'), enMadrid('2027-03-29', '12:00'), '2027-03').dias;
  assert.equal(dia.minutos, 300); // De diez a cuatro, pero de dos a tres no hubo.
});
caso('fichajes: un turno abierto sigue abierto hasta las 6:00 del día siguiente; después es un olvido, y se puede volver a fichar', () => {
  const apuntes = fichando('2027-01-04 19:00 entrada');
  assert.equal(situacionDe(apuntes, 'id-carlos', enMadrid('2027-01-05', '05:59')).dentro, true);
  assert.throws(() => fichar(apuntes, { marca: 'entrada' }, { id: 'x', trabajador: 'id-carlos', instante: enMadrid('2027-01-05', '01:00') }), /Ya habías fichado la entrada a las 19:00 de ayer/);
  const [manana, otro] = [enMadrid('2027-01-05', '06:00'), { id: 'x', trabajador: 'id-carlos', instante: enMadrid('2027-01-05', '12:00') }];
  assert.deepEqual(situacionDe(apuntes, 'id-carlos', manana), { dentro: false, desde: null, incidencias: 1 });
  assert.throws(() => fichar(apuntes, { marca: 'salida' }, otro), (e) => e.estado === 409); // Si no, saldría un turno de diecisiete horas.
  const seguidos = [...apuntes, fichar(apuntes, { marca: 'entrada' }, otro)];
  const { dias, incidencias } = verMes(seguidos, enMadrid('2027-01-05', '13:00'));
  assert.deepEqual([incidencias, dias[0].tramos[0].abierto, dias[1].tramos[0].incidencia, dias[1].minutos], [1, true, 'sin_salida', 0]);
  assert.deepEqual(turnosPorRevisar(seguidos, EQUIPO, enMadrid('2027-01-05', '13:00')), { total: 1, mes: '2027-01' });
});
caso('fichajes: el dueño cierra un turno olvidado; cuenta, y se ve que es una corrección', () => {
  const apuntes = arreglar(fichando('2027-01-04 19:00 entrada'), { que: 'anadir', marca: 'salida', fecha: '2027-01-05', hora: '00:15' });
  const { dias: [dia], incidencias } = verMes(apuntes);
  const { salida } = dia.tramos[0];
  assert.deepEqual([dia.minutos, incidencias, salida.anadida, salida.original, salida.correcciones[0].motivo, salida.correcciones[0].autor], [315, 0, true, null, 'Se olvidó', 'id-ana']);
});
caso('fichajes: corregir una hora conserva la fichada y todas las correcciones; anular la deja a la vista sin contar', () => {
  const fichados = fichando('2027-01-04 12:00 entrada', '2027-01-04 16:00 salida', '2027-01-04 16:01 entrada');
  const copia = structuredClone(fichados);
  let apuntes = arreglar(fichados, { que: 'cambiar', sobre: 'f1', fecha: '2027-01-04', hora: '16:30' });
  apuntes = arreglar(apuntes, { que: 'cambiar', sobre: 'f1', fecha: '2027-01-04', hora: '16:20', motivo: 'Lo ha mirado bien' });
  apuntes = arreglar(apuntes, { que: 'anular', sobre: 'f2', motivo: 'Tocó dos veces' });
  assert.deepEqual(apuntes.slice(0, 3), copia); // Lo fichado no se toca.
  const { dias: [dia], incidencias } = verMes(apuntes);
  const { salida } = dia.tramos[0];
  assert.deepEqual([dia.minutos, incidencias, salida.hora, salida.original.hora], [260, 0, '16:20', '16:00']);
  assert.deepEqual(salida.correcciones.map((c) => [c.antes.hora, c.despues.hora]), [['16:00', '16:30'], ['16:30', '16:20']]);
  assert.deepEqual([dia.anuladas.length, dia.anuladas[0].hora, dia.anuladas[0].correcciones[0].motivo], [1, '16:01', 'Tocó dos veces']);
  assert.throws(() => arreglar(apuntes, { que: 'cambiar', sobre: 'f2', fecha: '2027-01-04', hora: '17:00' }), /ya está anulado/);
});
caso('fichajes: una corrección lleva motivo, no es del futuro y es de algo que existe', () => {
  const apuntes = fichando('2027-01-04 12:00 entrada', '2027-01-04 16:00 salida');
  const mal = (datos) => { try { arreglar(apuntes, datos, enMadrid('2027-01-05', '10:00')); return null; } catch (e) { return e.campo ?? e.estado; } };
  assert.equal(mal({ que: 'anular', sobre: 'f1', motivo: '  ' }), 'motivo');
  assert.equal(mal({ que: 'anadir', marca: 'salida', fecha: '2027-01-05', hora: '10:01' }), 'hora');
  assert.equal(mal({ que: 'anadir', marca: 'salida', fecha: '2027-01-04', hora: '16:00' }), 'hora'); // Ya hay una.
  assert.equal(mal({ que: 'cambiar', sobre: 'f1', fecha: '2027-01-04', hora: '16:00' }), 'hora');
  assert.equal(mal({ que: 'anular', sobre: 'f1', trabajador: 'id-berta' }), 404); // Es de otro.
  assert.equal(mal({ que: 'borrar', sobre: 'f1' }), 'que');
});
caso('fichajes: el resumen de todos y el CSV, con los desactivados que ficharon', () => {
  const apuntes = arreglar(fichando('2027-01-04 12:00 entrada', '2027-01-04 16:00 salida', '2027-01-05 12:00 entrada'), { que: 'cambiar', sobre: 'f1', fecha: '2027-01-04', hora: '16:30', motivo: '=1+1' });
  const equipo = activar(activar(EQUIPO, 'id-carlos', false, AHORA), 'id-berta', false, AHORA);
  const todos = verMesDeTodos(apuntes, equipo, '2027-01', TARDE, (id) => id);
  assert.deepEqual(todos.map((t) => [t.id, t.minutos, t.incidencias]), [['id-ana', 0, 0], ['id-carlos', 270, 1]]);
  const [cabecera, primera, segunda] = fichajesEnCsv(todos).replace('\uFEFF', '').split('\r\n').map((l) => l.split(';'));
  const campo = (fila, titulo) => fila[cabecera.indexOf(titulo)];
  assert.deepEqual(['Día', 'Entrada', 'Salida', 'Horas', 'Minutos', 'Salida fichada'].map((t) => campo(primera, t)), ['04/01/2027', '12:00', '16:30', '4:30', '270', '16:00']);
  assert.match(campo(primera, 'Correcciones'), /^salida cambiada, antes 16:00: =1\+1 \(id-ana, 31\/01\/2027\)$/);
  assert.deepEqual([campo(segunda, 'Situación'), campo(segunda, 'Horas'), campo(segunda, 'Total del mes')], ['Falta la salida', '', '4:30']);
});

let responder;
const recibidas = [];
const falso = createServer(async (req, res) => {
  let cuerpo = '';
  for await (const trozo of req) cuerpo += trozo;
  recibidas.push({ ruta: req.url, datos: JSON.parse(cuerpo) });
  responder(res);
});
await new Promise((listo) => falso.listen(0, '127.0.0.1', listo));
const base = `http://127.0.0.1:${falso.address().port}`;
const enviar = (cambios = {}) => enviarTelegram({ token: TOKEN, chat: '555', texto: 'Hola <b>', base, limite: 300, ...cambios });
const contestar = (estado, datos) => { responder = (res) => res.writeHead(estado).end(JSON.stringify(datos)); };
const falla = async (patron, cambios) => assert.rejects(enviar(cambios), (e) =>
  patron.test(e.message) && !`${e.message}${e.stack}${e.cause}`.includes('AAFalso'));

contestar(200, { ok: true });
await enviar();
caso('telegram: el envío llama a sendMessage con texto plano', () =>
  assert.deepEqual(recibidas, [{ ruta: `/bot${TOKEN}/sendMessage`, datos: { chat_id: '555', text: 'Hola <b>' } }]));
await falla(/token/, { token: 'x/../y' });
await falla(/chat/, { chat: '@canal' });
caso('telegram: con un token o un chat mal escritos no se llama', () => assert.equal(recibidas.length, 1));
contestar(401, { ok: false, description: 'Unauthorized' });
await falla(/no reconoce el token/);
contestar(400, { ok: false, description: 'Bad Request: chat not found' });
await falla(/no encuentra ese chat/);
responder = () => {}; // No contesta nunca.
await falla(/no ha respondido/);
falso.closeAllConnections();
falso.close();
await falla(/No se ha podido conectar/);
caso('telegram: los fallos se explican sin el token y sin reintentar', () => assert.equal(recibidas.length, 4));

console.log(`\n${total} comprobaciones, todas bien.`);
