// Escribe la carta en web/carta.html y, en los demás idiomas, en web/eu/carta.html, web/en/carta.html... Lo usa tools/generar-sitio.mjs, que genera todas las páginas.
//
// Reescribe solo lo que hay entre estas marcas:
//   <!-- indice:inicio -->      ... <!-- indice:fin -->       barra de pestañas de las categorías y filtro de alérgenos
//   <!-- carta:inicio -->       ... <!-- carta:fin -->        categorías y platos
//   <!-- menu-jsonld:inicio --> ... <!-- menu-jsonld:fin -->  datos estructurados para buscadores
// Los platos con "disponible": false no se publican.
// Ejecutar este fichero hace lo mismo que ejecutar tools/generar-sitio.mjs.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ALERGENOS, estaRevisado, textoAlergenos } from './lib/carta.mjs';
import { esPrograma } from './lib/cli.mjs';
import { DOMINIO, escapar, jsonld, reemplazar } from './lib/html.mjs';
import { CASTELLANO } from './lib/idiomas.mjs';
import { leerImagen } from './lib/imagen.mjs';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');

// Ancho y alto reales de una foto de web/, leídos de su cabecera.
export function medidasFoto(rutaRelativa) {
  const ruta = join(WEB, rutaRelativa);
  if (!existsSync(ruta)) throw new Error(`No existe la foto ${rutaRelativa} (se busca dentro de web/)`);
  const imagen = leerImagen(readFileSync(ruta));
  if (!imagen) throw new Error(`No se pueden leer las medidas de ${rutaRelativa}: tiene que ser un WebP o un JPEG`);
  return imagen;
}

// Foto muy alargada (el doble de ancha que de alta, o más): se enseña entera y encima de los platos, sin recortar.
export function esApaisada(rutaRelativa) {
  const { ancho, alto } = medidasFoto(rutaRelativa);
  return ancho >= alto * 2;
}

export function precioVisible(plato, i) {
  const precio = i.euros(plato.precio);
  return plato.formato ? `${precio} / ${i.campo(plato.formato).texto}` : precio;
}

export function htmlPlato(plato, i) {
  const nombre = i.campo(plato.nombre);
  const descripcion = i.campo(plato.descripcion);
  const alergenos = textoAlergenos(plato, i);
  // "data-alergenos" solo lo llevan los revisados, aunque sea vacío: es lo que mira el filtro (js/carta.js).
  return [
    `          <li class="plato"${alergenos ? ` data-alergenos="${escapar(plato.alergenos.join(' '))}"` : ''}>`,
    '            <div>',
    `              <h3${nombre.marca}>${escapar(nombre.texto)}</h3>`,
    ...(descripcion.texto ? [`              <p${descripcion.marca}>${escapar(descripcion.texto)}</p>`] : []),
    ...(alergenos ? [`              <p class="contiene">${escapar(alergenos)}</p>`] : []),
    '            </div>',
    `            <span class="precio"${i.campo(plato.formato).marca}>${escapar(precioVisible(plato, i))}</span>`,
    '          </li>',
  ].join('\n');
}

function htmlCategoria(categoria, fotosAntes, i) {
  const id = escapar(categoria.id);
  const nombre = i.campo(categoria.nombre);
  // Las fotos alternan de lado en escritorio; no cuentan las categorías sin foto ni las que la llevan encima.
  const conLado = categoria.imagen && !esApaisada(categoria.imagen);
  const clase = !conLado ? `sin-foto${categoria.imagen ? ' foto-encima' : ''}` : fotosAntes % 2 === 0 ? 'foto-izquierda' : 'foto-derecha';
  const lineas = [`      <section class="categoria ${clase}" id="${id}" aria-labelledby="titulo-${id}">`];
  if (categoria.imagen) {
    const { ancho, alto } = medidasFoto(categoria.imagen);
    const alt = i.campo(categoria.imagen_alt);
    lineas.push(
      `        <img class="foto" src="${escapar(i.recurso(categoria.imagen))}" alt="${escapar(alt.texto)}"${alt.marca} width="${ancho}" height="${alto}" loading="lazy" decoding="async">`,
    );
  }
  lineas.push(
    '        <div>',
    `        <h2 id="titulo-${id}"${nombre.marca}>${escapar(nombre.texto)}</h2>`,
    '        <ul class="platos" role="list">',
    ...categoria.platos.map((p) => htmlPlato(p, i)),
    '        </ul>',
    '        </div>',
    '      </section>',
  );
  return lineas.join('\n');
}

