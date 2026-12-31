// Los fichajes: entradas y salidas de cada trabajador, y sus correcciones. Solo recibe y devuelve datos.
//
// Son apuntes que se añaden al final de un fichero (almacen.mjs) y no se cambian ni se borran nunca. Hay de dos clases:
//   { id, clase: 'fichaje', trabajador, marca, cuando }
//       marca es "entrada" o "salida" y cuando, la hora del servidor
//   { id, clase: 'correccion', trabajador, que, sobre, marca, cuando, motivo, autor, creada }
//       que es "anadir" (faltaba una marca), "cambiar" (la hora de una) o "anular" (una que sobra)
//       sobre, el id de la marca que se cambia o se anula; con "anadir", null: la marca nueva lleva el id de la corrección
// Lo que vale ahora se calcula cada vez, aplicando las correcciones en su orden. El apunte original sigue ahí y se enseña.
//
// Un tramo cuenta entero en el día en que se entró, también si se sale pasada la medianoche. Los minutos se cuentan de hora en punto
// a hora en punto del reloj, sin segundos, para que las sumas salgan con lo que se ve.
import { enCifras, enCsv } from './csv.mjs';
import { ErrorDatos } from './errores.mjs';
import { ahoraEnElBar, instanteEnElBar, sumarDias } from './fechas.mjs';
import { comprobarFecha } from './reservas.mjs';
import { exigirCampos, texto } from './validar.mjs';

const MARCAS = ['entrada', 'salida'];
const FIN_NOCHE = '06:00'; // Hasta esta hora, quien entró ayer puede seguir en su turno. Después, es que se olvidó de fichar la salida.
const TRAMO_MAXIMO = 24 * 60; // Minutos. Una entrada y una salida más separadas no son del mismo turno.
const MOTIVO_MAXIMO = 200;

const alMinuto = (instante) => Math.floor(Date.parse(instante) / 60_000);
const diaDe = (instante) => ahoraEnElBar(new Date(instante)).fecha;
const seOlvido = (entrada, ahora) => ahora >= instanteEnElBar(sumarDias(diaDe(entrada), 1), FIN_NOCHE);

// ---------- Lo que vale ahora ----------
// Las marcas de un trabajador con sus correcciones aplicadas, por hora:
//   { id, marca, cuando, original, anadida, anulada, correcciones }. "original" es la hora fichada, o null si la añadió el dueño.
function marcasDe(apuntes, trabajador) {
  const marcas = new Map();
  for (const a of apuntes) {
    if (a.trabajador !== trabajador) continue;
    if (a.clase === 'fichaje') {
      marcas.set(a.id, { id: a.id, marca: a.marca, cuando: a.cuando, original: a.cuando, anulada: false, correcciones: [] });
      continue;
    }
    const { id, que, sobre, marca, cuando, motivo, autor, creada } = a;
    const previa = que === 'anadir' ? { id, marca, original: null, anulada: false, correcciones: [] } : marcas.get(sobre);
    if (!previa) continue; // No puede pasar: solo se corrige lo que existe.
    marcas.set(previa.id, {
      ...previa, cuando: que === 'anular' ? previa.cuando : cuando, anulada: que === 'anular',
      correcciones: [...previa.correcciones, { que, antes: que === 'anadir' ? null : previa.cuando, despues: que === 'anular' ? null : cuando, motivo, autor, creada }],
    });
  }
  // Con la misma hora, primero la salida: quien sale y vuelve a entrar en el mismo minuto.
  return [...marcas.values()].sort((a, b) => a.cuando.localeCompare(b.cuando) || b.marca.localeCompare(a.marca));
}

