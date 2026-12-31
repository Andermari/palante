// Comprueba la versión en euskera entera, sin encenderla ni escribir nada: genera la web en memoria con los dos idiomas y mira que
// en eu/ no quede castellano, que cada página enlace con su gemela y que no haya enlaces ni ficheros rotos.
//
//   node tools/comprobar-euskera.mjs             (desde la raíz del repo)
//   node tools/comprobar-euskera.mjs --lista     enseña también los textos con palabras que parecen castellanas, para mirarlos a mano
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { generarPaginas, paginasDe } from './generar-sitio.mjs';
import { DOMINIO } from './lib/html.mjs';
import { CLAVES, textoFijo } from './lib/idiomas.mjs';
import { verTraducciones } from './lib/traducciones.mjs';
import { validarPublicos } from './lib/ajustes.mjs';

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', 'web');
const leer = (nombre) => JSON.parse(readFileSync(join(WEB, 'data', `${nombre}.json`), 'utf8'));

// Las tres páginas que se apagan, con algo escrito: si están apagadas, no se podrían mirar.
const doble = (es, eu) => ({ es, eu });
const DE_MUESTRA = {
  grupos: {
    visible: true, titulo: doble('Celebrad aquí', 'Ospatu hemen'), presentacion: doble('Venid juntos.', 'Etorri elkarrekin.'),
    imagen: 'img/galeria/8.webp', imagen_alt: doble('Un plato', 'Plater bat'), condiciones: doble('Con reserva.', 'Erreserbarekin.'), minimo: 10,
    menus: [{ id: 'm', nombre: doble('Menú uno', 'Lehen menua'), precio: 32, incluye: doble('Pan\nVino', 'Ogia\nArdoa'), minimo: 12, nota: 'Nota que falta por traducir' }],
  },
  agenda: {
    visible: true, titulo: doble('Qué hacemos', 'Zer egiten dugun'), presentacion: doble('Próximos días.', 'Hurrengo egunak.'),
    entradas: [{
      id: 'e', tipo: 'evento', titulo: doble('Música', 'Musika'), texto: doble('En la barra.', 'Barran.'), imagen: null, imagen_alt: '', fecha: '2027-01-09',
      hora: '20:00', visible_hasta: '', creada: '2026-12-01T10:00:00.000Z',
    }],
  },
  bonos: {
    visible: true, titulo: doble('Regala una comida', 'Oparitu bazkari bat'), presentacion: doble('Para quien quieras.', 'Nahi duzunarentzat.'),
    imagen: 'img/galeria/8.webp', imagen_alt: doble('Un plato', 'Plater bat'), como: doble('Pídelo en la barra.', 'Eskatu barran.'), condiciones: '',
    bonos: [{ id: 'b', nombre: doble('Para dos', 'Birentzat'), precio: 50, incluye: doble('Cena', 'Afaria') }],
  },
};
const ajustes = { ...leer('ajustes'), idiomas: { euskera: true } };
// Datos inventados, para que salga también el aviso legal. El NIF es el de ejemplo de siempre.
ajustes.legal = { titular: 'Titular De Muestra', nif: '12345678Z', domicilio: 'Zumardia 1', email: 'legal@ejemplo.com', registro: 'Tomo 1' };
const dia = { cerrado: false, comida: { abre: '13:00', cierra: '16:00' }, cena: { abre: '20:00', cierra: '23:30' } };
ajustes.horario ??= { lunes: { cerrado: true }, martes: { ...dia, cena: null }, miercoles: dia, jueves: dia, viernes: dia, sabado: dia, domingo: dia };
const carta = leer('carta');
// Un plato revisado, para que salga también el filtro de alérgenos.
carta.categorias[0].platos[0] = { ...carta.categorias[0].platos[0], alergenos: ['gluten', 'huevo'], revisado: true };
// Dos sugerencias para el día que se genera: una entera en euskera y otra sin él.
const sugerencia = (id, nombre, descripcion) => ({ id, nombre, descripcion, precio: 24, alergenos: ['pescado'], revisado: true, desde: '2027-01-02', hasta: '2027-01-02', dias: null });
const sugerencias = [sugerencia('s1', doble('Rodaballo', 'Erreboiloa'), doble('A la brasa.', 'Txingarretan.')), sugerencia('s2', 'Sugerencia que falta por traducir', '')];
const partes = { carta, galeria: leer('galeria'), textos: leer('textos'), paginas: DE_MUESTRA, euskera: leer('euskera'), sugerencias };
const originales = Object.fromEntries(paginasDe(carta).map((p) => [p, existsSync(join(WEB, p)) ? readFileSync(join(WEB, p), 'utf8') : null]));
const paginas = generarPaginas({ ...partes, ajustes }, originales, '2027-01-02');
const deEuskera = Object.keys(paginas).filter((p) => p.startsWith('eu/') && p.endsWith('.html'));

