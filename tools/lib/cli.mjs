import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Indica si un módulo se ha llamado por línea de comandos (y no lo ha importado otro).
// En Windows la letra de la unidad puede venir en mayúscula o minúscula.
export function esPrograma(url) {
  const mismaRuta = (a, b) => realpathSync(a).toLowerCase() === realpathSync(b).toLowerCase();
  return Boolean(process.argv[1]) && existsSync(process.argv[1]) && mismaRuta(process.argv[1], fileURLToPath(url));
}

export function salir(mensaje) {
  console.error(mensaje);
  process.exit(1);
}

export function leerPuerto(argumentos) {
  const i = argumentos.findIndex((a) => a === '--puerto' || a.startsWith('--puerto='));
  if (i === -1) return 8000;
  const puerto = Number(argumentos[i].split('=')[1] ?? argumentos[i + 1]);
  if (!Number.isInteger(puerto) || puerto < 1 || puerto > 65535) salir('El puerto tiene que ser un número entre 1 y 65535.');
  return puerto;
}
