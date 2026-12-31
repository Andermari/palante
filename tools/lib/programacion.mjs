// Reglas de la publicación programada. Solo recibe y devuelve datos; quien publica es tools/publicar.mjs.
//
// Se guarda { programada, ultima }:
//   programada  { fecha, hora, creada, quien }, o null. Fecha y hora del bar. Solo cabe una. "quien", el trabajador que la puso
//   ultima      cómo acabó la última: { fecha, hora, estado, motivo, cambios, tarde, terminada }, o null
//               "estado" es publicada, vacia (ya no había cambios) o fallida. "tarde": el servidor estaba apagado a esa hora
import { ErrorDatos } from './errores.mjs';
import { ahoraEnElBar, instanteEnElBar, sumarDias } from './fechas.mjs';
import { exigirCampos } from './validar.mjs';

export const SIN_PROGRAMAR = { programada: null, ultima: null };
const DIAS_MAXIMOS = 365;

export const momentoDe = ({ fecha, hora }) => instanteEnElBar(fecha, hora);
export const yaToca = (programada, instante) => Boolean(programada) && momentoDe(programada) <= instante;

const esFecha = (f) => typeof f === 'string' && /^20\d\d-\d\d-\d\d$/.test(f) && !Number.isNaN(Date.parse(`${f}T00:00:00Z`)) && sumarDias(f, 0) === f;

// "cambios", cuántos hay ahora sin publicar. Los que se hagan después también se publicarán.
export function programar(estado, datos, { instante, cambios, quien }) {
  exigirCampos(datos, ['fecha', 'hora']);
  const { fecha, hora } = datos;
  if (estado.programada) throw new ErrorDatos('Ya hay una publicación programada. Cancélala antes de poner otra.', { estado: 409 });
  if (!esFecha(fecha)) throw new ErrorDatos('Fecha: elige un día válido.', { campo: 'fecha' });
  if (typeof hora !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) throw new ErrorDatos('Hora: escríbela como 09:00.', { campo: 'hora' });
  const momento = momentoDe({ fecha, hora });
  const enElBar = ahoraEnElBar(momento);
  if (enElBar.fecha !== fecha || enElBar.hora !== hora) {
    throw new ErrorDatos('Hora: esa noche se adelanta el reloj y esa hora no existe. Elige otra.', { campo: 'hora' });
  }
  if (momento <= instante) {
    const { fecha: hoy } = ahoraEnElBar(instante);
    throw new ErrorDatos(fecha < hoy ? 'Fecha: ese día ya ha pasado.' : 'Hora: esa hora ya ha pasado.', { campo: fecha < hoy ? 'fecha' : 'hora' });
  }
  if (fecha > sumarDias(ahoraEnElBar(instante).fecha, DIAS_MAXIMOS)) throw new ErrorDatos('Fecha: como máximo, dentro de un año.', { campo: 'fecha' });
  if (!cambios) throw new ErrorDatos('No hay cambios que publicar.', { estado: 409 });
  return { programada: { fecha, hora, creada: instante.toISOString(), ...(quien && { quien }) }, ultima: null };
}

export function cancelarProgramada(estado) {
  if (!estado.programada) throw new ErrorDatos('Ya no hay ninguna publicación programada.', { estado: 404 });
  return { ...estado, programada: null };
}

// Pase lo que pase, la programación se gasta: si falló, no puede publicar por sorpresa una hora después.
export const terminar = ({ programada: { fecha, hora } }, { estado, motivo = '', cambios = 0, tarde = false }, instante) =>
  ({ programada: null, ultima: { fecha, hora, estado, motivo, cambios, tarde, terminada: instante.toISOString() } });