// De las marcas a los tramos: [{ dia, entrada, salida, minutos, incidencia, abierto }].
//   incidencia   "sin_salida" (se olvidó, o entró otra vez sin haber salido) o "sin_entrada". Esos tramos no suman
//   abierto      está trabajando ahora mismo. Tampoco suma, hasta que salga
function enTramos(marcas, ahora) {
  const tramos = [];
  let entrada = null;
  const cerrar = (salida) => {
    const minutos = alMinuto(salida.cuando) - alMinuto(entrada.cuando);
    tramos.push({ dia: diaDe(entrada.cuando), entrada, salida, minutos, incidencia: null, abierto: false });
    entrada = null;
  };
  const dejarAbierto = (abierto) => {
    tramos.push({ dia: diaDe(entrada.cuando), entrada, salida: null, minutos: null, incidencia: abierto ? null : 'sin_salida', abierto });
    entrada = null;
  };
  for (const m of marcas) {
    if (m.anulada) continue;
    if (m.marca === 'entrada') {
      if (entrada) dejarAbierto(false);
      entrada = m;
    } else if (entrada && alMinuto(m.cuando) - alMinuto(entrada.cuando) <= TRAMO_MAXIMO) cerrar(m);
    else {
      if (entrada) dejarAbierto(false);
      tramos.push({ dia: diaDe(m.cuando), entrada: null, salida: m, minutos: null, incidencia: 'sin_entrada', abierto: false });
    }
  }
  if (entrada) dejarAbierto(!seOlvido(entrada.cuando, ahora));
  return tramos;
}

// ---------- Fichar ----------
// { dentro, desde, incidencias }: si está trabajando y desde cuándo, y cuántos turnos suyos están por arreglar.
export function situacionDe(apuntes, trabajador, ahora) {
  const tramos = enTramos(marcasDe(apuntes, trabajador), ahora);
  const abierto = tramos.find((t) => t.abierto);
  return { dentro: Boolean(abierto), desde: abierto?.entrada.cuando ?? null, incidencias: tramos.filter((t) => t.incidencia).length };
}

const enHora = (instante, ahora) => {
  const { fecha, hora } = ahoraEnElBar(new Date(instante));
  return `a las ${hora}${fecha === ahoraEnElBar(ahora).fecha ? '' : ' de ayer'}`;
};

// El panel dice qué botón se ha pulsado: si con otra pestaña, o con dos toques seguidos, ya estaba hecho, no se apunta otra vez.
export function fichar(apuntes, datos, { id, trabajador, instante }) {
  exigirCampos(datos, ['marca']);
  const { marca } = datos;
  if (!MARCAS.includes(marca)) throw new ErrorDatos('Ficha una entrada o una salida.', { campo: 'marca' });
  const { dentro, desde } = situacionDe(apuntes, trabajador, instante);
  if (marca === 'entrada' && dentro) throw new ErrorDatos(`Ya habías fichado la entrada ${enHora(desde, instante)}.`, { estado: 409 });
  if (marca === 'salida' && !dentro) throw new ErrorDatos('No hay ninguna entrada abierta: ficha primero la entrada.', { estado: 409 });
  const cuando = instante.toISOString();
  // Si alguien ha atrasado el reloj del ordenador, la salida quedaría antes que la entrada.
  if (desde && cuando < desde) throw new ErrorDatos('El reloj del ordenador del bar va atrasado. Avisa al dueño antes de fichar.', { estado: 409 });
  return { id, clase: 'fichaje', trabajador, marca, cuando };
}

// ---------- Corregir ----------
// Del panel llega { trabajador, que, sobre, marca, fecha, hora, motivo }. Devuelve el apunte nuevo.
export function corregir(apuntes, datos, { id, autor, instante }) {
  exigirCampos(datos, ['trabajador', 'que', 'sobre', 'marca', 'fecha', 'hora', 'motivo']);
  const { trabajador, que, sobre = null } = datos;
  if (!['anadir', 'cambiar', 'anular'].includes(que)) throw new ErrorDatos('Elige qué se corrige.', { campo: 'que' });
  const marcas = marcasDe(apuntes, trabajador);
  const previa = que === 'anadir' ? null : marcas.find((m) => m.id === sobre);
  if (que !== 'anadir' && !previa) throw new ErrorDatos('Ese fichaje no existe.', { estado: 404 });
  if (previa?.anulada) throw new ErrorDatos('Ese fichaje ya está anulado.', { estado: 409 });
  const marca = previa?.marca ?? datos.marca;
  if (!MARCAS.includes(marca)) throw new ErrorDatos('Elige si es una entrada o una salida.', { campo: 'marca' });
  const cuando = que === 'anular' ? null : leerMomento(datos, instante);
  if (que === 'cambiar' && alMinuto(cuando) === alMinuto(previa.cuando)) throw new ErrorDatos('Hora: es la que ya tenía.', { campo: 'hora' });
  if (cuando && marcas.some((m) => !m.anulada && m.id !== previa?.id && m.marca === marca && alMinuto(m.cuando) === alMinuto(cuando))) {
    throw new ErrorDatos(`Ya hay una ${marca} a esa hora.`, { estado: 409, campo: 'hora' });
  }
  const motivo = texto(datos.motivo, { campo: 'motivo', etiqueta: 'Motivo', maximo: MOTIVO_MAXIMO, obligatorio: true });
  return { id, clase: 'correccion', trabajador, que, sobre: previa?.id ?? null, marca, cuando, motivo, autor, creada: instante.toISOString() };
}

