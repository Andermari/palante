// De qué versión publicada partió cada borrador. Solo recibe y devuelve datos.
//
// Un borrador se guarda como { base, contenido }: "base" es la huella de lo que estaba publicado al empezarlo. Si lo
// publicado ya no es eso, o el borrador es de los antiguos, sin base, está desfasado: publicarlo desharía lo que se
// cambió después. Entonces no se usa ni se fusiona; se enseña qué cambiaría y solo se puede descartar.
import { createHash } from 'node:crypto';

const huella = (contenido) => createHash('sha256').update(JSON.stringify(contenido)).digest('hex');

export const cerrarBorrador = (contenido, publicado) => ({ base: huella(publicado), contenido });

// "guardado" es lo que hay en el almacén, o null. Devuelve { vigente, desfasado }: el contenido va en uno de los dos, y
// el otro es null.
export function abrirBorrador(guardado, publicado) {
  if (guardado === null) return { vigente: null, desfasado: null };
  const conBase = typeof guardado?.base === 'string' && Boolean(guardado.contenido);
  if (conBase && guardado.base === huella(publicado)) return { vigente: guardado.contenido, desfasado: null };
  return { vigente: null, desfasado: conBase ? guardado.contenido : guardado };
}

// "Quitaría 2 platos: Uno y Dos." Con muchos nombres, dice los primeros y cuántos faltan.
const NOMBRES_MAXIMOS = 20;
export function frase(accion, nombres, { uno, varios }) {
  if (!nombres.length) return null;
  const sobran = nombres.length - NOMBRES_MAXIMOS;
  const dichos = sobran > 0 ? [...nombres.slice(0, NOMBRES_MAXIMOS), `${sobran} más`] : nombres;
  const juntos = dichos.length > 1 ? `${dichos.slice(0, -1).join(', ')} y ${dichos.at(-1)}` : dichos[0];
  return `${accion} ${nombres.length === 1 ? uno : `${nombres.length} ${varios}`}: ${juntos}.`;
}
