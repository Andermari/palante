'use strict';

/* Página de carta: lee data/carta.json y pinta las categorías y los platos.
   Los datos se escriben siempre con textContent, nunca con innerHTML: así, un
   nombre de plato con símbolos raros se ve como texto y no se ejecuta. */

const IDIOMA = 'es';
const URL_CARTA = 'data/carta.json';

const nav = document.getElementById('carta-categorias');
const contenedor = document.getElementById('carta-secciones');
const estado = document.getElementById('carta-estado');
const buscador = document.getElementById('buscar');

/* Una entrada por categoría: { seccion, enlace, platos: [{ nodo, texto }] } */
let categorias = [];


/* ---------- Ayudas ---------- */

/* Devuelve el texto en el idioma actual o, si falta, en castellano. */
function traducir(textos) {
  if (!textos) return '';
  return textos[IDIOMA] || textos.es || '';
}

/* Crea un elemento con su clase y su texto. */
function crear(etiqueta, clase, texto) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (texto) nodo.textContent = texto;
  return nodo;
}

/* Minúsculas y sin acentos: "Jamón" pasa a "jamon". */
function normalizar(texto) {
  return texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

/* 1.9 pasa a "1,90 €"; con formato, "3,50 € / copa". */
function formatearPrecio(plato, moneda) {
  const precio = new Intl.NumberFormat('es-ES', { style: 'currency', currency: moneda }).format(plato.precio);
  const formato = traducir(plato.formato);
  return formato ? `${precio} / ${formato}` : precio;
}

function mostrarEstado(...parrafos) {
  estado.replaceChildren(...parrafos);
}


/* ---------- Pintar la carta ---------- */

function crearPlato(plato, moneda) {
  const nombre = traducir(plato.nombre);
  const descripcion = traducir(plato.descripcion);
  const agotado = plato.disponible === false;

  const nodo = crear('li', agotado ? 'plato plato--agotado' : 'plato');
  const texto = crear('div', 'plato__texto');
  texto.append(crear('p', 'plato__nombre', nombre));
  if (descripcion) texto.append(crear('p', 'plato__descripcion', descripcion));
  nodo.append(texto, crear('p', 'plato__precio', agotado ? 'Agotado' : formatearPrecio(plato, moneda)));

  return { nodo, texto: normalizar(`${nombre} ${descripcion}`) };
}

function crearCategoria(categoria, moneda) {
  const nombre = traducir(categoria.nombre);

  const titulo = crear('h2', 'titulo-seccion', nombre);
  titulo.id = `titulo-${categoria.id}`;

  const platos = categoria.platos.map((plato) => crearPlato(plato, moneda));
  const lista = crear('ul', 'platos');
  lista.setAttribute('role', 'list'); // Safari deja de anunciar la lista al quitarle las viñetas
  lista.append(...platos.map((plato) => plato.nodo));

  const seccion = crear('section', 'seccion');
  seccion.id = categoria.id;
  seccion.setAttribute('aria-labelledby', titulo.id);
  seccion.append(titulo, lista);

  const enlace = crear('a', '', nombre);
  enlace.href = `#${categoria.id}`;

  return { seccion, enlace, platos };
}

function pintarCarta(carta) {
  categorias = carta.categorias.map((categoria) => crearCategoria(categoria, carta.moneda));
  contenedor.replaceChildren(...categorias.map((categoria) => categoria.seccion));
  nav.replaceChildren(...categorias.map((categoria) => categoria.enlace));
  nav.hidden = false;
}


/* ---------- Buscador ---------- */

function filtrar() {
  const palabras = normalizar(buscador.value).split(/\s+/);
  let hayPlatos = false;

  for (const { seccion, enlace, platos } of categorias) {
    let visibles = 0;
    for (const plato of platos) {
      const coincide = palabras.every((palabra) => plato.texto.includes(palabra));
      plato.nodo.hidden = !coincide;
      if (coincide) visibles += 1;
    }
    seccion.hidden = visibles === 0;
    enlace.hidden = visibles === 0;
    if (visibles > 0) hayPlatos = true;
  }

  if (hayPlatos) mostrarEstado();
  else mostrarEstado(crear('p', '', 'No hay platos que coincidan'));
}


/* ---------- Categoría visible ---------- */

function marcarCategoria(activa) {
  for (const { enlace } of categorias) {
    if (enlace === activa.enlace) enlace.setAttribute('aria-current', 'true');
    else enlace.removeAttribute('aria-current');
  }
}

function vigilarCategorias() {
  const enPantalla = new Set();
  let pieVisible = false;
  let fijada = false; // true tras pulsar un enlace, hasta que la persona vuelve a desplazarse

  function actualizar() {
    if (fijada) return;
    const visibles = categorias.filter((categoria) => !categoria.seccion.hidden);
    if (visibles.length === 0) return;
    // La última categoría es corta y no llega arriba: al ver el pie, se marca ella.
    const alFinal = pieVisible && window.scrollY > 0;
    const activa = alFinal
      ? visibles[visibles.length - 1]
      : visibles.find((categoria) => enPantalla.has(categoria.seccion));
    if (activa) marcarCategoria(activa);
  }

  // Solo cuenta la franja entre el 10 % y el 30 % de la altura de la ventana.
  const observador = new IntersectionObserver((entradas) => {
    for (const entrada of entradas) {
      if (entrada.isIntersecting) enPantalla.add(entrada.target);
      else enPantalla.delete(entrada.target);
    }
    actualizar();
  }, { rootMargin: '-10% 0px -70% 0px' });

  const observadorPie = new IntersectionObserver(([entrada]) => {
    pieVisible = entrada.isIntersecting;
    actualizar();
  }, { threshold: 0.9 });

  for (const categoria of categorias) {
    observador.observe(categoria.seccion);
    categoria.enlace.addEventListener('click', () => {
      fijada = true;
      marcarCategoria(categoria);
    });
  }
  observadorPie.observe(document.querySelector('.pie'));

  for (const evento of ['wheel', 'touchmove', 'keydown', 'pointerdown']) {
    window.addEventListener(evento, () => {
      if (!fijada) return;
      fijada = false;
      actualizar();
    }, { passive: true });
  }

  marcarCategoria(categorias[0]);
}


/* ---------- Mesa y menú ---------- */

/* Con ?mesa=7 en la dirección (el QR de cada mesa) muestra "Mesa 7".
   Solo admite letras y números cortos, para que nadie cuele otro texto. */
function mostrarMesa() {
  const mesa = new URLSearchParams(window.location.search).get('mesa');
  if (!mesa || !/^[a-z0-9]{1,4}$/i.test(mesa)) return;
  const nodo = document.getElementById('mesa');
  nodo.textContent = `Mesa ${mesa}`;
  nodo.hidden = false;
}

function prepararMenu() {
  const boton = document.querySelector('.boton-menu');
  const menu = document.getElementById('menu-movil');

  function abrir(abierto) {
    boton.setAttribute('aria-expanded', String(abierto));
    menu.hidden = !abierto;
  }

  boton.addEventListener('click', () => abrir(menu.hidden));
  document.addEventListener('keydown', (evento) => {
    if (evento.key !== 'Escape' || menu.hidden) return;
    abrir(false);
    boton.focus();
  });
}


/* ---------- Arranque ---------- */

async function cargarCarta() {
  mostrarEstado(crear('p', '', 'Cargando la carta...'));
  try {
    const respuesta = await fetch(URL_CARTA);
    if (!respuesta.ok) throw new Error(`HTTP ${respuesta.status}`);
    pintarCarta(await respuesta.json());
  } catch (error) {
    console.error('No se ha podido cargar la carta:', error);
    const aviso = [crear('p', 'estado__error', 'No se ha podido cargar la carta. Recarga la página para volver a intentarlo.')];
    // Esta pista es solo para quien desarrolla: un cliente nunca abre la página con file://
    if (location.protocol === 'file:') {
      aviso.push(crear('p', '', 'Has abierto el fichero directamente (file://). Así no funciona: hace falta un servidor local.'));
    }
    mostrarEstado(...aviso);
    return;
  }

  filtrar(); // aplica lo que ya se hubiera escrito en el buscador y quita "Cargando"
  buscador.addEventListener('input', filtrar);
  vigilarCategorias();

  // Si la dirección trae #vinos, la sección no existía al abrir la página: se va ahora.
  const destino = categorias.find(({ seccion }) => `#${seccion.id}` === window.location.hash);
  if (destino) destino.seccion.scrollIntoView();
}

mostrarMesa();
prepararMenu();
cargarCarta();
