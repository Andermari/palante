// Reglas de los avisos al móvil del bar por Telegram: qué se admite en los ajustes, qué se enseña en el panel y qué dice
// cada mensaje. Solo recibe y devuelve datos; quien envía es telegram.mjs.
//
// El token es la contraseña del bot. No sale nunca de aquí hacia el navegador: vistaTelegram enseña solo su final.
// Los mensajes van a un tercero: llevan lo justo para actuar, sin teléfono, email, apellidos ni comentario del cliente.
import { ErrorDatos } from './errores.mjs';
import { fechaLarga } from './fechas.mjs';
import { exigirCampos } from './validar.mjs';

export const TIPOS_AVISO = ['reserva_nueva', 'cancelacion', 'hay_sitio', 'solicitud_grupo'];
export const TELEGRAM_INICIAL = {
  activo: false, token: '', chat: '', avisos: Object.fromEntries(TIPOS_AVISO.map((tipo) => [tipo, true])),
};

const LARGO_MAXIMO = 600; // Telegram admite 4096; ningún aviso debería acercarse.
const ESPERAS_MAXIMAS = 5; // Las que se detallan en un mismo aviso.

// ---------- Validación ----------
export const esToken = (valor) => typeof valor === 'string' && /^\d{6,16}:[A-Za-z0-9_-]{30,64}$/.test(valor);
// Solo números (los grupos, en negativo): un canal público, @nombre, enseñaría las reservas a cualquiera.
export const esChat = (valor) => typeof valor === 'string' && /^-?[1-9]\d{0,15}$/.test(valor);

// Los mensajes de error no repiten nunca lo que se ha escrito.
export function validarTelegram(datos, previo = TELEGRAM_INICIAL) {
  exigirCampos(datos, ['activo', 'token', 'chat', ...TIPOS_AVISO]);
  const { activo } = datos;
  const siONo = (valor, campo) => {
    if (typeof valor !== 'boolean') throw new ErrorDatos('Avisos de Telegram: tiene que ser sí o no.', { campo });
    return valor;
  };
  siONo(activo, 'activo');
  const avisos = Object.fromEntries(TIPOS_AVISO.map((tipo) => [tipo, siONo(datos[tipo], tipo)]));
  const limpiar = (valor, campo) => {
    if (typeof valor !== 'string') throw new ErrorDatos('Avisos de Telegram: tiene que ser un texto.', { campo });
    return valor.trim();
  };
  // Sin token, o vacío, vale el que ya estaba guardado.
  const token = limpiar(datos.token ?? '', 'token') || previo.token;
  const chat = limpiar(datos.chat ?? '', 'chat');
  if (token && !esToken(token)) {
    throw new ErrorDatos('Token: no parece completo. Son unos números, dos puntos y unas 35 letras y cifras, sin espacios.', { campo: 'token' });
  }
  if (chat && !esChat(chat)) {
    throw new ErrorDatos('Identificador del chat: solo cifras, con un - delante si es un grupo.', { campo: 'chat' });
  }
  if (activo && !token) throw new ErrorDatos('Token: hace falta para encender los avisos.', { campo: 'token' });
  if (activo && !chat) throw new ErrorDatos('Identificador del chat: hace falta para encender los avisos.', { campo: 'chat' });
  if (activo && !Object.values(avisos).some(Boolean)) {
    throw new ErrorDatos('Elige al menos un aviso, o apágalos todos con el interruptor.', { campo: TIPOS_AVISO[0] });
  }
  return { activo, token, chat, avisos };
}

// Un tipo de aviso más nuevo que lo guardado vale como de inicio: encendido.
const conTodos = (avisos) => ({ ...TELEGRAM_INICIAL.avisos, ...avisos });

// Lo que ve el panel. "token_final" son los cuatro últimos caracteres, o null si no hay token.
export const vistaTelegram = ({ activo, token, chat, avisos }, fallo) => ({
  activo, chat, ...conTodos(avisos), token_final: token ? token.slice(-4) : null, fallo,
});

export const quiereAviso = ({ activo, token, chat, avisos }, tipo) => Boolean(activo && token && chat && conTodos(avisos)[tipo]);

// ---------- Mensajes ----------
// La primera palabra del nombre, si es un nombre: en ese campo hay quien escribe su teléfono o su email.
export function nombreDePila(nombre) {
  const primera = (nombre ?? '').trim().split(/\s+/)[0];
  return /^\p{L}[\p{L}\p{M}'’-]{0,29}$/u.test(primera) ? primera : 'sin nombre';
}

const conMayuscula = (texto) => texto[0].toUpperCase() + texto.slice(1);
const cuando = ({ fecha, servicio, hora }) => [conMayuscula(fechaLarga(fecha)), servicio, hora].filter(Boolean).join(', ');
const quien = ({ comensales, nombre }) => `${comensales} ${comensales === 1 ? 'persona' : 'personas'}, ${nombreDePila(nombre)}`;
const CIERRE = 'Ábrela en el panel.';

const componer = (...lineas) => {
  const texto = lineas.join('\n');
  return texto.length > LARGO_MAXIMO ? `${texto.slice(0, LARGO_MAXIMO - 1)}…` : texto;
};

export const avisoReservaNueva = (reserva) => componer(
  reserva.estado === 'en_espera' ? 'Nueva en la lista de espera' : 'Reserva nueva, sin responder',
  cuando(reserva), quien(reserva), CIERRE,
);

// Una solicitud no tiene hora: se acuerda con el cliente.
export const avisoSolicitudGrupo = (solicitud) => componer('Solicitud de grupo, sin contestar', cuando(solicitud), quien(solicitud), CIERRE);

export const avisoCancelacion = (reserva) => componer(
  reserva.de_espera ? 'Sale de la lista de espera' : 'Cancelada por el cliente', cuando(reserva), quien(reserva), CIERRE,
);

export function avisoHaySitio(reservas) {
  if (reservas.length === 1) return componer('Lista de espera: ahora hay sitio', cuando(reservas[0]), quien(reservas[0]), CIERRE);
  const sobran = reservas.length - ESPERAS_MAXIMAS;
  return componer(
    `Lista de espera: ahora hay sitio para ${reservas.length}, mirando cada una por separado`,
    ...reservas.slice(0, ESPERAS_MAXIMAS).map((r) => `${cuando(r)}: ${quien(r)}`),
    ...(sobran > 0 ? [`Y ${sobran} más`] : []),
    'Ábrelas en el panel.',
  );
}

export const avisoPrueba = (bar) => componer(`Prueba de los avisos de ${bar}`, 'Si lees esto, funcionan.');

// Quién seguía esperando y acaba de tener sitio. "antes" y "ahora" son { id: true o false } de la lista de espera (hoy.mjs).
// Las que no estaban antes no cuentan: acaban de entrar.
export const conSitioNuevo = (antes, ahora) => Object.keys(ahora).filter((id) => ahora[id] && antes[id] === false);
