// Comprueba las reglas de los borradores desfasados, los alérgenos, el aforo, la lista de espera, los cierres, el calendario del
// panel, los clientes, la galería y los avisos de Telegram. No lee ni escribe datos ni sale a internet: Telegram es un
// servidor falso que levanta aquí mismo.
//
//   node tools/comprobar-reglas.mjs
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { generarCarta } from './generar-carta.mjs';
import { formasGaleria } from './generar-sitio.mjs';
import {
  avisoCancelacion, avisoHaySitio, avisoReservaNueva, conSitioNuevo, nombreDePila, quiereAviso, TELEGRAM_INICIAL, validarTelegram, vistaTelegram,
} from './lib/avisos.mjs';
import { abrirBorrador, cerrarBorrador } from './lib/borradores.mjs';
import { cambiarAlergenos, contarCambios, resumirCarta, serializarCarta, textoAlergenos } from './lib/carta.mjs';
import { afectadasPor, cierreDe, contarAfectadas, nuevoCierre, reabrir, serviciosCerrados, verCierres } from './lib/cierres.mjs';
import {
  anotarCliente, clientesEnCsv, conNotas, listarClientes, normalizarTelefono, prepararBorrado, quitarNota, seguirNota, verFicha,
} from './lib/clientes.mjs';
import { casiLleno, comprobarMes, loPendiente, resumenMes, verServicio } from './lib/hoy.mjs';
import {
  apuntarReserva, caducarEsperas, cancelarDesdeBar, cancelarReserva, decidirReserva, editarReserva, enEspera, haySitio,
  marcarAsistencia, plazasQueFaltan, situacion,
} from './lib/reservas.mjs';
import { enviarTelegram } from './lib/telegram.mjs';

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

// ---------- Avisos de Telegram ----------
const TOKEN = '123456789:AAFalso_falso-FALSOfalsoFALSOfalso12'; // Inventado.
const AVISOS = { activo: true, token: TOKEN, chat: '-1001234567890', reserva_nueva: true, cancelacion: true, hay_sitio: false };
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
