// Escribe enteras las páginas que el bar enciende y apaga en el panel (Grupos, Agenda y Bonos), los enlaces hacia ellas y
// sitemap.xml. Una página apagada no existe: ni su fichero, ni sus enlaces, ni su línea en el sitemap.
// Solo trabaja con texto; quien lee y escribe los ficheros es generar-sitio.mjs o el servidor. "i" es el idioma (lib/idiomas.mjs).

import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { medidasFoto } from './generar-carta.mjs';
import { validarPublicos } from './lib/ajustes.mjs';
import { enEs } from './lib/bilingue.mjs';
import { ahoraEnElBar, conZona } from './lib/fechas.mjs';
import { DOMINIO, enEuros, escapar, jsonld, ponerOQuitar } from './lib/html.mjs';
import { CASTELLANO, crearIdioma } from './lib/idiomas.mjs';
import { encendidas, entradasVigentes, estaEncendida, PAGINAS, validarPaginas } from './lib/paginas.mjs';
import {
  alternativas, direccionPostal, enlaceTelefono, fotoBarra, htmlBarra, htmlCabecera as htmlCabeceraDelSitio, htmlConsentimiento, htmlDonde,
  htmlGuionComun, htmlLlamar, htmlMetadatos, htmlPie, htmlSinJavaScript, htmlTelefono, icono,
} from './lib/piezas.mjs';
import { celebracionesEn } from './lib/solicitudes.mjs';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');
const SITEMAP = 'sitemap.xml';
export const PAGINAS_PROPIAS = [...Object.values(PAGINAS).map((p) => p.fichero), SITEMAP];

// ---------- Enlaces hacia ellas desde las demás páginas ----------
// En la cabecera de escritorio solo cabe Grupos; las otras dos, en el menú del móvil. En el pie, las tres.
const ENLACES = {
  grupos: { rotulo: 'grupos.menu', enCabecera: true },
  agenda: { rotulo: 'agenda.menu' },
  bonos: { rotulo: 'bonos.menu' },
};
const actual = (clave, pagina) => (PAGINAS[clave].fichero === pagina ? ' aria-current="page"' : '');

const htmlMenu = (claves, pagina, i) => claves.map((clave) => {
  const { rotulo, enCabecera } = ENLACES[clave];
  return `          <li${enCabecera ? '' : ' class="solo-movil"'}><a href="${PAGINAS[clave].fichero}"${actual(clave, pagina)}><span>${i.html(rotulo)}</span></a></li>`;
}).join('\n');
const htmlEnlacesPie = (claves, i) => claves.map((clave) => `        <a href="${PAGINAS[clave].fichero}">${i.html(ENLACES[clave].rotulo)}</a>`).join('\n');

const htmlEnPortada = ({ minimo }, i) => [
  '    <section class="portada-grupos contenedor" aria-labelledby="titulo-grupos">',
  `      <h2 id="titulo-grupos" data-entrada>${i.html('grupos.en_portada')}</h2>`,
  '      <div data-entrada>',
  `        <p class="parrafo">${i.html('grupos.en_portada_texto', { minimo })}</p>`,
  `        <p><a class="enlace" href="${PAGINAS.grupos.fichero}">${i.html('grupos.enlace')}</a></p>`,
  '      </div>',
  '    </section>',
].join('\n');
const htmlEnReservar = ({ minimo }, i) =>
  `          <p class="para-grupos">${i.html('grupos.en_reservar', { minimo })} <a class="enlace" href="${PAGINAS.grupos.fichero}">${i.html('grupos.en_reservar_enlace')}</a></p>`;
const htmlEnPrivacidad = (grupos, i) => `          <li>${i.html('privacidad.dato_grupo')}</li>`;

// Los bloques que solo existen con la página encendida, y la línea delante de la que van.
const SUELTOS = {
  'index.html': ['grupos', htmlEnPortada, () => '    <div class="dos-columnas contenedor">'],
  'reservar.html': ['grupos', htmlEnReservar, () => '        </div>\n        <!-- sin-javascript:inicio -->'],
  'privacidad.html': ['grupos', htmlEnPrivacidad, (i) => `          <li>${i.html('privacidad.dato_comentario')}</li>`],
};

