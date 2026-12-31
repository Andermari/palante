// Comprueba los idiomas enteros, sin encenderlos ni escribir nada: genera la web en memoria con todos y mira que en eu/, en/ y fr/ no
// quede castellano, que cada página enlace con sus gemelas, que no haya enlaces ni ficheros rotos y qué pasa al apagar alguno.
//
//   node tools/comprobar-idiomas.mjs             (desde la raíz del repo)
//   node tools/comprobar-idiomas.mjs --lista     enseña también los textos con palabras que parecen castellanas, para mirarlos a mano
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generarPaginas, paginasDe } from './generar-sitio.mjs';
import { leerTraducciones } from './lib/almacen.mjs';
import { DOMINIO } from './lib/html.mjs';
import { CLAVES, textoFijo } from './lib/idiomas.mjs';
import { CODIGOS, IDIOMAS, TRADUCCIONES } from './lib/idiomas/lista.mjs';
import { verTraducciones } from './lib/traducciones.mjs';
import { validarPublicos } from './lib/ajustes.mjs';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');
const leer = (nombre) => JSON.parse(readFileSync(join(WEB, 'data', `${nombre}.json`), 'utf8'));

// Las tres páginas que se apagan, con algo escrito: si están apagadas, no se podrían mirar.
const doble = (es, eu, en, fr) => ({ es, eu: { texto: eu }, en: { texto: en }, fr: { texto: fr } });
const DE_MUESTRA = {
  grupos: {
    visible: true, titulo: doble('Celebrad aquí', 'Ospatu hemen', 'Celebrate here', 'Fêtez ici'), presentacion: doble('Venid juntos.', 'Etorri elkarrekin.', 'Come together.', 'Venez ensemble.'),
    imagen: 'img/galeria/8.webp', imagen_alt: doble('Un plato', 'Plater bat', 'A dish', 'Une assiette'), condiciones: doble('Con reserva.', 'Erreserbarekin.', 'With a booking.', 'Avec réservation.'), minimo: 10,
    menus: [{ id: 'm', nombre: doble('Menú uno', 'Lehen menua', 'Menu one', 'Premier menu'), precio: 32, incluye: doble('Pan\nVino', 'Ogia\nArdoa', 'Bread\nWine', 'Pain\nVin'), minimo: 12, nota: 'Nota que falta por traducir' }],
  },
  agenda: {
    visible: true, titulo: doble('Qué hacemos', 'Zer egiten dugun', 'What we do', 'Ce que nous faisons'), presentacion: doble('Próximos días.', 'Hurrengo egunak.', 'Coming days.', 'Prochains jours.'),
    entradas: [{
      id: 'e', tipo: 'evento', titulo: doble('Música', 'Musika', 'Music', 'Musique'), texto: doble('En la barra.', 'Barran.', 'At the bar.', 'Au comptoir.'), imagen: null, imagen_alt: '', fecha: '2027-01-09',
      hora: '20:00', visible_hasta: '', creada: '2026-12-01T10:00:00.000Z',
    }],
  },
  bonos: {
    visible: true, titulo: doble('Regala una comida', 'Oparitu bazkari bat', 'Give a meal', 'Offrez un repas'), presentacion: doble('Para quien quieras.', 'Nahi duzunarentzat.', 'For anyone you like.', 'Pour qui vous voulez.'),
    imagen: 'img/galeria/8.webp', imagen_alt: doble('Un plato', 'Plater bat', 'A dish', 'Une assiette'), como: doble('Pídelo en la barra.', 'Eskatu barran.', 'Ask at the bar.', 'Demandez au comptoir.'), condiciones: '',
    bonos: [{ id: 'b', nombre: doble('Para dos', 'Birentzat', 'For two', 'Pour deux'), precio: 50, incluye: doble('Cena', 'Afaria', 'Evening meal', 'Repas du soir') }],
  },
};
const ajustes = { ...leer('ajustes'), idiomas: Object.fromEntries(TRADUCCIONES.map((codigo) => [codigo, true])) };
// Datos inventados, para que salga también el aviso legal. El NIF es el de ejemplo de siempre.
ajustes.legal = { titular: 'Titular De Muestra', nif: '12345678Z', domicilio: 'Zumardia 1', email: 'legal@ejemplo.com', registro: 'Tomo 1' };
const dia = { cerrado: false, comida: { abre: '13:00', cierra: '16:00' }, cena: { abre: '20:00', cierra: '23:30' } };
ajustes.horario ??= { lunes: { cerrado: true }, martes: { ...dia, cena: null }, miercoles: dia, jueves: dia, viernes: dia, sabado: dia, domingo: dia };
const carta = leer('carta');
// Un plato revisado, para que salga también el filtro de alérgenos.
carta.categorias[0].platos[0] = { ...carta.categorias[0].platos[0], alergenos: ['gluten', 'huevo'], revisado: true };
// Dos sugerencias para el día que se genera: una traducida y otra sin traducir.
const sugerencia = (id, nombre, descripcion) => ({ id, nombre, descripcion, precio: 24, alergenos: ['pescado'], revisado: true, desde: '2027-01-02', hasta: '2027-01-02', dias: null });
const sugerencias = [sugerencia('s1', doble('Rodaballo', 'Erreboiloa', 'Turbot', 'Turbot sauvage'), doble('A la brasa.', 'Txingarretan.', 'Chargrilled.', 'À la braise.')), sugerencia('s2', 'Sugerencia que falta por traducir', '')];
const partes = { carta, galeria: leer('galeria'), textos: leer('textos'), paginas: DE_MUESTRA, traducciones: leerTraducciones(WEB), sugerencias };
const originales = Object.fromEntries(paginasDe(carta).map((p) => [p, existsSync(join(WEB, p)) ? readFileSync(join(WEB, p), 'utf8') : null]));
const generar = (idiomas) => generarPaginas({ ...partes, ajustes: { ...ajustes, idiomas } }, originales, '2027-01-02');
const paginas = generar(ajustes.idiomas);
const paginasEn = (codigo) => Object.keys(paginas).filter((p) => p.startsWith(`${codigo}/`) && p.endsWith('.html'));
const castellanas = Object.keys(paginas).filter((p) => p.endsWith('.html') && paginas[p] && !TRADUCCIONES.includes(p.split('/')[0]));