// ---------- Texto que se ve ----------
const VACIAS = ['meta', 'link', 'img', 'input', 'br', 'path', 'circle'];
const CON_TEXTO = ['alt', 'aria-label', 'placeholder', 'title'];
const desescapar = (t) => t.replace(/&(amp|lt|gt|quot|#39);/g, (_, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[e]);
const atributo = (etiqueta, nombre) => new RegExp(`\\s${nombre}="([^"]*)"`).exec(etiqueta)?.[1];

// Los trozos de texto de una página, con el idioma en el que dice estar cada uno.
function textosDe(html) {
  const pila = [];
  const textos = [];
  const apuntar = (texto, idioma) => { if (/\p{L}{2}/u.test(texto)) textos.push({ texto: desescapar(texto).replace(/\s+/g, ' ').trim(), idioma }); };
  for (const [, comentario, json, etiqueta, texto] of html.matchAll(/(<!--[^]*?-->|<!doctype[^>]*>)|<script type="application\/ld\+json">([^]*?)<\/script>|(<[^>]+>)|([^<]+)/g)) {
    const idioma = pila.at(-1)?.idioma ?? '';
    if (json) JSON.parse(json, (clave, v) => { if (['name', 'description', 'servesCuisine', 'award'].includes(clave)) [v].flat().forEach((t) => apuntar(t, 'eu')); return v; });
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
// Los que solo son un dato, como "{evitados}.", o se escriben igual en los dos idiomas no dicen nada.
const castellano = verTraducciones(partes, contexto)
  .filter((t) => t.es !== t.eu && /\p{L}{3}/u.test(t.es.replace(/\{[a-z_]+\}/g, '')))
  .map((t) => ({ id: t.id, expresion: enExpresion(t.es) }));
const igualEnLosDos = new Set(CLAVES.filter((c) => textoFijo('es', c) === textoFijo('eu', c)).map((c) => textoFijo('es', c)));

caso(`las ${deEuskera.length} páginas de eu/ no llevan ningún texto del castellano, salvo lo marcado con lang="es"`, () => {
  const colados = deEuskera.flatMap((pagina) => textosDe(paginas[pagina])
    .filter(({ idioma, texto }) => idioma === 'eu' && !igualEnLosDos.has(texto))
    .flatMap(({ texto }) => castellano.filter((c) => c.expresion.test(texto)).map((c) => `${pagina}: "${texto}" (${c.id})`)));
  assert.deepEqual([...new Set(colados)], []);
});
caso('lo que falta por traducir sale en castellano y marcado, nunca vacío', () => {
  const sinTraducir = textosDe(paginas['eu/grupos.html']).filter((t) => t.idioma === 'es').map((t) => t.texto);
  assert.ok(sinTraducir.includes('Nota que falta por traducir'));
  for (const pagina of ['eu/carta.html', 'eu/index.html']) {
    assert.ok(textosDe(paginas[pagina]).some((t) => t.idioma === 'eu' && t.texto === 'Erreboiloa'), pagina);
    assert.ok(textosDe(paginas[pagina]).some((t) => t.idioma === 'es' && t.texto === 'Sugerencia que falta por traducir'), pagina);
  }
  for (const pagina of deEuskera) assert.ok(!/<(h1|h2|h3|p|a|li|span|button|label|legend)>\s*<\/\1>/.test(paginas[pagina].replace(/<p id="texto-completo"><\/p>/, '')), pagina);
});

// ---------- Gemelas ----------
const rutaDe = (url) => (url === `${DOMINIO}/` ? 'index.html' : url === `${DOMINIO}/eu/` ? 'eu/index.html' : url.replace(`${DOMINIO}/`, ''));
const enlacesDe = (html) => Object.fromEntries([...html.matchAll(/<link rel="alternate" hreflang="([\w-]+)" href="([^"]+)">/g)].map(([, idioma, url]) => [idioma, rutaDe(url)]));
caso('hreflang: cada página nombra a las dos, y las dos lo dicen igual', () => {
  for (const eu of deEuskera.filter((p) => p !== 'eu/404.html')) {
    const es = eu.replace('eu/', '');
    const esperado = { es, eu, 'x-default': es };
    assert.deepEqual(enlacesDe(paginas[eu]), esperado, eu);
    assert.deepEqual(enlacesDe(paginas[es]), esperado, es);
    assert.ok(paginas[eu].includes('<html lang="eu">') && paginas[es].includes('<html lang="es">'));
    // El selector lleva a la gemela en los dos sentidos.
    const selector = (pagina) => posix.join(posix.dirname(pagina), /<div class="idiomas"[^]*?href="([^"]+)"/.exec(paginas[pagina])[1]);
    assert.deepEqual([selector(es), selector(eu)], [eu, es]);
    // Lo que no va a los buscadores en castellano, tampoco en euskera.
    assert.equal(/name="robots" content="noindex/.test(paginas[eu]), /name="robots" content="noindex/.test(paginas[es]), eu);
    const canonica = /rel="canonical" href="([^"]+)"/.exec(paginas[eu])?.[1];
    if (canonica) assert.ok(canonica.startsWith(`${DOMINIO}/eu/`), eu);
  }
});
caso('mapa del sitio: las dos versiones de cada página indexable, con sus alternativas', () => {
  const urls = [...paginas['sitemap.xml'].matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => rutaDe(url));
  const indexables = Object.keys(paginas).filter((p) => p.endsWith('.html') && !/name="robots" content="noindex/.test(paginas[p]));
  assert.deepEqual([...urls].sort(), indexables.sort());
  assert.equal(paginas['sitemap.xml'].match(/<xhtml:link /g).length, urls.length * 3);
});

// ---------- Enlaces y ficheros ----------
caso('desde eu/ no hay enlaces rotos ni que se salgan al castellano, y todos los ficheros existen', () => {
  for (const pagina of deEuskera) {
    const html = paginas[pagina].replace(/<div class="idiomas"[^]*?<\/div>/, '');
    const srcset = [...html.matchAll(/srcset="([^"]+)"/g)].flatMap(([, s]) => s.split(', ').map((t) => t.split(' ')[0]));
    for (const ruta of [...[...html.matchAll(/\s(?:href|src)="([^"]+)"/g)].map(([, r]) => desescapar(r)), ...srcset]) {
      if (/^(https?:|tel:|mailto:|#)/.test(ruta)) continue;
      const destino = (ruta.startsWith('/') ? ruta.slice(1) : posix.join(posix.dirname(pagina), ruta)).split(/[?#]/)[0];
      if (destino === 'calendario.ics') continue; // La contesta el servidor.
      if (destino.endsWith('.html')) assert.ok(destino.startsWith('eu/') && paginas[destino], `${pagina} enlaza con ${ruta}`);
      else assert.ok(paginas[destino] || existsSync(join(WEB, destino)), `${pagina} pide ${ruta}`);
    }
  }
});

if (process.argv.includes('--lista')) {
  const parece = /(^|\s)(el|la|los|las|de|del|con|y|o|en|para|por|un|una|que|no|si|al|tu|más)(\s|$)/i;
  const vistos = new Set(deEuskera.flatMap((p) => textosDe(paginas[p]).filter((t) => t.idioma === 'eu' && parece.test(t.texto)).map((t) => t.texto)));
  console.log(`\nPara mirar a mano:\n${[...vistos].join('\n')}`);
}
console.log(`\n${total} comprobaciones, todas bien.`);
