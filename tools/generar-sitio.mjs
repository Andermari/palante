// Genera las páginas de la web a partir de la carta, los ajustes, los textos, la galería, las páginas propias y las traducciones publicadas.
//
//   node tools/generar-sitio.mjs      (desde la raíz del repo)
//
// Lee los datos de web/data/ y escribe las páginas de web/ y, por cada idioma encendido en Ajustes, las mismas en web/eu/, web/en/
// o web/fr/. La carpeta de un idioma apagado no existe.
// Cada página sale de su plantilla, en tools/plantillas/: ahí se cambia a mano lo que no sale de los datos. En una plantilla,
// {{seccion.clave}} es un texto de lib/idiomas/, {{otra_cosa}} es una de las PIEZAS de más abajo, y entre las marcas
// <!-- nombre:inicio --> y <!-- nombre:fin --> va uno de los BLOQUES.
// Grupos, Agenda y Bonos las escribe enteras tools/generar-paginas.mjs, y las borra al apagarlas. También sitemap.xml.
// "Hoy, fuera de carta" sale de datos/sugerencias.json, si existe, y de la fecha: tools/generar-sugerencias.mjs.
// Las de imprimir/ (carta para imprimir) las escribe enteras tools/generar-impresion.mjs.
// Ejecutarlo dos veces seguidas da el mismo resultado.
// El servidor local usa la misma función (generarPaginas) al pulsar "Publicar" en el panel.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generarCarta, medidasFoto, soloVisibles } from './generar-carta.mjs';
import { generarImpresion, paginasImpresion } from './generar-impresion.mjs';
import { conEnlaces, generarPropias, PAGINAS_PROPIAS } from './generar-paginas.mjs';
import { conSugerencias } from './generar-sugerencias.mjs';
import { agruparHorario, direccionCompleta, direccionCorta, validarPublicos } from './lib/ajustes.mjs';
import { leerTraducciones, quitarCarpetasVacias } from './lib/almacen.mjs';
import { esPrograma } from './lib/cli.mjs';
import { ahoraEnElBar } from './lib/fechas.mjs';
import { validarGaleria } from './lib/galeria.mjs';
import { DOMINIO, escapar, jsonld, reemplazar } from './lib/html.mjs';
import { CASTELLANO, idiomasDeLaWeb, porAncho, textosDelNavegador } from './lib/idiomas.mjs';
import { BASE, carpetaDe, TRADUCCIONES } from './lib/idiomas/lista.mjs';
import { validarPaginas } from './lib/paginas.mjs';
import {
  direccionPostal, FLECHA, fotoBarra, hayAvisoLegal, htmlAlternativas, htmlBarra, htmlCabecera, htmlConsentimiento, htmlDonde, htmlFranja, htmlFuente, htmlGuionComun,
  htmlLlamar, htmlMarca, htmlMetadatos, htmlPie, htmlSinJavaScript, htmlTelefono, htmlTrampa,
} from './lib/piezas.mjs';
import { validarTextos } from './lib/textos.mjs';

const TOOLS = dirname(fileURLToPath(import.meta.url));
const WEB = join(TOOLS, '..', 'web');
const SUGERENCIAS = join(TOOLS, '..', 'datos', 'sugerencias.json'); // Valen al guardar, sin publicar: no están en web/data/.

// Las coordenadas solo valen para esta dirección: si cambia, dejan de publicarse.
const COORDENADAS = { direccion: 'Pje. Aitzbitarte, 4, 20100 Errenteria', latitude: 43.3101, longitude: -1.8935 };

// ---------- Metadatos: título, descripción y tarjeta para redes sociales ----------
const valoresMeta = ({ bar, contacto }) =>
  ({ bar: bar.nombre, localidad: bar.localidad, provincia: bar.provincia, calle: bar.calle, telefono: contacto.telefono });
