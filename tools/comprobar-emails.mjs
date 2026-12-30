// Comprueba las reglas de los emails programados y del plazo para cancelar, con fechas fijas. No lee ni escribe datos.
//
//   node tools/comprobar-emails.mjs
import assert from 'node:assert/strict';
import { buscarPorCodigo, nuevoCodigo } from './lib/codigos.mjs';
import { guardarContacto, leerCumple } from './lib/contactos.mjs';
import { cambiarEmail, componer, vistaEmails } from './lib/emails.mjs';
import { fechaLarga, instanteEnElBar } from './lib/fechas.mjs';
import { emailsPendientes } from './lib/pendientes.mjs';
import { situacion } from './lib/reservas.mjs';

let total = 0;
function caso(nombre, comprobar) {
  comprobar();
  total += 1;
  console.log(`bien: ${nombre}`);
}

const reserva = (datos) => ({
  id: 'r1', codigo: 'x', estado: 'aceptada', email: 'maite@ejemplo.com', nombre: 'Maite', comensales: 4,
  fecha: '2027-01-09', hora: '21:00', creada: '2027-01-02T10:00:00Z', ...datos,
});
const contacto = (dia, mes, alta = '2026-01-01T10:00:00Z') => ({ id: 'c1', email: 'maite@ejemplo.com', nombre: 'Maite', dia, mes, alta });
const marcas = (cuando, reservas, contactos = [], enviados = []) =>
  emailsPendientes(new Date(cuando), reservas, contactos, enviados).map((p) => p.marca);

// ---------- Recordatorio ----------
caso('recordatorio: solo el día anterior, desde las 9:00 de Madrid', () => {
  const r = [reserva()];
  assert.deepEqual(marcas('2027-01-07T12:00:00Z', r), []);
  assert.deepEqual(marcas('2027-01-08T07:59:00Z', r), []); // 8:59 en Madrid
  assert.deepEqual(marcas('2027-01-08T08:00:00Z', r), ['recordatorio-r1']); // 9:00
  assert.deepEqual(marcas('2027-01-08T22:59:00Z', r), ['recordatorio-r1']); // 23:59
  assert.deepEqual(marcas('2027-01-08T23:00:00Z', r), []); // Ya es el día 9 en Madrid
  assert.deepEqual(marcas('2027-01-09T12:00:00Z', r), []);
});
caso('recordatorio: no se repite', () => assert.deepEqual(marcas('2027-01-08T09:00:00Z', [reserva()], [], ['recordatorio-r1']), []));
caso('recordatorio: solo confirmadas y con email', () => {
  for (const cambio of [{ estado: 'pendiente' }, { estado: 'rechazada' }, { estado: 'cancelada' }, { email: '' }]) {
    assert.deepEqual(marcas('2027-01-08T09:00:00Z', [reserva(cambio)]), []);
  }
});
caso('recordatorio: reserva pedida para hoy o para mañana, sin recordatorio', () => {
  assert.deepEqual(marcas('2027-01-09T11:00:00Z', [reserva({ creada: '2027-01-09T10:00:00Z' })]), []);
  assert.deepEqual(marcas('2027-01-08T17:00:00Z', [reserva({ creada: '2027-01-08T16:00:00Z' })]), []);
  assert.deepEqual(marcas('2027-01-08T09:00:00Z', [reserva({ creada: '2027-01-07T22:30:00Z' })]), ['recordatorio-r1']); // Pedida a las 23:30 del 7
});

