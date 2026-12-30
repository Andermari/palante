// Genera las páginas de la web a partir de la carta, los ajustes, los textos y la galería publicados.
//
//   node tools/generar-sitio.mjs      (desde la raíz del repo)
//
// Lee carta.json, ajustes.json, textos.json y galeria.json de web/data/ y reescribe en las páginas de web/ solo lo que
// hay entre marcas <!-- nombre:inicio --> y <!-- nombre:fin -->. El resto se edita a mano.
// Las de web/imprimir/ (carta para imprimir) las escribe enteras tools/generar-impresion.mjs.
// Ejecutarlo dos veces seguidas da el mismo resultado.
// El servidor local usa la misma función (generarPaginas) al pulsar "Publicar" en el panel.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { enEuros, generarCarta, medidasFoto, soloVisibles, traducir } from './generar-carta.mjs';
import { generarImpresion, paginasImpresion } from './generar-impresion.mjs';
import { agruparHorario, direccionCompleta, direccionCorta, validarPublicos } from './lib/ajustes.mjs';
import { esPrograma } from './lib/cli.mjs';
import { DOMINIO, escapar, jsonld, reemplazar } from './lib/html.mjs';
import { validarGaleria } from './lib/galeria.mjs';
import { validarTextos } from './lib/textos.mjs';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');

// Las coordenadas solo valen para esta dirección: si cambia, dejan de publicarse.
const COORDENADAS = { direccion: 'Pje. Aitzbitarte, 4, 20100 Errenteria', latitude: 43.3101, longitude: -1.8935 };

const enlaceTelefono = (telefono) => `tel:${telefono.replace(/ /g, '')}`;
const htmlTelefono = (telefono) => `<a href="${enlaceTelefono(telefono)}">${escapar(telefono)}</a>`;

// ---------- Metadatos: título, descripción y tarjeta para redes sociales ----------
const FOTO_BARRA = { ruta: 'img/galeria/11.jpg', ancho: 1600, alto: 1204, alt: 'Barra con fuentes de pintxos y botellas de vino' };

const METADATOS = {
  'index.html': ({ bar }) => ({
    ruta: '',
    titulo: `${bar.nombre} | Gastrobar en ${bar.localidad}: pintxos y raciones`,
    descripcion: `Gastrobar en ${bar.localidad}, ${bar.provincia}. Pintxos de barra, raciones y hamburguesas. Premio José Corcuera 2023 por nuestro bacalao. Mira la carta y reserva mesa en ${bar.nombre}.`,
    foto: FOTO_BARRA,
  }),
  'carta.html': ({ bar }, { categorias }) => ({
    ruta: 'carta.html',
    titulo: `Carta de ${bar.nombre} | Pintxos y raciones en ${bar.localidad}`,
    descripcion: `Carta con precios del gastrobar ${bar.nombre}, en ${bar.localidad}: ${categorias.map((c) => traducir(c.nombre).toLocaleLowerCase('es')).join(', ')}.`,
    foto: { ruta: 'img/carta/raciones.jpg', ancho: 2000, alto: 1500, alt: 'Cucurucho de rebozados fritos con un cuenco de salsa blanca' },
  }),
  'galeria.html': ({ bar }) => ({
    ruta: 'galeria.html',
    titulo: `Galería de fotos | ${bar.nombre}, gastrobar en ${bar.localidad}`,
    descripcion: `Fotos de la cocina y la barra de ${bar.nombre}, gastrobar en ${bar.localidad}: pintxos, raciones, ensaladas, tablas de quesos, pescados, guisos, postres y bebidas.`,
    foto: { ruta: 'img/galeria/8.jpg', ancho: 2000, alto: 1500, alt: 'Plato de carne en salsa con patatas paja' },
  }),
  'sobre-nosotros.html': ({ bar }) => ({
    ruta: 'sobre-nosotros.html',
    titulo: `Sobre nosotros | ${bar.nombre}, gastrobar en ${bar.localidad}`,
    descripcion: `Quiénes somos en ${bar.nombre}, gastrobar en ${bar.localidad}: un equipo joven con experiencia en cocina, producto cuidado y trato cercano. Conócenos y reserva mesa.`,
    foto: FOTO_BARRA,
  }),
  'reservar.html': ({ bar, contacto }) => ({
    ruta: 'reservar.html',
    titulo: `Reservar mesa en ${bar.nombre} | Gastrobar en ${bar.localidad}`,
    descripcion: `Reserva mesa para comer o cenar en ${bar.nombre}, gastrobar en ${bar.localidad} (${bar.calle}). Consulta cómo funciona o llámanos al ${contacto.telefono}.`,
    foto: FOTO_BARRA,
  }),
};

