// Portada, Galería, Sobre nosotros, Grupos, Agenda y Bonos: cada bloque entra con suavidad al llegar a él. El aspecto está en css/styles.css ("movimiento").
(() => {
  if (!('IntersectionObserver' in window)) return;

  const PASO_MS = 70; // Espera entre los elementos que aparecen a la vez.
  const elementos = [...document.querySelectorAll('[data-entrada]')];

  // Lo que ya está en pantalla, o por encima, se queda como está: ocultarlo ahora sería un parpadeo.
  const pendientes = elementos.filter((el) => {
    const yaVisto = el.getBoundingClientRect().top < window.innerHeight;
    el.classList.toggle('visible', yaVisto);
    return !yaVisto;
  });
  document.documentElement.classList.add('movimiento');

  const observador = new IntersectionObserver((entradas) => {
    entradas.filter((e) => e.isIntersecting).forEach(({ target }, i) => {
      // En la galería pueden llegar muchas fotos de golpe: a partir de la quinta no se espera más.
      const turno = target.closest('.galeria') ? Math.min(i, 4) : i;
      target.style.transitionDelay = `${turno * PASO_MS}ms`;
      target.classList.add('visible');
      observador.unobserve(target);
    });
  }, { rootMargin: '0px 0px -8% 0px' });
  pendientes.forEach((el) => observador.observe(el));
})();