function leerMomento({ fecha, hora }, ahora) {
  comprobarFecha(fecha);
  if (typeof hora !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new ErrorDatos('Hora: escríbela como 09:00.', { campo: 'hora' });
  const momento = instanteEnElBar(fecha, hora);
  const visto = ahoraEnElBar(momento);
  if (visto.fecha !== fecha || visto.hora !== hora) throw new ErrorDatos('Hora: esa noche se adelanta el reloj y esa hora no existe.', { campo: 'hora' });
  if (momento > ahora) throw new ErrorDatos('Hora: todavía no ha llegado.', { campo: 'hora' });
  return momento.toISOString();
}

// ---------- Ver un mes ----------
export function comprobarMesFichajes(mes, instante) {
  const elegido = mes || ahoraEnElBar(instante).fecha.slice(0, 7);
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(elegido)) throw new ErrorDatos('Elige un mes válido.', { campo: 'mes' });
  return elegido;
}

// "nombreDe(id)" dice quién hizo cada corrección. "otro_dia": si no es del día del tramo, qué día es.
function verMarca(m, dia, nombreDe) {
  if (!m) return null;
  const conDia = (instante) => {
    const { fecha, hora } = ahoraEnElBar(new Date(instante));
    return { hora, otro_dia: fecha === dia ? null : fecha };
  };
  return {
    id: m.id, marca: m.marca, ...conDia(m.cuando), fecha: diaDe(m.cuando), original: m.original && m.original !== m.cuando ? conDia(m.original) : null, anadida: m.original === null,
    correcciones: m.correcciones.map((c) => ({
      que: c.que, antes: c.antes && conDia(c.antes), despues: c.despues && conDia(c.despues), motivo: c.motivo, autor: nombreDe(c.autor),
      creada: ahoraEnElBar(new Date(c.creada)),
    })),
  };
}

// Los días del mes con algo fichado, el último primero: { mes, dias: [{ fecha, tramos, anuladas, minutos }], minutos, incidencias }.
export function verMesFichajes(apuntes, trabajador, mes, ahora, nombreDe) {
  const marcas = marcasDe(apuntes, trabajador);
  const dias = new Map();
  const enDia = (fecha) => {
    if (!dias.has(fecha)) dias.set(fecha, { fecha, tramos: [], anuladas: [], minutos: 0 });
    return dias.get(fecha);
  };
  for (const { dia, entrada, salida, minutos, incidencia, abierto } of enTramos(marcas, ahora)) {
    if (!dia.startsWith(mes)) continue;
    const suyo = enDia(dia);
    suyo.tramos.push({ entrada: verMarca(entrada, dia, nombreDe), salida: verMarca(salida, dia, nombreDe), minutos, incidencia, abierto });
    suyo.minutos += minutos ?? 0;
  }
  for (const m of marcas) if (m.anulada && diaDe(m.cuando).startsWith(mes)) enDia(diaDe(m.cuando)).anuladas.push(verMarca(m, diaDe(m.cuando), nombreDe));
  const lista = [...dias.values()].sort((a, b) => b.fecha.localeCompare(a.fecha));
  return {
    mes, dias: lista, minutos: lista.reduce((suma, d) => suma + d.minutos, 0),
    incidencias: lista.reduce((suma, d) => suma + d.tramos.filter((t) => t.incidencia).length, 0),
  };
}

