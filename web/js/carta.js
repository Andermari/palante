// Carta: marca la pestaña de la categoría que se está viendo.
// Sin este fichero las pestañas siguen funcionando como enlaces a cada categoría.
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
  const observador = new IntersectionObserver((entradas) => {
    entradas.forEach((e) => (e.isIntersecting ? enPantalla.add(e.target) : enPantalla.delete(e.target)));
    actualizar();
  }, { rootMargin: '-120px 0px -50% 0px' });
  secciones.forEach((s) => s && observador.observe(s));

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