const metadatos = (ruta, clave, foto, mas = () => ({})) => (ajustes, carta, textos, fotos, i) => {
  const valores = { ...valoresMeta(ajustes), ...mas(carta, i) };
  return htmlMetadatos(ajustes, {
    ruta, titulo: i.t(`buscadores.${clave}_titulo`, valores), descripcion: i.t(`buscadores.${clave}`, valores), foto: foto(i),
  }, i);
};
const enMinusculas = ({ categorias }, i) =>
  ({ categorias: categorias.map((c) => i.campo(c.nombre).texto.toLocaleLowerCase('es')).join(', ') });
const METADATOS = {
  'index.html': metadatos('', 'portada', fotoBarra),
  'carta.html': metadatos('carta.html', 'carta',
    (i) => ({ ruta: 'img/carta/raciones.jpg', ancho: 2000, alto: 1500, alt: i.t('portada.foto_rebozados') }), enMinusculas),
  'galeria.html': metadatos('galeria.html', 'galeria',
    (i) => ({ ruta: 'img/galeria/8.jpg', ancho: 2000, alto: 1500, alt: i.t('portada.foto_carne') })),
  'sobre-nosotros.html': metadatos('sobre-nosotros.html', 'nosotros', fotoBarra),
  'reservar.html': metadatos('reservar.html', 'reservar', fotoBarra),
  'contacto.html': metadatos('contacto.html', 'contacto', fotoBarra),
};

// ---------- Datos estructurados del restaurante ----------
function jsonldRestaurante({ contacto, bar, horario }, carta, textos, fotos, i) {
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
    description: i.t('buscadores.restaurante', { localidad: bar.localidad }),
    url: i.url(''),
    image: ['11', '8', '15'].map((n) => `${DOMINIO}/img/galeria/${n}.jpg`),
    logo: `${DOMINIO}/img/logo.png`,
    telephone: contacto.telefono.replace(/ /g, ''),
    email: contacto.email,
    address: direccionPostal(bar),
    ...(direccionCorta(bar) === direccion && { geo: { '@type': 'GeoCoordinates', ...geo } }),
    ...(especificacion.length && { openingHoursSpecification: especificacion }),
    servesCuisine: [1, 2, 3].map((n) => i.t(`buscadores.cocina_${n}`)),
    hasMenu: i.url('carta.html'),
    acceptsReservations: true,
    award: i.t('portada.premio'),
  });
}

// ---------- Portada ----------
// El recuento incluye los vinos, por eso la frase los nombra.
function htmlRecuento(ajustes, { categorias }, textos, fotos, i) {
  const total = categorias.reduce((suma, { platos }) => suma + platos.length, 0);
  return `        <p class="parrafo">${i.html('portada.recuento', { numero: i.enLetra(total) })}</p>`;
}

const htmlCategorias = (ajustes, { categorias }, textos, fotos, i) => [
  '      <ul class="categorias" role="list">',
  ...categorias.map(({ id, nombre, platos }) => {
    const { texto, marca } = i.campo(nombre);
    const desde = i.html('portada.desde', { precio: i.euros(Math.min(...platos.map((p) => p.precio))) });
    return `        <li data-entrada><a href="carta.html#${escapar(id)}"><span class="nombre"${marca}>${escapar(texto)}</span> <span class="desde">${desde}${FLECHA}</span></a></li>`;
  }),
  '      </ul>',
].join('\n');

// ---------- Sobre nosotros ----------
function htmlPresentacion(ajustes, carta, { presentacion }, fotos, i) {
  const { texto, marca } = i.campo(presentacion);
  return `      <p${marca}>${escapar(texto)}</p>`;
}

// Solo la primera foto se carga de entrada. El lado de cada foto en escritorio lo decide el CSS.
function htmlHistoria({ imagen, ...bloque }, posicion, i) {
  const { ancho, alto } = medidasFoto(imagen);
  const [alt, antetitulo, titulo, texto] = ['imagen_alt', 'antetitulo', 'titulo', 'texto'].map((campo) => i.campo(bloque[campo]));
  const carga = posicion === 0 ? '' : ' loading="lazy"';
  return [
    '      <section class="historia">',
    `        <img class="foto" src="${escapar(i.recurso(imagen))}" alt="${escapar(alt.texto)}"${alt.marca} width="${ancho}" height="${alto}"${carga} decoding="async" data-entrada>`,
    '        <div data-entrada>',
    `          <p class="antetitulo"${antetitulo.marca}>${escapar(antetitulo.texto)}</p>`,
    `          <h2${titulo.marca}>${escapar(titulo.texto)}</h2>`,
    `          <p class="parrafo"${texto.marca}>${escapar(texto.texto)}</p>`,
    '        </div>',
    '      </section>',
  ].join('\n');
}

