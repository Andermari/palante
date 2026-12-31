// Para cuando el dueño ha olvidado su contraseña. Se ejecuta en el ordenador donde está el servidor, que puede seguir en marcha:
//
//   node tools/cambiar-clave.mjs          (desde la raíz del repo)
//
// Pide el usuario y la contraseña nueva, sin que se vea. La anterior y las sesiones que hubiera abiertas dejan de valer. Solo sirve para
// un dueño: a los demás se la cambia él en el panel. Si no quedara ninguno activo, reactiva al que se elija.
// No hay otra forma de recuperarla, ni desde la web: quien puede ejecutar esto ya tiene los ficheros en su mano.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearAlmacen } from './lib/almacen.mjs';
import { protegerClave, validarClave } from './lib/claves.mjs';
import { salir } from './lib/cli.mjs';
import { ErrorDatos } from './lib/errores.mjs';
import { abrirTeclado, pedirClaveNueva, preguntarHasta } from './lib/teclado.mjs';
import { activar, buscarUsuario, hayDueno, ponerClave } from './lib/trabajadores.mjs';
import { crearPublicacion } from './publicar.mjs';

const almacen = crearAlmacen(join(dirname(fileURLToPath(import.meta.url)), '..'));
const { anotar } = crearPublicacion(almacen);
const duenos = almacen.leerTrabajadores().filter((t) => t.rol === 'dueno');
if (!duenos.length) salir('Todavía no hay ningún dueño. Arranca el servidor (node tools/servidor-local.mjs) y lo creará.');
const reactivar = !hayDueno(duenos);
const posibles = reactivar ? duenos : duenos.filter((t) => t.activo);

const cancelar = () => salir('\nCancelado: no se ha cambiado nada.');
console.log(`Dueños${reactivar ? ', todos desactivados' : ''}: ${posibles.map((t) => `${t.nombre} (usuario "${t.usuario}")`).join(', ')}.`);
const teclado = abrirTeclado();
const elegido = await preguntarHasta(teclado, '¿De qué usuario? ', (respuesta) => {
  const trabajador = buscarUsuario(posibles, respuesta);
  if (!trabajador) throw new ErrorDatos('No es ninguno de esos usuarios.');
  return trabajador;
}) ?? cancelar();
const clave = await pedirClaveNueva(teclado, validarClave) ?? cancelar();
teclado.cerrar();

const protegida = await protegerClave(clave);
const instante = new Date();
// Se vuelve a leer: el servidor puede haber guardado algo mientras se escribía.
const actuales = reactivar ? activar(almacen.leerTrabajadores(), elegido.id, true, instante) : almacen.leerTrabajadores();
almacen.guardarTrabajadores(ponerClave(actuales, elegido.id, protegida, instante));
if (reactivar) anotar('terminal', 'trabajador_reactivado', { trabajador: elegido.id });
anotar('terminal', 'clave_puesta', { trabajador: elegido.id });
console.log(`Hecho: ${elegido.nombre} ya puede entrar con el usuario "${elegido.usuario}" y la contraseña nueva.`);
