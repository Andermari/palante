// Barra fija del móvil (Llamar y Reservar). Sin este fichero la barra está siempre a la vista, con las dos acciones.
(() => {
  const barra = document.querySelector('.barra-movil');
  if (!barra) return;

  // Mientras se ve el bloque "¿Mesa para hoy?", que ofrece lo mismo, o el formulario de grupos o el de contacto, la barra se aparta.
  const bloque = document.querySelector('.mesa-hoy, #form-grupo, #form-contacto');
  if (bloque && 'IntersectionObserver' in window) {
    new IntersectionObserver((entradas) => barra.classList.toggle('escondida', entradas.at(-1).isIntersecting)).observe(bloque);
  }

  // Con las reservas apagadas solo queda "Llamar". Si no hay servidor que lo diga, se quedan las dos.
  const enMovil = window.matchMedia('(max-width: 767.98px)');
  const comprobarReservas = async () => {
    if (!enMovil.matches || !window.location.protocol.startsWith('http')) return;
    enMovil.removeEventListener('change', comprobarReservas);
    try {
      const { admite } = await (await fetch('/api/reservas/estado', { signal: AbortSignal.timeout(10000) })).json();
      barra.querySelector('.boton-principal').hidden = admite === false;
    } catch {
      // Sin servidor o sin conexión.
    }
  };
  enMovil.addEventListener('change', comprobarReservas);
  comprobarReservas();
})();