// ---------- Cumpleaños ----------
caso('cumpleaños: diez días antes, una vez al año', () => {
  const c = [contacto(20, 6)];
  assert.deepEqual(marcas('2027-06-09T12:00:00Z', [], c), []);
  assert.deepEqual(marcas('2027-06-10T06:59:00Z', [], c), []); // 8:59 en verano
  assert.deepEqual(marcas('2027-06-10T07:00:00Z', [], c), ['cumpleanos-c1-2027']);
  assert.deepEqual(marcas('2027-06-10T09:00:00Z', [], c, ['cumpleanos-c1-2027']), []);
  assert.deepEqual(marcas('2028-06-10T09:00:00Z', [], c, ['cumpleanos-c1-2027']), ['cumpleanos-c1-2028']);
});
caso('cumpleaños: si el ordenador estaba apagado ese día, vale hasta la víspera', () => {
  assert.deepEqual(marcas('2027-06-19T09:00:00Z', [], [contacto(20, 6)]), ['cumpleanos-c1-2027']);
  assert.deepEqual(marcas('2027-06-20T09:00:00Z', [], [contacto(20, 6)]), []);
});
caso('cumpleaños: 29 de febrero', () => {
  assert.deepEqual(marcas('2027-02-17T12:00:00Z', [], [contacto(29, 2)]), []);
  assert.deepEqual(marcas('2027-02-18T12:00:00Z', [], [contacto(29, 2)]), ['cumpleanos-c1-2027']); // Cuenta como 28
  assert.deepEqual(marcas('2028-02-18T12:00:00Z', [], [contacto(29, 2)]), []);
  assert.deepEqual(marcas('2028-02-19T12:00:00Z', [], [contacto(29, 2)]), ['cumpleanos-c1-2028']);
});
caso('cumpleaños: quien se apunta con menos de diez días espera al año siguiente', () => {
  const tarde = [contacto(20, 6, '2027-06-11T10:00:00Z')];
  assert.deepEqual(marcas('2027-06-11T12:00:00Z', [], tarde), []);
  assert.deepEqual(marcas('2027-06-19T12:00:00Z', [], tarde), []);
  assert.deepEqual(marcas('2028-06-10T12:00:00Z', [], tarde), ['cumpleanos-c1-2028']);
  assert.deepEqual(marcas('2027-06-10T12:00:00Z', [], [contacto(20, 6, '2027-06-10T10:00:00Z')]), ['cumpleanos-c1-2027']); // Justo diez
});
caso('cumpleaños: el 5 de enero se avisa el 26 de diciembre', () => {
  assert.deepEqual(marcas('2026-12-25T12:00:00Z', [], [contacto(5, 1)]), []);
  assert.deepEqual(marcas('2026-12-26T12:00:00Z', [], [contacto(5, 1)]), ['cumpleanos-c1-2027']);
  assert.deepEqual(marcas('2027-01-02T12:00:00Z', [], [contacto(5, 1)], ['cumpleanos-c1-2027']), []);
});

// ---------- Plazo para cancelar ----------
const justo = (fecha, hora, limite) => {
  const r = reserva({ fecha, hora });
  assert.equal(situacion(r, new Date(limite)), 'cancelable');
  assert.equal(situacion(r, new Date(Date.parse(limite) + 1)), 'tarde');
};
caso('plazo: 24 horas exactas en invierno y en verano', () => {
  justo('2027-01-09', '21:00', '2027-01-08T20:00:00Z');
  justo('2027-07-10', '14:00', '2027-07-09T12:00:00Z');
});
caso('plazo: cambio de hora de marzo (domingo 28 de marzo de 2027)', () => {
  justo('2027-03-28', '14:00', '2027-03-27T12:00:00Z'); // 13:00 del sábado: esa noche dura una hora menos
  justo('2027-03-28', '01:30', '2027-03-27T00:30:00Z'); // Antes del cambio
});
caso('plazo: cambio de hora de octubre (domingo 31 de octubre de 2027)', () => {
  justo('2027-10-31', '14:00', '2027-10-30T13:00:00Z'); // 15:00 del sábado: esa noche dura una hora más
  justo('2027-10-31', '01:30', '2027-10-29T23:30:00Z');
});
caso('plazo: ya pasada, rechazada y cancelada', () => {
  assert.equal(situacion(reserva(), new Date('2027-01-09T20:00:00Z')), 'pasada');
  assert.equal(situacion(reserva({ estado: 'rechazada' }), new Date('2027-01-02T20:00:00Z')), 'rechazada');
  assert.equal(situacion(reserva({ estado: 'cancelada' }), new Date('2027-02-02T20:00:00Z')), 'cancelada');
  assert.equal(situacion(reserva({ estado: 'pendiente' }), new Date('2027-01-02T20:00:00Z')), 'cancelable');
});
caso('hora del bar: antes y después de los dos cambios de hora', () => {
  assert.equal(instanteEnElBar('2027-03-28', '03:00').toISOString(), '2027-03-28T01:00:00.000Z');
  assert.equal(instanteEnElBar('2027-03-28', '01:59').toISOString(), '2027-03-28T00:59:00.000Z');
  assert.equal(instanteEnElBar('2027-10-31', '03:00').toISOString(), '2027-10-31T02:00:00.000Z');
  assert.equal(instanteEnElBar('2027-10-31', '01:59').toISOString(), '2027-10-30T23:59:00.000Z');
});

