// Escribe EUSKERA-PARA-REVISAR.md: todos los textos en castellano y en euskera, con las dudas, para repasarlos en papel.
//
//   node tools/escribir-revision.mjs      (desde la raíz del repo)
//
// Sale de lo publicado y de los emails tal como están ahora. Lo que se corrija en el papel hay que pasarlo a la pestaña Euskera del panel.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validarPublicos } from './lib/ajustes.mjs';
import { crearAlmacen } from './lib/almacen.mjs';
import { GRUPOS, verTraducciones } from './lib/traducciones.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const almacen = crearAlmacen(RAIZ);
const partes = {
  carta: almacen.leerPublicada(), galeria: almacen.leerGaleria(), textos: almacen.leerTextos(), paginas: almacen.leerPropias(), euskera: almacen.leerEuskera(),
};
const textos = verTraducciones(partes, { emails: almacen.leerEmails(), ajustes: validarPublicos(almacen.leerAjustes()) });

const celda = (texto) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/([|*_\\])/g, '\\$1').replace(/\n/g, '<br>');
const situacion = (t) => (t.revisado ? 'Revisado' : t.cambiado ? 'Pendiente: el castellano ha cambiado' : 'Pendiente');
const lineas = [
  '# Euskera para revisar', '',
  `${textos.length} textos, ${textos.filter((t) => t.revisado).length} revisados. El euskera es un borrador escrito por una IA: tiene que repasarlo alguien nativo.`, '',
  '- Lo que va entre llaves, como `{telefono}`, lo rellena la web: tiene que seguir en la frase.',
  '- `(a|b)` es un trozo que cambia con el ancho: `a` en el móvil, `b` en pantallas grandes.',
  '- Las correcciones se escriben en el panel, en la pestaña Euskera. Este fichero no cambia la web.', '',
  '## Dudas', '', '| Castellano | Euskera | Duda |', '|---|---|---|',
  ...textos.filter((t) => t.duda).map((t) => `| ${celda(t.es)} | ${celda(t.eu)} | ${celda(t.duda)} |`), '',
];
for (const [grupo, nombre] of Object.entries(GRUPOS)) {
  const suyos = textos.filter((t) => t.grupo === grupo);
  if (!suyos.length) continue;
  lineas.push(`## ${nombre}`, '');
  for (const seccion of new Set(suyos.map((t) => t.seccion))) {
    lineas.push(`### ${seccion}`, '', '| Castellano | Euskera | Estado |', '|---|---|---|',
      ...suyos.filter((t) => t.seccion === seccion).map((t) => `| ${celda(t.es)} | ${celda(t.eu)}${t.duda ? ' **(duda)**' : ''} | ${situacion(t)} |`), '');
  }
}
writeFileSync(join(RAIZ, 'EUSKERA-PARA-REVISAR.md'), lineas.join('\n'));
console.log(`EUSKERA-PARA-REVISAR.md: ${textos.length} textos, ${textos.filter((t) => t.duda).length} con dudas.`);