function htmlHistorias(ajustes, carta, { bloques }, fotos, i) {
  const visibles = bloques.filter((b) => b.visible);
  if (!visibles.length) return '';
  return ['    <div class="historias contenedor">', ...visibles.map((b, n) => htmlHistoria(b, n, i)), '    </div>'].join('\n');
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
function htmlFotoGaleria({ imagen, ancho: anchoGrande, miniatura, miniatura_ancho: ancho, miniatura_alto: alto, descripcion }, posicion, forma, i) {
  const { texto, marca } = i.campo(descripcion);
  const carga = posicion === 0 ? ' fetchpriority="high"' : posicion < 5 ? '' : ' loading="lazy"';
  const nombre = texto ? '' : ` aria-label="${i.html('galeria.ver_foto', { numero: posicion + 1 })}"`; // Un enlace no puede quedarse sin nombre.
  // En "sizes" va el ancho de la foto entera, antes de recortarla a su celda.
  const sizes = forma === 'panoramica' ? '(min-width: 1280px) 1120px, 92vw' : '(min-width: 1280px) 740px, (min-width: 700px) 60vw, 92vw';
  const tamanos = forma ? ` srcset="${escapar(i.recurso(miniatura))} ${ancho}w, ${escapar(i.recurso(imagen))} ${anchoGrande}w" sizes="${sizes}"` : '';
  const leyenda = texto ? `<span class="leyenda"${marca} aria-hidden="true">${escapar(texto)}</span>` : ''; // Lo mismo que el alt.
  return `      <li${forma && ` class="${forma}"`} data-entrada><a href="${escapar(i.recurso(imagen))}"${nombre}><img class="foto" src="${escapar(i.recurso(miniatura))}"${tamanos} alt="${escapar(texto)}"${marca} width="${ancho}" height="${alto}"${carga} decoding="async">${leyenda}</a></li>`;
}

function htmlGaleria(ajustes, carta, textos, { fotos }, i) {
  const formas = formasGaleria(fotos.length);
  return ['    <ul class="galeria contenedor" role="list">', ...fotos.map((foto, n) => htmlFotoGaleria(foto, n, formas[n], i)), '    </ul>'].join('\n');
}

// ---------- Reservar ----------
const conTelefono = (clave, { contacto }, i) => i.html(clave, { telefono: htmlTelefono(contacto.telefono) });
const conBar = (clave, { bar }, i) => i.html(clave, { bar: escapar(bar.nombre) });

const htmlCerradas = (ajustes, i) =>
  `        <p class="aviso" id="aviso-cerradas" role="status" tabindex="-1" hidden>${conTelefono('formularios.sin_reservas', ajustes, i)}</p>`;
const htmlAvisoCumple = (ajustes, i) =>
  `              <label class="consentimiento"><input type="checkbox" id="cumple_aviso" name="cumple_aviso"><span>${conBar('reservar.cumple_aviso', ajustes, i)}</span></label>`;
const htmlSinServicio = (ajustes, i) =>
  `          <p class="aviso" id="aviso-reserva" role="status" tabindex="-1" hidden>${conTelefono('reservar.sin_servicio', ajustes, i)}</p>`;
const htmlOpcionesMes = (i) => Array.from({ length: 12 }, (_, n) => {
  const mes = i.html(`fechas.mes_${n + 1}`);
  return `<option value="${n + 1}">${mes[0].toUpperCase()}${mes.slice(1)}</option>`;
}).join('');

// ---------- Contacto ----------
const jsonldContacto = ({ bar }, i) => jsonld({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: bar.nombre, item: i.url('') },
    { '@type': 'ListItem', position: 2, name: i.t('contacto.titulo'), item: i.url('contacto.html') },
  ],
});
const htmlConsentimientoContacto = (ajustes, i) =>
  `            <label class="consentimiento"><input type="checkbox" id="consentimiento" name="consentimiento" required aria-describedby="error-consentimiento"><span>${conBar('contacto.consentimiento', ajustes, i)} <a href="privacidad.html">${i.html('reservar.politica')}</a></span></label>`;
