// Formulario de reserva: valida los campos y envía la petición al bar (POST /api/reservas).
// Si el bar ha apagado las reservas por la web, enseña el teléfono en lugar del formulario.
// Si no hay servidor (página abierta como fichero o alojada sin él) o falla, avisa de que hay que llamar.
(() => {
  const form = document.getElementById('form-reserva');
  if (!form) return;

  const campos = form.elements;
  const aviso = document.getElementById('aviso-reserva');
  const recibida = document.getElementById('aviso-recibida');
  const enviar = form.querySelector('[type="submit"]');
  // Fecha y hora en el bar, aunque el móvil esté en otra zona horaria.
  const enElBar = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' });
  const hoy = () => enElBar().slice(0, 10);
  const ahora = () => enElBar().slice(11, 16);

  // Devuelve true si las reservas están apagadas. Si no hay servidor que lo diga, el formulario se queda.
  const comprobarCerradas = async () => {
    if (!window.location.protocol.startsWith('http')) return false;
    let estado = {};
    try {
      estado = await (await fetch('/api/reservas/estado', { signal: AbortSignal.timeout(10000) })).json();
    } catch {
      // Sin servidor o sin conexión.
    }
    const cerradas = estado.admite === false;
    document.getElementById('aviso-cerradas').hidden = !cerradas;
    for (const id of ['form-reserva', 'entradilla-reserva', 'pasos-reserva']) document.getElementById(id).hidden = cerradas;
    return cerradas;
  };
  comprobarCerradas();

  form.noValidate = true; // Los mensajes los ponemos nosotros, junto a cada campo.
  campos.fecha.min = hoy();

  // Cada regla devuelve el mensaje de error, o '' si el campo está bien.
  const reglas = {
    fecha: () => {
      if (!campos.fecha.value) return 'Elige una fecha.';
      return campos.fecha.value < hoy() ? 'La fecha no puede ser anterior a hoy.' : '';
    },
    servicio: () => (campos.servicio.value ? '' : 'Elige comida o cena.'),
    comensales: () => {
      const n = Number(campos.comensales.value);
      if (n > 100) return 'Para más de 100 personas, llámanos.';
      return Number.isInteger(n) && n >= 1 ? '' : 'Indica cuántos sois, como mínimo 1.';
    },
    hora: () => {
      if (!campos.hora.value) return 'Indica una hora aproximada.';
      return campos.fecha.value === hoy() && campos.hora.value < ahora() ? 'Esa hora ya ha pasado.' : '';
    },
    nombre: () => (campos.nombre.value.trim() ? '' : 'Escribe tu nombre.'),
    telefono: () => {
      const valor = campos.telefono.value.trim();
      if (!valor) return 'Escribe tu teléfono.';
      const cifras = valor.replace(/\D/g, '').length;
      return /^\+?[\d\s().-]+$/.test(valor) && cifras >= 9 && cifras <= 15
        ? ''
        : 'Revisa el teléfono: debe tener al menos 9 cifras.';
    },
    email: () => {
      const valor = campos.email.value.trim();
      if (!valor) return campos.cumple_aviso.checked ? 'Para escribirte por tu cumpleaños necesitamos tu email.' : '';
      return /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(valor) ? '' : 'Escribe una dirección completa, como nombre@ejemplo.com.';
    },
    // La fecha solo cuenta si se marca la casilla.
    cumpleanos: () => {
      const [dia, mes] = [Number(campos.cumple_dia.value), Number(campos.cumple_mes.value)];
      if (!campos.cumple_aviso.checked) return '';
      if (!dia || !mes) return 'Elige el día y el mes de tu cumpleaños.';
      return dia <= new Date(2024, mes, 0).getDate() ? '' : 'Ese día no existe en ese mes.'; // 2024, bisiesto: vale el 29 de febrero.
    },
    consentimiento: () => (campos.consentimiento.checked ? '' : 'Marca la casilla para poder gestionar la reserva.'),
  };

  // Un campo puede ser un control suelto, un grupo de opciones (servicio) o dos listas (cumpleaños).
  const controles = (nombre) => {
    if (nombre === 'cumpleanos') return [campos.cumple_dia, campos.cumple_mes];
    return campos[nombre] instanceof RadioNodeList ? [...campos[nombre]] : [campos[nombre]];
  };

  const mostrarError = (nombre, mensaje) => {
    const error = document.getElementById(`error-${nombre}`);
    error.textContent = mensaje;
    error.hidden = !mensaje;
    controles(nombre).forEach((c) => {
      if (mensaje) c.setAttribute('aria-invalid', 'true');
      else c.removeAttribute('aria-invalid');
    });
    return !mensaje;
  };
  const comprobar = (nombre) => mostrarError(nombre, reglas[nombre]());
  const tieneError = (nombre) => !document.getElementById(`error-${nombre}`).hidden;

  // Tras un error, el mensaje se actualiza mientras se corrige.
  form.addEventListener('input', (e) => {
    aviso.hidden = true;
    recibida.hidden = true;
    const { name } = e.target;
    if (reglas[name] && tieneError(name)) comprobar(name);
    if (name === 'fecha' && tieneError('hora')) comprobar('hora');
    if (name.startsWith('cumple_')) for (const otro of ['email', 'cumpleanos']) if (tieneError(otro)) comprobar(otro);
  });

  form.querySelectorAll('[data-paso]').forEach((boton) => {
    boton.addEventListener('click', () => {
      const actual = Math.trunc(Number(campos.comensales.value)) || 0;
      campos.comensales.value = Math.max(1, actual + Number(boton.dataset.paso));
      campos.comensales.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  const pedir = async () => {
    const respuesta = await fetch('/api/reservas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fecha: campos.fecha.value,
        servicio: campos.servicio.value,
        comensales: Number(campos.comensales.value),
        hora: campos.hora.value,
        nombre: campos.nombre.value,
        telefono: campos.telefono.value,
        email: campos.email.value,
        comentario: campos.comentario.value,
        // Sin la casilla, la fecha de cumpleaños no sale del navegador.
        ...(campos.cumple_aviso.checked && {
          cumple_aviso: true, cumple_dia: Number(campos.cumple_dia.value), cumple_mes: Number(campos.cumple_mes.value),
        }),
        consentimiento: campos.consentimiento.checked,
      }),
      signal: AbortSignal.timeout(10000),
    });
    return respuesta.json();
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (enviar.disabled) return;
    aviso.hidden = true;
    recibida.hidden = true;
    const malos = Object.keys(reglas).filter((nombre) => !comprobar(nombre));
    if (malos.length) {
      controles(malos[0])[0].focus();
      return;
    }

    const rotulo = enviar.textContent;
    enviar.disabled = true;
    enviar.textContent = 'Enviando…';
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
      recibida.hidden = false;
      recibida.focus();
    } else if (reglas[resultado.campo]) {
      mostrarError(resultado.campo, resultado.error);
      controles(resultado.campo)[0].focus();
    } else if (await comprobarCerradas()) {
      document.getElementById('aviso-cerradas').focus(); // Las han apagado mientras se rellenaba.
    } else {
      aviso.hidden = false;
      aviso.focus();
    }
  });
})();