// ---------- Texto que se ve ----------
const VACIAS = ['meta', 'link', 'img', 'input', 'br', 'path', 'circle'];
const CON_TEXTO = ['alt', 'aria-label', 'placeholder', 'title'];
const desescapar = (t) => t.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);
const atributo = (etiqueta, nombre) => new RegExp(`\\s${nombre}="([^"]*)"`).exec(etiqueta)?.[1];

// Los trozos de texto de una página, con el idioma en el que dice estar cada uno.
function textosDe(html, propio) {
  const pila = [];
  const textos = [];
  const apuntar = (texto, idioma) => { if (/\p{L}{2}/u.test(texto)) textos.push({ texto: desescapar(texto).replace(/\s+/g, ' ').trim(), idioma }); };
  for (const [, comentario, json, etiqueta, texto] of html.matchAll(/(<!--[^]*?-->|<!doctype[^>]*>)|<script type="application\/ld\+json">([^]*?)<\/script>|(<[^>]+>)|([^<]+)/g)) {
    const idioma = pila.at(-1)?.idioma ?? '';
    if (json) JSON.parse(json, (clave, v) => { if (['name', 'description', 'servesCuisine', 'award'].includes(clave)) [v].flat().forEach((t) => apuntar(t, propio)); return v; });
    if (texto) apuntar(texto, idioma);
    if (!etiqueta) continue;
    if (etiqueta.startsWith('</')) {
      pila.pop();
      continue;
    }
    const nombre = /^<([\w-]+)/.exec(etiqueta)[1];
    const suyo = atributo(etiqueta, 'lang') ?? idioma;
    CON_TEXTO.forEach((a) => apuntar(atributo(etiqueta, a) ?? '', suyo));
    if (nombre === 'meta' && /(description|title|alt)"/.test(etiqueta)) apuntar(atributo(etiqueta, 'content') ?? '', suyo);
    if (!VACIAS.includes(nombre) && !etiqueta.endsWith('/>')) pila.push({ nombre, idioma: suyo });
  }
  assert.equal(pila.length, 0, 'etiquetas sin cerrar');
  return textos;
}

let total = 0;
function caso(nombre, comprobar) {
  comprobar();
  total += 1;
  console.log(`bien: ${nombre}`);
}

// ---------- Castellano que se ha colado ----------
const contexto = { emails: {}, ajustes: validarPublicos(ajustes) };
const enExpresion = (texto) => new RegExp(`^${texto.split(/\{[a-z_]+\}/).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.+')}$`);
for (const codigo of TRADUCCIONES) {
  const suyas = paginasEn(codigo);
  const traducciones = verTraducciones(codigo, partes, contexto);
  // Los que solo son un dato, como "{evitados}.", o se escriben igual en los dos idiomas no dicen nada.
  const castellano = traducciones
    .filter((t) => t.es !== t.texto && /\p{L}{3}/u.test(t.es.replace(/\{[a-z_]+\}/g, '')))
    .map((t) => ({ id: t.id, expresion: enExpresion(t.es) }));
  // Los que se quedan igual: nombres propios de la carta, "Total", "pintxos"... Se miran a mano con --lista.
  const iguales = new Set([...CLAVES.map((c) => [textoFijo('es', c), textoFijo(codigo, c)]), ...traducciones.map((t) => [t.es, t.texto])].filter(([es, suyo]) => es === suyo).map(([es]) => es));

  caso(`${codigo}: las ${suyas.length} páginas no llevan ningún texto del castellano, salvo lo marcado con lang="es"`, () => {
    const colados = suyas.flatMap((pagina) => textosDe(paginas[pagina], codigo)
      .filter(({ idioma, texto }) => idioma === codigo && !iguales.has(texto))
      .flatMap(({ texto }) => castellano.filter((c) => c.expresion.test(texto)).map((c) => `${pagina}: "${texto}" (${c.id})`)));
    assert.deepEqual([...new Set(colados)], []);
  });
  caso(`${codigo}: en la carta, las fotos y los textos no falta ninguna traducción`, () => {
    assert.deepEqual(traducciones.filter((t) => !t.texto && !/falta por traducir/.test(t.es)).map((t) => t.id), []);
  });
  caso(`${codigo}: lo que falta por traducir sale en castellano y marcado, nunca vacío`, () => {
    const sinTraducir = textosDe(paginas[`${codigo}/grupos.html`], codigo).filter((t) => t.idioma === 'es').map((t) => t.texto);
    assert.ok(sinTraducir.includes('Nota que falta por traducir'));
    for (const pagina of ['carta.html', 'index.html'].map((p) => `${codigo}/${p}`)) {
      const textos = textosDe(paginas[pagina], codigo);
      assert.ok(textos.some((t) => t.idioma === codigo && t.texto === sugerencias[0].nombre[codigo].texto), pagina);
      assert.ok(textos.some((t) => t.idioma === 'es' && t.texto === 'Sugerencia que falta por traducir'), pagina);
    }
    for (const pagina of suyas) assert.ok(!/<(h1|h2|h3|p|a|li|span|button|label|legend)>\s*<\/\1>/.test(paginas[pagina].replace(/<p id="texto-completo"><\/p>/, '')), pagina);
  });
}
caso('fr: delante de los signos dobles y dentro de las comillas, un espacio que no parte la línea', () => {
  const mal = paginasEn('fr').flatMap((p) => [...paginas[p].replace(/<(script|style)[^]*?<\/\1>|<!--[^]*?-->/g, '').matchAll(/>([^<]* [:;!?»€%][^<]*)</g)].map(([, t]) => `${p}: ${t.trim()}`));
  assert.deepEqual([...new Set(mal)], []);
});
caso('en: los precios llevan el signo delante y punto; en los demás, detrás y coma', () => {
  const precios = (pagina) => [...paginas[pagina].matchAll(/class="precio"[^>]*>([^<]+)</g)].map(([, p]) => p);
  assert.ok(precios('en/carta.html').every((p) => /^€\d+\.\d\d( \/ .+)?$/.test(p)));
  for (const pagina of ['carta.html', 'eu/carta.html', 'fr/carta.html']) assert.ok(precios(pagina).every((p) => /^\d+,\d\d\u00a0€( \/ .+)?$/.test(p)), pagina);
});

// ---------- Gemelas ----------
const rutaDe = (url) => url.replace(`${DOMINIO}/`, '').replace(/^((?:\w\w\/)?)$/, '$1index.html');
const enlacesDe = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([\w-]+)" href="([^"]+)">/g)].map(([, idioma, url]) => [idioma, rutaDe(url)]));
const enCarpeta = (codigo, pagina) => (codigo === 'es' ? pagina : `${codigo}/${pagina}`);
const desplegableDe = (pagina) => [.../<details class="idiomas">[^]*?<\/details>/.exec(paginas[pagina])[0].matchAll(/<a href="([^"]+)" lang="(\w+)" hreflang="(\w+)"([^>]*)>([^<]+)<\/a>/g)]
  .map(([, href, lang, hreflang, resto, nombre]) => ({ destino: posix.join(posix.dirname(pagina), href), lang, hreflang, actual: resto.includes('aria-current="true"'), nombre }));
