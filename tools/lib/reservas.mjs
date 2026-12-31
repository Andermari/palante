// Reglas de las reservas y del aforo. Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP.
import { CAMPOS_CUMPLE } from './contactos.mjs';
import { ErrorDatos } from './errores.mjs';
import { ahoraEnElBar, instanteEnElBar, sumarDias } from './fechas.mjs';
import { errorWeb } from './idiomas.mjs';
import { BASE, CODIGOS } from './idiomas/lista.mjs';
import { direccionEmail, exigirCampos, texto } from './validar.mjs';

export const SERVICIOS = ['comida', 'cena'];
const ESTADOS = ['pendiente', 'aceptada', 'rechazada']; // Los que se ponen al responder. A los demás se llega aparte.
// "en_espera": no hay sitio y quiere que le avisen si lo hay; no ocupa plazas. "caducada": seguía en espera al pasar el servicio.
const ASISTENCIAS = ['vino', 'no_presentado'];
const FIN_COMIDA = '17:00'; // Desde esta hora, la comida de hoy ya ha pasado. La cena, al acabar el día.
const PESOS = [1, 0.5]; // 1: menú o carta. 0,5: bocadillo o algo ligero.
export const COMENSALES_MAXIMO = 100;
const LIMITE_MAXIMO = 500;
const DIAS_VISTA = 365;
const PLAZO_CANCELAR = 24 * 60 * 60 * 1000; // 24 horas reales, también si en medio cambia la hora.

// ---------- Validación ----------
export function comprobarFecha(fecha, { campo = 'fecha', etiqueta = 'Fecha' } = {}) {
  const bien = typeof fecha === 'string' && /^20\d\d-\d\d-\d\d$/.test(fecha);
  const d = bien ? new Date(`${fecha}T00:00:00Z`) : null;
  if (!d || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== fecha) {
    throw new ErrorDatos(`${etiqueta}: elige un día válido.`, { campo, enIdioma: errorWeb('fecha_mal').enIdioma });
  }
  return fecha;
}

export function comprobarServicio(servicio) {
  if (!SERVICIOS.includes(servicio)) throw errorWeb('servicio_mal', { campo: 'servicio' });
  return servicio;
}

export function comprobarIdReserva(id) {
  if (!/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id)) {
    throw new ErrorDatos('El identificador de la reserva no es válido.');
  }
  return id;
}

// "previa" es la fecha que ya tenía, si se está editando: al corregir otra cosa en una reserva pasada, su fecha vale.
export function validarDia(valor, instante, previa) {
  const { fecha: hoy } = ahoraEnElBar(instante);
  const fecha = comprobarFecha(valor);
  if (fecha !== previa) {
    if (fecha < hoy) throw errorWeb('fecha_pasada', { campo: 'fecha' });
    if (fecha > sumarDias(hoy, DIAS_VISTA)) {
      throw errorWeb('fecha_lejana', { campo: 'fecha' });
    }
  }
  return fecha;
}

// "mal" es la clave del mensaje.
export function validarComensales(comensales, mal = 'comensales_mal') {
  if (!Number.isInteger(comensales) || comensales < 1 || comensales > COMENSALES_MAXIMO) {
    throw errorWeb(mal, { campo: 'comensales' }, () => ({ maximo: COMENSALES_MAXIMO }));
  }
  return comensales;
}

// Quién lo pide y lo que comenta. El bar puede apuntar a alguien sin teléfono; el cliente tiene que dejarlo.
export function validarCliente(datos, { sinTelefono = false } = {}) {
  const nombre = texto(datos.nombre, { campo: 'nombre', etiqueta: 'Nombre', maximo: 80, obligatorio: true });
  const telefono = texto(datos.telefono, { campo: 'telefono', etiqueta: 'Teléfono', maximo: 25, obligatorio: !sinTelefono });
  const cifras = telefono.replace(/\D/g, '').length;
  if (telefono && (!/^\+?[\d\s().-]+$/.test(telefono) || cifras < 9 || cifras > 15)) {
    throw errorWeb('telefono_mal', { campo: 'telefono' });
  }
  const email = direccionEmail(datos.email);
  const comentario = texto(datos.comentario, { campo: 'comentario', etiqueta: 'Comentario', maximo: 500 });
  return { nombre, telefono, email, comentario };
}

