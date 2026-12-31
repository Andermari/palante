// Fechas y horas del bar. Siempre en hora de Madrid, esté donde esté el ordenador o el servidor.
// Las fechas de la web en otros idiomas las escribe idiomas.mjs.
import { CASTELLANO } from './idiomas.mjs';

const ZONA = 'Europe/Madrid';
export const MESES = Array.from({ length: 12 }, (_, i) => CASTELLANO.t(`fechas.mes_${i + 1}`));

// Un instante, visto en el reloj del bar: { fecha: '2027-01-09', hora: '21:00' }.
export function ahoraEnElBar(instante = new Date()) {
  const [fecha, hora] = instante.toLocaleString('sv-SE', { timeZone: ZONA }).split(' ');
  return { fecha, hora: hora.slice(0, 5) };
}

// Al revés: el instante en que el reloj del bar marca esa fecha y esa hora. Tiene en cuenta el cambio de hora.
export function instanteEnElBar(fecha, hora) {
  const comoUtc = Date.parse(`${fecha}T${hora}:00Z`);
  const desfase = (momento) => {
    const bar = ahoraEnElBar(new Date(momento));
    return Date.parse(`${bar.fecha}T${bar.hora}:00Z`) - momento;
  };
  // El desfase se mira dos veces: la primera puede caer al otro lado del cambio de hora.
  const aproximado = comoUtc - desfase(comoUtc);
  return new Date(comoUtc - desfase(aproximado));
}

// "2027-01-09T21:00:00+01:00": la fecha y la hora del bar con su diferencia horaria, como las piden los buscadores.
export function conZona(fecha, hora) {
  const minutos = (Date.parse(`${fecha}T${hora}:00Z`) - instanteEnElBar(fecha, hora)) / 60_000;
  const dos = (n) => String(n).padStart(2, '0');
  return `${fecha}T${hora}:00${minutos < 0 ? '-' : '+'}${dos(Math.floor(Math.abs(minutos) / 60))}:${dos(Math.abs(minutos) % 60)}`;
}

export function sumarDias(fecha, dias) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// 0 es lunes y 6, domingo.
export const diaDeLaSemana = (fecha) => (new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7;
export const lunesDe = (fecha) => sumarDias(fecha, -diaDeLaSemana(fecha));

// "sábado 9 de enero"
export const fechaLarga = (fecha) => CASTELLANO.fecha(fecha);
