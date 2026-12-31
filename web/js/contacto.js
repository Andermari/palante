// Formulario de la página Contacto: valida los campos y envía el mensaje al bar (POST /api/mensajes).
// Si no hay servidor o falla, avisa de que hay que llamar.
(() => {
  const form = document.getElementById('form-contacto');
  if (!form) return;
  const { api, decir, trampas } = window; // De js/comun.js.

  const $ = (id) => document.getElementById(id);
  const campos = form.elements;
  const enviar = form.querySelector('[type="submit"]');
  const valor = (nombre) => campos[nombre].value.trim();
  form.noValidate = true; // Los mensajes los ponemos nosotros, junto a cada campo.

  // Cada regla devuelve el mensaje de error, o '' si el campo está bien. Las mismas que en tools/lib/mensajes.mjs.
  const reglas = {
    nombre: () => (valor('nombre') ? '' : decir('formularios.falta_nombre')),
    email: () => {
      if (!valor('email')) return valor('telefono') ? '' : decir('formularios.falta_contacto');
      return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(valor('email')) ? '' : decir('formularios.email_mal');
    },
    telefono: () => {
      if (!valor('telefono')) return '';
      const cifras = valor('telefono').replace(/\D/g, '').length;
      return /^\+?[\d\s().-]+$/.test(valor('telefono')) && cifras >= 9 && cifras <= 15 ? '' : decir('formularios.telefono_mal');
    },
    mensaje: () => (valor('mensaje') ? '' : decir('formularios.falta_mensaje')),
    consentimiento: () => (campos.consentimiento.checked ? '' : decir('formularios.falta_casilla_grupo')),
  };

  const mostrarError = (nombre, mensaje) => {
    $(`error-${nombre}`).textContent = mensaje;
    $(`error-${nombre}`).hidden = !mensaje;
    if (mensaje) campos[nombre].setAttribute('aria-invalid', 'true');
    else campos[nombre].removeAttribute('aria-invalid');
    return !mensaje;
  };
  const comprobar = (nombre) => mostrarError(nombre, reglas[nombre]());
  const tieneError = (nombre) => !$(`error-${nombre}`).hidden;

  form.addEventListener('input', ({ target: { name } }) => {
    $('aviso-recibida').hidden = true;
    $('aviso-fallo').hidden = true;
    if (reglas[name] && tieneError(name)) comprobar(name); // El mensaje se actualiza mientras se corrige.
    if (name === 'telefono' && tieneError('email')) comprobar('email'); // Con el teléfono ya no hace falta el email.
  });

  const mandar = async () => (await fetch(api('mensajes'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...Object.fromEntries(['nombre', 'email', 'telefono', 'mensaje'].map((c) => [c, campos[c].value])),
      consentimiento: campos.consentimiento.checked,
      ...trampas(form),
    }),
    signal: AbortSignal.timeout(10000),
  })).json();

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enviar.disabled) return;
    $('aviso-recibida').hidden = true;
    $('aviso-fallo').hidden = true;
    const malos = Object.keys(reglas).filter((nombre) => !comprobar(nombre));
    if (malos.length) {
      campos[malos[0]].focus();
      return;
    }
    const rotulo = enviar.textContent;
    enviar.disabled = true;
    enviar.textContent = decir('formularios.enviando');
    let resultado = {};
    try {
      resultado = await mandar();
    } catch {
      // Sin servidor o sin conexión: se muestra el aviso con el teléfono.
    }
    enviar.disabled = false;
    enviar.textContent = rotulo;

    if (resultado.recibida === true) {
      form.reset();
      $('aviso-recibida').hidden = false;
      $('aviso-recibida').focus();
    } else if (reglas[resultado.campo]) {
      mostrarError(resultado.campo, resultado.error);
      campos[resultado.campo].focus();
    } else {
      $('texto-fallo').textContent = resultado.error ?? decir('formularios.no_enviado');
      $('aviso-fallo').hidden = false;
      $('aviso-fallo').focus();
    }
  });
})();
