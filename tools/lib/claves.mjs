// Las contraseñas de los trabajadores. Nunca se guardan: se guarda lo que sale de pasarlas por scrypt con una sal al azar, distinta
// para cada una. De ahí no se puede volver a la contraseña, y dos iguales no se parecen.
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { ErrorDatos } from './errores.mjs';

export const CLAVE_MINIMA = 8;
const CLAVE_MAXIMA = 200;
const COSTE = { n: 2 ** 15, r: 8, p: 3 }; // Unos 32 MB y una fracción de segundo por intento: poco para entrar y mucho para probar millones.
const BYTES = 32;
const derivar = promisify(scrypt); // Fuera del hilo principal: la web sigue contestando mientras.

// La misma contraseña con acentos puede llegar escrita de dos maneras según el teclado: así son la misma.
const enBytes = (clave) => Buffer.from(clave.normalize('NFKC'), 'utf8');
const calcular = (clave, sal, { n, r, p }) => derivar(enBytes(clave), sal, BYTES, { N: n, r, p, maxmem: 256 * n * r });

export function validarClave(clave, { campo = 'clave' } = {}) {
  if (typeof clave !== 'string' || [...clave].length < CLAVE_MINIMA) {
    throw new ErrorDatos(`Contraseña: hacen falta al menos ${CLAVE_MINIMA} caracteres.`, { campo });
  }
  if (clave.length > CLAVE_MAXIMA) throw new ErrorDatos(`Contraseña: como máximo ${CLAVE_MAXIMA} caracteres.`, { campo });
  return clave;
}

// Lo que se guarda. El coste va con cada una: si se sube más adelante, las de antes siguen valiendo.
export async function protegerClave(clave) {
  const sal = randomBytes(16);
  return { metodo: 'scrypt', ...COSTE, sal: sal.toString('base64'), derivada: (await calcular(validarClave(clave), sal, COSTE)).toString('base64') };
}

// Con un usuario que no existe se hace el mismo trabajo contra esta: si no, contestar antes diría que no existe.
const DE_NADIE = { ...COSTE, sal: randomBytes(16).toString('base64'), derivada: randomBytes(BYTES).toString('base64') };

export async function comprobarClave(clave, guardada) {
  const escrita = typeof clave === 'string' && clave.length <= CLAVE_MAXIMA ? clave : '';
  const { sal, derivada, ...coste } = guardada ?? DE_NADIE;
  const buena = Buffer.from(derivada, 'base64');
  const suya = await calcular(escrita, Buffer.from(sal, 'base64'), coste);
  return suya.length === buena.length && timingSafeEqual(suya, buena) && Boolean(guardada);
}