const htmlFalloContacto = (ajustes, i) =>
  `          <p class="aviso" id="aviso-fallo" role="status" tabindex="-1" hidden><span id="texto-fallo">${i.html('formularios.no_enviado')}</span> ${conTelefono('comun.llamanos', ajustes, i)}</p>`;

// ---------- Aviso legal y cookies ----------
const htmlTitular = ({ bar, contacto, legal }, i) => {
  const email = legal.email || contacto.email;
  const filas = [
    ['titular', escapar(legal.titular)], ['nif', escapar(legal.nif)], ['domicilio', escapar(legal.domicilio)],
    ['email', `<a href="mailto:${escapar(email)}">${escapar(email)}</a>`], ['telefono', htmlTelefono(contacto.telefono)],
    ...(legal.registro ? [['registro', escapar(legal.registro)]] : []),
  ];
  return [
    '        <dl class="ficha">',
    ...filas.map(([clave, valor]) => `          <div><dt>${i.html(`aviso_legal.${clave}`)}</dt><dd>${valor}</dd></div>`),
    '        </dl>',
  ].join('\n');
};
const parrafoConBar = (clave) => (ajustes, i) => `        <p>${conBar(clave, ajustes, i)}</p>`;
// Los nombres con los que se guardan: en js/carta.js y en servidor-local.mjs.
const conNombre = (clave, nombre) => (ajustes, i) => `        <p>${i.html(clave, { nombre: `<code>${nombre}</code>` })}</p>`;

// ---------- Enlaces de los emails y privacidad ----------
// Sin metadatos para buscadores ni redes: estas páginas llevan noindex y no se comparten.
const soloTitulo = (ruta, clave) => ({ bar }, i) =>
  [`  <title>${i.html(clave)} | ${escapar(bar.nombre)}</title>`, ...htmlAlternativas(i, ruta)].join('\n');
const htmlLlamanos = (ajustes, i) => `        <p id="llamar" hidden>${conTelefono('comun.llamanos', ajustes, i)}</p>`;
const htmlSinJavaScriptEnlace = (ajustes, i) => `        <noscript><p class="aviso">${conTelefono('enlaces.sin_javascript', ajustes, i)}</p></noscript>`;
const htmlBajaDe = (ajustes, i) => `        <p class="entradilla">${conBar('enlaces.baja_de', ajustes, i)}</p>`;
const htmlResponsable = ({ bar }, i) =>
  `        <p>${i.html('privacidad.responsable', { bar: escapar(bar.nombre), direccion: escapar(direccionCompleta(bar)) })}</p>`;
const htmlPedirBorrado = ({ contacto }, i) => `        <p>${i.html('privacidad.borrar_texto', {
  telefono: htmlTelefono(contacto.telefono), email: `<a href="mailto:${escapar(contacto.email)}">${escapar(contacto.email)}</a>`,
})}</p>`;

