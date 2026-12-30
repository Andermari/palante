// Genera las páginas de la web a partir de la carta y de los ajustes publicados.
//
//   node tools/generar-sitio.mjs      (desde la raíz del repo)
//
// Lee web/data/carta.json y web/data/ajustes.json y reescribe en las cinco páginas solo lo que hay entre
// marcas <!-- nombre:inicio --> y <!-- nombre:fin -->. El resto se edita a mano.
// Ejecutarlo dos veces seguidas da el mismo resultado.
// El servidor local usa la misma función (generarPaginas) al pulsar "Publicar" en el panel.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generarCarta } from './generar-carta.mjs';
import { agruparHorario, direccionCompleta, direccionCorta, validarPublicos } from './lib/ajustes.mjs';
import { esPrograma } from './lib/cli.mjs';
import { DOMINIO, escapar, jsonld, reemplazar } from './lib/html.mjs';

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
    descripcion: `Gastrobar en ${bar.localidad}, ${bar.provincia}. Pintxos de barra, raciones, hamburguesas y vinos por copa o botella. Mira la carta y ven a comer o cenar a ${bar.nombre}.`,
    foto: FOTO_BARRA,
  }),
  'carta.html': ({ bar }) => ({
    ruta: 'carta.html',
    titulo: `Carta de ${bar.nombre} | Pintxos y raciones en ${bar.localidad}`,
    descripcion: `Carta con precios del gastrobar ${bar.nombre}, en ${bar.localidad}: pintxos, ensaladas, hamburguesas, primeros y segundos, postres y vinos por copa o por botella.`,
    foto: { ruta: 'img/carta/raciones.jpg', ancho: 2000, alto: 1500, alt: 'Cucurucho de rebozados fritos con un cuenco de salsa blanca' },
  }),
  'galeria.html': ({ bar }) => ({
    ruta: 'galeria.html',
    titulo: `Galería de fotos | ${bar.nombre}, gastrobar en ${bar.localidad}`,
    descripcion: `Fotos de la cocina y la barra de ${bar.nombre}, gastrobar en ${bar.localidad}: pintxos, raciones, ensaladas, tablas de quesos, pescados, guisos, postres y bebidas.`,
    foto: { ruta: 'img/galeria/8.jpg', ancho: 2000, alto: 1500, alt: 'Plato de carne en salsa con patatas paja' },
  }),
  'reservar.html': ({ bar, contacto }) => ({
    ruta: 'reservar.html',
    titulo: `Reservar mesa en ${bar.nombre} | Gastrobar en ${bar.localidad}`,
    descripcion: `Reserva mesa para comer o cenar en ${bar.nombre}, gastrobar en ${bar.localidad} (${bar.calle}). Consulta cómo funciona o llámanos al ${contacto.telefono}.`,
    foto: FOTO_BARRA,
  }),
};

function htmlMetadatos(ajustes, pagina) {
  const { ruta, titulo, descripcion, foto } = METADATOS[pagina](ajustes);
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

const htmlSinJavaScript = ({ contacto }) =>
  `        <noscript><p class="aviso">Para reservar, llámanos al ${htmlTelefono(contacto.telefono)}.</p></noscript>`;
const htmlCerradas = ({ contacto }) =>
  `        <p class="aviso" id="aviso-cerradas" role="status" tabindex="-1" hidden>Ahora mismo no admitimos reservas por la web. Llámanos al ${htmlTelefono(contacto.telefono)}.</p>`;
const htmlConsentimiento = ({ bar }) =>
  `            <label class="consentimiento"><input type="checkbox" id="consentimiento" name="consentimiento" required aria-describedby="error-consentimiento"><span>Acepto que ${escapar(bar.nombre)} guarde mi nombre y teléfono para gestionar esta reserva.</span></label>`;
const htmlSinServicio = ({ contacto }) =>
  `          <p class="aviso" id="aviso-reserva" role="status" tabindex="-1" hidden>Las reservas por la web estarán disponibles pronto. Mientras tanto, llámanos al ${htmlTelefono(contacto.telefono)}.</p>`;

// ---------- Páginas ----------
// Qué función escribe cada bloque marcado de cada página.
const comunes = (pagina) => ({ metadatos: (a) => htmlMetadatos(a, pagina), marca: (a) => htmlMarca(a), pie: htmlPie });
const BLOQUES = {
  'index.html': {
    ...comunes('index.html'),
    'restaurante-jsonld': jsonldRestaurante,
    antetitulo: ({ bar }) => `        <p class="antetitulo">Gastrobar en ${escapar(bar.localidad)}</p>`,
    donde: htmlDonde,
  },
  'carta.html': {
    ...comunes('carta.html'),
    entradilla: ({ bar }) => `        <p class="entradilla">Pintxos de barra, raciones para compartir y platos de cocina, hechos al momento en nuestro gastrobar de ${escapar(bar.localidad)}.</p>`,
  },
  'galeria.html': {
    ...comunes('galeria.html'),
    entradilla: ({ bar }) => `      <p class="entradilla">Pintxos, raciones y platos de nuestro gastrobar de ${escapar(bar.localidad)}.</p>`,
  },
  'reservar.html': {
    ...comunes('reservar.html'),
    'sin-javascript': htmlSinJavaScript,
    cerradas: htmlCerradas,
    consentimiento: htmlConsentimiento,
    'sin-servicio': htmlSinServicio,
    donde: htmlDonde,
  },
  '404.html': {
    metadatos: ({ bar }) => `  <title>Página no encontrada | ${escapar(bar.nombre)}</title>`,
    marca: (a) => htmlMarca(a, '/'),
  },
};

export const PAGINAS = Object.keys(BLOQUES);

// "originales" es { 'index.html': texto, ... }. Devuelve lo mismo con las páginas actualizadas, sin escribirlas.
export function generarPaginas({ carta, ajustes }, originales) {
  const publicos = validarPublicos(ajustes);
  return Object.fromEntries(PAGINAS.map((pagina) => {
    const original = originales[pagina];
    const finDeLinea = original.includes('\r\n') ? '\r\n' : '\n';
    let html = original.replaceAll('\r\n', '\n');
    for (const [bloque, escribir] of Object.entries(BLOQUES[pagina])) {
      html = reemplazar(html, bloque, escribir(publicos), pagina);
    }
    // El nombre del bar sale siempre de los ajustes.
    if (pagina === 'carta.html') html = generarCarta({ ...carta, bar: publicos.bar.nombre }, html);
    return [pagina, html.replaceAll('\n', finDeLinea)];
  }));
}

export function ejecutar() {
  const leer = (...ruta) => readFileSync(join(WEB, ...ruta), 'utf8');
  const leerDatos = (nombre) => JSON.parse(leer('data', nombre).replace(/^\uFEFF/, ''));
  const originales = Object.fromEntries(PAGINAS.map((p) => [p, leer(p)]));
  const nuevas = generarPaginas({ carta: leerDatos('carta.json'), ajustes: leerDatos('ajustes.json') }, originales);
  const cambiadas = PAGINAS.filter((p) => nuevas[p] !== originales[p]);
  for (const pagina of cambiadas) writeFileSync(join(WEB, pagina), nuevas[pagina]);
  console.log(cambiadas.length ? `Páginas actualizadas: ${cambiadas.join(', ')}.` : 'Sin cambios: las páginas ya están al día.');
}

if (esPrograma(import.meta.url)) ejecutar();
