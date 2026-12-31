// Formulario "Pide presupuesto" de la página de grupos: valida los campos y envía la solicitud al bar (POST /api/solicitudes).
// No es una reserva. Si el día elegido está cerrado, lo avisa pero deja enviarla.
// Si no hay servidor o falla, avisa de que hay que llamar.
(() => {
  const form = document.getElementById('form-grupo');
  if (!form) return;
  const { api, decir, decirFecha, trampas } = window; // De js/comun.js.

  const $ = (id) => document.getElementById(id);
  const campos = form.elements;
  const enviar = form.querySelector('[type="submit"]');
  const minimo = Number(campos.comensales.min);
  const maximo = Number(campos.comensales.max);
  // La fecha en el bar, aunque el móvil esté en otra zona horaria.
  const hoy = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).slice(0, 10);

  form.noValidate = true; // Los mensajes los ponemos nosotros, junto a cada campo.
  campos.fecha.min = hoy();

  // Días y servicios cerrados de los próximos meses: fecha -> ['comida', 'cena']. Más allá, lo dice el servidor al enviar.
  let cerrados = new Map();
  const comprobarCierre = () => {
    const suyos = cerrados.get(campos.fecha.value) ?? [];
    const cerrado = suyos.length === 2 || suyos.includes(campos.servicio.value);
    $('aviso-cierre').hidden = !cerrado;
    if (!cerrado) return;
    const dia = decirFecha(campos.fecha.value);
    $('aviso-cierre').textContent = suyos.length === 2 ? decir('formularios.grupo_cerrado', { dia })
      : decir('formularios.grupo_servicio_cerrado', { dia, servicio: decir(`formularios.para_${suyos[0]}`) });
  };
  if (window.location.protocol.startsWith('http')) {
    fetch('/api/reservas/estado', { signal: AbortSignal.timeout(10000) })
      .then((respuesta) => respuesta.json())
      .then((estado) => {
        if (Array.isArray(estado.cerrados)) cerrados = new Map(estado.cerrados.map((d) => [d.fecha, d.servicios]));
        comprobarCierre();
      })
      .catch(() => {}); // Sin servidor o sin conexión.
  }

  // Cada regla devuelve el mensaje de error, o '' si el campo está bien. Las mismas que en tools/lib/solicitudes.mjs.
  const reglas = {
    fecha: () => {
      if (!campos.fecha.value) return decir('formularios.elige_fecha');
      return campos.fecha.value < hoy() ? decir('formularios.fecha_pasada') : '';
    },
    servicio: () => (campos.servicio.value ? '' : decir('formularios.elige_servicio')),
    comensales: () => {
      const n = Number(campos.comensales.value);
      if (n > maximo) return decir('formularios.demasiados', { maximo });
      return Number.isInteger(n) && n >= minimo ? '' : decir('formularios.grupo_pequeno', { minimo });
    },
    celebracion: () => (campos.celebracion.value ? '' : decir('formularios.elige_celebracion')),
    menu: () => '',
    nombre: () => (campos.nombre.value.trim() ? '' : decir('formularios.falta_nombre')),
    telefono: () => {
      const valor = campos.telefono.value.trim();
      if (!valor) return decir('formularios.falta_telefono');
      const cifras = valor.replace(/\D/g, '').length;
      return /^\+?[\d\s().-]+$/.test(valor) && cifras >= 9 && cifras <= 15 ? '' : decir('formularios.telefono_mal');
    },
    email: () => {
      const valor = campos.email.value.trim();
      return !valor || /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(valor) ? '' : decir('formularios.email_mal');
    },
    comentario: () => '',
    consentimiento: () => (campos.consentimiento.checked ? '' : decir('formularios.falta_casilla_grupo')),
  };

  const controles = (nombre) => (campos[nombre] instanceof RadioNodeList ? [...campos[nombre]] : [campos[nombre]]);
  const mostrarError = (nombre, mensaje) => {
    $(`error-${nombre}`).textContent = mensaje;
    $(`error-${nombre}`).hidden = !mensaje;
    controles(nombre).forEach((c) => {
      if (mensaje) c.setAttribute('aria-invalid', 'true');
      else c.removeAttribute('aria-invalid');
    });
    return !mensaje;
  };
  const comprobar = (nombre) => mostrarError(nombre, reglas[nombre]());

  form.addEventListener('input', ({ target: { name } }) => {
    $('aviso-recibida').hidden = true;
    $('aviso-fallo').hidden = true;
    if (['fecha', 'servicio'].includes(name)) comprobarCierre();
    if (reglas[name] && !$(`error-${name}`).hidden) comprobar(name); // El mensaje se actualiza mientras se corrige.
  });

  form.querySelectorAll('[data-paso]').forEach((boton) => {
    boton.addEventListener('click', () => {
      const actual = Math.trunc(Number(campos.comensales.value)) || 0;
      campos.comensales.value = Math.min(maximo, Math.max(minimo, actual + Number(boton.dataset.paso)));
      campos.comensales.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  const pedir = async () => (await fetch(api('solicitudes'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...Object.fromEntries(['fecha', 'servicio', 'celebracion', 'menu', 'nombre', 'telefono', 'email', 'comentario'].map((c) => [c, campos[c].value])),
      comensales: Number(campos.comensales.value),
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
      controles(malos[0])[0].focus();
      return;
    }
    const rotulo = enviar.textContent;
    enviar.disabled = true;
    enviar.textContent = decir('formularios.enviando');
    let resultado = {};
    try {
      resultado = await pedir();
    } catch {
      // Sin servidor o sin conexión: se muestra el aviso con el teléfono.
    }
    enviar.disabled = false;
    enviar.textContent = rotulo;

    if (resultado.recibida === true) {
      form.reset();
      comprobarCierre();
      $('recibida-cierre').hidden = !resultado.cerrado;
      $('aviso-recibida').hidden = false;
      $('aviso-recibida').focus();
    } else if (reglas[resultado.campo]) {
      mostrarError(resultado.campo, resultado.error);
      controles(resultado.campo)[0].focus();
    } else {
      $('texto-fallo').textContent = resultado.error ?? decir('formularios.no_enviado');
      $('aviso-fallo').hidden = false;
      $('aviso-fallo').focus();
    }
  });
})();
