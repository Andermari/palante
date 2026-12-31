// Escribe un documento por idioma con todos los textos en castellano y su traducción, con las dudas, para repasarlos en papel:
// EUSKERA-PARA-REVISAR.md, ENGLISH-PARA-REVISAR.md y FRANCAIS-PARA-REVISAR.md.
//
//   node tools/escribir-revision.mjs      (desde la raíz del repo)
//
// Sale de lo publicado y de los emails tal como están ahora. Lo que se corrija en el papel hay que pasarlo a la pestaña Idiomas del panel.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validarPublicos } from './lib/ajustes.mjs';
import { crearAlmacen } from './lib/almacen.mjs';
import { nombreIdioma, TRADUCCIONES } from './lib/idiomas/lista.mjs';
import { GRUPOS, verTraducciones } from './lib/traducciones.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const FICHEROS = { eu: 'EUSKERA-PARA-REVISAR.md', en: 'ENGLISH-PARA-REVISAR.md', fr: 'FRANCAIS-PARA-REVISAR.md' };
// Lo que quien revisa ese idioma tiene que saber antes de empezar.
const NOTAS = {
  eu: [],
  en: ['- El inglés es británico. Los nombres propios de la carta se dejan ("Burger APM", "Palante clásico") y lo que un turista no conoce se deja y se explica ("txuleta").'],
  fr: [
    '- Los nombres propios de la carta se dejan ("Burger APM", "Palante clásico") y lo que un turista no conoce se deja y se explica ("txuleta").',
    '- El espacio de delante de `:`, `;`, `!`, `?` y de dentro de `« »` se escribe normal: la web lo cambia sola por uno que no parte la línea.',
  ],
};
const almacen = crearAlmacen(RAIZ);
const partes = {
  carta: almacen.leerPublicada(), galeria: almacen.leerGaleria(), textos: almacen.leerTextos(), paginas: almacen.leerPropias(), traducciones: almacen.leerTraducciones(),
};
const contexto = { emails: almacen.leerEmails(), ajustes: validarPublicos(almacen.leerAjustes()) };

const celda = (texto) => texto.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/([|*_\\])/g, '\\$1').replace(/\n/g, '<br>');
const situacion = (t) => (t.revisado ? 'Revisado' : t.cambiado ? 'Pendiente: el castellano ha cambiado' : 'Pendiente');
const mayuscula = (texto) => texto[0].toUpperCase() + texto.slice(1);

function documento(codigo, textos) {
  const nombre = mayuscula(nombreIdioma(codigo));
  const lineas = [
    `# ${nombre} para revisar`, '',
    `${textos.length} textos, ${textos.filter((t) => t.revisado).length} revisados. El ${nombreIdioma(codigo)} es un borrador escrito por una IA: tiene que repasarlo alguien nativo.`, '',
    '- Lo que va entre llaves, como `{telefono}`, lo rellena la web: tiene que seguir en la frase.',
    '- `(a|b)` es un trozo que cambia con el ancho: `a` en el móvil, `b` en pantallas grandes.',
    ...NOTAS[codigo],
    `- Las correcciones se escriben en el panel, en la pestaña Idiomas, "${nombre}". Este fichero no cambia la web.`, '',
    '## Dudas', '', `| Castellano | ${nombre} | Duda |`, '|---|---|---|',
    ...textos.filter((t) => t.duda).map((t) => `| ${celda(t.es)} | ${celda(t.texto)} | ${celda(t.duda)} |`), '',
  ];
  for (const [grupo, titulo] of Object.entries(GRUPOS)) {
    const suyos = textos.filter((t) => t.grupo === grupo);
    if (!suyos.length) continue;
    lineas.push(`## ${titulo}`, '');
    for (const seccion of new Set(suyos.map((t) => t.seccion))) {
      lineas.push(`### ${seccion}`, '', `| Castellano | ${nombre} | Estado |`, '|---|---|---|',
        ...suyos.filter((t) => t.seccion === seccion).map((t) => `| ${celda(t.es)} | ${celda(t.texto)}${t.duda ? ' **(duda)**' : ''} | ${situacion(t)} |`), '');
    }
  }
  return lineas.join('\n');
}
for (const codigo of TRADUCCIONES) {
  const textos = verTraducciones(codigo, partes, contexto);
  writeFileSync(join(RAIZ, FICHEROS[codigo]), documento(codigo, textos));
  console.log(`${FICHEROS[codigo]}: ${textos.length} textos, ${textos.filter((t) => t.duda).length} con dudas.`);
}
