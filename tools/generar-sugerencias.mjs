// Escribe "Hoy, fuera de carta" al principio de la carta y, más corto, en la portada. Sin ninguna sugerencia para hoy el bloque no
// existe, ni sus marcas: las páginas quedan como si nunca hubiera estado. No sale en las cartas de imprimir/ ni en los datos para
// buscadores, porque cambia cada día.
// Solo trabaja con texto; quien lee y escribe los ficheros es generar-sitio.mjs o el servidor. "i" es el idioma (lib/idiomas.mjs).
import { htmlPlato } from './generar-carta.mjs';
import { validarPublicos } from './lib/ajustes.mjs';
import { ahoraEnElBar } from './lib/fechas.mjs';
import { ponerOQuitar } from './lib/html.mjs';
import { CASTELLANO, crearIdioma } from './lib/idiomas.mjs';
import { vigentes } from './lib/sugerencias.mjs';

const EN_PORTADA = 3; // Las demás, en la carta.

const htmlEnCarta = (sugerencias, i) => [
  '      <section class="categoria sin-foto fuera-de-carta" id="fuera-de-carta" aria-labelledby="titulo-fuera-de-carta">',
  '        <div>',
  `        <h2 id="titulo-fuera-de-carta">${i.html('carta.fuera_de_carta')}</h2>`,
  '        <ul class="platos" role="list">',
  ...sugerencias.map((s) => htmlPlato(s, i)),
  '        </ul>',
  '        </div>',
  '      </section>',
].join('\n');

const htmlEnPortada = (sugerencias, i) => [
  '    <section class="portada-fuera contenedor" aria-labelledby="titulo-fuera-de-carta">',
  `      <h2 id="titulo-fuera-de-carta">${i.html('carta.fuera_de_carta')}</h2>`,
  '      <div>',
  '        <ul class="platos" role="list">',
  ...sugerencias.slice(0, EN_PORTADA).map((s) => htmlPlato(s, i)),
  '        </ul>',
  ...(sugerencias.length > EN_PORTADA
    ? [`        <p><a class="enlace" href="carta.html#fuera-de-carta">${i.html('portada.fuera_todas', { cuantas: sugerencias.length })}</a></p>`] : []),
  '      </div>',
  '    </section>',
].join('\n');

// En qué páginas va, y la línea delante de la que se pone.
const PAGINAS = {
  'carta.html': [htmlEnCarta, '<!-- Este bloque lo escribe tools/generar-carta.mjs'],
  'index.html': [htmlEnPortada, '<section class="la-carta contenedor"'],
};

// "hoy" es la fecha en el bar.
export function conSugerencias(html, pagina, sugerencias, hoy, i = CASTELLANO) {
  if (!Object.hasOwn(PAGINAS, pagina)) return html;
  const [escribir, ancla] = PAGINAS[pagina];
  const deHoy = vigentes(sugerencias, hoy);
  return ponerOQuitar(html, 'fuera-de-carta', deHoy.length ? escribir(deHoy, i) : '', ancla, pagina);
}

// Pone las páginas publicadas al día con las sugerencias de hoy, sin tocar nada más de ellas. Se puede ejecutar las veces que haga
// falta: si no hay cambios, no escribe. Lo hacen el servidor (al guardar una sugerencia, al arrancar y cada hora) y
// enviar-pendientes.mjs. Devuelve si ha cambiado alguna.
export function ponerSugerenciasAlDia(almacen, instante = new Date()) {
  const sugerencias = almacen.leerSugerencias();
  const conOtros = validarPublicos(almacen.leerAjustes()).idiomas.euskera;
  const idiomas = conOtros ? [CASTELLANO, crearIdioma('eu', { correcciones: almacen.leerEuskera().textos })] : [CASTELLANO];
  const { fecha } = ahoraEnElBar(instante);
  // Primero se escriben todas en memoria: si una falla, no se toca ninguna.
  const cambiadas = idiomas.flatMap((i) => Object.keys(PAGINAS).flatMap((pagina) => {
    const fichero = `${i.carpeta}${pagina}`;
    const antes = almacen.leerPaginas([fichero])[fichero];
    if (antes === null) return [];
    const nueva = conSugerencias(antes.replaceAll('\r\n', '\n'), pagina, sugerencias, fecha, i);
    const conSaltos = antes.includes('\r\n') ? nueva.replaceAll('\n', '\r\n') : nueva;
    return conSaltos === antes ? [] : [[fichero, conSaltos]];
  }));
  for (const [fichero, html] of cambiadas) almacen.guardarPagina(fichero, html);
  return cambiadas.length > 0;
}
