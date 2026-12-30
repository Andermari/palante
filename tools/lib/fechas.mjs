// Fechas y horas del bar. Siempre en hora de Madrid, esté donde esté el ordenador o el servidor.
const ZONA = 'Europe/Madrid';
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const MESES = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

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

export function sumarDias(fecha, dias) {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// 0 es lunes y 6, domingo.
export const diaDeLaSemana = (fecha) => (new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7;
export const lunesDe = (fecha) => sumarDias(fecha, -diaDeLaSemana(fecha));

// "sábado 9 de enero"
export function fechaLarga(fecha) {
  const d = new Date(`${fecha}T00:00:00Z`);
  return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} de ${MESES[d.getUTCMonth()]}`;
}