function htmlMetadatos(ajustes, carta, pagina) {
  const { ruta, titulo, descripcion, foto } = METADATOS[pagina](ajustes, carta);
  const meta = (atributo, nombre, valor) => `  <meta ${atributo}="${nombre}" content="${escapar(valor)}">`;
  const url = `${DOMINIO}/${ruta}`;
  const imagen = `${DOMINIO}/${foto.ruta}`;
  return [
    `  <title>${escapar(titulo)}</title>`,
    meta('name', 'description', descripcion),
    `  <link rel="canonical" href="${url}">`,
    '',
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', ajustes.bar.nombre),
    meta('property', 'og:locale', 'es_ES'),
    meta('property', 'og:url', url),
    meta('property', 'og:title', titulo),
    meta('property', 'og:description', descripcion),
    meta('property', 'og:image', imagen),
    meta('property', 'og:image:width', foto.ancho),
    meta('property', 'og:image:height', foto.alto),
    meta('property', 'og:image:alt', foto.alt),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:title', titulo),
    meta('name', 'twitter:description', descripcion),
    meta('name', 'twitter:image', imagen),
    meta('name', 'twitter:image:alt', foto.alt),
  ].join('\n');
}

// ---------- Datos estructurados del restaurante ----------
function jsonldRestaurante({ contacto, bar, horario }) {
  const { direccion, ...geo } = COORDENADAS;
  const especificacion = agruparHorario(horario).flatMap(({ schema, tramos }) =>
    // Abrir y cerrar a las 00:00 es la forma de decir a Google que ese día está cerrado.
    (tramos.length ? tramos : [{ abre: '00:00', cierra: '00:00' }]).map(({ abre, cierra }) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: schema,
      opens: abre,
      closes: cierra,
    })));
  return jsonld({
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    '@id': `${DOMINIO}/#restaurante`,
    name: bar.nombre,
    description: `Gastrobar en ${bar.localidad} con pintxos, raciones, hamburguesas y vinos.`,
    url: `${DOMINIO}/`,
    image: ['11', '8', '15'].map((n) => `${DOMINIO}/img/galeria/${n}.jpg`),
    logo: `${DOMINIO}/img/logo.png`,
    telephone: contacto.telefono.replace(/ /g, ''),
    email: contacto.email,
    address: {
      '@type': 'PostalAddress',
      streetAddress: bar.calle,
      postalCode: bar.codigo_postal,
      addressLocality: bar.localidad,
      addressRegion: bar.provincia,
      addressCountry: 'ES',
    },
    ...(direccionCorta(bar) === direccion && { geo: { '@type': 'GeoCoordinates', ...geo } }),
    ...(especificacion.length && { openingHoursSpecification: especificacion }),
    servesCuisine: ['Pintxos', 'Raciones', 'Hamburguesas'],
    hasMenu: `${DOMINIO}/carta.html`,
    acceptsReservations: true,
    award: 'Premio José Corcuera 2023',
  });
}

// ---------- Trozos de página ----------
// La página 404 se sirve desde cualquier dirección: sus rutas empiezan por "/".
const htmlMarca = ({ bar }, raiz = '') =>
  `      <a class="marca" href="${raiz}index.html"><img src="${raiz}img/logo.png" alt="" width="336" height="214" decoding="async">${escapar(bar.nombre)}</a>`;

const htmlPie = ({ contacto, bar }) => [
  '      <address>',
  `        <div><strong>${escapar(bar.nombre)}</strong> · ${escapar(direccionCorta(bar))}</div>`,
  `        ${htmlTelefono(contacto.telefono)}`,
  `        <a href="mailto:${escapar(contacto.email)}">${escapar(contacto.email)}</a>`,
  '      </address>',
].join('\n');

