// Formulario de reserva. Todavía no hay servidor: valida los campos y avisa de que hay que llamar.
// No envía ni guarda ningún dato.
(() => {
  const form = document.getElementById('form-reserva');
  if (!form) return;

  const campos = form.elements;
  const aviso = document.getElementById('aviso-reserva');
  const dos = (n) => String(n).padStart(2, '0');
  const hoy = () => {
    const d = new Date();
    return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
  };
  const ahora = () => {
    const d = new Date();
    return `${dos(d.getHours())}:${dos(d.getMinutes())}`;
  };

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
    consentimiento: () => (campos.consentimiento.checked ? '' : 'Marca la casilla para poder gestionar la reserva.'),
  };

  // Un campo puede ser un control suelto o un grupo de opciones (servicio).
  const controles = (nombre) => (campos[nombre] instanceof RadioNodeList ? [...campos[nombre]] : [campos[nombre]]);

  const comprobar = (nombre) => {
    const mensaje = reglas[nombre]();
    const error = document.getElementById(`error-${nombre}`);
    error.textContent = mensaje;
    error.hidden = !mensaje;
    controles(nombre).forEach((c) => {
      if (mensaje) c.setAttribute('aria-invalid', 'true');
      else c.removeAttribute('aria-invalid');
    });
    return !mensaje;
  };
  const tieneError = (nombre) => !document.getElementById(`error-${nombre}`).hidden;

  // Tras un error, el mensaje se actualiza mientras se corrige.
  form.addEventListener('input', (e) => {
    aviso.hidden = true;
    const { name } = e.target;
    if (reglas[name] && tieneError(name)) comprobar(name);
    if (name === 'fecha' && tieneError('hora')) comprobar('hora');
  });

  form.querySelectorAll('[data-paso]').forEach((boton) => {
    boton.addEventListener('click', () => {
      const actual = Math.trunc(Number(campos.comensales.value)) || 0;
      campos.comensales.value = Math.max(1, actual + Number(boton.dataset.paso));
      campos.comensales.dispatchEvent(new Event('input', { bubbles: true }));
    });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const malos = Object.keys(reglas).filter((nombre) => !comprobar(nombre));
    aviso.hidden = malos.length > 0;
    if (malos.length) controles(malos[0])[0].focus();
    else aviso.focus();
  });
})();
