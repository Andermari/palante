// Las versiones anteriores de lo publicado, para poder deshacer la última publicación. Solo recibe y devuelve datos.
//
// Al publicar se guarda lo que había. Cada versión lleva esta ficha:
//   clase     "publicacion": lo que había antes de publicar. "deshecha": lo que se quitó al deshacer; el panel no la ofrece, pero así
//             no se pierde el trabajo de nadie
//   cuando    cuándo se publicó, o se deshizo
//   quien     quién, como en el registro
//   cambios   cuántos cambios eran
//   dejo      la huella de lo que quedó publicado. Si lo de ahora ya no es eso, alguien lo ha cambiado por otro lado (con git, o a
//             mano): deshacer se lo llevaría por delante, así que no se deja
import { createHash } from 'node:crypto';

export const PUBLICACIONES_GUARDADAS = 10;
const DESHECHAS_GUARDADAS = 3;

// Sin contar los saltos de línea, que git puede cambiar en Windows.
export const huellaDe = (publicado) =>
  createHash('sha256').update(JSON.stringify(Object.entries(publicado).map(([parte, texto]) => [parte, texto.replaceAll('\r\n', '\n')]))).digest('hex');

// La versión a la que volvería el botón, o null. "versiones" viene con la más reciente primero.
export const ultimaPublicacion = (versiones) => versiones.find((v) => v.clase === 'publicacion') ?? null;

// Las que ya sobran: las más antiguas de cada clase, y las que se quedaron a medias.
export function sobrantes(versiones) {
  const viejas = (clase, cuantas) => versiones.filter((v) => v.clase === clase).slice(cuantas);
  return [
    ...viejas('publicacion', PUBLICACIONES_GUARDADAS), ...viejas('deshecha', DESHECHAS_GUARDADAS),
    ...versiones.filter((v) => !['publicacion', 'deshecha'].includes(v.clase)),
  ].map((v) => v.id);
}
