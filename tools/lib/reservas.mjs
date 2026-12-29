// Reglas de las reservas y del aforo. Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP.
import { ErrorDatos } from './errores.mjs';
import { exigirCampos, texto } from './validar.mjs';

export const AFORO_NORMAL = 60;
const SERVICIOS = ['comida', 'cena'];
const ESTADOS = ['pendiente', 'aceptada', 'rechazada'];
const PESOS = [1, 0.5]; // 1: menú o carta. 0,5: bocadillo o algo ligero.
const COMENSALES_MAXIMO = 100;
const LIMITE_MAXIMO = 500;
const DIAS_VISTA = 365;

// Fecha y hora en el bar, esté donde esté el servidor.
export function ahoraEnElBar(instante = new Date()) {
  const [fecha, hora] = instante.toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).split(' ');
  return { fecha, hora: hora.slice(0, 5) };
}

const sumarDias = (fecha, dias) => {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
};

// ---------- Validación ----------
export function comprobarFecha(fecha) {
  const bien = typeof fecha === 'string' && /^20\d\d-\d\d-\d\d$/.test(fecha);
  const d = bien ? new Date(`${fecha}T00:00:00Z`) : null;
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== fecha) {
    throw new ErrorDatos('Fecha: elige un día válido.', { campo: 'fecha' });
  }
  return fecha;
}

export function comprobarServicio(servicio) {
  if (!SERVICIOS.includes(servicio)) throw new ErrorDatos('Servicio: elige comida o cena.', { campo: 'servicio' });
  return servicio;
}

export function comprobarIdReserva(id) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
    throw new ErrorDatos('El identificador de la reserva no es válido.');
  }
  return id;
}

// Petición pública: siempre entra como pendiente, sea cual sea el aforo.
export function nuevaReserva(datos, { id, instante }) {
  exigirCampos(datos, ['fecha', 'servicio', 'comensales', 'hora', 'nombre', 'telefono', 'comentario', 'consentimiento']);
  const ahora = ahoraEnElBar(instante);
  const fecha = comprobarFecha(datos.fecha);
  if (fecha < ahora.fecha) throw new ErrorDatos('La fecha no puede ser anterior a hoy.', { campo: 'fecha' });
  if (fecha > sumarDias(ahora.fecha, DIAS_VISTA)) {
    throw new ErrorDatos('Solo se puede reservar con un año de antelación como máximo.', { campo: 'fecha' });
  }
  const servicio = comprobarServicio(datos.servicio);
  const { comensales, hora } = datos;
  if (!Number.isInteger(comensales) || comensales < 1 || comensales > COMENSALES_MAXIMO) {
    throw new ErrorDatos(`Comensales: indica un número entre 1 y ${COMENSALES_MAXIMO}.`, { campo: 'comensales' });
  }
  if (typeof hora !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) {
    throw new ErrorDatos('Indica una hora aproximada.', { campo: 'hora' });
  }
  if (fecha === ahora.fecha && hora < ahora.hora) throw new ErrorDatos('Esa hora ya ha pasado.', { campo: 'hora' });
  const nombre = texto(datos.nombre, { campo: 'nombre', etiqueta: 'Nombre', maximo: 80, obligatorio: true });
  const telefono = texto(datos.telefono, { campo: 'telefono', etiqueta: 'Teléfono', maximo: 25, obligatorio: true });
  const cifras = telefono.replace(/\D/g, '').length;
  if (!/^\+?[\d\s().-]+$/.test(telefono) || cifras < 9 || cifras > 15) {
    throw new ErrorDatos('Revisa el teléfono: debe tener al menos 9 cifras.', { campo: 'telefono' });
  }
  const comentario = texto(datos.comentario, { campo: 'comentario', etiqueta: 'Comentario', maximo: 500 });
  if (datos.consentimiento !== true) {
    throw new ErrorDatos('Marca la casilla para poder gestionar la reserva.', { campo: 'consentimiento' });
  }
  const creada = instante.toISOString();
  return { id, fecha, servicio, hora, comensales, nombre, telefono, comentario, estado: 'pendiente', peso: null, creada, consentimiento: creada };
}

