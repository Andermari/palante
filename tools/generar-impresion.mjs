// Escribe la carta para imprimir o guardar como PDF: web/imprimir/. Lo usa tools/generar-sitio.mjs.
//
//   imprimir/carta.html           carta completa, estilo clásico a dos columnas
//   imprimir/<categoria>.html     una sección, estilo editorial con foto
//
// Estas páginas se generan enteras: no tienen marcas ni partes que se editen a mano.
// En todas ellas el nombre del bar va en mayúsculas, también al copiar el texto.

import { esApaisada, medidasFoto, precioVisible, soloVisibles, traducir } from './generar-carta.mjs';
import { nombresAlergenos } from './lib/carta.mjs';
import { lineas, repartirEnHojas, trocear } from './lib/hojas.mjs';
import { DOMINIO, escapar } from './lib/html.mjs';

const enMayusculas = (nombre) => nombre.toLocaleUpperCase('es');
const dosCifras = (n) => String(n).padStart(2, '0');

const paginaDe = (id) => `imprimir/${id}.html`;
const COMPLETA = paginaDe('carta');
export const paginasImpresion = (carta) => [COMPLETA, ...carta.categorias.map((c) => paginaDe(c.id))];

// ---------- Piezas comunes ----------
// Texto de cada plato, ya preparado: lo usan tanto las cuentas de altura como el HTML.
const prepararPlato = (plato) => {
  const alergenos = nombresAlergenos(plato.alergenos);
  return {
    nombre: traducir(plato.nombre),
    precio: precioVisible(plato),
    detalles: [traducir(plato.descripcion), alergenos.length ? `Alérgenos: ${alergenos.join(', ')}` : ''].filter(Boolean),
  };
};

const htmlDetalles = ({ detalles }) => detalles.map((d) => `<p>${escapar(d)}</p>`).join('');

const htmlLogo = '<img src="../img/logo.png" alt="" width="336" height="214">';

const htmlPie = ({ contacto, bar }, numeracion) => [
  '      <footer class="hoja-pie">',
  `        <span>${escapar(bar.calle)} · ${escapar(bar.localidad)} · ${escapar(contacto.telefono)}</span>`,
  '        <span>Consulta los alérgenos con el personal.</span>',
  `        <span class="numeracion">${numeracion}</span>`,
  '      </footer>',
].join('\n');

const htmlHoja = (clase, contenido) => `    <article class="hoja ${clase}">\n${contenido}\n    </article>`;

function htmlPagina({ titulo, pagina, categorias, nombre, hojas }) {
  const enlace = (destino, rotulo) =>
    `        <a href="${destino.replace('imprimir/', '')}"${destino === pagina ? ' aria-current="page"' : ''}>${escapar(rotulo)}</a>`;
  return `<!doctype html>
<!-- Página generada por tools/generar-sitio.mjs: no la cambies a mano. -->
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapar(titulo)}</title>
  <meta name="robots" content="noindex, follow">
  <link rel="canonical" href="${DOMINIO}/carta.html">
  <meta name="theme-color" content="#ffffff">
  <meta name="color-scheme" content="light only">
  <link rel="icon" href="../icons/favicon.ico">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&amp;display=swap">
  <link rel="stylesheet" href="../css/styles.css">
  <link rel="stylesheet" href="../css/imprimir.css">
  <script src="../js/imprimir.js" defer></script>
</head>
<body class="para-imprimir">
  <header class="barra">
    <div class="barra-principal">
      <span class="barra-nombre">${escapar(nombre)}</span>
      <a class="enlace" href="../carta.html">Volver a la carta</a>
      <button class="boton boton-principal" type="button" id="imprimir">Imprimir o guardar como PDF</button>
    </div>
    <nav class="barra-secciones" aria-label="Cartas para imprimir">
      <div>
${[enlace(COMPLETA, 'Carta completa'), ...categorias.map((c) => enlace(paginaDe(c.id), traducir(c.nombre)))].join('\n')}
      </div>
    </nav>
  </header>
  <main>
${hojas.join('\n')}
  </main>
</body>
</html>
`;
}

