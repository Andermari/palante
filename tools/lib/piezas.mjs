// Trozos de página que comparten generar-sitio.mjs y generar-paginas.mjs. Solo reciben datos y devuelven texto.
// En todos, "i" es el idioma de la página (idiomas.mjs).
import { agruparHorario, direccionCompleta, direccionCorta, faltaEnLegal } from './ajustes.mjs';
import { DOMINIO, escapar } from './html.mjs';
import { porAncho } from './idiomas.mjs';
import { BASE, carpetaDe, IDIOMAS } from './idiomas/lista.mjs';

export const enlaceTelefono = (telefono) => `tel:${telefono.replace(/ /g, '')}`;
export const htmlTelefono = (telefono) => `<a href="${enlaceTelefono(telefono)}">${escapar(telefono)}</a>`;

// ---------- Metadatos: título, descripción y tarjeta para redes sociales ----------
export const fotoBarra = (i) => ({ ruta: 'img/galeria/11.jpg', ancho: 1600, alto: 1204, alt: i.t('portada.foto_barra') });

// Con la web en más de un idioma, cada página dice cuáles son sus gemelas. Quien no tenga ninguno de ellos, a la castellana.
export const alternativas = (ruta, encendidos) =>
  [...encendidos.map((codigo) => [codigo, codigo]), ['x-default', BASE]].map(([para, codigo]) => [para, `${DOMINIO}/${carpetaDe(codigo)}${ruta}`]);
export const htmlAlternativas = (i, ruta) => (i.encendidos.length > 1
  ? alternativas(ruta, i.encendidos).map(([idioma, url]) => `  <link rel="alternate" hreflang="${idioma}" href="${url}">`) : []);

export function htmlMetadatos({ bar }, { ruta, titulo, descripcion, foto }, i) {
  const meta = (atributo, nombre, valor) => `  <meta ${atributo}="${nombre}" content="${escapar(valor)}">`;
  const url = i.url(ruta);
  const imagen = `${DOMINIO}/${foto.ruta}`;
  return [
    `  <title>${escapar(titulo)}</title>`,
    meta('name', 'description', descripcion),
    `  <link rel="canonical" href="${url}">`,
    ...htmlAlternativas(i, ruta),
    '',
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', bar.nombre),
    meta('property', 'og:locale', IDIOMAS[i.codigo].locale),
    ...i.encendidos.filter((codigo) => codigo !== i.codigo).map((codigo) => meta('property', 'og:locale:alternate', IDIOMAS[codigo].locale)),
    meta('property', 'og:url', url),
    meta('property', 'og:title', titulo),
    meta('property', 'og:description', descripcion),
    meta('property', 'og:image', imagen),
    meta('property', 'og:image:width', foto.ancho),
    meta('property', 'og:image:height', foto.alto),
    ...(foto.alt ? [meta('property', 'og:image:alt', foto.alt)] : []),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:title', titulo),
    meta('name', 'twitter:description', descripcion),
    meta('name', 'twitter:image', imagen),
    ...(foto.alt ? [meta('name', 'twitter:image:alt', foto.alt)] : []),
  ].join('\n');
}

// La dirección, para los datos estructurados.
export const direccionPostal = (bar) => ({
  '@type': 'PostalAddress',
  streetAddress: bar.calle,
  postalCode: bar.codigo_postal,
  addressLocality: bar.localidad,
  addressRegion: bar.provincia,
  addressCountry: 'ES',
});

// ---------- Tipografía ----------
// Por adelantado, solo el fichero que usa lo primero que se ve; css/styles.css dice cuándo hace falta el otro. "raiz" es el camino a web/.
export const htmlFuente = (raiz) => `  <link rel="preload" href="${raiz}fonts/montserrat-latin.woff2" as="font" type="font/woff2" crossorigin>`;

// ---------- Cabecera, pie y contacto ----------
// La página 404 se sirve desde cualquier dirección: sus rutas empiezan por "/".
export const htmlMarca = ({ bar }, i, raiz = '') =>
  `      <a class="marca" href="${raiz && raiz + i.carpeta}index.html"><img src="${raiz ? `${raiz}img/logo.png` : i.recurso('img/logo.png')}" alt="" width="336" height="214" decoding="async">${escapar(bar.nombre)}</a>`;

const htmlDireccion = ({ contacto, bar }) => [
  '      <address>',
  `        <div><strong>${escapar(bar.nombre)}</strong> · ${escapar(direccionCorta(bar))}</div>`,
  `        ${htmlTelefono(contacto.telefono)}`,
  `        <a href="mailto:${escapar(contacto.email)}">${escapar(contacto.email)}</a>`,
  '      </address>',
].join('\n');

