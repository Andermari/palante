// Genera la carta en HTML a partir de los datos.
//
//   node tools/generar-carta.mjs      (desde la raíz del repo)
//
// Lee web/data/carta.json y reescribe en web/carta.html solo lo que hay entre estas marcas:
//   <!-- indice:inicio -->      ... <!-- indice:fin -->       barra de pestañas de las categorías
//   <!-- carta:inicio -->       ... <!-- carta:fin -->        categorías y platos
//   <!-- menu-jsonld:inicio --> ... <!-- menu-jsonld:fin -->  datos estructurados para buscadores
// El resto de la página se edita a mano. Ejecutarlo dos veces seguidas da el mismo resultado.
// Los platos con "disponible": false no se publican.
// El servidor local usa la misma función (generarHtml) al pulsar "Publicar" en el panel.

import { existsSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nombresAlergenos } from './lib/carta.mjs';

const DOMINIO = 'https://www.elpalante.example';
const IDIOMA = 'es';
const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');
const RUTA_JSON = join(WEB, 'data', 'carta.json');
const RUTA_HTML = join(WEB, 'carta.html');

const escapar = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const traducir = (campo) => campo?.[IDIOMA] ?? '';

// Ancho y alto reales de un JPEG, leídos de su cabecera (bloque SOF).
function medidasJpeg(rutaRelativa) {
  const ruta = join(WEB, rutaRelativa);
  if (!existsSync(ruta)) throw new Error(`No existe la foto ${rutaRelativa} (se busca dentro de web/)`);
  const b = readFileSync(ruta);
  if (b.readUInt16BE(0) !== 0xffd8) throw new Error(`${rutaRelativa} no es un JPEG`);
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) break;
    const marca = b[i + 1];
    if (marca === 0xff) { i += 1; continue; }
    const esSof = marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca);
    if (esSof) return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error(`No se pueden leer las medidas de ${rutaRelativa}`);
}

function precioVisible(plato) {
  const precio = `${plato.precio.toFixed(2).replace('.', ',')}\u00a0€`;
  return plato.formato ? `${precio} / ${traducir(plato.formato)}` : precio;
}

function htmlPlato(plato) {
  const descripcion = traducir(plato.descripcion);
  const alergenos = nombresAlergenos(plato.alergenos);
  return [
    '          <li class="plato">',
    '            <div>',
    `              <h3>${escapar(traducir(plato.nombre))}</h3>`,
    ...(descripcion ? [`              <p>${escapar(descripcion)}</p>`] : []),
    ...(alergenos.length ? [`              <p>Alérgenos: ${escapar(alergenos.join(', '))}</p>`] : []),
    '            </div>',
    `            <span class="precio">${escapar(precioVisible(plato))}</span>`,
    '          </li>',
  ].join('\n');
}

function htmlCategoria(categoria, posicion) {
  const id = escapar(categoria.id);
  // Las fotos alternan de lado en escritorio según la posición de la categoría.
  const clase = !categoria.imagen ? 'sin-foto' : posicion % 2 === 0 ? 'foto-izquierda' : 'foto-derecha';
  const lineas = [`      <section class="categoria ${clase}" id="${id}" aria-labelledby="titulo-${id}">`];
  if (categoria.imagen) {
    const { ancho, alto } = medidasJpeg(categoria.imagen);
    lineas.push(
      `        <img class="foto" src="${escapar(categoria.imagen)}" alt="${escapar(categoria.imagen_alt ?? '')}" width="${ancho}" height="${alto}" loading="lazy" decoding="async">`,
    );
  }
  lineas.push(
    '        <div>',
    `        <h2 id="titulo-${id}">${escapar(traducir(categoria.nombre))}</h2>`,
    '        <ul class="platos" role="list">',
    ...categoria.platos.map(htmlPlato),
    '        </ul>',
    '        </div>',
    '      </section>',
  );
  return lineas.join('\n');
}

// Son enlaces normales: sin JavaScript también llevan a su categoría. La pestaña activa la marca js/carta.js.
const htmlIndice = (categorias) =>
  [
    '    <nav class="pestanas" aria-label="Categorías de la carta">',
    '      <div class="pestanas-lista contenedor">',
    ...categorias.map((c) => `        <a href="#${escapar(c.id)}">${escapar(traducir(c.nombre))}</a>`),
    '      </div>',
    '    </nav>',
  ].join('\n');