// Todos, para el dueño: los activos siempre, y los desactivados si ese mes ficharon.
export const verMesDeTodos = (apuntes, trabajadores, mes, ahora, nombreDe) => trabajadores
  .map((t) => ({ id: t.id, nombre: t.nombre, activo: t.activo, ...verMesFichajes(apuntes, t.id, mes, ahora, nombreDe) }))
  .filter((t) => t.activo || t.dias.length)
  .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

// Turnos con algo que arreglar, de cualquier fecha: { total, mes }. "mes" es el del más antiguo, para ir a él.
export function turnosPorRevisar(apuntes, trabajadores, ahora) {
  const dias = trabajadores.flatMap((t) => enTramos(marcasDe(apuntes, t.id), ahora).filter((x) => x.incidencia).map((x) => x.dia)).sort();
  return { total: dias.length, mes: dias[0]?.slice(0, 7) ?? null };
}

// ---------- CSV ----------
const enHoras = (minutos) => `${Math.floor(minutos / 60)}:${String(minutos % 60).padStart(2, '0')}`;
const INCIDENCIAS = { sin_salida: 'Falta la salida', sin_entrada: 'Falta la entrada' };
const correccionesDe = (tramo) => [tramo.entrada, tramo.salida].filter(Boolean).flatMap((m) => m.correcciones.map((c) => ({ ...c, marca: m.marca })));
const QUE = { anadir: 'añadida', cambiar: 'cambiada', anular: 'anulada' };
const enUnaLinea = (c) => `${c.marca} ${QUE[c.que]}${c.antes ? `, antes ${c.antes.hora}` : ''}: ${c.motivo} (${c.autor}, ${enCifras(c.creada.fecha)})`;
const fila = (marca, campo) => (marca ? marca[campo] : '');
const COLUMNAS = [
  ['Trabajador', (f) => f.nombre],
  ['Día', (f) => enCifras(f.fecha)],
  ['Entrada', (f) => fila(f.entrada, 'hora')],
  ['Salida', (f) => fila(f.salida, 'hora')],
  ['Día de salida', (f) => (f.salida ? enCifras(f.salida.fecha) : '')],
  ['Horas', (f) => (f.minutos === null ? '' : enHoras(f.minutos))],
  ['Minutos', (f) => f.minutos ?? ''],
  ['Total del día', (f) => (f.ultimo ? enHoras(f.delDia) : '')],
  ['Total del mes', (f) => (f.final ? enHoras(f.delMes) : '')],
  ['Situación', (f) => f.situacion],
  ['Entrada fichada', (f) => fila(f.entrada?.original, 'hora')],
  ['Salida fichada', (f) => fila(f.salida?.original, 'hora')],
  ['Correcciones', (f) => f.correcciones],
];

// Una línea por tramo, del día 1 en adelante. Los fichajes anulados también salen: se tiene que ver que existieron.
export function fichajesEnCsv(personas) {
  const filas = personas.flatMap(({ nombre, dias, minutos: delMes }) => {
    const suyas = [...dias].reverse().flatMap(({ fecha, tramos, anuladas, minutos: delDia }) => [
      ...tramos.map((t, i) => ({
        ...t, nombre, fecha, delDia, ultimo: i === tramos.length - 1, situacion: t.abierto ? 'Sin terminar' : INCIDENCIAS[t.incidencia] ?? '',
        correcciones: correccionesDe(t).map(enUnaLinea).join(' | '),
      })),
      ...anuladas.map((m) => ({
        nombre, fecha, minutos: null, [m.marca]: m, situacion: 'Anulado: no cuenta', correcciones: m.correcciones.map((c) => enUnaLinea({ ...c, marca: m.marca })).join(' | '),
      })),
    ]);
    if (suyas.length) Object.assign(suyas.at(-1), { final: true, delMes });
    return suyas;
  });
  return enCsv(COLUMNAS, filas);
}