// Los datos de la mesa y de quien reserva, comunes al formulario de la web y al del panel. "previa" es la reserva que se
// está editando. El bar puede apuntar una mesa a una hora de hoy que ya ha pasado; el cliente, no.
function validarReserva(datos, { instante, delBar = false, previa = null }) {
  const ahora = ahoraEnElBar(instante);
  const fecha = validarDia(datos.fecha, instante, previa?.fecha);
  const servicio = comprobarServicio(datos.servicio);
  const comensales = validarComensales(datos.comensales);
  const { hora } = datos;
  if (typeof hora !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) {
    throw errorWeb('falta_hora', { campo: 'hora' });
  }
  if (!delBar && fecha === ahora.fecha && hora < ahora.hora) throw errorWeb('hora_pasada', { campo: 'hora' });
  return { fecha, servicio, hora, comensales, ...validarCliente(datos, { sinTelefono: delBar }) };
}

const CAMPOS_RESERVA = ['fecha', 'servicio', 'comensales', 'hora', 'nombre', 'telefono', 'email', 'comentario'];

// Petición pública. Entra como pendiente; quien llama la pasa a la lista de espera si no cabe (enEspera). "codigo" es el secreto del enlace para cancelar.
// Los datos del cumpleaños se admiten pero no se guardan aquí: van a los contactos (contactos.mjs). "idioma" es el de la página desde
// la que se pide: en ese se escribe al cliente. Las reservas sin él, de antes de que hubiera más idiomas, son en castellano.
export function nuevaReserva(datos, { id, codigo, instante, idioma = 'es' }) {
  exigirCampos(datos, [...CAMPOS_RESERVA, 'consentimiento', ...CAMPOS_CUMPLE]);
  const reserva = validarReserva(datos, { instante });
  if (datos.consentimiento !== true) {
    throw errorWeb('falta_casilla', { campo: 'consentimiento' });
  }
  const creada = instante.toISOString();
  return { id, codigo, origen: 'web', idioma, ...reserva, estado: 'pendiente', peso: null, creada, consentimiento: creada };
}

// ---------- Lista de espera ----------
export const enEspera = (reserva) => ({ ...reserva, estado: 'en_espera', peso: null });

// Si el servicio de esa reserva ya ha terminado. Una comida apuntada para más tarde de las 17:00 espera a su hora.
export function servicioPasado({ fecha, servicio, hora }, instante) {
  const ahora = ahoraEnElBar(instante);
  if (fecha !== ahora.fecha) return fecha < ahora.fecha;
  return servicio === 'comida' && ahora.hora >= FIN_COMIDA && ahora.hora > hora;
}

// Al pasar el servicio, quien seguía en espera caduca. Se aplica al leer: no depende de que nada se ejecute a su hora.
export const caducarEsperas = (reservas, instante) =>
  reservas.map((r) => (r.estado === 'en_espera' && servicioPasado(r, instante) ? { ...r, estado: 'caducada' } : r));

// ---------- Reservas apuntadas o corregidas por el bar ----------
function comprobarPeso(peso) {
  if (!PESOS.includes(peso)) throw new ErrorDatos('Al aceptar hay que elegir 1 (menú o carta) o 0,5 (bocadillo o ligero).', { campo: 'peso' });
  return peso;
}

function comprobarIdioma(idioma) {
  if (!CODIGOS.includes(idioma)) throw new ErrorDatos('Idioma: elige uno de los de la web.', { campo: 'idioma' });
  return idioma;
}

const siONo = (valor, campo) => {
  if (typeof valor !== 'boolean') throw new ErrorDatos('Las casillas tienen que ser sí o no.', { campo });
  return valor;
};

// "avisar": escribir al cliente. "aunque_supere": guardarla aunque no quepa. "aunque_cerrado": aunque ese servicio esté cerrado.
// Devuelve { reserva, avisar, aunqueSupere, aunqueCerrado }.
export function apuntarReserva(datos, { id, codigo, instante }) {
  exigirCampos(datos, [...CAMPOS_RESERVA, 'idioma', 'estado', 'peso', 'avisar', 'aunque_supere', 'aunque_cerrado']);
  const { estado = 'aceptada', avisar = false, aunque_supere: aunqueSupere = false, aunque_cerrado: aunqueCerrado = false } = datos;
  const reserva = validarReserva(datos, { instante, delBar: true });
  if (!['aceptada', 'pendiente', 'en_espera'].includes(estado)) {
    throw new ErrorDatos('Estado: elige aceptada, pendiente o lista de espera.', { campo: 'estado' });
  }
  if (estado === 'en_espera' && servicioPasado(reserva, instante)) {
    throw new ErrorDatos('Ese servicio ya ha pasado: no se puede esperar sitio en él.', { campo: 'fecha' });
  }
  const peso = estado === 'aceptada' ? comprobarPeso(datos.peso) : null;
  return {
    reserva: { id, codigo, origen: 'bar', idioma: comprobarIdioma(datos.idioma ?? BASE), ...reserva, estado, peso, creada: instante.toISOString(), consentimiento: null },
    avisar: siONo(avisar, 'avisar') && estado !== 'pendiente' && Boolean(reserva.email),
    aunqueSupere: siONo(aunqueSupere, 'aunque_supere'),
    aunqueCerrado: siONo(aunqueCerrado, 'aunque_cerrado'),
  };
}