// ---------- Carta completa: clásica, a dos columnas ----------
// Medidas de css/imprimir.css: columna de 301 px; 15 px el nombre y 12,5 px los detalles.
function altoClasico({ nombre, precio, detalles }) {
  const paraNombre = 301 - 26 - precio.length * 9.3;
  return 9 + lineas(nombre, 15, paraNombre) * 19.5 + detalles.reduce((suma, d) => suma + 1 + lineas(d, 12.5, 301) * 17, 0);
}
const TITULO_CLASICO = 68; // Título de sección con su línea y la separación con la anterior.

const htmlClasico = (plato) =>
  `            <li><div><h3>${escapar(plato.nombre)}</h3><span class="puntos" aria-hidden="true"></span><span class="importe">${escapar(plato.precio)}</span></div>${htmlDetalles(plato)}</li>`;

const htmlSeccion = ({ nombre, platos, continua }) => [
  '          <section>',
  `            <h2>${escapar(nombre)}${continua ? ' (continuación)' : ''}</h2>`,
  '            <ul role="list">',
  ...platos.map(htmlClasico),
  '            </ul>',
  '          </section>',
].join('\n');

const htmlCabeceraClasica = (nombre, primera) => (primera
  ? `      <header class="portadilla">${htmlLogo}<h1>${escapar(nombre)}</h1><p class="rotulo">Carta</p></header>`
  : `      <header class="cabecera-hoja"><span class="nombre-bar">${escapar(nombre)}</span><span class="rotulo">Carta</span></header>`);

function hojasClasicas(ajustes, categorias) {
  const nombre = enMayusculas(ajustes.bar.nombre);
  const capacidadDe = (hoja) => (hoja === 0 ? 790 - (lineas(nombre, 38, 650) - 1) * 40 : 880);
  const trozos = categorias.flatMap((c) =>
    trocear(c.platos.map(prepararPlato), altoClasico, capacidadDe(0) - TITULO_CLASICO).map((platos, i) => ({
      nombre: traducir(c.nombre),
      platos,
      continua: i > 0,
      alto: TITULO_CLASICO + platos.reduce((suma, p) => suma + altoClasico(p), 0),
    })));
  const hojas = repartirEnHojas(trozos, capacidadDe);
  return hojas.map((columnas, i) => htmlHoja('clasica', [
    htmlCabeceraClasica(nombre, i === 0),
    '      <div class="columnas">',
    ...columnas.map((c) => ['        <div>', ...c.map(htmlSeccion), '        </div>'].join('\n')),
    '      </div>',
    htmlPie(ajustes, `${i + 1} / ${hojas.length}`),
  ].join('\n')));
}

// ---------- Una sección: editorial, con foto ----------
// Lista de 392 px junto a la foto; sin ella, de 650 px o en dos columnas de 301 px. 17 px el nombre y 13 px los detalles.
const altoEditorial = (ancho) => ({ nombre, precio, detalles }) =>
  23 + lineas(nombre, 17, ancho - 20 - precio.length * 10) * 21.5 + detalles.reduce((suma, d) => suma + 2 + lineas(d, 13, ancho - 20 - precio.length * 10) * 18.5, 0);

const htmlEditorial = (plato) =>
  `          <li><div><h2>${escapar(plato.nombre)}</h2>${htmlDetalles(plato)}</div><span class="importe">${escapar(plato.precio)}</span></li>`;