// ---------- Contactos, códigos y textos ----------
caso('contactos: uno por email, conserva el código y actualiza la fecha', () => {
  const datos = (instante, codigo) => ({ id: codigo, codigo, instante: new Date(instante) });
  const uno = guardarContacto([], { email: 'Ana@Ejemplo.com', nombre: 'Ana', dia: 1, mes: 5 }, datos('2027-01-01', 'a'));
  const dos = guardarContacto(uno, { email: 'ana@ejemplo.com', nombre: 'Ana R', dia: 2, mes: 5 }, datos('2027-02-01', 'b'));
  assert.equal(dos.length, 1);
  assert.deepEqual([dos[0].codigo, dos[0].dia, dos[0].nombre], ['a', 2, 'Ana R']);
});
caso('contactos: sin casilla no se guarda nada; con ella hacen falta email y fecha real', () => {
  assert.equal(leerCumple({ cumple_dia: 3, cumple_mes: 4 }, 'a@b.es'), null);
  assert.throws(() => leerCumple({ cumple_aviso: true, cumple_dia: 3, cumple_mes: 4 }, ''), { campo: 'email' });
  assert.throws(() => leerCumple({ cumple_aviso: true }, 'a@b.es'), { campo: 'cumpleanos' });
  assert.throws(() => leerCumple({ cumple_aviso: true, cumple_dia: 31, cumple_mes: 4 }, 'a@b.es'), { campo: 'cumpleanos' });
  assert.deepEqual(leerCumple({ cumple_aviso: true, cumple_dia: 29, cumple_mes: 2 }, 'a@b.es'), { dia: 29, mes: 2 });
});
caso('códigos: 32 bytes, y uno vacío o inventado no encuentra nada', () => {
  assert.equal(Buffer.from(nuevoCodigo(), 'base64url').length, 32);
  const lista = [{ codigo: 'bueno' }, { sin: 'codigo' }];
  assert.equal(buscarPorCodigo(lista, 'bueno'), lista[0]);
  for (const malo of ['', 'buen', 'undefined']) assert.equal(buscarPorCodigo(lista, malo), null);
});
caso('textos: fecha en castellano, valores escapados y sin rellenar dos veces', () => {
  assert.equal(fechaLarga('2027-01-09'), 'sábado 9 de enero');
  const ajustes = { bar: { nombre: 'Bar', calle: 'Calle 1', localidad: 'Errenteria' }, contacto: { telefono: '600' } };
  const email = componer({ asunto: 'Hola {nombre}', texto: 'Hola {nombre}.\n\nAquí: {enlace_cancelar}.', firma: 'Firma' },
    { nombre: '<script>{enlace_cancelar}', enlace_cancelar: 'https://a.es/?r=1&x=2' }, { base: 'https://a.es', ajustes });
  assert.ok(!email.html.includes('<script'));
  assert.ok(email.html.includes('&lt;script&gt;{enlace_cancelar}'));
  assert.equal(email.html.split('<a ').length, 2);
  // Todos los originales cumplen las reglas que se piden al gerente.
  for (const { clave, activo, asunto, texto } of vistaEmails({}, ajustes).emails) {
    assert.deepEqual(cambiarEmail({}, clave, { activo, asunto, texto }, ajustes), { emails: {} });
  }
});

console.log(`\n${total} comprobaciones, todas bien.`);
