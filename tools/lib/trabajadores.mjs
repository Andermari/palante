// Reglas de los trabajadores que entran en el panel. Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP.
//
// Cada uno es { id, nombre, usuario, rol, activo, creado, cambiado, desactivado, clave_cambiada, clave }
//   rol              dueno, encargado o sala (permisos.mjs)
//   clave            lo que sale de claves.mjs, nunca la contraseña. No sale del servidor
//   desactivado      cuándo se desactivó, o null
// No se borran: el registro y los fichajes dicen quién hizo cada cosa. Se desactivan, y se pueden reactivar.
import { ErrorDatos } from './errores.mjs';
import { ROLES } from './permisos.mjs';
import { exigirCampos, texto } from './validar.mjs';

export const normalizarUsuario = (usuario) => (typeof usuario === 'string' ? usuario.trim().toLowerCase() : '');

export function validarUsuario(valor) {
  const usuario = normalizarUsuario(valor);
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(usuario)) {
    throw new ErrorDatos('Usuario: de 3 a 30 letras sin acentos, números, puntos o guiones, sin espacios.', { campo: 'usuario' });
  }
  return usuario;
}

export const validarNombre = (valor) => texto(valor, { campo: 'nombre', etiqueta: 'Nombre', maximo: 60, obligatorio: true });

function validarRol(rol) {
  if (typeof rol !== 'string' || !Object.hasOwn(ROLES, rol)) throw new ErrorDatos('Rol: elige dueño, encargado o sala.', { campo: 'rol' });
  return rol;
}

export function buscarTrabajador(trabajadores, id) {
  const trabajador = trabajadores.find((t) => t.id === id);
  if (!trabajador) throw new ErrorDatos('Ese trabajador no existe.', { estado: 404 });
  return trabajador;
}
export const buscarUsuario = (trabajadores, usuario) => trabajadores.find((t) => t.usuario === normalizarUsuario(usuario)) ?? null;

// Sin ningún dueño activo nadie podría volver a dar de alta a nadie.
export const hayDueno = (trabajadores) => trabajadores.some((t) => t.activo && t.rol === 'dueno');
function exigirDueno(trabajadores) {
  if (!hayDueno(trabajadores)) {
    throw new ErrorDatos('Tiene que quedar al menos un dueño activo. Pon antes a otra persona como dueño.', { estado: 409, campo: 'rol' });
  }
  return trabajadores;
}

// ---------- Cambios. Cada función devuelve la lista nueva; la que recibe no se toca. ----------
// Lo que se escribe al dar de alta, sin la contraseña: así se comprueba antes de gastar tiempo en protegerla.
export function validarAlta(trabajadores, datos) {
  const alta = { nombre: validarNombre(datos.nombre), usuario: validarUsuario(datos.usuario), rol: validarRol(datos.rol) };
  if (buscarUsuario(trabajadores, alta.usuario)) {
    throw new ErrorDatos('Ese usuario ya existe, quizá de alguien desactivado. Elige otro.', { estado: 409, campo: 'usuario' });
  }
  return alta;
}

// "clave" ya viene protegida.
export function anadirTrabajador(trabajadores, datos, clave, { id, instante }) {
  const ahora = instante.toISOString();
  const nuevo = {
    id, ...validarAlta(trabajadores, datos), activo: true, creado: ahora, cambiado: ahora, desactivado: null, clave_cambiada: ahora, clave,
  };
  return [...trabajadores, nuevo];
}

const cambiar = (trabajadores, id, cambios, instante) => {
  buscarTrabajador(trabajadores, id);
  return exigirDueno(trabajadores.map((t) => (t.id === id ? { ...t, ...cambios, cambiado: instante.toISOString() } : t)));
};

export function cambiarTrabajador(trabajadores, id, datos, instante) {
  exigirCampos(datos, ['nombre', 'rol']);
  return cambiar(trabajadores, id, { nombre: validarNombre(datos.nombre), rol: validarRol(datos.rol) }, instante);
}

export const ponerClave = (trabajadores, id, clave, instante) =>
  cambiar(trabajadores, id, { clave, clave_cambiada: instante.toISOString() }, instante);

export const activar = (trabajadores, id, activo, instante) =>
  cambiar(trabajadores, id, { activo, desactivado: activo ? null : instante.toISOString() }, instante);

// ---------- Para el panel ----------
export const vistaTrabajador = ({ clave, ...t }) => ({ ...t, nombre_rol: ROLES[t.rol] ?? t.rol });
// Primero los activos y, en cada grupo, por nombre.
export const verTrabajadores = (trabajadores) => trabajadores.map(vistaTrabajador)
  .sort((a, b) => b.activo - a.activo || a.nombre.localeCompare(b.nombre, 'es'));
