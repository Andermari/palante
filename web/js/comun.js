// Común a todas las páginas: menú móvil y número de mesa del QR.
(() => {
  const cabecera = document.querySelector('.cabecera');
  const boton = document.querySelector('.menu-boton');

  if (cabecera && boton) {
    const abrir = (abierto) => {
      cabecera.classList.toggle('abierta', abierto);
      boton.setAttribute('aria-expanded', String(abierto));
      boton.setAttribute('aria-label', abierto ? 'Cerrar menú' : 'Abrir menú');
    };
    const estaAbierto = () => boton.getAttribute('aria-expanded') === 'true';

    boton.addEventListener('click', () => abrir(!estaAbierto()));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && estaAbierto()) {
        abrir(false);
        boton.focus();
      }
    });
    // Se cierra al tocar fuera o al salir con el tabulador.
    document.addEventListener('click', (e) => {
      if (estaAbierto() && !cabecera.contains(e.target)) abrir(false);
    });
    cabecera.addEventListener('focusout', (e) => {
      if (estaAbierto() && e.relatedTarget && !cabecera.contains(e.relatedTarget)) abrir(false);
    });
    window.matchMedia('(min-width: 900px)').addEventListener('change', () => abrir(false));
  }

  // carta.html?mesa=7 muestra "Mesa 7" sobre el título.
  const mesa = document.getElementById('mesa');
  const numero = new URLSearchParams(window.location.search).get('mesa');
  if (mesa && numero && /^[a-z0-9]{1,4}$/i.test(numero)) {
    mesa.textContent = `Mesa ${numero}`;
    mesa.hidden = false;
  }
})();
