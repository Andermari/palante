// Qué emails programados toca enviar. Solo recibe y devuelve datos.
import { ahoraEnElBar, sumarDias } from './fechas.mjs';

const HORA_ENVIO = '09:00'; // Hora de Madrid. Antes no sale nada, para no escribir de madrugada.
const DIAS_CUMPLE = 10;

const esBisiesto = (ano) => (ano % 4 === 0 && ano % 100 !== 0) || ano % 400 === 0;
const dosCifras = (n) => String(n).padStart(2, '0');

// El 29 de febrero, en un año que no es bisiesto, cuenta como 28.
function cumpleDe({ dia, mes }, ano) {
  const real = dia === 29 && mes === 2 && !esBisiesto(ano) ? 28 : dia;
  return `${ano}-${dosCifras(mes)}-${dosCifras(real)}`;
}

export const marcaRecordatorio = (id) => `recordatorio-${id}`;

// Cada resultado lleva una "marca" única (una por reserva; una por contacto y año de cumpleaños): quien envía la
// apunta, y con las marcas de "yaEnviados" no se vuelve a proponer.
//   - Recordatorio: el día anterior, solo reservas confirmadas y con email. Las que se piden ese mismo día anterior no lo
//     reciben: acaban de recibir la confirmación.
//   - Cumpleaños: diez días antes. Si ese día no se pudo enviar, vale hasta la víspera. A quien se apunta cuando ya faltan
//     menos de diez días se le felicita el año siguiente.
export function emailsPendientes(ahora, reservas, contactos, yaEnviados) {
  const { fecha: hoy, hora } = ahoraEnElBar(ahora);
  if (hora < HORA_ENVIO) return [];
  const diaDe = (momento) => ahoraEnElBar(new Date(momento)).fecha;
  const manana = sumarDias(hoy, 1);

  const recordatorios = reservas
    .filter((r) => r.estado === 'aceptada' && r.email && r.fecha === manana && diaDe(r.creada) < hoy)
    .map((reserva) => ({ clave: 'recordatorio', marca: marcaRecordatorio(reserva.id), reserva }));

  const felicitaciones = contactos.flatMap((contacto) => {
    const ano = Number(hoy.slice(0, 4));
    const cumple = [ano, ano + 1].map((a) => cumpleDe(contacto, a)).find((fecha) => fecha > hoy);
    const aviso = sumarDias(cumple, -DIAS_CUMPLE);
    if (hoy < aviso || diaDe(contacto.alta) > aviso) return [];
    return [{ clave: 'cumpleanos', marca: `cumpleanos-${contacto.id}-${cumple.slice(0, 4)}`, contacto }];
  });

  const enviados = new Set(yaEnviados);
  return [...recordatorios, ...felicitaciones].filter(({ marca }) => !enviados.has(marca));
}
