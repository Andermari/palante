// Cuándo no se abre: los días y servicios que cierra el bar y los que ya cierra el horario semanal de Ajustes.
// Solo recibe y devuelve datos.
import { DIAS } from './ajustes.mjs';
import { ErrorDatos } from './errores.mjs';
import { ahoraEnElBar, diaDeLaSemana, fechaLarga, sumarDias } from './fechas.mjs';
import { comprobarFecha, servicioPasado, SERVICIOS } from './reservas.mjs';
import { exigirCampos, texto } from './validar.mjs';

const QUE = { dia: SERVICIOS, comida: ['comida'], cena: ['cena'] };
const DIAS_VISTA = 365;
const EN_PIE = ['aceptada', 'pendiente', 'en_espera'];

// ---------- Poner un cierre ----------
// "aunque_haya": cerrar aunque haya reservas. Devuelve { cierre: { id, desde, hasta, que, motivo, creado }, aunqueHaya }.
// El motivo es interno: no sale nunca del panel.
export function nuevoCierre(datos, cierres, { id, instante }) {
  exigirCampos(datos, ['desde', 'hasta', 'que', 'motivo', 'aunque_haya']);
  const hoy = ahoraEnElBar(instante).fecha;
  const desde = comprobarFecha(datos.desde, { campo: 'desde', etiqueta: 'Desde' });
  const hasta = comprobarFecha(datos.hasta || desde, { campo: 'hasta', etiqueta: 'Hasta' });
  if (desde < hoy) throw new ErrorDatos('Desde: no puede ser anterior a hoy.', { campo: 'desde' });
  if (hasta < desde) throw new ErrorDatos('Hasta: no puede ser anterior al primer día.', { campo: 'hasta' });
  if (hasta > sumarDias(hoy, DIAS_VISTA)) throw new ErrorDatos('Hasta: como máximo, dentro de un año.', { campo: 'hasta' });
  const { que, aunque_haya: aunqueHaya = false } = datos;
  if (!Object.hasOwn(QUE, que ?? '')) throw new ErrorDatos('Elige qué se cierra: todo el día, la comida o la cena.', { campo: 'que' });
  if (typeof aunqueHaya !== 'boolean') throw new ErrorDatos('Las casillas tienen que ser sí o no.', { campo: 'aunque_haya' });
  const motivo = texto(datos.motivo, { campo: 'motivo', etiqueta: 'Motivo', maximo: 80 });
  // Con dos cierres iguales, reabrir uno no abriría nada.
  if (cierres.some((c) => c.desde <= desde && c.hasta >= hasta && QUE[que].every((s) => QUE[c.que].includes(s)))) {
    throw new ErrorDatos('Eso ya está cerrado.', { estado: 409, campo: 'desde' });
  }
  return { cierre: { id, desde, hasta, que, motivo, creado: instante.toISOString() }, aunqueHaya };
}

export function reabrir(cierres, id) {
  if (!cierres.some((c) => c.id === id)) throw new ErrorDatos('Ese cierre ya no está.', { estado: 404 });
  return cierres.filter((c) => c.id !== id);
}

// ---------- Reservas que siguen en pie en un cierre ----------
// Cerrar no cancela nada: el bar las gestiona una a una.
export const afectadasPor = (reservas, { desde, hasta, que }, instante) => reservas
  .filter((r) => EN_PIE.includes(r.estado) && r.fecha >= desde && r.fecha <= hasta && QUE[que].includes(r.servicio) && !servicioPasado(r, instante))
  .sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`))
  .map(({ id, fecha, servicio, hora, nombre, comensales, estado }) => ({ id, fecha, servicio, hora, nombre, comensales, estado }));

// "2 reservas aceptadas, 1 petición sin responder y 1 en lista de espera"
export function contarAfectadas(afectadas) {
  const contar = (estado, uno, varios) => {
    const n = afectadas.filter((r) => r.estado === estado).length;
    return n ? `${n} ${n === 1 ? uno : varios}` : null;
  };
  const partes = [
    contar('aceptada', 'reserva aceptada', 'reservas aceptadas'),
    contar('pendiente', 'petición sin responder', 'peticiones sin responder'),
    contar('en_espera', 'persona en lista de espera', 'personas en lista de espera'),
  ].filter(Boolean);
  return partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0] ?? '';
}

// Los que no han terminado, el más próximo primero, cada uno con las reservas que siguen en pie.
export const verCierres = (cierres, reservas, instante) => cierres
  .filter((c) => c.hasta >= ahoraEnElBar(instante).fecha)
  .sort((a, b) => a.desde.localeCompare(b.desde) || a.hasta.localeCompare(b.hasta))
  .map((c) => ({ ...c, afectadas: afectadasPor(reservas, c, instante) }));

// ---------- Si un servicio está cerrado ----------
// En el horario, un día sin horas de comida o de cena cuenta como cerrado, igual que en la web. Sin rellenar, no cierra nada.
function cierraElHorario(horario, fecha, servicio) {
  if (!horario) return false;
  const dia = horario[DIAS[diaDeLaSemana(fecha)]];
  return dia.cerrado || !dia[servicio];
}

// Devuelve null si está abierto. El semanal manda sobre el puntual: reabrir este no abriría el servicio.
export function cierreDe({ cierres, horario }, fecha, servicio) {
  if (cierraElHorario(horario, fecha, servicio)) return { tipo: 'semanal', motivo: '' };
  const puntual = cierres.find((c) => c.desde <= fecha && c.hasta >= fecha && QUE[c.que].includes(servicio));
  return puntual ? { tipo: 'puntual', motivo: puntual.motivo } : null;
}

// Para la web: solo fechas y servicios, sin el motivo.
export function serviciosCerrados(contexto, desde, dias) {
  const fechas = Array.from({ length: dias }, (_, i) => sumarDias(desde, i));
  return fechas
    .map((fecha) => ({ fecha, servicios: SERVICIOS.filter((s) => cierreDe(contexto, fecha, s)) }))
    .filter((d) => d.servicios.length);
}

// Lo que se dice a quien pide mesa en un servicio cerrado. El mismo texto que en web/js/reservar.js.
export function exigirAbiertoParaWeb(contexto, { fecha, servicio }, telefono) {
  if (!cierreDe(contexto, fecha, servicio)) return;
  const todo = SERVICIOS.every((s) => cierreDe(contexto, fecha, s));
  throw new ErrorDatos(
    todo
      ? `El ${fechaLarga(fecha)} cerramos. Elige otro día o llámanos al ${telefono}.`
      : `El ${fechaLarga(fecha)} no abrimos para ${servicio === 'cena' ? 'cenar' : 'comer'}. Elige otro servicio u otro día, o llámanos al ${telefono}.`,
    { estado: 409, campo: todo ? 'fecha' : 'servicio' },
  );
}
