// Carta: pestañas y filtro de alérgenos.
// Marca la pestaña de la categoría que se está viendo. Sin este fichero las pestañas siguen funcionando como enlaces a cada categoría.
(() => {
  const lista = document.querySelector('.pestanas-lista');
  if (!lista || !('IntersectionObserver' in window)) return;

  const pestanas = [...lista.querySelectorAll('a')];
  const secciones = pestanas.map((p) => document.getElementById(p.hash.slice(1)));
  const pie = document.querySelector('.pie');
  const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');

  const enPantalla = new Set();
  let finDePagina = false;
  let espera = 0; // Distinto de 0 mientras la página se desplaza por haber pulsado una pestaña.

  function marcar(pestana) {
    if (!pestana || pestana.hasAttribute('aria-current')) return;
    pestanas.forEach((p) => p.removeAttribute('aria-current'));
    pestana.setAttribute('aria-current', 'true');
    // En móvil no caben todas: la activa se lleva al centro de la barra.
    lista.scrollTo({
      left: pestana.offsetLeft - (lista.clientWidth - pestana.offsetWidth) / 2,
      behavior: menosMovimiento.matches ? 'auto' : 'smooth',
    });
  }

  function actualizar() {
    if (espera) return;
    // Al final de la página la última categoría puede no llegar arriba; se marca igualmente.
    if (finDePagina) marcar(pestanas.at(-1));
    // Entre dos categorías no hay ninguna en la franja y se queda marcada la anterior.
    else marcar(pestanas[secciones.findIndex((s) => enPantalla.has(s))]);
  }

  // Franja de lectura: desde un poco por debajo de las pestañas pegadas hasta media pantalla.
  // En el teléfono las pestañas van debajo de la cabecera, que también se queda arriba: la franja empieza más abajo.
  const cabecera = document.querySelector('.cabecera');
  let observador;
  function observar() {
    observador?.disconnect();
    enPantalla.clear();
    const tapado = 120 + (window.getComputedStyle(cabecera).position === 'sticky' ? cabecera.offsetHeight : 0);
    observador = new IntersectionObserver((entradas) => {
      entradas.forEach((e) => (e.isIntersecting ? enPantalla.add(e.target) : enPantalla.delete(e.target)));
      actualizar();
    }, { rootMargin: `-${tapado}px 0px -50% 0px` });
    secciones.forEach((s) => s && observador.observe(s));
  }
  observar();
  window.matchMedia('(max-width: 767.98px)').addEventListener('change', observar);

  if (pie) {
    new IntersectionObserver(([e]) => {
      finDePagina = e.intersectionRatio > 0.95;
      actualizar();
    }, { threshold: [0.95, 1] }).observe(pie);
  }

  // Al pulsar se marca ya la elegida, sin pasar por las intermedias durante el desplazamiento.
  function esperarQuietud() {
    clearTimeout(espera);
    espera = setTimeout(() => {
      espera = 0;
      if (!finDePagina) actualizar();
    }, 200);
  }
  lista.addEventListener('click', (e) => {
    const pestana = e.target.closest('a');
    if (!pestana || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    marcar(pestana);
    esperarQuietud();
  });
  window.addEventListener('scroll', () => { if (espera) esperarQuietud(); }, { passive: true });

  marcar(pestanas[0]);
})();

// Filtro de alérgenos. Solo está en la página si el bar ha revisado algún plato, y sin este fichero no se enseña.
// Nunca esconde un plato ni da por seguro uno sin revisar: atenúa los que contienen algo de lo elegido y etiqueta los dos.
(() => {
  const filtro = document.getElementById('filtro');
  if (!filtro) return;

  const GUARDADO = 'palante-evitar'; // En esta pestaña del navegador; al cerrarla se olvida.
  const casillas = [...filtro.querySelectorAll('input')];
  const resumen = filtro.querySelector('[role="status"]');
  const platos = [...document.querySelectorAll('.plato')];

  function recordar(elegidos) {
    try {
      if (elegidos.length) sessionStorage.setItem(GUARDADO, elegidos.join(' '));
      else sessionStorage.removeItem(GUARDADO);
    } catch {
      // Sin permiso para guardar: el filtro funciona igual, pero no se recuerda.
    }
  }
  function recordados() {
    try {
      return (sessionStorage.getItem(GUARDADO) ?? '').split(' ');
    } catch {
      return [];
    }
  }

  const decir = (clave, valores) => window.decir(`filtro.${clave}`, valores); // De js/comun.js.
  const nombreDe = (casilla) => casilla.parentElement.textContent.trim();
  const juntar = (nombres) => (nombres.length > 1 ? decir('lista', { primeros: nombres.slice(0, -1).join(', '), ultimo: nombres.at(-1) }) : nombres[0]);
  const contar = (n, uno, varios) => decir(n === 1 ? uno : varios, { n });

  function etiquetar(plato, texto) {
    let nota = plato.querySelector('.nota-filtro');
    if (!texto) {
      nota?.remove();
      return;
    }
    if (!nota) {
      nota = document.createElement('p');
      nota.className = 'nota-filtro';
      plato.firstElementChild.append(nota);
    }
    nota.textContent = texto;
  }

  function aplicar() {
    const elegidas = casillas.filter((c) => c.checked);
    let evitados = 0;
    let sinRevisar = 0;
    for (const plato of platos) {
      const revisado = plato.dataset.alergenos !== undefined;
      const suyos = (plato.dataset.alergenos ?? '').split(' ');
      const tiene = elegidas.filter((c) => suyos.includes(c.value)).map(nombreDe);
      const dudoso = elegidas.length > 0 && !revisado;
      evitados += tiene.length ? 1 : 0;
      sinRevisar += dudoso ? 1 : 0;
      plato.classList.toggle('evitado', tiene.length > 0);
      etiquetar(plato, tiene.length ? decir('contiene', { cuales: juntar(tiene) }) : dudoso ? decir('sin_revisar') : '');
    }
    recordar(elegidas.map((c) => c.value));
    if (!elegidas.length) {
      resumen.replaceChildren();
      return;
    }
    const quedan = platos.length - evitados - sinRevisar;
    const losQueTienen = elegidas.length > 1 ? contar(evitados, 'contiene_alguno', 'contienen_alguno') : contar(evitados, 'lo_contiene', 'lo_contienen');
    const quitar = document.createElement('button');
    quitar.type = 'button';
    quitar.textContent = decir('quitar');
    quitar.addEventListener('click', () => {
      for (const casilla of casillas) casilla.checked = false;
      aplicar();
      filtro.querySelector('summary').focus();
    });
    resumen.replaceChildren(
      `${decir(quedan === 1 ? 'queda' : 'quedan', { cuales: juntar(elegidas.map(nombreDe)), quedan, total: contar(platos.length, 'plato', 'platos') })} `
      + `${decir(sinRevisar ? 'resumen_con_dudas' : 'resumen', { evitados: losQueTienen, dudosos: contar(sinRevisar, 'esta', 'estan') })} `,
      quitar,
    );
  }

  const antes = recordados();
  for (const casilla of casillas) {
    casilla.checked = antes.includes(casilla.value);
    casilla.addEventListener('change', aplicar);
  }
  filtro.hidden = false;
  if (casillas.some((c) => c.checked)) aplicar();
})();
