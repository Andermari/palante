// Compone el fichero iCalendar (RFC 5545) con el que el cliente guarda su reserva en el calendario. Solo trabaja con texto.
import { direccionCompleta } from './ajustes.mjs';
import { ahoraEnElBar, instanteEnElBar } from './fechas.mjs';
import { CASTELLANO } from './idiomas.mjs';

const DURACION = 2 * 60 * 60 * 1000;
const OCTETOS_LINEA = 75;

// Las reglas del cambio de hora: el último domingo de marzo y el último de octubre.
const ZONA_MADRID = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Madrid',
  'BEGIN:DAYLIGHT',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'END:STANDARD',
  'END:VTIMEZONE',
];

const escaparTexto = (texto) => texto.replace(/[\\;,]/g, '\\$&').replace(/\r\n?|\n/g, '\\n');

// El máximo se cuenta en octetos, no en letras: una "ñ" ocupa dos. Las líneas que siguen empiezan por un espacio.
function plegar(linea) {
  const medir = new TextEncoder();
  let resultado = '';
  let octetos = 0;
  for (const letra of linea) {
    const suyos = medir.encode(letra).length;
    if (octetos + suyos > OCTETOS_LINEA) {
      resultado += '\r\n ';
      octetos = 1;
    }
    resultado += letra;
    octetos += suyos;
  }
  return resultado;
}

const compacta = ({ fecha, hora }) => `${fecha}T${hora}00`.replace(/[-:]/g, '');

// "ajustes" son los publicados; "instante", el momento en que se genera. No lleva ningún dato del cliente.
export function componerCalendario({ id, fecha, hora, comensales }, { bar, contacto }, instante, i = CASTELLANO) {
  const fin = ahoraEnElBar(new Date(instanteEnElBar(fecha, hora).getTime() + DURACION));
  const mesa = i.t(comensales === 1 ? 'emails.calendario_mesa_uno' : 'emails.calendario_mesa', { n: comensales });
  const descripcion = `${mesa}\n${i.t('emails.calendario_telefono', { telefono: contacto.telefono })}`;
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//El Palante//Reservas//${i.codigo.toUpperCase()}`,
    ...ZONA_MADRID,
    'BEGIN:VEVENT',
    `UID:${id}@elpalante`, // Siempre el mismo: al guardarla otra vez se actualiza en lugar de repetirse.
    `DTSTAMP:${instante.toISOString().replace(/[-:]|\.\d+/g, '')}`,
    `DTSTART;TZID=Europe/Madrid:${compacta({ fecha, hora })}`,
    `DTEND;TZID=Europe/Madrid:${compacta(fin)}`,
    `SUMMARY:${escaparTexto(i.t('emails.calendario_titulo', { bar: bar.nombre }))}`,
    `LOCATION:${escaparTexto(direccionCompleta(bar))}`,
    `DESCRIPTION:${escaparTexto(descripcion)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].map(plegar).join('\r\n');
}