const icono = (trazos) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${trazos}</svg>`;
const ICONO_LUGAR = icono('<path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>');
const ICONO_TELEFONO = icono('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>');
const ICONO_EMAIL = icono('<path d="M3 6h18v12H3zM3 7l9 6 9-6"/>');

function htmlHorario(horario) {
  if (!horario) return [];
  const horas = (tramos) => tramos.map(({ abre, cierra }) => `${abre}-${cierra}`).join(' y ') || 'cerrado';
  return [
    '        <div class="horario">',
    '          <h3>Horario</h3>',
    '          <ul role="list">',
    ...agruparHorario(horario).map(({ dias, tramos }) => `            <li>${dias}: ${horas(tramos)}</li>`),
    '          </ul>',
    '        </div>',
  ];
}

function htmlDonde({ contacto, bar, horario }) {
  const direccion = direccionCompleta(bar);
  return [
    '        <address class="contacto">',
    `          <span>${ICONO_LUGAR}${escapar(direccion)}</span>`,
    `          <a href="${enlaceTelefono(contacto.telefono)}">${ICONO_TELEFONO}${escapar(contacto.telefono)}</a>`,
    `          <a href="mailto:${escapar(contacto.email)}">${ICONO_EMAIL}${escapar(contacto.email)}</a>`,
    '        </address>',
    ...htmlHorario(horario),
    `        <p><a class="enlace" href="https://www.google.com/maps/dir/?api=1&amp;destination=${escapar(encodeURIComponent(direccion))}" rel="noopener">Cómo llegar</a></p>`,
  ].join('\n');
}

// ---------- Portada ----------
const htmlFranja = ({ contacto, bar }) => [
  '      <address class="franja">',
  `        <span>${ICONO_LUGAR}${escapar(bar.calle)} · ${escapar(bar.localidad)}</span>`,
  `        <a href="${enlaceTelefono(contacto.telefono)}">${ICONO_TELEFONO}${escapar(contacto.telefono)}</a>`,
  `        <a class="solo-escritorio" href="mailto:${escapar(contacto.email)}">${ICONO_EMAIL}${escapar(contacto.email)}</a>`,
  '      </address>',
].join('\n');

const UNIDADES = [
  'cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce',
  'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés',
  'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve',
];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];

// Con letra hasta 99, para abrir frase ("Cincuenta platos"); a partir de ahí, con cifras.
function numeroConLetra(n) {
  if (n > 99) return String(n);
  const unidades = n % 10;
  const texto = UNIDADES[n] ?? DECENAS[Math.floor(n / 10)] + (unidades ? ` y ${UNIDADES[unidades]}` : '');
  return texto[0].toUpperCase() + texto.slice(1);
}

// El recuento incluye los vinos, por eso la frase los nombra.
function htmlRecuento(ajustes, { categorias }) {
  const total = categorias.reduce((suma, { platos }) => suma + platos.length, 0);
  return `        <p class="parrafo">${numeroConLetra(total)} platos y vinos, entre pintxos de barra, raciones para compartir y cocina de siempre.</p>`;
}

const FLECHA = icono('<path d="M5 12h14M13 6l6 6-6 6"/>');
const htmlCategorias = (ajustes, { categorias }) => [
  '      <ul class="categorias" role="list">',
  ...categorias.map(({ id, nombre, platos }) => {
    const minimo = enEuros(Math.min(...platos.map((p) => p.precio)));
    return `        <li data-entrada><a href="carta.html#${escapar(id)}"><span class="nombre">${escapar(traducir(nombre))}</span> <span class="desde">desde ${minimo}${FLECHA}</span></a></li>`;
  }),
  '      </ul>',
].join('\n');

const htmlLlamar = ({ contacto }) =>
  `          <a class="enlace" href="${enlaceTelefono(contacto.telefono)}">o llama al ${escapar(contacto.telefono)}</a>`;

// ---------- Barra fija del móvil ----------
// "Llamar" va primero: si js/barra.js quita "Reservar", se ensancha sin moverse de sitio.
const htmlBarra = ({ contacto }) => [
  '  <nav class="barra-movil" aria-label="Llamar o reservar">',
  `    <a class="boton" href="${enlaceTelefono(contacto.telefono)}">Llamar</a>`,
  '    <a class="boton boton-principal" href="reservar.html">Reservar</a>',
  '  </nav>',
].join('\n');

// ---------- Sobre nosotros ----------
const htmlPresentacion = (ajustes, carta, { presentacion }) => `      <p>${escapar(presentacion)}</p>`;

// Solo la primera foto se carga de entrada. El lado de cada foto en escritorio lo decide el CSS.
function htmlHistoria({ imagen, imagen_alt: alt, antetitulo, titulo, texto }, posicion) {
  const { ancho, alto } = medidasFoto(imagen);
  const carga = posicion === 0 ? '' : ' loading="lazy"';
  return [
    '      <section class="historia">',
    `        <img class="foto" src="${escapar(imagen)}" alt="${escapar(alt)}" width="${ancho}" height="${alto}"${carga} decoding="async" data-entrada>`,
    '        <div data-entrada>',
    `          <p class="antetitulo">${escapar(antetitulo)}</p>`,
    `          <h2>${escapar(titulo)}</h2>`,
    `          <p class="parrafo">${escapar(texto)}</p>`,
    '        </div>',
    '      </section>',
  ].join('\n');
}

function htmlHistorias(ajustes, carta, { bloques }) {
  const visibles = bloques.filter((b) => b.visible);
  if (!visibles.length) return '';
  return ['    <div class="historias contenedor">', ...visibles.map(htmlHistoria), '    </div>'].join('\n');
}

// ---------- Galería ----------
// Qué fotos destacan, según su posición. Una de cada siete, empezando por la primera, ocupa dos columnas y dos filas (en el
// móvil, el ancho entero): en escritorio cae una vez a la izquierda y otra a la derecha, sin dejar huecos. Hacen falta cuatro
// detrás para rodearla. Las que quedarían sueltas al final se ensanchan para que la última fila acabe completa.
const CADA_CUANTAS = 7;
const COLUMNAS = 4;
export function formasGaleria(total) {
  const formas = Array.from({ length: total }, (_, i) => (i % CADA_CUANTAS === 0 && total - i > COLUMNAS ? 'grande' : ''));
  const sueltas = total % COLUMNAS; // Una grande ocupa cuatro celdas, tres de más: no basta con contar fotos.
  const grandes = formas.filter(Boolean).length;
  const finales = { 1: ['panoramica'], 2: ['doble', 'doble'], 3: ['', '', 'remate'] }[(sueltas + 3 * grandes) % COLUMNAS] ?? [];
  finales.forEach((forma, i) => { formas[total - finales.length + i] = forma; });
  return formas;
}

// Cada miniatura lleva a la foto grande. Las cinco primeras, que se ven al abrir la página, se cargan de entrada.
// Las que destacan llevan también la foto grande, porque la miniatura se vería borrosa a ese tamaño.
function htmlFotoGaleria({ imagen, ancho: anchoGrande, miniatura, miniatura_ancho: ancho, miniatura_alto: alto, descripcion }, posicion, forma) {
  const carga = posicion === 0 ? ' fetchpriority="high"' : posicion < 5 ? '' : ' loading="lazy"';
  const nombre = descripcion ? '' : ` aria-label="Ver la foto ${posicion + 1} en grande"`; // Un enlace no puede quedarse sin nombre.
  // En "sizes" va el ancho de la foto entera, antes de recortarla a su celda.
  const sizes = forma === 'panoramica' ? '(min-width: 1280px) 1120px, 92vw' : '(min-width: 1280px) 740px, (min-width: 700px) 60vw, 92vw';
  const tamanos = forma ? ` srcset="${escapar(miniatura)} ${ancho}w, ${escapar(imagen)} ${anchoGrande}w" sizes="${sizes}"` : '';
  const leyenda = descripcion ? `<span class="leyenda" aria-hidden="true">${escapar(descripcion)}</span>` : ''; // Lo mismo que el alt.
  return `      <li${forma && ` class="${forma}"`} data-entrada><a href="${escapar(imagen)}"${nombre}><img class="foto" src="${escapar(miniatura)}"${tamanos} alt="${escapar(descripcion)}" width="${ancho}" height="${alto}"${carga} decoding="async">${leyenda}</a></li>`;
}

function htmlGaleria(ajustes, carta, textos, { fotos }) {
  const formas = formasGaleria(fotos.length);
  return ['    <ul class="galeria contenedor" role="list">', ...fotos.map((foto, i) => htmlFotoGaleria(foto, i, formas[i])), '    </ul>'].join('\n');
}

// ---------- Reservar ----------
const htmlSinJavaScript = ({ contacto }) =>
  `        <noscript><p class="aviso">Para reservar, llámanos al ${htmlTelefono(contacto.telefono)}.</p></noscript>`;
const htmlCerradas = ({ contacto }) =>
  `        <p class="aviso" id="aviso-cerradas" role="status" tabindex="-1" hidden>Ahora mismo no admitimos reservas por la web. Llámanos al ${htmlTelefono(contacto.telefono)}.</p>`;
const htmlConsentimiento = ({ bar }) =>
  `            <label class="consentimiento"><input type="checkbox" id="consentimiento" name="consentimiento" required aria-describedby="error-consentimiento"><span>Acepto que ${escapar(bar.nombre)} guarde mi nombre, mi teléfono y mi email, si lo dejo, para gestionar esta reserva.</span></label>`;
const htmlAvisoCumple = ({ bar }) =>
  `              <label class="consentimiento"><input type="checkbox" id="cumple_aviso" name="cumple_aviso"><span>Quiero que ${escapar(bar.nombre)} me escriba por mi cumpleaños. Puedes darte de baja cuando quieras.</span></label>`;
const htmlSinServicio = ({ contacto }) =>
  `          <p class="aviso" id="aviso-reserva" role="status" tabindex="-1" hidden>Las reservas por la web estarán disponibles pronto. Mientras tanto, llámanos al ${htmlTelefono(contacto.telefono)}.</p>`;

// ---------- Enlaces de los emails y privacidad ----------
// Sin metadatos para buscadores ni redes: estas páginas llevan noindex y no se comparten.
const soloTitulo = (titulo) => ({ bar }) => `  <title>${titulo} | ${escapar(bar.nombre)}</title>`;
const htmlLlamanos = ({ contacto }) => `        <p id="llamar" hidden>Llámanos al ${htmlTelefono(contacto.telefono)}.</p>`;
const htmlSinJavaScriptEnlace = ({ contacto }) =>
  `        <noscript><p class="aviso">Esta página necesita JavaScript. Si no puedes activarlo, llámanos al ${htmlTelefono(contacto.telefono)}.</p></noscript>`;
const htmlBajaDe = ({ bar }) =>
  `        <p class="entradilla">Si te das de baja, ${escapar(bar.nombre)} dejará de escribirte por tu cumpleaños y borrará la fecha.</p>`;
const htmlResponsable = ({ bar }) => `        <p>Los datos los recoge ${escapar(bar.nombre)}, en ${escapar(direccionCompleta(bar))}.</p>`;
const htmlPedirBorrado = ({ contacto }) =>
  `        <p>Puedes pedir que te digamos qué datos tuyos tenemos, que los corrijamos o que los borremos. Llámanos al ${htmlTelefono(contacto.telefono)} o escríbenos a <a href="mailto:${escapar(contacto.email)}">${escapar(contacto.email)}</a>.</p>`;

// ---------- Páginas ----------
// Qué función escribe cada bloque marcado de cada página. Reciben los ajustes, la carta sin los platos ocultos, los textos y la galería.
const comunes = (pagina) => ({ metadatos: (a, carta) => htmlMetadatos(a, carta, pagina), marca: (a) => htmlMarca(a), pie: htmlPie });
const BLOQUES = {
  'index.html': {
    ...comunes('index.html'),
    'restaurante-jsonld': jsonldRestaurante,
    antetitulo: ({ bar }) => `        <p class="antetitulo">Gastrobar en ${escapar(bar.localidad)}</p>`,
    franja: htmlFranja,
    recuento: htmlRecuento,
    categorias: htmlCategorias,
    llamar: htmlLlamar,
    donde: htmlDonde,
    barra: htmlBarra,
  },
  'carta.html': {
    ...comunes('carta.html'),
    entradilla: ({ bar }) => `        <p class="entradilla">Pintxos de barra, raciones para compartir y platos de cocina, hechos al momento en nuestro gastrobar de ${escapar(bar.localidad)}.</p>`,
    barra: htmlBarra,
  },
  'galeria.html': {
    ...comunes('galeria.html'),
    entradilla: ({ bar }) => `      <p class="entradilla">Pintxos, raciones y platos de nuestro gastrobar de ${escapar(bar.localidad)}.</p>`,
    galeria: htmlGaleria,
    barra: htmlBarra,
  },
  'sobre-nosotros.html': {
    ...comunes('sobre-nosotros.html'),
    presentacion: htmlPresentacion,
    historias: htmlHistorias,
    llamar: htmlLlamar,
    barra: htmlBarra,
  },
  'reservar.html': {
    ...comunes('reservar.html'),
    'sin-javascript': htmlSinJavaScript,
    cerradas: htmlCerradas,
    'aviso-cumple': htmlAvisoCumple,
    consentimiento: htmlConsentimiento,
    'sin-servicio': htmlSinServicio,
    donde: htmlDonde,
  },
  'cancelar.html': {
    metadatos: soloTitulo('Cancelar la reserva'),
    marca: (a) => htmlMarca(a),
    'sin-javascript': htmlSinJavaScriptEnlace,
    llamanos: htmlLlamanos,
    pie: htmlPie,
  },
  'baja.html': {
    metadatos: soloTitulo('Darse de baja'),
    marca: (a) => htmlMarca(a),
    'baja-de': htmlBajaDe,
    'sin-javascript': htmlSinJavaScriptEnlace,
    llamanos: htmlLlamanos,
    pie: htmlPie,
  },
  'privacidad.html': {
    metadatos: soloTitulo('Política de privacidad'),
    marca: (a) => htmlMarca(a),
    responsable: htmlResponsable,
    'pedir-borrado': htmlPedirBorrado,
    pie: htmlPie,
  },
  '404.html': {
    metadatos: ({ bar }) => `  <title>Página no encontrada | ${escapar(bar.nombre)}</title>`,
    marca: (a) => htmlMarca(a, '/'),
  },
};

const CON_MARCAS = Object.keys(BLOQUES);
export const paginasDe = (carta) => [...CON_MARCAS, ...paginasImpresion(carta)];

// "originales" es { 'index.html': texto, ... }, con las páginas de paginasDe(carta); las de imprimir/ pueden faltar (null).
// Devuelve lo mismo con las páginas actualizadas, sin escribirlas.
export function generarPaginas({ carta, ajustes, textos, galeria }, originales) {
  const publicos = validarPublicos(ajustes);
  const publicados = validarTextos(textos);
  const fotos = validarGaleria(galeria);
  const visible = soloVisibles(carta);
  const conMarcas = CON_MARCAS.map((pagina) => {
    let html = originales[pagina].replaceAll('\r\n', '\n');
    for (const [bloque, escribir] of Object.entries(BLOQUES[pagina])) {
      html = reemplazar(html, bloque, escribir(publicos, visible, publicados, fotos), pagina);
    }
    // El nombre del bar sale siempre de los ajustes.
    if (pagina === 'carta.html') html = generarCarta({ ...carta, bar: publicos.bar.nombre }, html);
    return [pagina, html];
  });
  const paginas = [...conMarcas, ...Object.entries(generarImpresion(carta, publicos))];
  // Cada página conserva sus saltos de línea: en Windows, git puede haberlos puesto como \r\n.
  return Object.fromEntries(paginas.map(([pagina, html]) =>
    [pagina, originales[pagina]?.includes('\r\n') ? html.replaceAll('\n', '\r\n') : html]));
}

export function ejecutar() {
  const leer = (...ruta) => readFileSync(join(WEB, ...ruta), 'utf8');
  const leerDatos = (nombre) => JSON.parse(leer('data', nombre).replace(/^\uFEFF/, ''));
  const carta = leerDatos('carta.json');
  const paginas = paginasDe(carta);
  const originales = Object.fromEntries(paginas.map((p) => [p, existsSync(join(WEB, p)) ? leer(p) : null]));
  const datos = { carta, ajustes: leerDatos('ajustes.json'), textos: leerDatos('textos.json'), galeria: leerDatos('galeria.json') };
  const nuevas = generarPaginas(datos, originales);
  const cambiadas = paginas.filter((p) => nuevas[p] !== originales[p]);
  mkdirSync(join(WEB, 'imprimir'), { recursive: true });
  for (const pagina of cambiadas) writeFileSync(join(WEB, pagina), nuevas[pagina]);
  console.log(cambiadas.length ? `Páginas actualizadas: ${cambiadas.join(', ')}.` : 'Sin cambios: las páginas ya están al día.');
}

if (esPrograma(import.meta.url)) ejecutar();