export function conEnlaces(html, pagina, paginas, i = CASTELLANO) {
  if (pagina === '404.html') return html; // No tiene menú.
  const claves = encendidas(paginas);
  let nuevo = ponerOQuitar(html, 'menu-paginas', htmlMenu(claves, pagina, i), '<li><a class="reservar"', pagina);
  nuevo = ponerOQuitar(nuevo, 'pie-paginas', htmlEnlacesPie(claves, i), `<a href="reservar.html">${i.html('comun.reservar')}</a>`, pagina);
  if (!SUELTOS[pagina]) return nuevo;
  const [clave, escribir, ancla] = SUELTOS[pagina];
  return ponerOQuitar(nuevo, `enlace-${clave}`, estaEncendida(paginas, clave) ? escribir(paginas[clave], i) : '', ancla(i), pagina);
}

// Uno para toda la web. Con los dos idiomas van las dos versiones de cada página, y cada una dice cuáles son las dos.
function xmlSitemap(paginas, { conOtros }) {
  const rutas = ['', 'carta.html', 'galeria.html', 'sobre-nosotros.html', ...encendidas(paginas).map((c) => PAGINAS[c].fichero), 'reservar.html'];
  const enDosIdiomas = (ruta) => {
    const enlaces = alternativas(ruta).map(([idioma, url]) => `    <xhtml:link rel="alternate" hreflang="${idioma}" href="${url}"/>`);
    return [CASTELLANO, crearIdioma('eu')].flatMap((i) => ['  <url>', `    <loc>${i.url(ruta)}</loc>`, ...enlaces, '  </url>']);
  };
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"${conOtros ? ' xmlns:xhtml="http://www.w3.org/1999/xhtml"' : ''}>`,
    ...rutas.flatMap(conOtros ? enDosIdiomas : (ruta) => `  <url><loc>${DOMINIO}/${ruta}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n');
}

// ---------- Armazón ----------
// El de tools/plantillas/sobre-nosotros.html, con la misma cabecera y el mismo pie (lib/piezas.mjs).
const armazon = (ajustes, i, { metadatos, datos = '', scripts, contenido }) => `<!doctype html>
<html lang="${i.codigo}">
<head>
  <!-- Esta página la escribe entera tools/generar-paginas.mjs con lo publicado en el panel: no la cambies a mano. -->
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
${htmlMetadatos(ajustes, metadatos, i)}

  <meta name="theme-color" content="#ffffff">
  <meta name="color-scheme" content="light only">
  <link rel="icon" href="${i.recurso('icons/favicon.ico')}">

  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600&amp;display=swap">
  <link rel="stylesheet" href="${i.recurso('css/styles.css')}">
${htmlGuionComun(i)}
${['barra', 'portada', ...scripts].map((s) => `  <script src="${i.recurso(`js/${s}.js`)}" defer></script>`).join('\n')}
${datos && `${datos}\n`}</head>
<body class="con-barra">
  <a class="saltar" href="#contenido">${i.html('comun.saltar')}</a>

${htmlCabeceraDelSitio(ajustes, metadatos.ruta, i)}

  <main id="contenido" tabindex="-1">
${contenido}
  </main>

${htmlPie(ajustes, i)}

${htmlBarra(ajustes, i)}
</body>
</html>
`;

// ---------- Piezas del contenido ----------
const juntar = (...trozos) => trozos.filter(Boolean).join('\n\n');

// Un elemento con un texto del bar: si le falta el euskera, sale en castellano y lo dice.
const con = (etiqueta, valor, i, atributos = '') => {
  const { texto, marca } = i.campo(valor);
  return texto && `<${etiqueta}${atributos}${marca}>${escapar(texto)}</${etiqueta}>`;
};

const htmlCabecera = ({ titulo, presentacion }, i) => `    <section class="nosotros-cabecera pagina-cabecera contenedor">
      ${con('h1', titulo, i)}
      ${con('p', presentacion, i)}
    </section>`;

function htmlFoto({ imagen, imagen_alt: descripcion }, i) {
  const { ancho, alto } = medidasFoto(imagen);
  const alt = i.campo(descripcion);
  return `    <div class="pagina-foto contenedor"><img class="foto" src="${escapar(i.recurso(imagen))}" alt="${escapar(alt.texto)}"${alt.marca} width="${ancho}" height="${alto}" fetchpriority="high" decoding="async"></div>`;
}

const enLineas = (texto) => texto.split('\n').map(escapar).join('<br>');
const enParrafos = ({ texto, marca }) => texto.split('\n\n').map((p) => `        <p class="parrafo"${marca}>${enLineas(p)}</p>`).join('\n');

const htmlApartado = (id, titulo, valor, i) => (i.campo(valor).texto ? `    <section class="apartado contenedor" aria-labelledby="titulo-${id}" data-entrada>
      <h2 id="titulo-${id}">${titulo}</h2>
      <div>
${enParrafos(i.campo(valor))}
      </div>
    </section>` : '');

// Un menú de grupo o un bono: nombre, precio y qué incluye, una línea por cosa.
const htmlOferta = ({ nombre, precio, incluye, minimo, nota }, porQue, i) => [
  '        <li class="oferta" data-entrada>',
  '          <div class="oferta-nombre">',
  `            ${con('h3', nombre, i)}`,
  minimo ? `            <p>${i.html('grupos.minimo', { minimo })}</p>` : '',
  '          </div>',
  `          <p class="oferta-precio"><strong>${enEuros(precio, { corto: true })}</strong>${porQue && ` <span>${porQue}</span>`}</p>`,
  '          <div class="oferta-incluye">',
  `            <ul role="list"${i.campo(incluye).marca}>`,
  ...i.campo(incluye).texto.split('\n').filter(Boolean).map((linea) => `              <li>${escapar(linea)}</li>`),
  '            </ul>',
  enEs(nota) ? `            ${con('p', nota, i)}` : '',
  '          </div>',
  '        </li>',
].filter(Boolean).join('\n');

const htmlOfertas = (id, titulo, ofertas, i, porQue = '') => `    <section class="ofertas contenedor" aria-labelledby="titulo-${id}">
      <h2 id="titulo-${id}" data-entrada>${titulo}</h2>
      <ul role="list">
${ofertas.map((o) => htmlOferta(o, porQue, i)).join('\n')}
      </ul>
    </section>`;

// La foto elegida, para la tarjeta de las redes. Algunas no admiten WebP: si se conserva el JPG original, va ese.
function fotoParaRedes({ imagen, imagen_alt: alt }, i) {
  const jpg = imagen.replace(/\.webp$/i, '.jpg');
  const ruta = existsSync(join(WEB, jpg)) ? jpg : imagen;
  const { ancho, alto } = medidasFoto(ruta);
  return { ruta, ancho, alto, alt: i.campo(alt).texto };
}

// ---------- Grupos y celebraciones ----------
const MENOS = icono('<path d="M5 12h14"/>');
const MAS = icono('<path d="M12 5v14M5 12h14"/>');
const campo = (id, rotulo, control) => `            <div class="campo">
              <label for="${id}">${rotulo}</label>
              ${control}
              <p class="error" id="error-${id}" hidden></p>
            </div>`;
const opcion = ([valor, rotulo]) => `<option value="${escapar(valor)}">${escapar(rotulo)}</option>`;

const htmlFormulario = (ajustes, { menus, minimo }, i) => `    <div class="reserva pide-presupuesto contenedor" id="presupuesto">
      <div>
        <div class="titulo-pagina">
          <h2>${i.html('grupos.pide')}</h2>
          <p class="entradilla">${i.html('grupos.pide_texto', { minimo })}</p>
        </div>
${htmlSinJavaScript(ajustes, 'grupos.sin_javascript', i)}
        <!-- method="dialog" evita que, sin JavaScript, el navegador ponga los datos en la dirección. -->
        <form class="formulario" id="form-grupo" method="dialog">
          <div class="fila">
${campo('fecha', i.html('reservar.fecha'), '<input type="date" id="fecha" name="fecha" required aria-describedby="error-fecha aviso-cierre">')}
            <fieldset class="campo" aria-describedby="error-servicio">
              <legend>${i.html('reservar.servicio')}</legend>
              <div class="opciones">
                <label><input type="radio" name="servicio" value="comida" required><span>${i.html('reservar.comida')}</span></label>
                <label><input type="radio" name="servicio" value="cena" required><span>${i.html('reservar.cena')}</span></label>
              </div>
              <p class="error" id="error-servicio" hidden></p>
            </fieldset>
          </div>
          <p class="nota" id="aviso-cierre" role="status" hidden></p>
          <div class="fila">
${campo('comensales', i.html('grupos.cuantos'), `<div class="contador">
                <button type="button" data-paso="-1" aria-label="${i.html('grupos.quitar_uno')}">${MENOS}</button>
                <input type="number" inputmode="numeric" min="${minimo}" max="100" step="1" value="${minimo}" id="comensales" name="comensales" required aria-describedby="error-comensales">
                <button type="button" data-paso="1" aria-label="${i.html('grupos.anadir_uno')}">${MAS}</button>
              </div>`)}
${campo('celebracion', i.html('grupos.que_celebrais'), `<select id="celebracion" name="celebracion" required aria-describedby="error-celebracion">${[['', i.t('grupos.elige')], ...Object.entries(celebracionesEn(i))].map(opcion).join('')}</select>`)}
          </div>
${campo('menu', i.html('grupos.que_menu'), `<select id="menu" name="menu" aria-describedby="error-menu">${[['', i.t('grupos.aun_no')], ...menus.map((m) => [m.id, `${i.campo(m.nombre).texto}, ${enEuros(m.precio, { corto: true })}`])].map(opcion).join('')}</select>`)}
          <div class="fila">
${campo('nombre', i.html('reservar.nombre'), `<input type="text" autocomplete="name" maxlength="80" placeholder="${i.html('reservar.tu_nombre')}" id="nombre" name="nombre" required aria-describedby="error-nombre">`)}
${campo('telefono', i.html('reservar.telefono'), `<input type="tel" autocomplete="tel" maxlength="25" placeholder="${i.html('grupos.para_contestarte')}" id="telefono" name="telefono" required aria-describedby="error-telefono">`)}
          </div>
${campo('email', i.html('reservar.email'), `<input type="email" autocomplete="email" maxlength="120" placeholder="${i.html('reservar.email_ejemplo')}" id="email" name="email" aria-describedby="error-email">`)}
${campo('comentario', i.html('reservar.comentario'), `<textarea id="comentario" name="comentario" rows="3" maxlength="500" placeholder="${i.html('grupos.comentario_ejemplo')}" aria-describedby="error-comentario"></textarea>`)}
          <div>
${htmlConsentimiento(ajustes, i)}
            <p class="error" id="error-consentimiento" hidden></p>
          </div>
          <button class="boton boton-principal" type="submit">${i.html('grupos.pedir')}</button>
          <p class="aviso" id="aviso-recibida" role="status" tabindex="-1" hidden>${i.html('grupos.recibida')}<span id="recibida-cierre" hidden> ${i.html('grupos.recibida_cerrado')}</span></p>
          <p class="aviso" id="aviso-fallo" role="status" tabindex="-1" hidden><span id="texto-fallo">${i.html('formularios.no_enviado')}</span> ${i.html('comun.llamanos', { telefono: htmlTelefono(ajustes.contacto.telefono) })}</p>
          <p class="nota">${i.html('grupos.datos')} <a href="privacidad.html">${i.html('reservar.politica')}</a></p>
        </form>
      </div>

      <div class="reserva-lateral">
        <section aria-labelledby="titulo-donde">
          <h2 id="titulo-donde">${i.html('comun.donde')}</h2>
${htmlDonde(ajustes, i)}
        </section>
      </div>
    </div>`;

const jsonldMigas = ({ bar }, { titulo }, ruta, i) => jsonld({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: bar.nombre, item: i.url('') },
    { '@type': 'ListItem', position: 2, name: i.campo(titulo).texto, item: i.url(ruta) },
  ],
});

// Título y descripción para los buscadores de cada una de las tres.
function metadatosDe(clave, { bar, contacto }, foto, i) {
  const valores = { bar: bar.nombre, localidad: bar.localidad, calle: bar.calle, telefono: contacto.telefono };
  return { ruta: PAGINAS[clave].fichero, titulo: i.t(`buscadores.${clave}_titulo`, valores), descripcion: i.t(`buscadores.${clave}`, valores), foto };
}

const paginaGrupos = (ajustes, pagina, hoy, i) =>
  armazon(ajustes, i, {
    metadatos: metadatosDe('grupos', ajustes, fotoParaRedes(pagina, i), i),
    datos: jsonldMigas(ajustes, pagina, PAGINAS.grupos.fichero, i),
    scripts: ['grupos'],
    contenido: juntar(
      htmlCabecera(pagina, i),
      htmlFoto(pagina, i),
      htmlOfertas('menus', i.html('grupos.menus'), pagina.menus, i, i.html('grupos.por_persona')),
      htmlApartado('condiciones', i.html('grupos.condiciones'), pagina.condiciones, i),
      htmlFormulario(ajustes, pagina, i),
    ),
  });

// ---------- Agenda y noticias ----------
// El año va siempre: así la página no cambia sola el 1 de enero.
function htmlEntrada({ tipo, titulo, texto, imagen, imagen_alt: descripcion, fecha, hora }, i) {
  const semana = fecha && escapar(i.diaDeLaSemana(fecha));
  const alt = i.campo(descripcion);
  const cuando = tipo === 'evento'
    ? `          <time class="entrada-fecha" datetime="${conZona(fecha, hora)}"><strong>${Number(fecha.slice(8))}</strong> <span>${escapar(i.mesYAno(fecha))}</span> <span>${semana[0].toUpperCase()}${semana.slice(1)}, ${hora}</span></time>`
    : `          <p class="entrada-fecha">${i.html('agenda.noticia')}</p>`;
  const medidas = imagen && medidasFoto(imagen);
  return [
    `        <li class="entrada${imagen ? ' con-foto' : ''}" data-entrada>`,
    cuando,
    '          <div class="entrada-texto">',
    `            ${con('h2', titulo, i)}`,
    enParrafos(i.campo(texto)).replace(/^/gm, '    '),
    '          </div>',
    imagen ? `          <img class="foto" src="${escapar(i.recurso(imagen))}" alt="${escapar(alt.texto)}"${alt.marca} width="${medidas.ancho}" height="${medidas.alto}" loading="lazy" decoding="async">` : '',
    '        </li>',
  ].filter(Boolean).join('\n');
}

const jsonldEventos = ({ bar }, eventos, i) => (eventos.length ? jsonld({
  '@context': 'https://schema.org',
  '@graph': eventos.map(({ titulo, texto, fecha, hora, imagen }) => ({
    '@type': 'Event',
    name: i.campo(titulo).texto,
    description: i.campo(texto).texto,
    startDate: conZona(fecha, hora),
    ...(imagen && { image: `${DOMINIO}/${imagen}` }),
    location: { '@type': 'Place', name: bar.nombre, address: direccionPostal(bar) },
  })),
}) : '');

const htmlMesaHoy = (ajustes, i) => `    <section class="mesa-hoy" aria-labelledby="titulo-mesa">
      <div class="contenedor">
        <h2 id="titulo-mesa" data-entrada>${i.html('comun.mesa_hoy')}</h2>
        <p data-entrada>${i.html('comun.mesa_hoy_texto')}</p>
        <div class="mesa-hoy-acciones" data-entrada>
          <a class="boton boton-negro" href="reservar.html">${i.html('comun.reservar_mesa')}</a>
${htmlLlamar(ajustes, i)}
        </div>
      </div>
    </section>`;

const paginaAgenda = (ajustes, pagina, hoy, i) => {
  const entradas = entradasVigentes(pagina.entradas, hoy);
  return armazon(ajustes, i, {
    metadatos: metadatosDe('agenda', ajustes, fotoBarra(i), i),
    datos: jsonldEventos(ajustes, entradas.filter((e) => e.tipo === 'evento'), i),
    scripts: [],
    contenido: juntar(
      htmlCabecera(pagina, i),
      entradas.length ? ['    <div class="agenda contenedor">', '      <ul role="list">', ...entradas.map((e) => htmlEntrada(e, i)), '      </ul>', '    </div>'].join('\n')
        : `    <div class="agenda contenedor">\n      <p class="agenda-vacia">${i.html('agenda.vacia')}</p>\n    </div>`,
      htmlMesaHoy(ajustes, i),
    ),
  });
};

// ---------- Bonos regalo ----------
// Informativa: no se venden en la web, así que tampoco van como productos en los datos para buscadores.
const paginaBonos = (ajustes, pagina, hoy, i) =>
  armazon(ajustes, i, {
    metadatos: metadatosDe('bonos', ajustes, fotoParaRedes(pagina, i), i),
    scripts: [],
    contenido: juntar(
      htmlCabecera(pagina, i),
      htmlFoto(pagina, i),
      htmlOfertas('bonos', i.html('bonos.los_bonos'), pagina.bonos, i),
      htmlApartado('como', i.html('bonos.como'), pagina.como, i),
      htmlApartado('condiciones', i.html('grupos.condiciones'), pagina.condiciones, i),
      `    <section class="apartado pagina-contacto contenedor" aria-labelledby="titulo-donde" data-entrada>
      <h2 id="titulo-donde">${i.html('bonos.ven')}</h2>
      <div>
${htmlDonde(ajustes, i)}
        <a class="boton boton-principal" href="${enlaceTelefono(ajustes.contacto.telefono)}">${i.html('comun.llamar')}</a>
      </div>
    </section>`,
    ),
  });

// ---------- Todas ----------
const ESCRIBIR = { grupos: paginaGrupos, agenda: paginaAgenda, bonos: paginaBonos };
const escribirPagina = (clave, paginas, ajustes, hoy, i) =>
  conEnlaces(ESCRIBIR[clave](ajustes, paginas[clave], hoy, i), PAGINAS[clave].fichero, paginas, i);

// { 'grupos.html': texto o null si está apagada, ..., 'sitemap.xml': texto }. "hoy" es la fecha en el bar.
export const generarPropias = (paginas, ajustes, hoy, i = CASTELLANO) => ({
  ...Object.fromEntries(Object.entries(PAGINAS).map(([clave, { fichero }]) =>
    [fichero, estaEncendida(paginas, clave) ? escribirPagina(clave, paginas, ajustes, hoy, i) : null])),
  [SITEMAP]: xmlSitemap(paginas, i),
});

// Quita de la agenda publicada lo que ha caducado. Se puede ejecutar las veces que haga falta: si no ha caducado nada, no
// escribe. Lo hacen el servidor, al arrancar y cada hora, y enviar-pendientes.mjs. Devuelve si la ha cambiado.
export function ponerAgendaAlDia(almacen, instante = new Date()) {
  const paginas = validarPaginas(almacen.leerPropias());
  if (!estaEncendida(paginas, 'agenda')) return false;
  const ajustes = validarPublicos(almacen.leerAjustes());
  const conOtros = ajustes.idiomas.euskera;
  const idiomas = conOtros ? [crearIdioma('es', { conOtros }), crearIdioma('eu', { conOtros, correcciones: almacen.leerEuskera().textos })] : [CASTELLANO];
  const { fecha } = ahoraEnElBar(instante);
  return idiomas.map((i) => {
    const fichero = `${i.carpeta}${PAGINAS.agenda.fichero}`;
    const antes = almacen.leerPaginas([fichero])[fichero];
    if (antes === null) return false;
    const nueva = escribirPagina('agenda', paginas, ajustes, fecha, i);
    const conSaltos = antes.includes('\r\n') ? nueva.replaceAll('\n', '\r\n') : nueva;
    if (conSaltos === antes) return false;
    almacen.guardarPagina(fichero, conSaltos);
    return true;
  }).some(Boolean);
}
