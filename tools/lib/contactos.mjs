// Contactos que han aceptado que el bar les escriba por su cumpleaños. Van aparte de las reservas, uno por email.
// Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP.
import { ErrorDatos } from './errores.mjs';
import { errorWeb } from './idiomas.mjs';

export const CAMPOS_CUMPLE = ['cumple_dia', 'cumple_mes', 'cumple_aviso'];

const DIAS_DEL_MES = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

// Devuelve { dia, mes } si se ha marcado la casilla, o null si no: entonces la fecha ni se mira ni se guarda.
// Nunca se pide el año. "email" es el de la reserva, ya comprobado.
export function leerCumple({ cumple_dia: dia, cumple_mes: mes, cumple_aviso: aviso = false }, email) {
  if (typeof aviso !== 'boolean') throw new ErrorDatos('Aviso de cumpleaños: tiene que ser sí o no.', { campo: 'cumpleanos' });
  if (!aviso) return null;
  if (!email) throw errorWeb('email_para_cumple', { campo: 'email' });
  if (!dia || !mes) throw errorWeb('elige_cumple', { campo: 'cumpleanos' });
  if (!Number.isInteger(dia) || !Number.isInteger(mes) || mes < 1 || mes > 12 || dia < 1 || dia > DIAS_DEL_MES[mes - 1]) {
    throw errorWeb('cumple_mal', { campo: 'cumpleanos' });
  }
  return { dia, mes };
}

// Añade el contacto o, si ese email ya estaba, lo actualiza. Conserva su código: los enlaces de baja ya enviados siguen valiendo.
// "alta" es desde cuándo tenemos esta fecha de cumpleaños; "consentimiento", la última vez que marcó la casilla. "idioma", el de la
// última página en la que lo aceptó: en ese se le escribe.
export function guardarContacto(contactos, { email, nombre, dia, mes, idioma = 'es' }, { id, codigo, instante }) {
  const clave = email.toLowerCase();
  const momento = instante.toISOString();
  const previo = contactos.find((c) => c.email === clave);
  if (!previo) return [...contactos, { id, codigo, email: clave, nombre, dia, mes, idioma, alta: momento, consentimiento: momento }];
  const alta = previo.dia === dia && previo.mes === mes ? previo.alta : momento;
  return contactos.map((c) => (c === previo ? { ...previo, nombre, dia, mes, idioma, alta, consentimiento: momento } : c));
}

// La baja borra el contacto entero: no queda ni la fecha ni el consentimiento.
export const quitarContacto = (contactos, id) => contactos.filter((c) => c.id !== id);