// ---------- Páginas ----------
// Los trozos que las plantillas piden con {{nombre}}. Los que van en todas las páginas.
const PIEZAS = {
  idioma: (ajustes, pagina, i) => i.codigo,
  raiz: (ajustes, pagina, i) => i.recurso(''),
  carpeta: (ajustes, pagina, i) => i.carpeta,
  fuente: (ajustes, pagina, i) => htmlFuente(i.recurso('')),
  fuente_raiz: () => htmlFuente('/'),
  guion_comun: (ajustes, pagina, i) => htmlGuionComun(i),
  cabecera: (ajustes, pagina, i) => htmlCabecera(ajustes, pagina, i, { conMarcas: true }),
  pie: (ajustes, pagina, i) => htmlPie(ajustes, i, { conMarcas: true }),
  ver_entera: (ajustes, pagina, i) => porAncho(i.html('portada.ver_entera'), { movil: 'solo-movil', escritorio: 'solo-escritorio' }),
  trampa: (ajustes, pagina, i) => htmlTrampa(i),
  opciones_mes: (ajustes, pagina, i) => htmlOpcionesMes(i),
};

// Qué función escribe cada bloque marcado de cada página. Reciben los ajustes, la carta sin los platos ocultos, los textos, la
// galería y el idioma; con "solo", los ajustes y el idioma.
const solo = (escribir) => (ajustes, carta, textos, fotos, i) => escribir(ajustes, i);
const entradilla = (sangria, clave) => solo(({ bar }, i) => `${sangria}<p class="entradilla">${i.html(clave, { localidad: escapar(bar.localidad) })}</p>`);
const BLOQUES = {
  'index.html': {
    metadatos: METADATOS['index.html'],
    'restaurante-jsonld': jsonldRestaurante,
    antetitulo: solo(({ bar }, i) => `        <p class="antetitulo">${i.html('portada.antetitulo', { localidad: escapar(bar.localidad) })}</p>`),
    franja: solo(htmlFranja),
    recuento: htmlRecuento,
    categorias: htmlCategorias,
    llamar: solo(htmlLlamar),
    donde: solo(htmlDonde),
    barra: solo(htmlBarra),
  },
  'carta.html': {
    metadatos: METADATOS['carta.html'],
    entradilla: entradilla('        ', 'carta.entradilla'),
    barra: solo(htmlBarra),
  },
  'galeria.html': {
    metadatos: METADATOS['galeria.html'],
    entradilla: entradilla('      ', 'galeria.entradilla'),
    galeria: htmlGaleria,
    barra: solo(htmlBarra),
  },
  'sobre-nosotros.html': {
    metadatos: METADATOS['sobre-nosotros.html'],
    presentacion: htmlPresentacion,
    historias: htmlHistorias,
    llamar: solo(htmlLlamar),
    barra: solo(htmlBarra),
  },
  'reservar.html': {
    metadatos: METADATOS['reservar.html'],
    'sin-javascript': solo((ajustes, i) => htmlSinJavaScript(ajustes, 'reservar.sin_javascript', i)),
    cerradas: solo(htmlCerradas),
    'aviso-cumple': solo(htmlAvisoCumple),
    consentimiento: solo(htmlConsentimiento),
    'sin-servicio': solo(htmlSinServicio),
    donde: solo(htmlDonde),
  },
  'cancelar.html': {
    metadatos: solo(soloTitulo('cancelar.html', 'enlaces.titulo_cancelar')),
    'sin-javascript': solo(htmlSinJavaScriptEnlace),
    llamanos: solo(htmlLlamanos),
  },
  'baja.html': {
    metadatos: solo(soloTitulo('baja.html', 'enlaces.titulo_baja')),
    'baja-de': solo(htmlBajaDe),
    'sin-javascript': solo(htmlSinJavaScriptEnlace),
    llamanos: solo(htmlLlamanos),
  },
  'privacidad.html': {
    metadatos: solo(soloTitulo('privacidad.html', 'privacidad.titulo')),
    responsable: solo(htmlResponsable),
    'pedir-borrado': solo(htmlPedirBorrado),
  },
  'contacto.html': {
    metadatos: METADATOS['contacto.html'],
    'contacto-jsonld': solo(jsonldContacto),
    donde: solo(htmlDonde),
    'sin-javascript': solo((ajustes, i) => htmlSinJavaScript(ajustes, 'contacto.sin_javascript', i)),
    consentimiento: solo(htmlConsentimientoContacto),
    fallo: solo(htmlFalloContacto),
    barra: solo(htmlBarra),
  },
  'aviso-legal.html': {
    metadatos: solo(soloTitulo('aviso-legal.html', 'aviso_legal.titulo')),
    titular: solo(htmlTitular),
    'para-que': solo(parrafoConBar('aviso_legal.para_que_texto')),
    'otras-webs': solo(parrafoConBar('aviso_legal.otras_webs_texto')),
  },
  'cookies.html': {
    metadatos: solo(soloTitulo('cookies.html', 'cookies.titulo')),
    navegador: solo(conNombre('cookies.navegador_texto', 'palante-evitar')),
    panel: solo(conNombre('cookies.panel_texto', 'palante_sesion')),
  },
  '404.html': {
    metadatos: solo(({ bar }, i) => `  <title>${i.html('buscadores.no_encontrada')} | ${escapar(bar.nombre)}</title>`),
    marca: solo((ajustes, i) => htmlMarca(ajustes, i, '/')), // Se sirve desde cualquier dirección: sus rutas empiezan por "/".
  },
};

