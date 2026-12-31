// Comprueba las reglas de los emails programados y del plazo para cancelar, con fechas fijas. No lee ni escribe datos.
//
//   node tools/comprobar-emails.mjs
import assert from 'node:assert/strict';
import { componerCalendario } from './lib/calendario.mjs';
import { buscarPorCodigo, nuevoCodigo } from './lib/codigos.mjs';
import { guardarContacto, leerCumple } from './lib/contactos.mjs';
import { crearCorreo } from './lib/correo.mjs';
import {
  avisoCancelacion, cambiarEmail, componer, emailTraducido, paraEspera, rotulosDe, textosParaTraducir, validarTraduccion, valoresEjemplo, valoresMensaje,
  valoresReserva, valoresSolicitud, vistaEmails,
} from './lib/emails.mjs';
import { crearIdioma } from './lib/idiomas.mjs';
import { TRADUCCIONES } from './lib/idiomas/lista.mjs';
import { fechaLarga, instanteEnElBar } from './lib/fechas.mjs';
import { emailsPendientes } from './lib/pendientes.mjs';
import { situacion, vaAlCalendario } from './lib/reservas.mjs';
import { huella } from './lib/traducible.mjs';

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

caso('lista de espera: el botón dice lo suyo y al bar se le avisa de que lo es', () => {
  const ajustes = { bar: { nombre: 'Bar', calle: 'Calle 1', localidad: 'Errenteria' }, contacto: { telefono: '600' } };
  const { activo, asunto, texto } = vistaEmails({}, ajustes).emails.find((e) => e.clave === 'lista_espera');
  assert.equal(activo, true);
  const valores = { nombre: 'Maite', enlace_cancelar: 'https://a.es/?r=1' };
  const botones = (rotulos) => componer({ asunto, texto, firma: 'F', rotulos }, valores, { base: 'https://a.es', ajustes }).bloques.flatMap((b) => b.boton ?? []);
  assert.deepEqual(botones(rotulosDe('lista_espera')), ['Salir de la lista de espera']);
  assert.deepEqual(botones(undefined), ['Cancelar la reserva']);
  const aviso = paraEspera({ asunto: 'Reserva nueva', texto: 'Lo que escribió el gerente' });
  assert.ok(aviso.asunto.startsWith('Lista de espera') && aviso.texto.endsWith('Lo que escribió el gerente'));
  assert.ok(avisoCancelacion({}, ajustes, {}).texto.includes('vuelve a estar libre'));
  const salida = avisoCancelacion({}, ajustes, { de_espera: true });
  assert.ok(salida.texto.startsWith('El cliente ha salido de la lista de espera') && !salida.texto.includes('vuelve a estar libre'));
});

// ---------- Calendario ----------
const AJUSTES = {
  bar: { nombre: 'El Palante', calle: 'Pje. Aitzbitarte, 4', codigo_postal: '20100', localidad: 'Errenteria', provincia: 'Gipuzkoa' },
  contacto: { telefono: '+34 625 735 403', email: 'bar@ejemplo.com' },
};
const calendario = (cambios = {}, bar = {}) =>
  componerCalendario(reserva(cambios), { ...AJUSTES, bar: { ...AJUSTES.bar, ...bar } }, new Date('2027-01-02T10:00:00Z'));
