import { existsSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// Indica si un módulo se ha llamado por línea de comandos (y no lo ha importado otro).
// En Windows la letra de la unidad puede venir en mayúscula o minúscula.
export function esPrograma(url) {
  const mismaRuta = (a, b) => realpathSync(a).toLowerCase() === realpathSync(b).toLowerCase();
  return Boolean(process.argv[1]) && existsSync(process.argv[1]) && mismaRuta(process.argv[1], fileURLToPath(url));
}