const CON_PLANTILLA = Object.keys(BLOQUES);
const paginasDeUnIdioma = (carta) => [...CON_PLANTILLA, ...PAGINAS_PROPIAS, ...paginasImpresion(carta)];
// Además de las páginas, los dos guiones que llevan los textos que pinta el JavaScript.
const GUION_COMUN = 'js/comun.js';
const guionDe = (codigo) => `${carpetaDe(codigo)}js/textos.js`;
// Todas las que puede haber. Las de cada idioma solo existen con él encendido; el mapa del sitio es uno para todos.
export const paginasDe = (carta) => [
  ...paginasDeUnIdioma(carta), GUION_COMUN,
  ...TRADUCCIONES.flatMap((codigo) => [
    ...paginasDeUnIdioma(carta).filter((p) => p.endsWith('.html')).map((p) => `${carpetaDe(codigo)}${p}`), guionDe(codigo),
  ]),
];

// Las que salen de una plantilla pero no siempre existen: sin sus datos no se escriben, y si estaban se borran.
const EXISTE = { 'aviso-legal.html': hayAvisoLegal };

const leerPlantilla = (pagina) => readFileSync(join(TOOLS, 'plantillas', pagina), 'utf8').replaceAll('\r\n', '\n');

function escribirPlantilla(pagina, { publicos, carta, visible, publicados, fotos, propias, sugerencias }, hoy, i) {
  if (EXISTE[pagina] && !EXISTE[pagina](publicos)) return null;
  let html = leerPlantilla(pagina).replace(/\{\{([\w.-]+)\}\}/g, (_, nombre) => {
    if (nombre.includes('.')) return i.html(nombre);
    if (!Object.hasOwn(PIEZAS, nombre)) throw new Error(`tools/plantillas/${pagina}: no existe la pieza {{${nombre}}}.`);
    return PIEZAS[nombre](publicos, pagina, i);
  });
  for (const [bloque, escribir] of Object.entries(BLOQUES[pagina])) {
    html = reemplazar(html, bloque, escribir(publicos, visible, publicados, fotos, i), pagina);
  }
  // El nombre del bar sale siempre de los ajustes.
  if (pagina === 'carta.html') html = generarCarta({ ...carta, bar: publicos.bar.nombre }, html, i);
  return conEnlaces(conSugerencias(html, pagina, sugerencias, hoy, i), pagina, propias, i);
}

const enUnIdioma = (datos, hoy, i) => ({
  ...Object.fromEntries(CON_PLANTILLA.map((pagina) => [pagina, escribirPlantilla(pagina, datos, hoy, i)])),
  ...generarPropias(datos.propias, datos.publicos, hoy, i),
  ...generarImpresion(datos.carta, datos.publicos, i),
});

