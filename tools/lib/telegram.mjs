// Envía los avisos al móvil del bar por Telegram. Las reglas y los textos están en avisos.mjs.
//
// El token va dentro de la dirección a la que se llama. Por eso los fallos se traducen siempre a un texto propio: el error
// original de la red puede llevar la dirección entera y no se registra ni se devuelve.
import { PRIVADOS_INICIALES } from './ajustes.mjs';
import {
  avisoCancelacion, avisoHaySitio, avisoPrueba, avisoReservaNueva, avisoSolicitudGrupo, esChat, esToken,
  quiereAviso,
} from './avisos.mjs';

export const API_OFICIAL = 'https://api.telegram.org';
const LIMITE_MS = 5000;

class ErrorTelegram extends Error {}

function explicar(estado, descripcion) {
  if (estado === 401 || estado === 404) return 'Telegram no reconoce el token. Cópialo otra vez de BotFather.';
  if (estado === 403) return 'El bot no puede escribir en ese chat. Ábrelo en Telegram y pulsa Iniciar.';
  if (estado === 400 && /chat not found/i.test(descripcion)) {
    return 'Telegram no encuentra ese chat. Revisa el identificador y escribe antes algo a tu bot.';
  }
  if (estado === 429) return 'Telegram pide esperar: ha recibido demasiados mensajes seguidos.';
  return `Telegram ha rechazado el mensaje (código ${Number(estado)}).`;
}

// Un solo intento. Falla con un ErrorTelegram, cuyo mensaje se puede enseñar. "base" y "limite" solo se cambian en las pruebas.
export async function enviarTelegram({ token, chat, texto, base = API_OFICIAL, limite = LIMITE_MS }) {
  if (!esToken(token)) throw new ErrorTelegram('El token guardado no es válido.');
  if (!esChat(chat)) throw new ErrorTelegram('El identificador del chat no es válido.');
  let respuesta;
  let cuerpo = {};
  try {
    respuesta = await fetch(new URL(`/bot${token}/sendMessage`, base), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text: texto }), // Sin parse_mode: texto tal cual.
      redirect: 'error',
      signal: AbortSignal.timeout(limite),
    });
    cuerpo = await respuesta.json().catch((error) => {
      if (error.name === 'TimeoutError') throw error;
      return {};
    });
  } catch (error) {
    throw new ErrorTelegram(error.name === 'TimeoutError'
      ? `Telegram no ha respondido en ${limite / 1000} segundos.`
      : 'No se ha podido conectar con Telegram. Comprueba la conexión a internet.');
  }
  if (!respuesta.ok || cuerpo?.ok !== true) throw new ErrorTelegram(explicar(respuesta.status, String(cuerpo?.description ?? '')));
}

export function crearAvisos({ almacen, base = API_OFICIAL }) {
  const leer = () => ({ ...PRIVADOS_INICIALES, ...almacen.leerPrivados() }).telegram;

  async function enviar(texto) {
    const { token, chat } = leer();
    try {
      await enviarTelegram({ token, chat, texto, base });
    } catch (error) {
      const mensaje = error instanceof ErrorTelegram ? error.message : 'Fallo interno al enviar el aviso.';
      almacen.guardarFalloTelegram({ fecha: new Date().toISOString(), mensaje });
      throw new ErrorTelegram(mensaje);
    }
    almacen.guardarFalloTelegram(null);
  }

  // Como los emails: no se espera, y un fallo no puede estropear la reserva ni la acción del gerente.
  async function avisar(tipo, componer) {
    try {
      if (quiereAviso(leer(), tipo)) await enviar(componer());
    } catch (error) {
      console.error(`No se ha podido avisar por Telegram: ${error instanceof ErrorTelegram ? error.message : 'fallo interno.'}`);
    }
  }

  return {
    quiere: (tipo) => quiereAviso(leer(), tipo),
    reservaNueva: (reserva) => avisar('reserva_nueva', () => avisoReservaNueva(reserva)),
    solicitudGrupo: (solicitud) => avisar('solicitud_grupo', () => avisoSolicitudGrupo(solicitud)),
    cancelacion: (reserva) => avisar('cancelacion', () => avisoCancelacion(reserva)),
    haySitio: (reservas) => avisar('hay_sitio', () => avisoHaySitio(reservas)),
    prueba: (bar) => enviar(avisoPrueba(bar)), // La única que avisa del fallo: quien la pide quiere saber si ha llegado.
  };
}
