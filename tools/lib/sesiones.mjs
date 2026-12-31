// Quién está dentro del panel y el freno a quien prueba contraseñas. Vive en memoria: al parar el servidor, todos fuera.
import { randomBytes } from 'node:crypto';
import { ErrorDatos } from './errores.mjs';

export const SESION_MS = 8 * 60 * 60 * 1000;

// De cada sesión se guarda de quién es, hasta cuándo vale y con qué contraseña se abrió (su sal, que cambia con ella). Quién es y
// qué rol tiene se mira en cada petición: un cambio de rol, una baja o una contraseña nueva valen al momento, también si se
// cambia desde la terminal con el servidor en marcha.
export function crearSesiones({ ahora = Date.now, dura = SESION_MS } = {}) {
  const sesiones = new Map(); // token -> { trabajador, caduca, sal }
  const limpiar = () => { for (const [token, s] of sesiones) if (s.caduca <= ahora()) sesiones.delete(token); };
  return {
    abrir({ id, clave }) {
      limpiar();
      const token = randomBytes(32).toString('base64url');
      sesiones.set(token, { trabajador: id, caduca: ahora() + dura, sal: clave.sal });
      return token;
    },
    // El trabajador de esa sesión, o null si no vale. "leer" da la lista de trabajadores: solo se lee si hace falta.
    quien(token, leer) {
      const sesion = token && sesiones.get(token);
      if (!sesion) return null;
      const trabajador = sesion.caduca > ahora() && leer().find((t) => t.id === sesion.trabajador);
      if (trabajador && trabajador.activo && trabajador.clave.sal === sesion.sal) return trabajador;
      sesiones.delete(token);
      return null;
    },
    cerrar: (token) => sesiones.delete(token),
    cerrarDe(id) { for (const [token, s] of sesiones) if (s.trabajador === id) sesiones.delete(token); },
  };
}

// ---------- Intentos de entrar ----------
// Con demasiados fallos seguidos, a esperar. Lleva dos cuentas: por usuario, exista o no, y por dirección IP, para quien prueba con
// muchos usuarios. Al acertar se borra la cuenta del usuario; la de la IP solo descuenta ese intento.
export const FALLOS = { usuario: 5, ip: 20 };
export const ESPERA_MS = 60 * 1000;
const OLVIDO_MS = 15 * 60 * 1000; // Sin fallar en este tiempo, se empieza de cero.

export function crearIntentos({ ahora = Date.now } = {}) {
  const cuentas = new Map(); // "usuario marta" -> { fallos, ultimo, hasta }
  const limpiar = () => { for (const [clave, c] of cuentas) if (Math.max(c.ultimo + OLVIDO_MS, c.hasta) <= ahora()) cuentas.delete(clave); };
  const claves = (ip, usuario) => [[`ip ${ip}`, FALLOS.ip], [`usuario ${usuario}`, FALLOS.usuario]];
  return {
    // Se apunta antes de mirar la contraseña, y se quita si era buena: así no se cuelan muchas pruebas a la vez.
    empezar(ip, usuario) {
      limpiar();
      const espera = Math.max(...claves(ip, usuario).map(([clave]) => (cuentas.get(clave)?.hasta ?? 0) - ahora()));
      if (espera > 0) {
        const segundos = Math.ceil(espera / 1000);
        throw new ErrorDatos(`Demasiados intentos. Espera ${segundos} segundos y vuelve a probar.`, { estado: 429, datos: { espera: segundos } });
      }
      for (const [clave, maximo] of claves(ip, usuario)) {
        const fallos = (cuentas.get(clave)?.fallos ?? 0) + 1;
        cuentas.set(clave, fallos >= maximo ? { fallos: 0, ultimo: ahora(), hasta: ahora() + ESPERA_MS } : { fallos, ultimo: ahora(), hasta: 0 });
      }
    },
    acertar(ip, usuario) {
      cuentas.delete(`usuario ${usuario}`);
      const suya = cuentas.get(`ip ${ip}`);
      if (suya) cuentas.set(`ip ${ip}`, suya.hasta ? { ...suya, fallos: FALLOS.ip - 1, hasta: 0 } : { ...suya, fallos: Math.max(0, suya.fallos - 1) });
    },
  };
}
