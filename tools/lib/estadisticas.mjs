// Las estadísticas del bar, sacadas de las reservas y las solicitudes que ya hay. Solo recibe y devuelve datos.
// No saben nada de quién visita la web: eso no se mide.
import { cierreDe } from './cierres.mjs';
import { claveDe, esAnonima } from './clientes.mjs';
import { enCifras, enCsv } from './csv.mjs';
import { ErrorDatos } from './errores.mjs';
import { ahoraEnElBar, diaDeLaSemana, lunesDe, sumarDias } from './fechas.mjs';
import { comprobarFecha, limiteDe, plazas, servicioPasado, SERVICIOS } from './reservas.mjs';

const DIAS_MAXIMOS = 731;
const DIAS_POR_DIA = 100; // Con más, las barras de un día no se distinguen: van por semanas.
export const POCAS = 10; // Con menos casos, un porcentaje engaña más de lo que dice.
const CLIENTES_MAXIMOS = 10;
const DESATENDIDOS_MAXIMOS = 10;

// ---------- Periodo ----------
export const contarDias = (desde, hasta) => (Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / 864e5 + 1;

// El mismo día, tres meses antes; si ese mes es más corto, su último día.
function tresMesesAntes(fecha) {
  const [ano, mes, dia] = fecha.split('-').map(Number);
  const ultimo = new Date(Date.UTC(ano, mes - 3, 0)).getUTCDate();
  return new Date(Date.UTC(ano, mes - 4, Math.min(dia, ultimo))).toISOString().slice(0, 10);
}
const ATAJOS = {
  7: (hoy) => sumarDias(hoy, -6),
  30: (hoy) => sumarDias(hoy, -29),
  meses: (hoy) => sumarDias(tresMesesAntes(hoy), 1),
  ano: (hoy) => `${hoy.slice(0, 4)}-01-01`,
};

// "pedido" es { periodo } con un atajo, o { desde, hasta }. Sin nada, los últimos 30 días. Los dos días entran, y hoy también.
export function leerPeriodo({ periodo, desde, hasta }, instante) {
  const hoy = ahoraEnElBar(instante).fecha;
  if (!desde && !hasta) {
    const atajo = periodo || '30';
    if (!Object.hasOwn(ATAJOS, atajo)) throw new ErrorDatos('Ese periodo no existe.', { campo: 'periodo' });
    return { desde: ATAJOS[atajo](hoy), hasta: hoy };
  }
  comprobarFecha(desde, { campo: 'desde', etiqueta: 'Desde' });
  comprobarFecha(hasta, { campo: 'hasta', etiqueta: 'Hasta' });
  if (hasta > hoy) throw new ErrorDatos('Hasta: como mucho, hoy. Lo que viene está en el calendario.', { campo: 'hasta' });
  if (hasta < desde) throw new ErrorDatos('Hasta: no puede ser anterior al primer día.', { campo: 'hasta' });
  if (contarDias(desde, hasta) > DIAS_MAXIMOS) throw new ErrorDatos('El periodo puede ser, como máximo, de dos años.', { campo: 'desde' });
  return { desde, hasta };
}

// ---------- Cuentas ----------
const contar = (lista, vale) => lista.reduce((n, e) => n + (vale(e) ? 1 : 0), 0);
const sumar = (lista, leer) => lista.reduce((n, e) => n + leer(e), 0);
const redondear = (n) => Math.round(n * 10) / 10;
// Nunca divide por cero: sin casos no hay cifra, que no es lo mismo que 0.
const porcentaje = (parte, total) => (total ? redondear((parte * 100) / total) : null);
const media = (valores) => (valores.length ? sumar(valores, (v) => v) / valores.length : null);
function mediana(valores) {
  if (!valores.length) return null;
  const orden = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(orden.length / 2);
  return orden.length % 2 ? orden[medio] : (orden[medio - 1] + orden[medio]) / 2;
}

const aceptada = (r) => r.estado === 'aceptada';
const dentro = ({ desde, hasta }) => (r) => r.fecha >= desde && r.fecha <= hasta;
// Vinieron, hasta donde se sabe: aceptada, con su hora ya pasada y sin marcar como "No se presentó".
const servida = (instante) => {
  const { fecha, hora } = ahoraEnElBar(instante);
  return (r) => aceptada(r) && r.asistencia !== 'no_presentado' && `${r.fecha} ${r.hora}` <= `${fecha} ${hora}`;
};

// Los servicios del periodo que ya han terminado, con las plazas aceptadas entre el aforo. No entran los cerrados sin reservas ni
// los de antes de que el bar empezara a apuntar aquí: saldrían vacíos sin haberlo estado.
function serviciosTerminados(reservas, contexto, { desde, hasta }, inicio, instante) {
  const hoy = ahoraEnElBar(instante).fecha;
  const ocupadas = new Map();
  for (const r of reservas.filter(aceptada)) {
    const clave = `${r.fecha} ${r.servicio}`;
    ocupadas.set(clave, (ocupadas.get(clave) ?? 0) + plazas(r));
  }
  const lista = [];
  for (let fecha = desde > inicio ? desde : inicio; fecha <= hasta && fecha <= hoy; fecha = sumarDias(fecha, 1)) {
    for (const servicio of SERVICIOS) {
      if (fecha === hoy && !servicioPasado({ fecha, servicio, hora: '00:00' }, instante)) continue;
      const suyas = ocupadas.get(`${fecha} ${servicio}`) ?? 0;
      if (!suyas && cierreDe(contexto, fecha, servicio)) continue;
      lista.push({ fecha, servicio, ocupacion: (suyas * 100) / limiteDe(contexto.limites, fecha, servicio) });
    }
  }
  return lista;
}

// Cada cifra: { valor, casos }. "valor" es null si no hay de qué sacarla.
function sacarCifras(todas, contexto, periodo, inicio, instante) {
  const suyas = todas.filter(dentro(periodo));
  const aceptadas = suyas.filter(aceptada);
  // Salir de la lista de espera no es cancelar: no había mesa.
  const canceladas = suyas.filter((r) => r.estado === 'cancelada' && !r.de_espera);
  const marcadas = aceptadas.filter((r) => r.asistencia);
  const visitas = suyas.filter(servida(instante));
  const terminados = serviciosTerminados(suyas, contexto, periodo, inicio, instante);
  const deLaWeb = suyas.filter((r) => r.origen === 'web' && r.respondida);
  const minutos = deLaWeb.map((r) => (Date.parse(r.respondida) - Date.parse(r.creada)) / 60_000);

  // Quien no dejó teléfono ni email no se puede reconocer otra vez: ni es nuevo ni repite.
  const conocidas = visitas.filter((r) => !esAnonima(r));
  const vinieron = new Set(conocidas.map(claveDe));
  const deAntes = new Set(todas.filter((r) => r.fecha < periodo.desde && servida(instante)(r)).map(claveDe));
  const repiten = contar([...vinieron], (clave) => deAntes.has(clave));

  return {
    aceptadas: { valor: aceptadas.length, casos: aceptadas.length },
    comensales: { valor: sumar(visitas, (r) => r.comensales), casos: visitas.length },
    ocupacion: { valor: terminados.length ? redondear(media(terminados.map((s) => s.ocupacion))) : null, casos: terminados.length },
    cancelaciones: {
      valor: porcentaje(canceladas.length, aceptadas.length + canceladas.length), casos: aceptadas.length + canceladas.length,
      canceladas: canceladas.length, por_bar: contar(canceladas, (r) => r.cancelada_por === 'bar'),
    },
    ausencias: {
      valor: porcentaje(contar(marcadas, (r) => r.asistencia === 'no_presentado'), marcadas.length), casos: marcadas.length,
      ausentes: contar(marcadas, (r) => r.asistencia === 'no_presentado'),
    },
    respuesta: { valor: minutos.length ? Math.round(media(minutos)) : null, casos: minutos.length, mediana: minutos.length ? Math.round(mediana(minutos)) : null },
    clientes: { valor: vinieron.size - repiten, casos: vinieron.size, repiten, sin_identificar: visitas.length - conocidas.length },
  };
}

// ---------- Gráficos ----------
function porTramos(visitas, { desde, hasta }) {
  const cada = contarDias(desde, hasta) > DIAS_POR_DIA ? 'semana' : 'dia';
  const inicioDe = cada === 'semana' ? lunesDe : (fecha) => fecha;
  const tramos = new Map();
  for (let fecha = desde; fecha <= hasta; fecha = sumarDias(fecha, 1)) {
    const clave = inicioDe(fecha);
    if (!tramos.has(clave)) tramos.set(clave, { desde: fecha, hasta: fecha, comida: 0, cena: 0 });
    tramos.get(clave).hasta = fecha;
  }
  for (const r of visitas) tramos.get(inicioDe(r.fecha))[r.servicio] += r.comensales;
  return { cada, tramos: [...tramos.values()] };
}

const rejilla = (terminados) => Array.from({ length: 7 }, (_, dia) => SERVICIOS.map((servicio) => {
  const suyos = terminados.filter((s) => s.servicio === servicio && diaDeLaSemana(s.fecha) === dia);
  return { dia, servicio, casos: suyos.length, ocupacion: suyos.length ? redondear(media(suyos.map((s) => s.ocupacion))) : null };
})).flat();

// De media en media hora, sin saltarse las que quedan vacías en medio de un servicio (hasta dos horas).
function porHoras(reservas) {
  const cuantas = new Map();
  for (const { hora } of reservas) {
    const tramo = Number(hora.slice(0, 2)) * 2 + (hora.slice(3) >= '30' ? 1 : 0);
    cuantas.set(tramo, (cuantas.get(tramo) ?? 0) + 1);
  }
  const orden = [...cuantas.keys()].sort((a, b) => a - b);
  const todas = orden.flatMap((m, i) => (i && m - orden[i - 1] <= 4 ? Array.from({ length: m - orden[i - 1] }, (_, k) => orden[i - 1] + k + 1) : [m]));
  return todas.map((m) => ({ hora: `${String(Math.floor(m / 2)).padStart(2, '0')}:${m % 2 ? '30' : '00'}`, total: cuantas.get(m) ?? 0 }));
}

// Cada reserva cuenta una vez. Un grupo que además vino de otro sitio es un grupo.
const ORIGENES = [
  ['grupos', (r, { grupos }) => grupos.has(r.id)],
  ['espera', (r) => r.tras_espera === true],
  ['bar', (r) => r.origen === 'bar'],
  ['web', () => true],
];
const porOrigen = (aceptadas, contexto) => {
  const suyo = aceptadas.map((r) => ORIGENES.find(([, vale]) => vale(r, contexto))[0]);
  return ['web', 'bar', 'espera', 'grupos'].map((clave) => ({ clave, total: contar(suyo, (o) => o === clave) }));
};

const TAMANOS = [['1-2', 1, 2], ['3-4', 3, 4], ['5-8', 5, 8], ['9 o más', 9, Infinity]];
const porTamano = (aceptadas) => TAMANOS.map(([clave, minimo, maximo]) =>
  ({ clave, total: contar(aceptadas, (r) => r.comensales >= minimo && r.comensales <= maximo) }));

// ---------- Listas ----------
function masVisitas(visitas) {
  const grupos = new Map();
  for (const r of visitas) if (!esAnonima(r)) grupos.set(claveDe(r), [...(grupos.get(claveDe(r)) ?? []), r]);
  return [...grupos.values()]
    .map((suyas) => ({
      nombre: suyas.reduce((a, b) => (b.creada > a.creada ? b : a)).nombre, // El último con el que reservó, como en Clientes.
      visitas: suyas.length,
      comensales: sumar(suyas, (r) => r.comensales),
      ultima: suyas.reduce((ultima, r) => (r.fecha > ultima ? r.fecha : ultima), ''),
    }))
    .sort((a, b) => b.visitas - a.visitas || b.comensales - a.comensales || a.nombre.localeCompare(b.nombre, 'es'))
    .slice(0, CLIENTES_MAXIMOS);
}

function sinAtender(reservas) {
  const dias = new Map();
  for (const r of reservas) {
    if (!['rechazada', 'caducada'].includes(r.estado)) continue;
    const dia = dias.get(r.fecha) ?? { fecha: r.fecha, rechazadas: 0, caducadas: 0, comensales: 0 };
    dia[`${r.estado}s`] += 1;
    dia.comensales += r.comensales;
    dias.set(r.fecha, dia);
  }
  return [...dias.values()].sort((a, b) => b.comensales - a.comensales || a.fecha.localeCompare(b.fecha)).slice(0, DESATENDIDOS_MAXIMOS);
}

// ---------- Todo junto ----------
// "contexto" es { limites, cierres, horario }, como en Hoy. Las reservas tienen que venir con las esperas ya caducadas. Cada
// reserva cuenta en el día de la mesa, no en el que se pidió.
export function calcularEstadisticas({ reservas, solicitudes = [], contexto, periodo, instante }) {
  const { desde, hasta } = periodo;
  const dias = contarDias(desde, hasta);
  const primera = reservas.reduce((antes, r) => (!antes || r.creada < antes ? r.creada : antes), null);
  const inicio = primera ? ahoraEnElBar(new Date(primera)).fecha : sumarDias(hasta, 1); // Sin reservas no hay servicios que contar.
  const suyas = reservas.filter(dentro(periodo));
  const aceptadas = suyas.filter(aceptada);
  const visitas = suyas.filter(servida(instante));
  const cifras = sacarCifras(reservas, contexto, periodo, inicio, instante);

  // El periodo anterior, de los mismos días, solo si tiene algo con lo que comparar.
  const previo = { desde: sumarDias(desde, -dias), hasta: sumarDias(desde, -1) };
  const hayPrevio = reservas.some(dentro(previo));
  const antes = hayPrevio ? sacarCifras(reservas, contexto, previo, inicio, instante) : {};
  const grupos = new Set(solicitudes.map((s) => s.reserva).filter(Boolean));

  return {
    periodo: { desde, hasta, dias },
    anterior: hayPrevio ? { ...previo, incompleto: inicio > previo.desde } : null,
    inicio: primera && inicio,
    total: suyas.length,
    pocas: suyas.length < POCAS,
    cifras: Object.fromEntries(Object.entries(cifras).map(([clave, cifra]) =>
      [clave, { ...cifra, antes: antes[clave]?.casos ? { valor: antes[clave].valor, casos: antes[clave].casos } : null }])),
    por_dia: porTramos(visitas, periodo),
    rejilla: rejilla(serviciosTerminados(suyas, contexto, periodo, inicio, instante)),
    horas: porHoras(suyas),
    origenes: porOrigen(aceptadas, { grupos }),
    tamanos: porTamano(aceptadas),
    clientes: masVisitas(visitas),
    sin_atender: sinAtender(suyas),
  };
}

// ---------- CSV ----------
const ESTADOS = {
  pendiente: 'Pendiente', aceptada: 'Aceptada', rechazada: 'Rechazada', cancelada: 'Cancelada', en_espera: 'En lista de espera', caducada: 'Caducada',
};
const enElReloj = (iso) => {
  if (!iso) return '';
  const { fecha, hora } = ahoraEnElBar(new Date(iso));
  return `${enCifras(fecha)} ${hora}`;
};
// Sin el comentario del cliente: a menudo lleva alergias, que son datos de salud, y no hace falta para contar.
const COLUMNAS = [
  ['Fecha', (r) => enCifras(r.fecha)],
  ['Servicio', (r) => (r.servicio === 'cena' ? 'Cena' : 'Comida')],
  ['Hora', (r) => r.hora],
  ['Comensales', (r) => r.comensales],
  ['Plazas', (r) => String(plazas(r)).replace('.', ',')],
  ['Nombre', (r) => r.nombre],
  ['Teléfono', (r) => r.telefono ?? ''],
  ['Email', (r) => r.email ?? ''],
  ['Estado', (r) => ESTADOS[r.estado]],
  ['Cancelada por', (r) => ({ bar: 'El bar', cliente: 'El cliente' })[r.cancelada_por] ?? ''],
  ['Asistencia', (r) => ({ vino: 'Vino', no_presentado: 'No se presentó' })[r.asistencia] ?? ''],
  ['Origen', (r) => (r.origen === 'bar' ? 'Apuntada por el bar' : 'Web')],
  ['Pedida', (r) => enElReloj(r.creada)],
  ['Respondida', (r) => enElReloj(r.respondida)],
];
export const reservasEnCsv = (reservas, periodo) => enCsv(COLUMNAS, reservas.filter(dentro(periodo))
  .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`)));