caso('hreflang y desplegable: cada página nombra a las cuatro, y las cuatro lo dicen igual', () => {
  const conGemelas = castellanas.filter((p) => p !== '404.html');
  for (const es of conGemelas) {
    const cuatro = Object.fromEntries(CODIGOS.map((codigo) => [codigo, enCarpeta(codigo, es)]));
    for (const [codigo, pagina] of Object.entries(cuatro)) {
      const html = paginas[pagina];
      assert.deepEqual(enlacesDe(html), { ...cuatro, 'x-default': es }, pagina);
      assert.ok(html.includes(`<html lang="${codigo}">`), pagina);
      assert.deepEqual(desplegableDe(pagina), CODIGOS.map((c) => ({ destino: cuatro[c], lang: c, hreflang: c, actual: c === codigo, nombre: IDIOMAS[c].propio })), pagina);
      // Lo que no va a los buscadores en castellano, tampoco en los demás.
      assert.equal(/name="robots" content="noindex/.test(html), /name="robots" content="noindex/.test(paginas[es]), pagina);
      const canonica = /rel="canonical" href="([^"]+)"/.exec(html)?.[1];
      if (canonica) assert.ok(canonica.startsWith(`${DOMINIO}/${enCarpeta(codigo, '')}`) && (codigo !== 'es' || !/\/(eu|en|fr)\//.test(canonica)), pagina);
      const local = /og:locale" content="([^"]+)"/.exec(html)?.[1];
      if (local) {
        assert.equal(local, IDIOMAS[codigo].locale, pagina);
        assert.deepEqual([...html.matchAll(/og:locale:alternate" content="([^"]+)"/g)].map(([, l]) => l), CODIGOS.filter((c) => c !== codigo).map((c) => IDIOMAS[c].locale));
      }
    }
  }
  for (const codigo of TRADUCCIONES) assert.deepEqual(paginasEn(codigo).map((p) => p.slice(3)).sort(), [...castellanas].sort());
});
const urlsDelMapa = (web) => [...web['sitemap.xml'].matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => rutaDe(url));
caso('mapa del sitio: todas las versiones de cada página indexable, con sus alternativas', () => {
  const urls = urlsDelMapa(paginas);
  const indexables = Object.keys(paginas).filter((p) => p.endsWith('.html') && !/name="robots" content="noindex/.test(paginas[p]));
  assert.deepEqual([...urls].sort(), indexables.sort());
  assert.equal(paginas['sitemap.xml'].match(/<xhtml:link /g).length, urls.length * (CODIGOS.length + 1));
});

// ---------- Apagar y encender ----------
caso('con unos encendidos y otros apagados: solo existen las carpetas, los enlaces y las líneas de los encendidos', () => {
  for (let n = 0; n < 2 ** TRADUCCIONES.length; n += 1) {
    const si = TRADUCCIONES.filter((_, k) => n & (1 << k));
    const web = generar(Object.fromEntries(TRADUCCIONES.map((codigo) => [codigo, si.includes(codigo)])));
    const hay = [...new Set(Object.entries(web).filter(([p, html]) => html && TRADUCCIONES.includes(p.split('/')[0])).map(([p]) => p.split('/')[0]))];
    assert.deepEqual(hay, si);
    const { 'index.html': portada } = web;
    const [enlaces, nombres] = [Object.keys(enlacesDe(portada)), [...portada.matchAll(/hreflang="(\w+)"(?: aria-current="true"| rel="alternate")>/g)].map(([, c]) => c)];
    assert.deepEqual(enlaces, si.length ? ['es', ...si, 'x-default'] : []);
    assert.deepEqual(nombres, si.length ? ['es', ...si] : []);
    assert.equal(portada.includes('class="idiomas"'), si.length > 0);
    assert.deepEqual([...new Set(urlsDelMapa(web).map((p) => (TRADUCCIONES.includes(p.split('/')[0]) ? p.split('/')[0] : 'es')))], ['es', ...si]);
  }
});

// ---------- Enlaces y ficheros ----------
caso('no hay enlaces rotos ni que se salgan a otro idioma, y todos los ficheros existen', () => {
  for (const codigo of CODIGOS) {
    for (const pagina of codigo === 'es' ? castellanas : paginasEn(codigo)) {
      const html = paginas[pagina].replace(/<details class="idiomas">[^]*?<\/details>/, '');
      const srcset = [...html.matchAll(/srcset="([^"]+)"/g)].flatMap(([, s]) => s.split(', ').map((t) => t.split(' ')[0]));
      for (const ruta of [...[...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map(([, r]) => desescapar(r)), ...srcset]) {
        if (/^(https?:|tel:|mailto:|#)/.test(ruta)) continue;
        const destino = (ruta.startsWith('/') ? ruta.slice(1) : posix.join(posix.dirname(pagina), ruta)).split(/[?#]/)[0];
        if (destino === 'calendario.ics') continue; // La contesta el servidor.
        if (destino.endsWith('.html')) assert.ok((codigo === 'es' ? castellanas : paginasEn(codigo)).includes(destino) && paginas[destino], `${pagina} enlaza con ${ruta}`);
        else assert.ok(paginas[destino] || existsSync(join(WEB, destino)), `${pagina} pide ${ruta}`);
      }
    }
  }
});

if (process.argv.includes('--lista')) {
  const parece = /(^|\s)(el|la|los|las|de|del|con|y|o|en|para|por|un|una|que|no|si|al|tu|más)(\s|$)/i;
  for (const codigo of TRADUCCIONES) {
    const vistos = new Set(paginasEn(codigo).flatMap((p) => textosDe(paginas[p], codigo).filter((t) => t.idioma === codigo && parece.test(t.texto)).map((t) => t.texto)));
    const iguales = verTraducciones(codigo, partes, contexto).filter((t) => t.es === t.texto && /\p{L}{3}/u.test(t.es)).map((t) => t.es);
    console.log(`\nPara mirar a mano en ${codigo}:\n${[...vistos].join('\n')}\n  Iguales que en castellano: ${[...new Set(iguales)].join(' | ')}`);
  }
}
console.log(`\n${total} comprobaciones, todas bien.`);