// Son enlaces normales: sin JavaScript también llevan a su categoría. La pestaña activa la marca js/carta.js.
const htmlIndice = (categorias, i) =>
  [
    `    <nav class="pestanas" aria-label="${i.html('carta.categorias')}">`,
    '      <div class="pestanas-lista contenedor">',
    ...categorias.map((c) => `        <a href="#${escapar(c.id)}"${i.campo(c.nombre).marca}>${escapar(i.campo(c.nombre).texto)}</a>`),
    '      </div>',
    '    </nav>',
    ...htmlFiltro(categorias, i),
  ].join('\n');

// Solo existe si hay algún plato revisado. Nace oculto: lo enseña js/carta.js, que es quien lo hace funcionar.
const htmlFiltro = (categorias, i) => (categorias.some((c) => c.platos.some(estaRevisado))
  ? [
    '    <div class="filtro contenedor" id="filtro" hidden>',
    '      <details>',
    `        <summary>${i.html('carta.alergenos')}</summary>`,
    '        <fieldset>',
    `          <legend>${i.html('carta.evitar')}</legend>`,
    ...ALERGENOS.map((a) => `          <label><input type="checkbox" value="${a.id}" autocomplete="off"> ${i.html(`alergenos.${a.id}`)}</label>`),
    '        </fieldset>',
    `        <p>${i.html('carta.aviso_trazas')}</p>`,
    '      </details>',
    '      <p class="filtro-resumen" role="status"></p>',
    '    </div>',
  ]
  : []);

// JSON-LD: los alérgenos no se añaden. schema.org no tiene propiedad para ellos, y la más cercana (suitableForDiet)
// afirmaría que el plato es apto para una dieta, que es más de lo que dice el bar.
const jsonldMenu = (carta, i) =>
  jsonld({
    '@context': 'https://schema.org',
    '@type': 'Menu',
    '@id': `${i.url('carta.html')}#menu`,
    name: i.t('buscadores.menu', { bar: carta.bar }),
    url: i.url('carta.html'),
    inLanguage: i.codigo,
    hasMenuSection: carta.categorias.map((categoria) => ({
      '@type': 'MenuSection',
      name: i.campo(categoria.nombre).texto,
      url: `${i.url('carta.html')}#${categoria.id}`,
      ...(categoria.imagen && { image: `${DOMINIO}/${categoria.imagen}` }),
      hasMenuItem: categoria.platos.map((plato) => ({
        '@type': 'MenuItem',
        name: i.campo(plato.nombre).texto,
        ...(i.campo(plato.descripcion).texto && { description: i.campo(plato.descripcion).texto }),
        offers: {
          '@type': 'Offer',
          ...(plato.formato && { name: i.campo(plato.formato).texto }),
          price: plato.precio.toFixed(2),
          priceCurrency: carta.moneda,
        },
      })),
    })),
  });

export const soloVisibles = (datos) => ({
  ...datos,
  categorias: datos.categorias
    .map((c) => ({ ...c, platos: c.platos.filter((p) => p.disponible !== false) }))
    .filter((c) => c.platos.length > 0),
});

// Recibe los datos de la carta y la página actual, con saltos de línea \n; devuelve la página actualizada, sin escribirla.
export function generarCarta(datos, original, i = CASTELLANO) {
  const carta = soloVisibles(datos);
  let html = reemplazar(original, 'menu-jsonld', jsonldMenu(carta, i), 'carta.html');
  html = reemplazar(html, 'indice', htmlIndice(carta.categorias, i), 'carta.html');
  const categorias = carta.categorias.map((c, n) =>
    htmlCategoria(c, carta.categorias.slice(0, n).filter((x) => x.imagen && !esApaisada(x.imagen)).length, i));
  return reemplazar(html, 'carta', categorias.join('\n\n'), 'carta.html');
}

if (esPrograma(import.meta.url)) import('./generar-sitio.mjs').then(({ ejecutar }) => ejecutar());
