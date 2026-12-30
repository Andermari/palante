// La pantalla "Hoy" del panel: cómo está cada servicio, qué espera una decisión y el resumen de cada día del calendario.
// Solo recibe y devuelve datos.
import { cierreDe } from './cierres.mjs';
import { ErrorDatos } from './errores.mjs';
import { ahoraEnElBar, lunesDe, sumarDias } from './fechas.mjs';
import { resumenServicio, SERVICIOS } from './reservas.mjs';

const CASI_LLENO = 95; // Por ciento del aforo.
export const casiLleno = ({ ocupadas, limite }) => ocupadas * 100 >= limite * CASI_LLENO;

// "contexto" es { limites, cierres, horario }. En un servicio cerrado no hay sitio para quien espera, aunque queden plazas.
export function verServicio(reservas, contexto, fecha, servicio) {
  const resumen = resumenServicio(reservas, contexto.limites, fecha, servicio);
  const cierre = cierreDe(contexto, fecha, servicio);
  return {
    ...resumen,
    lleno: casiLleno(resumen),
    cierre,
    reservas: cierre ? resumen.reservas.map((r) => ('hay_sitio' in r ? { ...r, hay_sitio: false } : r)) : resumen.reservas,
  };
}

// ---------- Pendiente ----------
// Cada aviso dice cuántas son y a qué servicio ir: el primero que las tiene. Sin ninguna, null.
function aviso(lista) {
  if (!lista.length) return null;
  const orden = (r) => `${r.fecha} ${SERVICIOS.indexOf(r.servicio)}`;
  const [{ fecha, servicio }] = [...lista].sort((a, b) => orden(a).localeCompare(orden(b)));
  return { total: lista.length, fecha, servicio };
}

// Quien está en la lista de espera, con "hay_sitio".
export function verEsperas(reservas, contexto) {
  const servicios = new Set(reservas.filter((r) => r.estado === 'en_espera').map((r) => `${r.fecha} ${r.servicio}`));
  return [...servicios].flatMap((clave) =>
    verServicio(reservas, contexto, ...clave.split(' ')).reservas.filter((r) => r.estado === 'en_espera'));
}

export function loPendiente(reservas, contexto, instante) {
  const hoy = ahoraEnElBar(instante).fecha;
  const ayer = sumarDias(hoy, -1);
  const conSitio = verEsperas(reservas, contexto).filter((r) => r.hay_sitio);
  return {
    peticiones: aviso(reservas.filter((r) => r.estado === 'pendiente' && r.fecha >= hoy)),
    espera: aviso(conSitio),
    sin_marcar: aviso(reservas.filter((r) => r.estado === 'aceptada' && r.fecha === ayer && !r.asistencia)),
  };
}

// ---------- Calendario ----------
export function comprobarMes(mes) {
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(mes ?? '')) throw new ErrorDatos('Mes: tiene que ser como 2027-01.', { campo: 'mes' });
  return mes;
}

function resumenCorto(reservas, contexto, fecha, servicio) {
  const { ocupadas, limite, lleno, cierre, reservas: lista } = verServicio(reservas, contexto, fecha, servicio);
  return {
    ocupadas,
    limite,
    lleno,
    cierre,
    pendientes: lista.filter((r) => r.estado === 'pendiente').length,
    reservas: lista
      .filter((r) => ['aceptada', 'pendiente', 'en_espera'].includes(r.estado))
      .map(({ id, hora, nombre, comensales, estado }) => ({ id, hora, nombre, comensales, estado })),
  };
}

// Las semanas enteras, de lunes a domingo, que tocan el mes: sirven para la vista de mes y para cualquiera de sus semanas.
export function resumenMes(reservas, contexto, mes) {
  const primero = `${mes}-01`;
  const siguiente = `${sumarDias(primero, 31).slice(0, 7)}-01`;
  const ultimo = sumarDias(siguiente, -1);
  const porDia = new Map();
  for (const r of reservas) porDia.set(r.fecha, [...(porDia.get(r.fecha) ?? []), r]);
  const dias = [];
  for (let fecha = lunesDe(primero); fecha <= sumarDias(lunesDe(ultimo), 6); fecha = sumarDias(fecha, 1)) {
    const suyas = porDia.get(fecha) ?? [];
    dias.push({
      fecha,
      comida: resumenCorto(suyas, contexto, fecha, 'comida'),
      cena: resumenCorto(suyas, contexto, fecha, 'cena'),
    });
  }
  return { mes, dias };
}