// ---------- Decisión del gerente ----------
export function decidirReserva(reserva, datos) {
  exigirCampos(datos, ['estado', 'peso']);
  const { estado, peso } = datos;
  if (!ESTADOS.includes(estado)) throw new ErrorDatos('Estado: tiene que ser pendiente, aceptada o rechazada.', { campo: 'estado' });
  if (estado !== 'aceptada') return { ...reserva, estado, peso: null };
  if (!PESOS.includes(peso)) throw new ErrorDatos('Al aceptar hay que elegir 1 (menú o carta) o 0,5 (bocadillo o ligero).', { campo: 'peso' });
  return { ...reserva, estado, peso };
}

// ---------- Aforo ----------
export function validarAforo(datos) {
  exigirCampos(datos, ['fecha', 'servicio', 'limite']);
  const { limite } = datos;
  if (!Number.isInteger(limite) || limite < 1 || limite > LIMITE_MAXIMO) {
    throw new ErrorDatos(`Límite: indica un número entero entre 1 y ${LIMITE_MAXIMO}.`, { campo: 'limite' });
  }
  return { fecha: comprobarFecha(datos.fecha), servicio: comprobarServicio(datos.servicio), limite };
}

const claveAforo = (fecha, servicio) => `${fecha} ${servicio}`;
export const limiteDe = (aforo, fecha, servicio) => aforo[claveAforo(fecha, servicio)] ?? AFORO_NORMAL;

// Solo se guardan los servicios con un límite distinto del normal.
export function fijarLimite(aforo, { fecha, servicio, limite }) {
  const { [claveAforo(fecha, servicio)]: _, ...resto } = aforo;
  return limite === AFORO_NORMAL ? resto : { ...resto, [claveAforo(fecha, servicio)]: limite };
}

// Plazas que ocupa una reserva: pendiente, 1 por comensal; aceptada, según su peso; rechazada, 0.
export function plazas({ estado, comensales, peso }) {
  if (estado === 'pendiente') return comensales;
  return estado === 'aceptada' ? comensales * peso : 0;
}

export function resumenServicio(reservas, aforo, fecha, servicio) {
  const lista = reservas
    .filter((r) => r.fecha === fecha && r.servicio === servicio)
    .sort((a, b) => a.hora.localeCompare(b.hora) || a.creada.localeCompare(b.creada));
  const sumar = (estado) => lista.filter((r) => r.estado === estado).reduce((suma, r) => suma + plazas(r), 0);
  const aceptadas = sumar('aceptada');
  const pendientes = sumar('pendiente');
  const limite = limiteDe(aforo, fecha, servicio);
  const ocupadas = aceptadas + pendientes;
  return {
    fecha,
    servicio,
    limite,
    ocupadas,
    libres: Math.max(0, limite - ocupadas),
    supera: ocupadas > limite,
    plazasAceptadas: aceptadas,
    plazasPendientes: pendientes,
    reservas: lista.map((r) => ({ ...r, plazas: plazas(r) })),
  };
}

// Servicios de hoy en adelante con peticiones sin responder, para que ninguna pase desapercibida.
export function serviciosConPendientes(reservas, hoy) {
  const grupos = new Map();
  for (const r of reservas) {
    if (r.estado !== 'pendiente' || r.fecha < hoy) continue;
    const clave = claveAforo(r.fecha, r.servicio);
    const grupo = grupos.get(clave) ?? { fecha: r.fecha, servicio: r.servicio, total: 0 };
    grupo.total += 1;
    grupos.set(clave, grupo);
  }
  const orden = (g) => `${g.fecha} ${SERVICIOS.indexOf(g.servicio)}`;
  return [...grupos.values()].sort((a, b) => orden(a).localeCompare(orden(b)));
}
