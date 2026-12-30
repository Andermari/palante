// Galería: al pulsar una foto se abre grande sin salir de la página.
// Sin este fichero, cada miniatura sigue siendo un enlace a su foto grande.
(() => {
  const enlaces = [...document.querySelectorAll('.galeria a')];
  if (!enlaces.length || !window.HTMLDialogElement?.prototype.showModal) return;

  const { decir } = window; // De js/comun.js.
  const icono = (trazos) =>
    `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${trazos}</svg>`;
  const visor = document.createElement('dialog');
  visor.className = 'visor';
  visor.setAttribute('aria-label', decir('visor.titulo'));
  const boton = (clase, trazos) => `<button class="${clase}" type="button">${icono(trazos)}</button>`;
  visor.innerHTML = `
    <p class="visor-contador" role="status"></p>
    ${boton('cerrar', '<path d="M6 6l12 12M18 6L6 18"/>')}
    ${boton('anterior', '<path d="M15 5l-7 7 7 7"/>')}
    <div class="visor-foto"></div>
    ${boton('siguiente', '<path d="M9 5l7 7-7 7"/>')}
    <p class="visor-pie"></p>`;
  for (const clase of ['cerrar', 'anterior', 'siguiente']) visor.querySelector(`.${clase}`).setAttribute('aria-label', decir(`visor.${clase}`));
  document.body.append(visor);

  const $ = (clase) => visor.querySelector(`.${clase}`);
  const botones = [...visor.querySelectorAll('button')];
  const RECORRIDO_MINIMO = 40; // Píxeles que tiene que moverse el dedo para pasar de foto.
  const grandes = new Map(); // Dirección -> foto grande ya pedida.
  let actual = 0;
  let origen = null;

  function pedirGrande(i) {
    const { href } = enlaces[i];
    if (!grandes.has(href)) {
      const foto = new Image();
      foto.src = href;
      grandes.set(href, foto);
    }
    return grandes.get(href);
  }

  // ---------- Movimiento ----------
  const menosMovimiento = window.matchMedia('(prefers-reduced-motion: reduce)');
  const SUAVE = 'cubic-bezier(0.2, 0.7, 0.2, 1)';

  // Termina también si la animación se corta a medias.
  const animar = (elemento, fotogramas, opciones) => (menosMovimiento.matches
    ? Promise.resolve()
    : elemento.animate(fotogramas, { easing: SUAVE, fill: 'both', ...opciones }).finished.catch(() => {}));

  // La foto grande, encogida y recortada para que coincida con su miniatura. null si la miniatura no está en pantalla.
  function sobreMiniatura(foto) {
    const celda = enlaces[actual].getBoundingClientRect();
    if (celda.bottom <= 0 || celda.top >= window.innerHeight) return null;
    const caja = foto.getBoundingClientRect();
    const escala = Math.max(celda.width / caja.width, celda.height / caja.height);
    const x = celda.left + celda.width / 2 - (caja.left + caja.width / 2);
    const y = celda.top + celda.height / 2 - (caja.top + caja.height / 2);
    const recorte = [(caja.height - celda.height / escala) / 2, (caja.width - celda.width / escala) / 2];
    return {
      transform: `translate(${x}px, ${y}px) scale(${escala})`,
      clipPath: `inset(${recorte.map((r) => `${Math.max(0, r)}px`).join(' ')} round ${4 / escala}px)`,
    };
  }
  const EN_SU_SITIO = { transform: 'none', clipPath: 'inset(0px 0px round 4px)' };

  // ---------- Fotos ----------
  // Después de la última va la primera, y al revés.
  const vecina = (paso) => (actual + paso + enlaces.length) % enlaces.length;

  function crearFoto(i) {
    const miniatura = enlaces[i].querySelector('img');
    const grande = pedirGrande(i);
    // Las medidas salen de la miniatura: al llegar la grande, ocupa el mismo hueco.
    const foto = new Image();
    foto.alt = miniatura.alt || decir('visor.foto', { numero: i + 1 });
    if (miniatura.lang) foto.lang = miniatura.lang; // Una descripción sin traducir está en castellano.
    foto.style.setProperty('--proporcion', miniatura.getAttribute('width') / miniatura.getAttribute('height'));
    foto.src = grande.complete && grande.naturalWidth ? grande.src : miniatura.currentSrc || miniatura.src;
    if (foto.src !== grande.src) grande.decode().then(() => { foto.src = grande.src; }, () => {}); // Si falla, se queda la miniatura.
    return foto;
  }

  function ensenar(i, paso = 1) {
    actual = i;
    const foto = crearFoto(i);
    const anterior = $('visor-foto').lastElementChild;
    $('visor-foto').replaceChildren(...[anterior, foto].filter(Boolean));
    $('visor-contador').textContent = decir('visor.contador', { numero: i + 1, total: enlaces.length });
    $('visor-pie').textContent = enlaces[i].querySelector('img').alt;
    $('visor-pie').lang = foto.lang || document.documentElement.lang;
    pedirGrande(vecina(paso));
    if (!anterior) return foto;
    // La que sale y la que entra se cruzan con un paso corto en el sentido del gesto.
    const lado = (pixeles) => ({ opacity: 0, transform: `translateX(${pixeles}px)` });
    animar(anterior, [{ opacity: getComputedStyle(anterior).opacity }, lado(-28 * paso)], { duration: 180 }).then(() => anterior.remove());
    animar(foto, [lado(28 * paso), { opacity: 1, transform: 'none' }], { duration: 320 });
    return foto;
  }

  const cerrando = () => visor.classList.contains('cerrando');
  const pasar = (paso) => { if (!cerrando()) ensenar(vecina(paso), paso); };

  // ---------- Abrir y cerrar ----------
  function abrir(i) {
    origen = enlaces[i];
    // Al quitar la barra de desplazamiento, su ancho se queda como margen para que la página no se mueva.
    document.body.style.paddingRight = `${window.innerWidth - document.documentElement.clientWidth}px`;
    document.documentElement.style.overflow = 'hidden';
    const foto = ensenar(i);
    visor.showModal();
    animar(foto, [sobreMiniatura(foto) ?? { opacity: 0 }, EN_SU_SITIO], { duration: 420 });
  }

  // La foto vuelve a su miniatura; si no se ve en pantalla, se desvanece.
  async function cerrar() {
    if (cerrando()) return;
    if (menosMovimiento.matches) {
      visor.close();
      return;
    }
    visor.classList.add('cerrando');
    const foto = $('visor-foto').lastElementChild;
    foto.getAnimations().forEach((a) => a.cancel()); // Se mide en su sitio.
    const destino = sobreMiniatura(foto);
    await animar(foto, destino ? [EN_SU_SITIO, destino] : [{ opacity: 1 }, { opacity: 0 }], { duration: destino ? 320 : 220 });
    visor.close();
  }

  enlaces.forEach((enlace, i) => enlace.addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // Abrir en otra pestaña sigue funcionando.
    e.preventDefault();
    abrir(i);
  }));

  visor.addEventListener('cancel', (e) => { // Escape, o el gesto de volver en Android.
    e.preventDefault();
    cerrar();
  });
  visor.addEventListener('close', () => {
    visor.classList.remove('cerrando');
    document.documentElement.style.overflow = '';
    document.body.style.paddingRight = '';
    $('visor-foto').replaceChildren();
    origen.focus({ preventScroll: true });
  });

  // Cierra al pulsar en cualquier sitio que no sea la foto, su descripción o un botón.
  visor.addEventListener('click', (e) => {
    const boton = e.target.closest('button');
    if (boton?.matches('.anterior')) pasar(-1);
    else if (boton?.matches('.siguiente')) pasar(1);
    else if (boton || !e.target.closest('img, .visor-pie')) cerrar();
  });

  visor.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      pasar(e.key === 'ArrowLeft' ? -1 : 1);
    } else if (e.key === 'Tab') { // El foco da la vuelta sin salir del visor.
      e.preventDefault();
      const i = botones.indexOf(document.activeElement);
      const siguiente = e.shiftKey ? Math.max(i, 0) - 1 : i + 1;
      botones[(siguiente + botones.length) % botones.length].focus();
    }
  });

  // Deslizar con un dedo. Con dos se amplía la foto, y ampliada el dedo sirve para recorrerla.
  let inicio = null;
  const ampliada = () => (window.visualViewport?.scale ?? 1) > 1.01;
  visor.addEventListener('touchstart', ({ touches }) => {
    inicio = touches.length === 1 && !ampliada() ? { x: touches[0].clientX, y: touches[0].clientY } : null;
  }, { passive: true });
  visor.addEventListener('touchmove', (e) => { if (inicio && e.cancelable) e.preventDefault(); }, { passive: false });
  visor.addEventListener('touchend', ({ changedTouches: [dedo] }) => {
    if (!inicio) return;
    const [x, y] = [dedo.clientX - inicio.x, dedo.clientY - inicio.y];
    inicio = null;
    if (Math.abs(x) >= RECORRIDO_MINIMO && Math.abs(x) > Math.abs(y)) pasar(x < 0 ? 1 : -1);
  });
  visor.addEventListener('touchcancel', () => { inicio = null; });
})();