function jsonldMenu(carta) {
  const menu = {
    '@context': 'https://schema.org',
    '@type': 'Menu',
    '@id': `${DOMINIO}/carta.html#menu`,
    name: `Carta de ${carta.bar}`,
    url: `${DOMINIO}/carta.html`,
    inLanguage: IDIOMA,
    hasMenuSection: carta.categorias.map((categoria) => ({
      '@type': 'MenuSection',
      name: traducir(categoria.nombre),
      url: `${DOMINIO}/carta.html#${categoria.id}`,
      ...(categoria.imagen && { image: `${DOMINIO}/${categoria.imagen}` }),
      hasMenuItem: categoria.platos.map((plato) => ({
        '@type': 'MenuItem',
        name: traducir(plato.nombre),
        ...(traducir(plato.descripcion) && { description: traducir(plato.descripcion) }),
        offers: {
          '@type': 'Offer',
          ...(plato.formato && { name: traducir(plato.formato) }),
          price: plato.precio.toFixed(2),
          priceCurrency: carta.moneda,
        },
      })),
    })),
  };
  // "<" se escribe como \u003c para que ningún dato pueda cerrar la etiqueta script.
  const json = JSON.stringify(menu, null, 2).replace(/</g, '\\u003c');
  return `<script type="application/ld+json">\n${json}\n</script>`;
}

function reemplazar(html, nombre, contenido) {
  const inicio = `<!-- ${nombre}:inicio -->`;
  const fin = `<!-- ${nombre}:fin -->`;
  const a = html.indexOf(inicio);
  const b = html.indexOf(fin);
  if (a === -1 || b < a) throw new Error(`Faltan las marcas ${inicio} y ${fin} en web/carta.html`);
  const sangria = html.slice(html.lastIndexOf('\n', b) + 1, b);
  return `${html.slice(0, a + inicio.length)}\n${contenido}\n${/^\s*$/.test(sangria) ? sangria : ''}${html.slice(b)}`;
}

const soloVisibles = (datos) => ({
  ...datos,
  categorias: datos.categorias
    .map((c) => ({ ...c, platos: c.platos.filter((p) => p.disponible !== false) }))
    .filter((c) => c.platos.length > 0),
});

// Recibe los datos de la carta y la página actual; devuelve la página actualizada, sin escribirla.
export function generarHtml(datos, original) {
  const carta = soloVisibles(datos);
  const finDeLinea = original.includes('\r\n') ? '\r\n' : '\n';
  let html = original.replaceAll('\r\n', '\n');
  html = reemplazar(html, 'menu-jsonld', jsonldMenu(carta));
  html = reemplazar(html, 'indice', htmlIndice(carta.categorias));
  html = reemplazar(html, 'carta', carta.categorias.map(htmlCategoria).join('\n\n'));
  return html.replaceAll('\n', finDeLinea);
}

function ejecutar() {
  const datos = JSON.parse(readFileSync(RUTA_JSON, 'utf8').replace(/^\uFEFF/, ''));
  const original = readFileSync(RUTA_HTML, 'utf8');
  const html = generarHtml(datos, original);
  const { categorias } = soloVisibles(datos);
  const total = categorias.reduce((suma, c) => suma + c.platos.length, 0);
  if (html === original) {
    console.log(`Sin cambios: ${total} platos en ${categorias.length} categorías.`);
  } else {
    writeFileSync(RUTA_HTML, html);
    console.log(`web/carta.html actualizado: ${total} platos en ${categorias.length} categorías.`);
  }
}

// Solo se ejecuta si se llama por línea de comandos, no cuando lo importa el servidor.
// En Windows la letra de la unidad puede venir en mayúscula o minúscula.
const mismaRuta = (a, b) => realpathSync(a).toLowerCase() === realpathSync(b).toLowerCase();
if (process.argv[1] && existsSync(process.argv[1]) && mismaRuta(process.argv[1], fileURLToPath(import.meta.url))) ejecutar();
