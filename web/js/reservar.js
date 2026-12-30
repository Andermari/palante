// Formulario de reserva: valida los campos y envía la petición al bar (POST /api/reservas).
// Avisa antes de enviar si ese día o servicio está cerrado. Si está completo, ofrece la lista de espera.
// Si el bar ha apagado las reservas por la web, enseña el teléfono en lugar del formulario.
// Si no hay servidor (página abierta como fichero o alojada sin él) o falla, avisa de que hay que llamar.
(() => {
  const form = document.getElementById('form-reserva');
  if (!form) return;

  const campos = form.elements;
  const aviso = document.getElementById('aviso-reserva');
  const recibida = document.getElementById('aviso-recibida');
  const enEspera = document.getElementById('aviso-espera');
  const completo = document.getElementById('aviso-completo');
  const apuntarme = document.getElementById('apuntarme');
  const enviar = form.querySelector('[type="submit"]');
  const telefono = document.querySelector('#aviso-cerradas a').textContent;
  // Fecha y hora en el bar, aunque el móvil esté en otra zona horaria.
  const enElBar = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' });
  const hoy = () => enElBar().slice(0, 10);
  const ahora = () => enElBar().slice(11, 16);

  // Días y servicios cerrados de los próximos meses: fecha -> ['comida', 'cena']. Más allá, lo dice el servidor al enviar.
  let cerrados = new Map();

  // Devuelve true si las reservas están apagadas. Si no hay servidor que lo diga, el formulario se queda.
  const comprobarCerradas = async () => {
    if (!window.location.protocol.startsWith('http')) return false;
    let estado = {};
    try {
      estado = await (await fetch('/api/reservas/estado', { signal: AbortSignal.timeout(10000) })).json();
    } catch {
      // Sin servidor o sin conexión.
    }
    if (Array.isArray(estado.cerrados)) cerrados = new Map(estado.cerrados.map((d) => [d.fecha, d.servicios]));
    const cerradas = estado.admite === false;
    document.getElementById('aviso-cerradas').hidden = !cerradas;
    for (const id of ['form-reserva', 'entradilla-reserva', 'pasos-reserva']) document.getElementById(id).hidden = cerradas;
    return cerradas;
  };

  form.noValidate = true; // Los mensajes los ponemos nosotros, junto a cada campo.
  campos.fecha.min = hoy();

  const enCastellano = (fecha) =>
    new Date(`${fecha}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  // El mismo texto que en tools/lib/cierres.mjs.
  const cierreDelDia = () => (cerrados.get(campos.fecha.value)?.length === 2
    ? `El ${enCastellano(campos.fecha.value)} cerramos. Elige otro día o llámanos al ${telefono}.` : '');
  const cierreDelServicio = () => {
    const suyos = cerrados.get(campos.fecha.value) ?? [];
    if (suyos.length !== 1 || suyos[0] !== campos.servicio.value) return '';
    return `El ${enCastellano(campos.fecha.value)} no abrimos para ${suyos[0] === 'cena' ? 'cenar' : 'comer'}. `
      + `Elige otro servicio u otro día, o llámanos al ${telefono}.`;
  };

  // Cada regla devuelve el mensaje de error, o '' si el campo está bien.
  const reglas = {
    fecha: () => {
      if (!campos.fecha.value) return 'Elige una fecha.';
      return campos.fecha.value < hoy() ? 'La fecha no puede ser anterior a hoy.' : cierreDelDia();
    },
    servicio: () => (campos.servicio.value ? cierreDelServicio() : 'Elige comida o cena.'),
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

  // Un cierre se dice en cuanto se elige el día o el servicio, sin esperar a enviar.
  const comprobarCierres = () => {
    if (cierreDelDia() || tieneError('fecha')) comprobar('fecha');
    if (cierreDelServicio() || tieneError('servicio')) comprobar('servicio');
  };
  comprobarCerradas().then(comprobarCierres);

  // Tras un error, el mensaje se actualiza mientras se corrige.
  form.addEventListener('input', (e) => {
    aviso.hidden = true;
    recibida.hidden = true;
    enEspera.hidden = true;
    const { name } = e.target;
    if (['fecha', 'servicio', 'comensales'].includes(name)) completo.hidden = true; // Quizá ahora quepan.
    if (['fecha', 'servicio'].includes(name)) comprobarCierres();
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

  const pedir = async (esperar) => {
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
        ...(esperar && { lista_espera: true }),
      }),
      signal: AbortSignal.timeout(10000),
    });
    return respuesta.json();
  };

  // "esperar": con el servicio completo, apuntarse a la lista de espera. "boton" es el que se ha pulsado.
  const mandar = async (boton, esperar) => {
    if (enviar.disabled) return;
    aviso.hidden = true;
    recibida.hidden = true;
    enEspera.hidden = true;
    const malos = Object.keys(reglas).filter((nombre) => !comprobar(nombre));
    if (malos.length) {
      controles(malos[0])[0].focus();
      return;
    }

    const rotulo = boton.textContent;
    enviar.disabled = true;
    boton.textContent = 'Enviando…';
    let resultado = {};
    try {
      resultado = await pedir(esperar);
    } catch {
      // Sin servidor o sin conexión: se muestra el aviso con el teléfono.
    }
    enviar.disabled = false;
    boton.textContent = rotulo;
    completo.hidden = true;

    if (resultado.recibida === true) {
      form.reset();
      const dicho = resultado.en_espera ? enEspera : recibida;
      dicho.hidden = false;
      dicho.focus();
    } else if (resultado.completo === true) {
      document.getElementById('texto-completo').textContent = resultado.error;
      completo.hidden = false;
      completo.focus();
    } else if (reglas[resultado.campo]) {
      mostrarError(resultado.campo, resultado.error);
      controles(resultado.campo)[0].focus();
    } else if (await comprobarCerradas()) {
      document.getElementById('aviso-cerradas').focus(); // Las han apagado mientras se rellenaba.
    } else {
      aviso.hidden = false;
      aviso.focus();
    }
  };
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    mandar(enviar, false);
  });
  apuntarme.addEventListener('click', () => mandar(apuntarme, true));
  document.getElementById('otro-dia').addEventListener('click', () => {
    completo.hidden = true;
    campos.fecha.focus();
  });
})();
