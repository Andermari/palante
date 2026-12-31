// Quién puede hacer qué en el panel. Solo recibe y devuelve datos.
//
// Cada dirección de la API (RUTAS, en servidor-local.mjs) dice qué permiso pide. Aquí está qué roles lo tienen. Lo aplica el
// servidor; el panel solo esconde las pestañas que no tocan, para no enseñar botones que no van a funcionar.
export const ROLES = { dueno: 'Dueño', encargado: 'Encargado', sala: 'Sala' };

const [DUENO, ENCARGADO, SALA] = Object.keys(ROLES);
const TODOS = [DUENO, ENCARGADO, SALA];
const MANDOS = [DUENO, ENCARGADO];

// Para quitarle o darle algo a un rol, se cambia su línea.
export const PERMISOS = {
  // Lo suyo: fichar, ver sus fichajes y cambiar su contraseña.
  propio: TODOS,
  // Hoy, Reservas y Clientes.
  hoy: TODOS,
  cierres: TODOS, // Cerrar y reabrir días, desde el calendario de Hoy.
  reservas: TODOS, // También el aforo de un servicio y las solicitudes de grupo.
  clientes: TODOS, // También los mensajes de Contacto.
  clientes_borrar: MANDOS, // Sala ve a los clientes y sus notas, pero no los borra...
  clientes_descargar: MANDOS, // ...ni se lleva el CSV con los datos de todos.
  // La web y lo que se manda en su nombre.
  carta: MANDOS, // También lo que va fuera de carta.
  galeria: MANDOS,
  textos: MANDOS,
  paginas: MANDOS,
  emails: MANDOS,
  idiomas: MANDOS,
  publicar: MANDOS, // Publicar, descartar, programar y deshacer.
  estadisticas: MANDOS,
  registro: MANDOS,
  // Solo el dueño.
  ajustes: [DUENO],
  trabajadores: [DUENO],
  fichajes_todos: [DUENO], // Ver los de todos, corregirlos y descargarlos.
};

// Qué permiso hace falta para ver cada pestaña, en el orden del panel.
const PESTANAS = {
  hoy: 'hoy', carta: 'carta', reservas: 'reservas', clientes: 'clientes', estadisticas: 'estadisticas', galeria: 'galeria', paginas: 'paginas',
  textos: 'textos', emails: 'emails', idiomas: 'idiomas', ajustes: 'ajustes', trabajadores: 'trabajadores', registro: 'registro', fichajes: 'propio',
};

// Lo que no está en la lista no lo tiene nadie: ni un permiso mal escrito ni un rol que no existe abren nada.
export const puede = (rol, permiso) => Object.hasOwn(PERMISOS, permiso ?? '') && PERMISOS[permiso].includes(rol);
// Lo que el panel esconde dentro de una pestaña que sí se ve.
export const botonesDe = (rol) => ({ borrar_cliente: puede(rol, 'clientes_borrar'), descargar_clientes: puede(rol, 'clientes_descargar') });
export const pestanasDe = (rol) => Object.keys(PESTANAS).filter((p) => puede(rol, PESTANAS[p]));

// Qué se contesta a una petición: 200, adelante; 401, que entre; 403, que no le toca. "ruta" es { publica, permiso } y "quien",
// el trabajador de la sesión o null. Una dirección que no dice ni una cosa ni la otra está cerrada para todos.
export function decidirAcceso({ publica, permiso } = {}, quien) {
  if (publica === true) return 200;
  if (!quien) return 401;
  return quien.activo === true && puede(quien.rol, permiso) ? 200 : 403;
}