const lineasDe = (ics) => ics.replaceAll('\r\n ', '').split('\r\n'); // Como lo lee un calendario: primero despliega.
const horasDe = (fecha, hora) => {
  const lineas = lineasDe(calendario({ fecha, hora }));
  return ['DTSTART', 'DTEND'].map((c) => lineas.find((l) => l.startsWith(`${c};`)).replace(`${c};TZID=Europe/Madrid:`, ''));
};
caso('calendario: datos, y nada del cliente ni el código secreto', () => {
  const lineas = lineasDe(calendario({ telefono: '600 111 222', codigo: 'SECRETO', comentario: 'Trona' }));
  assert.equal(lineas[0], 'BEGIN:VCALENDAR');
  assert.deepEqual(lineas.slice(-2), ['END:VCALENDAR', '']);
  for (const linea of [
    'UID:r1@elpalante', 'DTSTAMP:20270102T100000Z', 'SUMMARY:Reserva en El Palante',
    'LOCATION:Pje. Aitzbitarte\\, 4\\, 20100 Errenteria\\, Gipuzkoa', 'DESCRIPTION:Mesa para 4 personas.\\nTeléfono del bar: +34 625 735 403',
  ]) assert.ok(lineas.includes(linea), linea);
  assert.ok(!/600|Maite|maite|SECRETO|Trona/.test(calendario({ telefono: '600 111 222', codigo: 'SECRETO', comentario: 'Trona' })));
  assert.ok(lineasDe(calendario({ comensales: 1 })).some((l) => l.includes('Mesa para 1 persona.')));
});
caso('calendario: líneas de 75 octetos como mucho, con CRLF y sin partir letras', () => {
  for (let n = 1; n <= 60; n += 1) {
    const nombre = `${'a'.repeat(n)}${'ñ€😀'.repeat(20)}`;
    const ics = calendario({}, { nombre });
    assert.ok(!/[^\r]\n|\r[^\n]/.test(ics));
    assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75 && l.isWellFormed()));
    assert.ok(lineasDe(ics).includes(`SUMMARY:Reserva en ${nombre}`));
  }
});
caso('calendario: comas, puntos y coma, barras y saltos escapados', () => {
  assert.ok(lineasDe(calendario({}, { nombre: 'A,B;C\\D\nE\r\nBEGIN:VEVENT' })).includes('SUMMARY:Reserva en A\\,B\\;C\\\\D\\nE\\nBEGIN:VEVENT'));
});
caso('calendario: hora de Madrid en invierno, en verano y pasada la medianoche', () => {
  assert.deepEqual(horasDe('2027-01-09', '21:00'), ['20270109T210000', '20270109T230000']);
  assert.deepEqual(horasDe('2027-07-10', '14:30'), ['20270710T143000', '20270710T163000']);
  assert.deepEqual(horasDe('2027-12-31', '23:00'), ['20271231T230000', '20280101T010000']);
});
caso('calendario: dos horas reales la noche del cambio de hora', () => {
  assert.deepEqual(horasDe('2027-03-28', '01:30'), ['20270328T013000', '20270328T043000']);
  assert.deepEqual(horasDe('2027-10-31', '01:30'), ['20271031T013000', '20271031T023000']);
  assert.deepEqual(horasDe('2027-03-28', '14:00'), ['20270328T140000', '20270328T160000']);
});
caso('calendario: solo reservas aceptadas y por llegar', () => {
  const antes = new Date('2027-01-05T10:00:00Z');
  assert.equal(vaAlCalendario(reserva(), antes), true);
  assert.equal(vaAlCalendario(reserva(), new Date('2027-01-09T19:59:00Z')), true); // Un minuto antes
  assert.equal(vaAlCalendario(reserva(), new Date('2027-01-09T20:00:00Z')), false);
  for (const estado of ['pendiente', 'rechazada', 'cancelada']) assert.equal(vaAlCalendario(reserva({ estado }), antes), false);
});
caso('calendario: en el email es un enlace de texto, y se puede quitar', () => {
  const ajustes = AJUSTES;
  const { activo, asunto, texto } = vistaEmails({}, ajustes).emails.find((e) => e.clave === 'reserva_confirmada');
  const { bloques } = componer({ asunto, texto, firma: 'F' }, { enlace_calendario: 'https://a.es/calendario.ics?r=1' }, { base: 'https://a.es', ajustes });
  assert.deepEqual(bloques.filter((b) => b.enlace), [{ enlace: 'Añadir al calendario', url: 'https://a.es/calendario.ics?r=1' }]);
  assert.equal(bloques.filter((b) => b.boton).length, 1);
  cambiarEmail({}, 'reserva_confirmada', { activo, asunto, texto: 'Confirmada.' }, ajustes);
  assert.throws(() => cambiarEmail({}, 'recordatorio', { activo, asunto, texto: '{enlace_calendario}' }, ajustes), { campo: 'texto' });
});

caso('grupos: el aviso al bar lo lleva todo y el acuse al cliente dice que no es una reserva', () => {
  const solicitud = {
    nombre: 'Maite', fecha: '2027-01-09', servicio: 'cena', comensales: 25, celebracion: 'empresa', menu: { nombre: 'Uno', precio: 32.5 },
    telefono: '600 111 222', email: '', comentario: '',
  };
  const escribir = (clave, valores) => {
    const { asunto, texto } = vistaEmails({}, AJUSTES).emails.find((e) => e.clave === clave);
    return componer({ asunto, texto, firma: 'F' }, valores, { base: 'https://a.es', ajustes: AJUSTES });
  };
  const alBar = escribir('solicitud_grupo', valoresSolicitud(solicitud, 'https://a.es'));
  for (const dato of ['Maite', '25', 'Comida de empresa', 'Uno (32,50\u00a0€ por persona)', '600 111 222', 'No lo ha dejado', 'No es una reserva']) assert.ok(alBar.texto.includes(dato), dato);
  assert.ok(escribir('grupo_recibida', valoresSolicitud(solicitud, 'https://a.es')).texto.includes('Todavía no es una reserva'));
  for (const clave of ['solicitud_grupo', 'grupo_recibida']) assert.ok(!/[{}]/.test(escribir(clave, valoresEjemplo('https://a.es', clave)).texto));
});