// El estado no cambia aquí. Solo se avisa al cliente si a una aceptada le cambia el día o la hora.
export function editarReserva(previa, datos, instante) {
  exigirCampos(datos, [...CAMPOS_RESERVA, 'idioma', 'peso', 'avisar', 'aunque_supere', 'aunque_cerrado']);
  if (!['pendiente', 'aceptada', 'en_espera'].includes(previa.estado)) {
    throw new ErrorDatos(`Esta reserva está ${previa.estado}: ya no se puede editar.`, { estado: 409 });
  }
  const { avisar = false, aunque_supere: aunqueSupere = false, aunque_cerrado: aunqueCerrado = false } = datos;
  const cambios = validarReserva(datos, { instante, delBar: true, previa });
  const peso = previa.estado === 'aceptada' ? comprobarPeso(datos.peso) : null;
  const otroMomento = cambios.fecha !== previa.fecha || cambios.hora !== previa.hora;
  const otroServicio = cambios.fecha !== previa.fecha || cambios.servicio !== previa.servicio;
  return {
    reserva: { ...(otroServicio ? sinAsistencia(previa) : previa), ...cambios, idioma: comprobarIdioma(datos.idioma ?? previa.idioma ?? BASE), peso },
    avisar: siONo(avisar, 'avisar') && previa.estado === 'aceptada' && otroMomento && Boolean(cambios.email),
    aunqueSupere: siONo(aunqueSupere, 'aunque_supere'),
    aunqueCerrado: siONo(aunqueCerrado, 'aunque_cerrado'),
    otroServicio,
    otroDia: cambios.fecha !== previa.fecha,
  };
}

// Plazas que faltarían en su servicio al guardar esta reserva, nueva o editada. Si la reserva no ocupa allí más que antes,
// no falta ninguna: corregir un teléfono en un servicio ya pasado de aforo no tiene que avisar.
export function plazasQueFaltan(reservas, limites, reserva) {
  const { reservas: suyas, limite } = resumenServicio(reservas, limites, reserva.fecha, reserva.servicio);
  const antes = suyas.find((r) => r.id === reserva.id)?.plazas ?? 0;
  const total = suyas.reduce((suma, r) => suma + r.plazas, 0) - antes + plazas(reserva);
  return { faltan: plazas(reserva) > antes ? Math.max(0, total - limite) : 0, total, limite };
}

// Si cabe quien pide mesa ahora mismo, a una plaza por comensal: todavía no se sabe qué va a tomar.
export const haySitio = (reservas, limites, reserva) =>
  plazasQueFaltan(reservas, limites, { ...reserva, estado: 'pendiente', peso: null }).faltan === 0;

// ---------- Decisión del gerente ----------
// "respondida" es cuándo contestó el bar por primera vez y "tras_espera", que se aceptó desde la lista de espera: las usan las
// estadísticas (estadisticas.mjs). Las reservas de antes de que se apuntaran no las llevan.
function rastro(reserva, estado, instante) {
  if (estado === 'pendiente') return {};
  return {
    ...(reserva.estado === 'pendiente' && !reserva.respondida && { respondida: instante.toISOString() }),
    ...(reserva.estado === 'en_espera' && estado === 'aceptada' && { tras_espera: true }),
  };
}

export function decidirReserva(reserva, datos, instante) {
  exigirCampos(datos, ['estado', 'peso']);
  const { estado, peso } = datos;
  if (['cancelada', 'caducada'].includes(reserva.estado)) {
    throw new ErrorDatos(`Esta reserva está ${reserva.estado}: ya no se puede cambiar.`, { estado: 409 });
  }
  if (!ESTADOS.includes(estado)) throw new ErrorDatos('Estado: tiene que ser pendiente, aceptada o rechazada.', { campo: 'estado' });
  const seguido = { ...reserva, ...rastro(reserva, estado, instante) };
  if (estado !== 'aceptada') return { ...sinAsistencia(seguido), estado, peso: null };
  return { ...seguido, estado, peso: comprobarPeso(peso) };
}

// ---------- Si vinieron ----------
// "asistencia" es un dato aparte del estado: "vino", "no_presentado" o nada, mientras no se marque.
const sinAsistencia = ({ asistencia: _, ...reserva }) => reserva;