export const icono = (trazos) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${trazos}</svg>`;
const ICONO_LUGAR = icono('<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>');
const ICONO_TELEFONO = icono('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>');
const ICONO_EMAIL = icono('<path d="M3 6h18v12H3zM3 7l9 6 9-6"/>');

// Desplegable con los idiomas encendidos: cada uno lleva a esta misma página en ese idioma. Es un <details>, así que funciona sin
// JavaScript; js/comun.js lo cierra con Escape o al salir, y añade a los enlaces lo que lleve la dirección detrás: el código de los
// emails, la mesa o la categoría de la carta. "pagina" es la ruta en castellano, "carta.html" o "imprimir/carta.html".
const ABAJO = icono('<path d="M6 9l6 6 6-6"/>');
export function htmlSelector(i, pagina) {
  if (i.encendidos.length < 2) return '';
  const raiz = '../'.repeat(`${i.carpeta}${pagina}`.split('/').length - 1);
  const uno = (codigo) => {
    const actual = codigo === i.codigo;
    return `          <li><a href="${raiz}${carpetaDe(codigo)}${pagina}" lang="${codigo}" hreflang="${codigo}"${actual ? ' aria-current="true"' : ' rel="alternate"'}>${IDIOMAS[codigo].propio}</a></li>`;
  };
  return [
    '      <details class="idiomas">',
    `        <summary><span class="oculto">${i.html('comun.idioma')}, ${IDIOMAS[i.codigo].propio}</span><span aria-hidden="true">${i.codigo.toUpperCase()}</span>${ABAJO}</summary>`,
    '        <ul role="list">',
    ...i.encendidos.map(uno),
    '        </ul>',
    '      </details>',
  ].join('\n');
}

// ---------- Cabecera y pie ----------
// Los mismos en todas las páginas menos la 404 y las de imprimir. "conMarcas" pone alrededor de la marca y de la dirección los
// comentarios que llevan desde siempre las páginas que salen de tools/plantillas/. Los enlaces a Grupos, Agenda y Bonos los
// añade después conEnlaces (generar-paginas.mjs).
const entreMarcas = (conMarcas, nombre, html) => (conMarcas ? `      <!-- ${nombre}:inicio -->\n${html}\n      <!-- ${nombre}:fin -->` : html);
const MENU = [
  ['index.html', 'comun.portada', ' class="solo-movil"'], ['carta.html', 'comun.carta', ''], ['galeria.html', 'comun.galeria', ''],
  ['sobre-nosotros.html', 'comun.nosotros', ''], ['contacto.html', 'comun.contacto', ' class="solo-movil"'],
];
// Las que solo van al pie. La del aviso legal no existe mientras falten los datos del titular.
export const hayAvisoLegal = ({ legal }) => !faltaEnLegal(legal).length;
const legales = (ajustes) => [...(hayAvisoLegal(ajustes) ? [['aviso-legal.html', 'aviso_legal.titulo']] : []), ['cookies.html', 'cookies.titulo']];

export function htmlCabecera(ajustes, pagina, i, { conMarcas = false } = {}) {
  const aqui = (fichero) => (fichero === pagina ? ' aria-current="page"' : '');
  const reservar = porAncho(i.html('comun.menu_reservar'), { escritorio: 'completa' });
  return [
    '  <header class="cabecera">',
    '    <div class="contenedor">',
    entreMarcas(conMarcas, 'marca', htmlMarca(ajustes, i)),
    `      <button class="menu-boton" type="button" aria-label="${i.html('comun.abrir_menu')}" aria-expanded="false" aria-controls="navegacion">`,
    `        ${icono('<path d="M4 7h16M4 12h16M4 17h16"/>').replace('<svg', '<svg class="abrir"')}`,
    `        ${icono('<path d="M6 6l12 12M18 6L6 18"/>').replace('<svg', '<svg class="cerrar"')}`,
    '      </button>',
    `      <nav class="navegacion" id="navegacion" aria-label="${i.html('comun.menu')}">`,
    '        <ul role="list">',
    ...MENU.map(([fichero, clave, clase]) => `          <li${clase}><a href="${fichero}"${aqui(fichero)}><span>${i.html(clave)}</span></a></li>`),
    `          <li><a class="reservar" href="reservar.html"${aqui('reservar.html')}>${reservar}</a></li>`,
    '        </ul>',
    '      </nav>',
    ...[htmlSelector(i, pagina)].filter(Boolean),
    '    </div>',
    '  </header>',
  ].join('\n');
}

export const htmlPie = (ajustes, i, { conMarcas = false } = {}) => [
  '  <footer class="pie">',
  '    <div class="contenedor">',
  entreMarcas(conMarcas, 'pie', htmlDireccion(ajustes)),
  `      <nav class="pie-enlaces" aria-label="${i.html('comun.pie')}">`,
  ...[...MENU, ['reservar.html', 'comun.reservar']].map(([fichero, clave]) => `        <a href="${fichero}">${i.html(clave)}</a>`),
  `        <span class="pie-legal">${legales(ajustes).map(([fichero, clave]) => `<a href="${fichero}">${i.html(clave)}</a>`).join(' ')}</span>`,
  '      </nav>',
  '    </div>',
  '  </footer>',
].join('\n');

// js/comun.js va en todas las páginas y trae los textos en castellano; en los demás idiomas se cargan antes los suyos (eu/js/textos.js, en/js/textos.js...).
export const htmlGuionComun = (i) =>
  `${i.codigo === BASE ? '' : '  <script src="js/textos.js" defer></script>\n'}  <script src="${i.recurso('js/comun.js')}" defer></script>`;

function htmlHorario(horario, i) {
  if (!horario) return [];
  const horas = (tramos) => {
    const [uno, otro] = tramos.map(({ abre, cierra }) => `${abre}-${cierra}`);
    return otro ? i.html('comun.uno_y_otro', { uno, otro }) : uno ?? i.html('comun.cerrado');
  };
  return [
    '        <div class="horario">',
    `          <h3>${i.html('comun.horario')}</h3>`,
    '          <ul role="list">',
    ...agruparHorario(horario, i).map(({ dias, tramos }) => `            <li>${dias}: ${horas(tramos)}</li>`),
    '          </ul>',
    '        </div>',
  ];
}

export function htmlDonde({ contacto, bar, horario }, i) {
  const direccion = direccionCompleta(bar);
  return [
    '        <address class="contacto">',
    `          <span>${ICONO_LUGAR}${escapar(direccion)}</span>`,
    `          <a href="${enlaceTelefono(contacto.telefono)}">${ICONO_TELEFONO}${escapar(contacto.telefono)}</a>`,
    `          <a href="mailto:${escapar(contacto.email)}">${ICONO_EMAIL}${escapar(contacto.email)}</a>`,
    '        </address>',
    ...htmlHorario(horario, i),
    `        <p><a class="enlace" href="https://www.google.com/maps/dir/?api=1&amp;destination=${escapar(encodeURIComponent(direccion))}" rel="noopener">${i.html('comun.como_llegar')}</a></p>`,
  ].join('\n');
}

export const FLECHA = icono('<path d="M5 12h14M13 6l6 6-6 6"/>');

export const htmlFranja = ({ contacto, bar }) => [
  '      <address class="franja">',
  `        <span>${ICONO_LUGAR}${escapar(bar.calle)} · ${escapar(bar.localidad)}</span>`,
  `        <a href="${enlaceTelefono(contacto.telefono)}">${ICONO_TELEFONO}${escapar(contacto.telefono)}</a>`,
  `        <a class="solo-escritorio" href="mailto:${escapar(contacto.email)}">${ICONO_EMAIL}${escapar(contacto.email)}</a>`,
  '      </address>',
].join('\n');

export const htmlLlamar = ({ contacto }, i) =>
  `          <a class="enlace" href="${enlaceTelefono(contacto.telefono)}">${i.html('comun.o_llama', { telefono: escapar(contacto.telefono) })}</a>`;

// ---------- Barra fija del móvil ----------
// "Llamar" va primero: si js/barra.js quita "Reservar", se ensancha sin moverse de sitio.
export const htmlBarra = ({ contacto }, i) => [
  `  <nav class="barra-movil" aria-label="${i.html('comun.barra')}">`,
  `    <a class="boton" href="${enlaceTelefono(contacto.telefono)}">${i.html('comun.llamar')}</a>`,
  `    <a class="boton boton-principal" href="reservar.html">${i.html('comun.reservar')}</a>`,
  '  </nav>',
].join('\n');

// ---------- Formularios ----------
// "clave" es la del texto: reservar una mesa o pedir presupuesto.
export const htmlSinJavaScript = ({ contacto }, clave, i) =>
  `        <noscript><p class="aviso">${i.html(clave, { telefono: htmlTelefono(contacto.telefono) })}</p></noscript>`;
export const htmlConsentimiento = ({ bar }, i) =>
  `            <label class="consentimiento"><input type="checkbox" id="consentimiento" name="consentimiento" required aria-describedby="error-consentimiento"><span>${i.html('reservar.consentimiento', { bar: escapar(bar.nombre) })}</span></label>`;

// Un campo que nadie ve ni alcanza con el teclado, para los robots: tools/lib/trampas.mjs. No se llama como nada que el navegador
// sepa rellenar solo.
export const htmlTrampa = (i) =>
  `          <div class="trampa" aria-hidden="true"><label for="web">${i.html('comun.trampa')}</label><input type="text" id="web" name="web" tabindex="-1" autocomplete="off"></div>`;