// Qué listas lleva cada hoja: [[lista], [lista], ...], o [[lista, lista], ...] si va a dos columnas.
// "alLado": la foto y el título van en una columna a la izquierda. Si no, el título va encima y la lista ocupa todo
// el ancho; si así no cabe en una hoja, se pone a dos columnas. "altoFoto" es lo que ocupa la foto bajo el título.
function listasPorHoja(platos, alLado, altoFoto) {
  if (alLado) return trocear(platos, altoEditorial(392), 850).map((lista) => [lista]);
  const aLoAncho = trocear(platos, altoEditorial(650), 716 - altoFoto);
  if (aLoAncho.length <= 1) return [aLoAncho];
  const columnas = trocear(platos, altoEditorial(301), 716 - altoFoto);
  return columnas.flatMap((c, i) => (i % 2 ? [] : [columnas.slice(i, i + 2)]));
}

function hojasEditoriales(ajustes, categoria, numero, total) {
  const { imagen, imagen_alt: alt } = categoria;
  const nombre = escapar(traducir(categoria.nombre));
  // Sin foto, o con una muy alargada, el título va encima de los platos.
  const alLado = Boolean(imagen) && !esApaisada(imagen);
  const medidas = imagen && medidasFoto(imagen);
  const altoFoto = imagen && !alLado ? 28 + (301 * medidas.alto) / medidas.ancho : 0;
  const hojas = listasPorHoja(categoria.platos.map(prepararPlato), alLado, altoFoto);
  // Una palabra larga ("Hamburguesas") no cabe entera junto a la foto con la letra grande.
  const larga = alLado && traducir(categoria.nombre).split(' ').some((palabra) => palabra.length > 10);
  const clase = `editorial${alLado ? '' : ' titulo-encima'}${larga ? ' titulo-largo' : ''}`;
  return (hojas.length ? hojas : [[]]).map((listas, i) => htmlHoja(`${clase}${listas.length > 1 ? ' dos-listas' : ''}`, [
    `      <header class="cabecera-hoja"><span class="nombre-bar">${htmlLogo}${escapar(enMayusculas(ajustes.bar.nombre))}</span><span class="rotulo">Carta</span></header>`,
    '      <div class="cuerpo">',
    '        <div class="lado">',
    `          <p class="numero">${dosCifras(numero)}${i > 0 ? ' · Continuación' : ''}</p>`,
    i === 0 ? `          <h1>${nombre}</h1>` : `          <p class="titulo">${nombre}</p>`,
    '          <span class="rayita"></span>',
    ...(imagen && i === 0 ? [`          <img class="foto" src="../${escapar(imagen)}" alt="${escapar(alt ?? '')}" width="${medidas.ancho}" height="${medidas.alto}">`] : []),
    '        </div>',
    ...(listas.length
      ? listas.flatMap((lista) => ['        <ul role="list">', ...lista.map(htmlEditorial), '        </ul>'])
      : ['        <p>Ahora mismo no hay platos en esta sección.</p>']),
    '      </div>',
    htmlPie(ajustes, `${numero} / ${total}`),
  ].join('\n')));
}

// ---------- Páginas ----------
// Recibe la carta completa y los ajustes ya validados; devuelve { 'imprimir/carta.html': texto, ... } sin escribir nada.
export function generarImpresion(carta, ajustes) {
  const nombre = enMayusculas(ajustes.bar.nombre);
  const { categorias } = soloVisibles(carta);
  const pagina = (ruta, titulo, hojas) => [ruta, htmlPagina({ titulo, pagina: ruta, categorias, nombre, hojas })];
  return Object.fromEntries([
    pagina(COMPLETA, `Carta de ${nombre}`, hojasClasicas(ajustes, categorias)),
    // Una sección con todo agotado conserva su página y su número, por si alguien guardó el enlace.
    ...carta.categorias.map((c, i) => {
      const visible = categorias.find((v) => v.id === c.id) ?? { ...c, platos: [] };
      return pagina(paginaDe(c.id), `${traducir(c.nombre)} | Carta de ${nombre}`, hojasEditoriales(ajustes, visible, i + 1, carta.categorias.length));
    }),
  ]);
}