export function marcarAsistencia(reserva, datos, instante) {
  exigirCampos(datos, ['asistencia']);
  const { asistencia } = datos;
  if (asistencia !== null && !ASISTENCIAS.includes(asistencia)) {
    throw new ErrorDatos('Elige si vino o no se presentó.', { campo: 'asistencia' });
  }
  if (reserva.estado !== 'aceptada') throw new ErrorDatos('Solo se puede marcar en una reserva aceptada.', { estado: 409 });
  if (reserva.fecha > ahoraEnElBar(instante).fecha) {
    throw new ErrorDatos('Esta reserva es para otro día: todavía no se puede marcar.', { estado: 409 });
  }
  return asistencia ? { ...reserva, asistencia } : sinAsistencia(reserva);
}

// ---------- Cancelación ----------
// Por el cliente, desde el enlace del email.
// "cancelable" o el motivo por el que ya no lo es. Se puede cancelar hasta 24 horas antes, incluido ese minuto.
// De la lista de espera se sale cuando se quiera: no hay ninguna mesa guardada.
export function situacion(reserva, instante) {
  if (['cancelada', 'rechazada'].includes(reserva.estado)) return reserva.estado;
  if (reserva.estado === 'caducada') return 'pasada';
  if (reserva.estado === 'en_espera') return servicioPasado(reserva, instante) ? 'pasada' : 'cancelable';
  const falta = instanteEnElBar(reserva.fecha, reserva.hora) - instante;
  if (falta <= 0) return 'pasada';
  return falta >= PLAZO_CANCELAR ? 'cancelable' : 'tarde';
}

// Si se puede guardar en el calendario: aceptada y todavía por llegar, también en las últimas 24 horas.
export const vaAlCalendario = (reserva, instante) =>
  reserva.estado === 'aceptada' && ['cancelable', 'tarde'].includes(situacion(reserva, instante));

// "por" es "cliente" o "bar". "de_espera" recuerda que solo salió de la lista de espera: no llegó a tener mesa.
export const cancelarReserva = (reserva, instante, por) => ({
  ...sinAsistencia(reserva), estado: 'cancelada', peso: null, cancelada: instante.toISOString(), cancelada_por: por,
  ...(reserva.estado === 'en_espera' && { de_espera: true }),
});

// Desde el panel, sin plazo: vale hasta el mismo día. Devuelve { reserva, avisar }.
export function cancelarDesdeBar(reserva, datos, instante) {
  exigirCampos(datos, ['avisar']);
  if (reserva.estado !== 'aceptada') throw new ErrorDatos('Solo se puede cancelar una reserva aceptada.', { estado: 409 });
  if (reserva.fecha < ahoraEnElBar(instante).fecha) throw new ErrorDatos('Esta reserva ya ha pasado.', { estado: 409 });
  return {
    reserva: cancelarReserva(reserva, instante, 'bar'),
    avisar: siONo(datos.avisar ?? false, 'avisar') && Boolean(reserva.email),
  };
}

// Lo único que se enseña a quien abre el enlace: ni teléfono, ni email, ni apellidos.
export const vistaCliente = ({ fecha, hora, comensales, nombre }) => ({ fecha, hora, comensales, nombre: nombre.split(' ')[0] });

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

// "aforo" son los límites puestos a mano para un día y servicio; "normal", el de Ajustes, vale para el resto.
// Fijar un límite igual al normal quita el puesto a mano.
export function fijarLimite(aforo, normal, { fecha, servicio, limite }) {
  const { [claveAforo(fecha, servicio)]: _, ...resto } = aforo;
  return limite === normal ? resto : { ...resto, [claveAforo(fecha, servicio)]: limite };
}

// Plazas que ocupa una reserva: pendiente, 1 por comensal; aceptada, según su peso; las demás, 0.
export function plazas({ estado, comensales, peso }) {
  if (estado === 'pendiente') return comensales;
  return estado === 'aceptada' ? comensales * peso : 0;
}

export const limiteDe = ({ aforo, normal }, fecha, servicio) => aforo[claveAforo(fecha, servicio)] ?? normal;

export function resumenServicio(reservas, limites, fecha, servicio) {
  const lista = reservas
    .filter((r) => r.fecha === fecha && r.servicio === servicio)
    .sort((a, b) => a.hora.localeCompare(b.hora) || a.creada.localeCompare(b.creada));
  const sumar = (estado) => lista.filter((r) => r.estado === estado).reduce((suma, r) => suma + plazas(r), 0);
  const aceptadas = sumar('aceptada');
  const pendientes = sumar('pendiente');
  const limite = limiteDe(limites, fecha, servicio);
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
    reservas: lista.map(({ codigo, ...r }) => ({ // El código solo va en el email del cliente.
      ...r,
      plazas: plazas(r),
      ...(r.estado === 'en_espera' && { hay_sitio: ocupadas + r.comensales <= limite }),
    })),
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
