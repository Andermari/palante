// Reglas de las solicitudes de presupuesto para grupos. Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP.
// Una solicitud no es una reserva: va en su propia lista y no ocupa plazas. Lo hace la reserva en que se convierta.
import { cierreDe } from './cierres.mjs';
import { ErrorDatos } from './errores.mjs';
import { ahoraEnElBar } from './fechas.mjs';
import { CASTELLANO, errorWeb } from './idiomas.mjs';
import { comprobarServicio, validarCliente, validarComensales, validarDia } from './reservas.mjs';
import { enEs, traduccionDe } from './traducible.mjs';
import { exigirCampos } from './validar.mjs';

const CLAVES_CELEBRACION = ['cumpleanos', 'empresa', 'cuadrilla', 'otra'];
export const celebracionesEn = (i) => Object.fromEntries(CLAVES_CELEBRACION.map((c) => [c, i.t(`celebraciones.${c}`)]));
const CELEBRACIONES = celebracionesEn(CASTELLANO);
const ESTADOS = ['nueva', 'contestada', 'descartada']; // Los que se ponen a mano. A "convertida" se llega guardando la reserva.

const CAMPOS = ['fecha', 'servicio', 'comensales', 'celebracion', 'menu', 'nombre', 'telefono', 'email', 'comentario', 'consentimiento'];

// "grupos" es la página publicada: de ella salen los menús y el mínimo de personas. "menu" es el id de uno, o nada si aún no
// se sabe; se guardan su nombre y su precio de hoy, porque el bar puede cambiarlos después. "idioma", como en las reservas.
export function nuevaSolicitud(datos, { id, instante, grupos, idioma = 'es' }) {
  exigirCampos(datos, CAMPOS);
  const fecha = validarDia(datos.fecha, instante);
  const servicio = comprobarServicio(datos.servicio);
  const comensales = validarComensales(datos.comensales, 'personas_mal');
  if (comensales < grupos.minimo) {
    throw errorWeb('grupo_pequeno', { campo: 'comensales' }, () => ({ minimo: grupos.minimo }));
  }
  if (typeof datos.celebracion !== 'string' || !Object.hasOwn(CELEBRACIONES, datos.celebracion)) {
    throw errorWeb('elige_celebracion', { campo: 'celebracion' });
  }
  const menu = datos.menu ? grupos.menus.find((m) => m.id === datos.menu) : null;
  if (menu === undefined) throw errorWeb('menu_no_esta', { campo: 'menu' });
  const traducido = menu && traduccionDe(menu.nombre, idioma).texto;
  const cliente = validarCliente(datos);
  if (datos.consentimiento !== true) {
    throw errorWeb('falta_casilla_grupo', { campo: 'consentimiento' });
  }
  const creada = instante.toISOString();
  return {
    id, estado: 'nueva', idioma, fecha, servicio, comensales, celebracion: datos.celebracion,
    // "nombre_traducido": en su idioma, para el email a quien lo pide. En el panel se lee en castellano.
    menu: menu && { nombre: enEs(menu.nombre), precio: menu.precio, ...(traducido && { nombre_traducido: traducido }) },
    ...cliente, creada, consentimiento: creada, reserva: null,
  };
}

export function buscarSolicitud(solicitudes, id) {
  const solicitud = solicitudes.find((s) => s.id === id);
  if (!solicitud) throw new ErrorDatos('Esa solicitud ya no está.', { estado: 404 });
  return solicitud;
}

export function exigirSinConvertir(solicitud) {
  if (solicitud.estado === 'convertida') throw new ErrorDatos('Esta solicitud ya es una reserva.', { estado: 409 });
  return solicitud;
}

export function cambiarSolicitud(solicitud, datos) {
  exigirCampos(datos, ['estado']);
  exigirSinConvertir(solicitud);
  if (!ESTADOS.includes(datos.estado)) throw new ErrorDatos('Estado: tiene que ser nueva, contestada o descartada.', { campo: 'estado' });
  return { ...solicitud, estado: datos.estado };
}

export const convertirSolicitud = (solicitud, idReserva) => ({ ...exigirSinConvertir(solicitud), estado: 'convertida', reserva: idReserva });

// ---------- Lectura ----------
const estaAbierta = ({ estado, fecha }, hoy) => ['nueva', 'contestada'].includes(estado) && fecha >= hoy;

// Para el panel: "abiertas", las que esperan algo, primero las nuevas y por fecha; y "anteriores", las últimas primero.
// "cierre" dice si ese servicio está cerrado, por el bar o por el horario.
export function verSolicitudes(solicitudes, contexto, instante) {
  const hoy = ahoraEnElBar(instante).fecha;
  const vistas = solicitudes.map(({ consentimiento, celebracion, ...s }) => ({
    ...s, celebracion: CELEBRACIONES[celebracion], cierre: cierreDe(contexto, s.fecha, s.servicio),
  }));
  const abiertas = vistas.filter((s) => estaAbierta(s, hoy));
  return {
    abiertas: abiertas.sort((a, b) => (a.estado === 'contestada') - (b.estado === 'contestada')
      || a.fecha.localeCompare(b.fecha) || a.creada.localeCompare(b.creada)),
    anteriores: vistas.filter((s) => !estaAbierta(s, hoy)).sort((a, b) => b.creada.localeCompare(a.creada)),
  };
}

export const contarNuevas = (solicitudes, instante) =>
  solicitudes.filter((s) => s.estado === 'nueva' && estaAbierta(s, ahoraEnElBar(instante).fecha)).length;