// ---------- En los demás idiomas ----------
const IDIOMA = Object.fromEntries(TRADUCCIONES.map((codigo) => [codigo, crearIdioma(codigo)]));
caso('idiomas: cada email al cliente tiene sus versiones, con las mismas reglas que el castellano', () => {
  const { emails } = vistaEmails({}, AJUSTES);
  for (const codigo of TRADUCCIONES) {
    for (const { clave, texto } of emails.filter((e) => e.destino === 'cliente')) {
      const suyo = emailTraducido(codigo, {}, clave, AJUSTES);
      for (const campo of ['asunto', 'texto']) assert.equal(validarTraduccion(clave, campo, suyo[campo]), suyo[campo], `${codigo} ${clave}`);
      for (const enlace of texto.match(/\{enlace_\w+\}/g) ?? []) assert.ok(suyo.texto.includes(enlace), `${codigo} ${clave} ${enlace}`);
    }
    assert.equal(textosParaTraducir(codigo, {}, AJUSTES).length, 17);
  }
  assert.throws(() => validarTraduccion('cumpleanos', 'texto', 'Kaixo'), { campo: 'texto' }); // Sin el enlace de baja, no.
});
caso('idiomas: el email lleva la fecha, los botones y los enlaces en su idioma', () => {
  for (const [codigo, fecha, botones] of [
    ['eu', 'urtarrilaren 9a, larunbata', ['Gehitu egutegian', 'Utzi erreserba bertan behera']],
    ['en', 'Saturday 9 January', ['Add to calendar', 'Cancel the booking']],
    ['fr', 'samedi 9 janvier', ['Ajouter au calendrier', 'Annuler la réservation']],
  ]) {
    const i = IDIOMA[codigo];
    const email = componer({ ...emailTraducido(codigo, {}, 'reserva_confirmada', AJUSTES), firma: 'F' }, valoresReserva(reserva(), 'https://a.es', i), { base: 'https://a.es', ajustes: AJUSTES, i });
    assert.ok(email.html.includes(`<html lang="${codigo}">`) && email.html.includes(fecha), codigo);
    assert.ok(email.html.includes(`https://a.es/${codigo}/cancelar.html?r=x`) && email.html.includes('https://a.es/calendario.ics?r=x'));
    assert.deepEqual(email.bloques.flatMap((b) => b.boton ?? b.enlace ?? []), botones);
    assert.ok(!/Cancelar|Añadir|enero/.test(email.html));
    if (codigo === 'fr') assert.ok(!/ [:!?]/.test(email.texto));
  }
});
caso('idiomas: el calendario también', () => {
  const dice = (codigo) => lineasDe(componerCalendario(reserva(), AJUSTES, new Date('2027-01-02T10:00:00Z'), IDIOMA[codigo]));
  assert.ok(dice('eu').includes('SUMMARY:Erreserba: El Palante') && dice('eu').includes('DESCRIPTION:Mahaia: 4 lagun.\\nTabernako telefonoa: +34 625 735 403'));
  assert.ok(dice('en').includes('SUMMARY:Booking at El Palante') && dice('en').some((l) => l.startsWith('DESCRIPTION:Table for 4 people.')));
  assert.ok(dice('fr').includes('SUMMARY:Réservation\u00a0: El Palante') && dice('fr').some((l) => l.startsWith('DESCRIPTION:Table pour 4 personnes.')));
});
caso('idiomas: el menú que pidió un grupo, en su idioma, también en las solicitudes de cuando solo había euskera', () => {
  const menuEn = (menu, codigo) => valoresSolicitud({ ...reserva(), servicio: 'cena', celebracion: 'cumpleanos', menu }, 'x', IDIOMA[codigo]).menu;
  assert.equal(menuEn({ nombre: 'Uno', precio: 32, nombre_traducido: 'One' }, 'en'), 'One (€32 per person)');
  assert.equal(menuEn({ nombre: 'Uno', precio: 32, nombre_eu: 'Bat' }, 'eu'), 'Bat (32\u00a0€ lagun bakoitzeko)');
  assert.equal(menuEn({ nombre: 'Uno', precio: 32 }, 'fr'), 'Uno (32\u00a0€ par personne)');
});
// Lo que se envía de verdad, con un almacén y un transporte de mentira.
async function enviado(cliente, idiomas, textos = {}) {
  const emails = [];
  const almacen = {
    leerAjustes: () => ({ contacto: { telefono: '600 000 000', email: 'bar@ejemplo.com' }, bar: AJUSTES.bar, horario: null, idiomas }),
    leerEmails: () => ({}), leerPrivados: () => ({}), leerTraducciones: () => ({ textos }),
  };
  const correo = crearCorreo({ almacen, transporte: { enviar: async (email) => emails.push(email) }, base: 'https://a.es' });
  await correo.alCliente('reserva_confirmada', cliente);
  await correo.alBar('reserva_nueva', cliente);
  return emails;
}
const TODOS = { eu: true, en: true, fr: true };
const EN_CADA = Object.fromEntries(await Promise.all(TRADUCCIONES.map(async (codigo) => [codigo, await enviado(reserva({ idioma: codigo }), TODOS)])));
const [corregido] = await enviado(reserva({ idioma: 'fr' }), TODOS, { 'email:reserva_confirmada.asunto': { fr: { texto: 'Oui', de: huella('x') } } });
const [apagado] = await enviado(reserva({ idioma: 'en' }), { eu: true, en: false, fr: true });
const [antigua] = await enviado(reserva(), TODOS); // De antes de que hubiera idiomas.
const [ajustesViejos] = await enviado(reserva({ idioma: 'eu' }), { euskera: true });
caso('idiomas: al cliente, en el idioma de su reserva; al bar, siempre en castellano', () => {
  for (const [codigo, asunto, saludo] of [['eu', 'Zure erreserba', 'Kaixo, Maite'], ['en', 'Your booking', 'Hello, Maite'], ['fr', 'Votre réservation', 'Bonjour Maite']]) {
    const [suyo, alBar] = EN_CADA[codigo];
    assert.ok(suyo.asunto.startsWith(asunto) && suyo.texto.includes(saludo), codigo);
    assert.ok(alBar.asunto.startsWith('Reserva nueva') && alBar.texto.includes('sábado 9 de enero'));
  }
  assert.equal(corregido.asunto, 'Oui');
  assert.ok(ajustesViejos.asunto.startsWith('Zure erreserba'));
});
caso('idiomas: con su idioma apagado, y en las reservas antiguas, en castellano y sin enlaces a otra carpeta', () => {
  for (const email of [apagado, antigua]) assert.ok(email.asunto.startsWith('Tu reserva') && !/\/(eu|en|fr)\//.test(email.texto));
});

// ---------- Mensajes de contacto ----------
caso('contacto: el bar recibe el mensaje entero, escapado, y no sale en el asunto', () => {
  const ajustes = { bar: { nombre: 'El Bar', calle: 'Calle Uno, 1', localidad: 'Errenteria' }, contacto: { telefono: '600 000 000', email: 'bar@ejemplo.com' } };
  const { asunto, texto } = vistaEmails({}, ajustes).emails.find((e) => e.clave === 'mensaje_contacto');
  const valores = valoresMensaje({ nombre: 'Maite\nBcc: x', email: '', telefono: '600123123', mensaje: '<b>Hola</b>\n{telefono}' }, 'http://x');
  const email = componer({ asunto, texto, firma: 'F' }, valores, { base: 'http://x', ajustes });
  assert.equal(email.asunto, 'Mensaje desde la web: Maite Bcc: x');
  assert.ok(email.texto.includes('<b>Hola</b>\n{telefono}') && email.texto.includes('Email: No lo ha dejado') && email.texto.includes('/panel/#clientes'));
  assert.ok(email.html.includes('&lt;b&gt;Hola&lt;/b&gt;') && !email.html.includes('<b>Hola'));
  assert.throws(() => cambiarEmail({}, 'mensaje_contacto', { activo: true, asunto: 'Dice {mensaje}', texto }, ajustes), /no se puede usar aquí|Puedes usar/);
});

console.log(`\n${total} comprobaciones, todas bien.`);
