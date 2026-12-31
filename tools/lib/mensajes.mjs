// Reglas de los mensajes de la página Contacto. Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP.
// El bar los lee en el panel y contesta por su cuenta, por email o por teléfono.
import { ErrorDatos } from './errores.mjs';
import { errorWeb } from './idiomas.mjs';
import { validarCliente } from './reservas.mjs';
import { exigirCampos, textoLargo } from './validar.mjs';

const CAMPOS = ['nombre', 'email', 'telefono', 'mensaje', 'consentimiento'];
const MENSAJE_MAXIMO = 1000;

export function nuevoMensaje(datos, { id, instante, idioma = 'es' }) {
  exigirCampos(datos, CAMPOS);
  const { nombre, email, telefono } = validarCliente(datos, { sinTelefono: true });
  if (!email && !telefono) throw errorWeb('falta_contacto', { campo: 'email' });
  const mensaje = textoLargo(datos.mensaje, { campo: 'mensaje', etiqueta: 'Mensaje', maximo: MENSAJE_MAXIMO });
  if (!mensaje) throw errorWeb('falta_mensaje', { campo: 'mensaje' });
  if (datos.consentimiento !== true) throw errorWeb('falta_casilla_grupo', { campo: 'consentimiento' });
  const creado = instante.toISOString();
  return { id, idioma, nombre, email, telefono, mensaje, leido: false, creado, consentimiento: creado };
}

export function buscarMensaje(mensajes, id) {
  const mensaje = mensajes.find((m) => m.id === id);
  if (!mensaje) throw new ErrorDatos('Ese mensaje ya no está.', { estado: 404 });
  return mensaje;
}

export function marcarMensaje(mensaje, datos) {
  exigirCampos(datos, ['leido']);
  if (typeof datos.leido !== 'boolean') throw new ErrorDatos('Leído: tiene que ser sí o no.', { campo: 'leido' });
  return { ...mensaje, leido: datos.leido };
}

// Para el panel: primero los que faltan por leer y, en cada grupo, el último arriba.
export const verMensajes = (mensajes) => mensajes.map(({ consentimiento, ...m }) => m)
  .sort((a, b) => a.leido - b.leido || b.creado.localeCompare(a.creado));

export const contarSinLeer = (mensajes) => mensajes.filter((m) => !m.leido).length;