// El JavaScript de todas las páginas lleva los textos en castellano dentro de js/comun.js, entre estas dos marcas.
const textosEnGuion = (i, asignar) => `window.TEXTOS ${asignar} ${JSON.stringify(textosDelNavegador(i), null, 2)};`;
function ponerTextos(guion) {
  const marcas = /\/\* textos:inicio[^]*?\*\/\n[^]*?\/\* textos:fin \*\//;
  if (!marcas.test(guion ?? '')) throw new Error('Faltan las marcas de los textos en web/js/comun.js.');
  const [inicio] = guion.match(/\/\* textos:inicio[^]*?\*\//);
  return guion.replace(marcas, () => `${inicio}\n${textosEnGuion(CASTELLANO, '??=')}\n/* textos:fin */`);
}

// "originales" es { 'index.html': texto o null, ... }, con lo que hay ahora en las páginas de paginasDe(carta): de ahí sale
// js/comun.js, y si los saltos de línea son los de Windows. "hoy" es la fecha en el bar: de ella depende qué se ve en la agenda y fuera de carta.
// Devuelve las páginas nuevas, sin escribirlas. Las que no tienen que existir van con null.
export function generarPaginas({ carta, ajustes, textos, galeria, paginas: propias, traducciones, sugerencias = [] }, originales, hoy = ahoraEnElBar().fecha) {
  const publicos = validarPublicos(ajustes);
  const datos = {
    publicos, carta, visible: soloVisibles(carta), publicados: validarTextos(textos), fotos: validarGaleria(galeria), propias: validarPaginas(propias), sugerencias,
  };
  const [castellano, ...otros] = idiomasDeLaWeb(publicos, traducciones.textos);
  const nuevas = {
    ...Object.fromEntries(paginasDe(carta).map((pagina) => [pagina, null])),
    ...enUnIdioma(datos, hoy, castellano),
    [GUION_COMUN]: ponerTextos(originales[GUION_COMUN]?.replaceAll('\r\n', '\n')),
    ...Object.assign({}, ...otros.map((i) => ({
      ...Object.fromEntries(Object.entries(enUnIdioma(datos, hoy, i)).filter(([p]) => p.endsWith('.html')).map(([p, html]) => [`${i.carpeta}${p}`, html])),
      [guionDe(i.codigo)]: `// Lo escribe tools/generar-sitio.mjs: no lo cambies a mano.\n${textosEnGuion(i, '=')}\n`,
    }))),
  };
  // Cada página conserva sus saltos de línea: en Windows, git puede haberlos puesto como \r\n.
  return Object.fromEntries(Object.entries(nuevas).map(([pagina, html]) =>
    [pagina, html && originales[pagina]?.includes('\r\n') ? html.replaceAll('\n', '\r\n') : html]));
}

export function ejecutar() {
  const leer = (...ruta) => readFileSync(join(WEB, ...ruta), 'utf8');
  const leerDatos = (nombre) => JSON.parse(leer('data', nombre).replace(/^\uFEFF/, ''));
  const carta = leerDatos('carta.json');
  const paginas = paginasDe(carta);
  const originales = Object.fromEntries(paginas.map((p) => [p, existsSync(join(WEB, p)) ? leer(p) : null]));
  const datos = {
    carta, ajustes: leerDatos('ajustes.json'), textos: leerDatos('textos.json'), galeria: leerDatos('galeria.json'), paginas: leerDatos('paginas.json'),
    traducciones: leerTraducciones(WEB), sugerencias: existsSync(SUGERENCIAS) ? JSON.parse(readFileSync(SUGERENCIAS, 'utf8')) : [],
  };
  const nuevas = generarPaginas(datos, originales);
  const cambiadas = paginas.filter((p) => nuevas[p] !== originales[p]);
  for (const pagina of cambiadas) {
    if (nuevas[pagina] === null) rmSync(join(WEB, pagina));
    else {
      mkdirSync(dirname(join(WEB, pagina)), { recursive: true });
      writeFileSync(join(WEB, pagina), nuevas[pagina]);
    }
  }
  quitarCarpetasVacias(WEB);
  console.log(cambiadas.length ? `Páginas actualizadas: ${cambiadas.join(', ')}.` : 'Sin cambios: las páginas ya están al día.');
}

if (esPrograma(import.meta.url)) ejecutar();
