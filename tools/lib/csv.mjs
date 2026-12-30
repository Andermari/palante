// Listas para abrir con Excel. Solo recibe y devuelve datos.
export const enCifras = (fecha) => (fecha ? fecha.split('-').reverse().join('/') : '');

// Una hoja de cálculo ejecuta lo que empieza por = + - @ (o un tabulador): el apóstrofo hace que lo trate como texto.
function celda(valor) {
  const texto = String(valor);
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return /[";\r\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
}

// "columnas" es [[título, elemento => valor], ...]. Con marca BOM y punto y coma: es lo que Excel en castellano abre bien con
// doble clic.
export function enCsv(columnas, elementos) {
  const filas = [columnas.map(([titulo]) => titulo), ...elementos.map((e) => columnas.map(([, leer]) => leer(e)))];
  return `\uFEFF${filas.map((fila) => fila.map(celda).join(';')).join('\r\n')}\r\n`;
}
