// Lo que tiene que ver con las personas del bar: quién ha entrado y su botón de fichar, y las pestañas Trabajadores, Registro y Fichajes.
// Lo usa panel.js, que le pasa sus herramientas ("h"). Como allí, los datos se pintan siempre como texto.
window.crearEquipo = (h) => {
  const { $, crear, icono, api, enCola, avisar, avisarError, confirmar, ponerError, ponerEstado, plural, numero, mayuscula, diaLargo, enFecha, sumarDias } = h;
  const hoy = () => h.enElBar().slice(0, 10);
  const nombreMes = (mes) => mayuscula(new Date(`${mes}-15T12:00:00`).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
  const opcion = (valor, texto) => crear('option', { value: valor }, texto);
  const boton = (texto, alPulsar, atributos = {}) => crear('button', { type: 'button', class: 'boton p-borde', onclick: alPulsar, ...atributos }, texto);

  // ---------- Formularios en un diálogo ----------
  // "prefijo" es el de los ids de sus campos y sus errores: q-nombre, error-q-nombre y, para lo que no es de un campo, error-q.
  function prepararDialogo(id, prefijo, enviar) {
    const dialogo = $(id);
    const form = dialogo.querySelector('form');
    const principal = form.querySelector('[type="submit"]');
    const limpiar = () => {
      for (const nodo of form.querySelectorAll('.error')) ponerError(nodo, '');
      for (const nodo of form.querySelectorAll('[aria-invalid]')) nodo.removeAttribute('aria-invalid');
    };
    form.querySelector('[data-cerrar]').addEventListener('click', () => dialogo.close());
    // Una contraseña a medio escribir no se queda en la página.
    dialogo.addEventListener('close', () => { for (const c of form.querySelectorAll('[autocomplete$="password"]')) c.value = ''; });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (principal.disabled) return;
      limpiar();
      principal.disabled = true;
      try {
        if (await enviar(form.elements) !== false) dialogo.close();
      } catch (error) {
        if (error.estado === 401) return;
        const caja = error.campo && $(`error-${prefijo}-${error.campo}`);
        const control = caja && $(`${prefijo}-${error.campo}`);
        ponerError(caja || `error-${prefijo}`, error.message, control);
        (control?.matches('input, select') ? control : control?.querySelector('input'))?.focus();
      } finally {
        principal.disabled = false;
      }
    });
    return {
      form, principal,
      abrir(foco) {
        limpiar();
        dialogo.showModal();
        foco?.focus();
      },
    };
  }
  const errorEn = (campo, mensaje) => Object.assign(new Error(mensaje), { campo });

  // ---------- Quién ha entrado ----------
  let yo = null;
  let recienFichado = false;

  function pintarYo(sesion) {
    yo = sesion;
    $('mi-nombre').textContent = yo.trabajador.nombre;
    $('mi-rol').textContent = yo.trabajador.nombre_rol;
    $('mi-cuenta').setAttribute('aria-label', `${yo.trabajador.nombre}, ${yo.trabajador.nombre_rol}. Cambiar mi contraseña`);
    pintarFichar();
  }

  function pintarFichar() {
    const { dentro, desde, incidencias } = yo.fichaje;
    $('fichar').querySelector('span').textContent = dentro ? 'Fichar salida' : 'Fichar entrada';
    let texto = incidencias ? 'Tienes un turno sin cerrar' : '';
    if (dentro) {
      const [fecha, hora] = new Date(desde).toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).split(' ');
      texto = `Dentro desde las ${hora.slice(0, 5)}${fecha === hoy() ? '' : ' de ayer'}`;
    }
    $('mi-fichaje').textContent = texto;
    $('mi-fichaje').hidden = !texto;
  }

  $('fichar').addEventListener('click', async () => {
    if (recienFichado) return; // Un segundo toque sin querer no ficha lo contrario.
    recienFichado = true;
    $('fichar').setAttribute('aria-disabled', 'true');
    const marca = yo.fichaje.dentro ? 'salida' : 'entrada';
    try {
      yo.fichaje = (await enCola(() => api('POST', 'fichajes', { marca }))).fichaje;
      avisar(`${marca === 'entrada' ? 'Entrada fichada' : 'Salida fichada'} a las ${h.enElBar().slice(11, 16)}.`);
    } catch (error) {
      avisarError(error);
      if (error.estado === 409) await h.refrescarSesion(); // Se había fichado en otro sitio.
    }
    pintarFichar();
    if (!$('vista-fichajes').hidden) cargarFichajes();
    setTimeout(() => {
      recienFichado = false;
      $('fichar').removeAttribute('aria-disabled');
    }, 2000);
  });

  const cuenta = prepararDialogo('dialogo-cuenta', 'y', async ({ actual, nueva, otra }) => {
    if (!actual.value) throw errorEn('actual', 'Escribe la que usas ahora.');
    if (nueva.value !== otra.value) throw errorEn('otra', 'No coincide con la nueva.');
    await enCola(() => api('PUT', 'mi-clave', { actual: actual.value, nueva: nueva.value }));
    avisar('Contraseña cambiada. Si habías entrado en otro sitio, allí tendrás que volver a entrar.');
  });
  $('mi-cuenta').addEventListener('click', () => {
    $('datos-cuenta').textContent = `${yo.trabajador.nombre}, usuario “${yo.trabajador.usuario}”, ${yo.trabajador.nombre_rol}.`;
    cuenta.form.elements.usuario.value = yo.trabajador.usuario; // Para que el navegador guarde la nueva con su usuario.
    cuenta.abrir($('y-actual'));
  });

  // ---------- Trabajadores ----------
  let trabajadores = null;
  let editando = null; // { que: 'alta' | 'datos' | 'clave', trabajador }

  async function cargarTrabajadores() {
    if (!trabajadores) ponerEstado('estado-trabajadores', 'Cargando…');
    try {
      pintarTrabajadores(await enCola(() => api('GET', 'trabajadores')));
    } catch (error) {
      if (trabajadores) avisarError(error);
      else ponerEstado('estado-trabajadores', error.message, cargarTrabajadores);
    }
  }

  function pintarTrabajadores(datos) {
    ({ trabajadores } = datos);
    ponerEstado('estado-trabajadores', '');
    $('trabajadores').replaceChildren(...trabajadores.map((t) => {
      const para = (rotulo) => ({ 'aria-label': `${rotulo}: ${t.nombre}` });
      return crear('li', { class: `p-tarjeta p-persona ${t.activo ? '' : 'p-inactiva'}`, 'data-id': t.id },
        crear('div', {},
          crear('strong', {}, t.nombre, t.id === yo.trabajador.id ? ' (tú)' : ''),
          crear('p', { class: 'p-secundario' }, `${t.nombre_rol} · usuario “${t.usuario}”${t.activo ? '' : ` · Desactivado el ${enFecha(t.desactivado.slice(0, 10), { day: 'numeric', month: 'long', year: 'numeric' })}`}`)),
        crear('div', { class: 'p-acciones' }, ...(t.activo ? [
          boton('Editar', () => abrirTrabajador('datos', t), para('Editar')),
          boton('Contraseña', () => abrirTrabajador('clave', t), para('Poner una contraseña nueva')),
          boton('Desactivar', () => desactivar(t), { ...para('Desactivar'), class: 'boton p-borde p-peligro' }),
        ] : [boton('Reactivar', () => reactivar(t), para('Reactivar'))])));
    }));
  }

  const fichaTrabajador = prepararDialogo('dialogo-trabajador', 'q', async (campos) => {
    const { que, trabajador } = editando;
    const datos = { nombre: campos.nombre.value, rol: campos.rol.value };
    if (que !== 'clave' && !datos.rol) throw errorEn('rol', 'Elige un rol.');
    if (que === 'alta') {
      pintarTrabajadores(await enCola(() => api('POST', 'trabajadores', { ...datos, usuario: campos.usuario.value, clave: campos.clave.value })));
      avisar(`${datos.nombre.trim()} ya puede entrar en el panel.`);
    } else if (que === 'datos') {
      pintarTrabajadores(await enCola(() => api('PUT', `trabajadores/${trabajador.id}`, datos)));
      avisar(`Datos de ${datos.nombre.trim()} guardados.`);
    } else {
      pintarTrabajadores(await enCola(() => api('PUT', `trabajadores/${trabajador.id}/clave`, { clave: campos.clave.value })));
      avisar(`Contraseña de ${trabajador.nombre} cambiada. Donde hubiera entrado, tendrá que volver a entrar.`);
    }
    if (trabajador?.id === yo.trabajador.id) await h.refrescarSesion();
  });

  function abrirTrabajador(que, trabajador = null) {
    editando = { que, trabajador };
    const { form, principal } = fichaTrabajador;
    const { nombre, usuario, rol, clave } = form.elements;
    $('titulo-trabajador').textContent = { alta: 'Añadir trabajador', datos: `Editar a ${trabajador?.nombre}`, clave: `Contraseña nueva para ${trabajador?.nombre}` }[que];
    principal.textContent = { alta: 'Añadir', datos: 'Guardar', clave: 'Cambiar contraseña' }[que];
    nombre.closest('.campo').hidden = que === 'clave';
    usuario.closest('.campo').hidden = que !== 'alta';
    $('q-rol').hidden = que === 'clave';
    $('q-campo-clave').hidden = que === 'datos';
    nombre.value = trabajador?.nombre ?? '';
    usuario.value = '';
    rol.value = trabajador?.rol ?? '';
    if (!trabajador) for (const r of form.querySelectorAll('[name="rol"]')) r.checked = false;
    $('q-ver').checked = false;
    clave.type = 'password';
    fichaTrabajador.abrir(que === 'clave' ? clave : nombre);
  }
  $('anadir-trabajador').addEventListener('click', () => abrirTrabajador('alta'));
  $('q-ver').addEventListener('change', (e) => { $('q-clave').type = e.target.checked ? 'text' : 'password'; });

  async function desactivar(t) {
    const seguro = await confirmar({
      titulo: `Desactivar a ${t.nombre}`,
      texto: `${t.id === yo.trabajador.id ? 'Eres tú: saldrás del panel ahora mismo. ' : ''}Dejará de poder entrar y, si está dentro, saldrá del panel ya. Sus fichajes y lo que hizo se conservan. Se puede reactivar.`,
      accion: 'Desactivar',
      peligro: true,
    });
    if (!seguro) return;
    try {
      pintarTrabajadores(await enCola(() => api('POST', `trabajadores/${t.id}/desactivar`)));
      if (t.id === yo.trabajador.id) await h.refrescarSesion();
      else avisar(`${t.nombre} ya no puede entrar.`);
    } catch (error) {
      avisarError(error);
    }
  }

  async function reactivar(t) {
    try {
      pintarTrabajadores(await enCola(() => api('POST', `trabajadores/${t.id}/reactivar`)));
      avisar(`${t.nombre} puede volver a entrar, con la contraseña que tenía.`);
    } catch (error) {
      avisarError(error);
    }
  }

  // ---------- Registro ----------
  // Las fechas las filtra el servidor; la persona, el tipo y las páginas, aquí.
  const POR_PAGINA = 50;
  const filtros = $('form-registro').elements;
  let registro = null;
  let pagina = 0;
  let consultaRegistro = 0;

  async function cargarRegistro() {
    consultaRegistro += 1;
    const mia = consultaRegistro;
    if (!registro) ponerEstado('estado-registro', 'Cargando el registro…');
    for (const campo of ['desde', 'hasta']) ponerError(`error-g-${campo}`, '', filtros[campo]);
    try {
      const datos = await enCola(() => api('GET', `registro?${new URLSearchParams({ desde: filtros.desde.value, hasta: filtros.hasta.value })}`));
      if (mia !== consultaRegistro) return;
      registro = datos;
      filtros.desde.value = datos.desde;
      filtros.hasta.value = datos.hasta;
      pintarFiltros();
      pintarRegistro();
    } catch (error) {
      if (mia !== consultaRegistro || error.estado === 401) return;
      if (['desde', 'hasta'].includes(error.campo)) ponerError(`error-g-${error.campo}`, error.message, filtros[error.campo]);
      else if (registro) avisarError(error);
      else ponerEstado('estado-registro', error.message, cargarRegistro);
    }
  }

  // Solo las personas y los tipos que salen en esas fechas, y lo que ya estaba elegido.
  function pintarFiltros() {
    const personas = new Map(registro.entradas.map((e) => [e.quien, e.quien === 'nadie' ? 'Sin identificar' : e.nombre]));
    const tipos = new Map(Object.entries(registro.tipos).filter(([tipo]) => registro.entradas.some((e) => e.tipo === tipo)));
    for (const [control, opciones, todos] of [[filtros.persona, personas, 'Todas'], [filtros.tipo, tipos, 'Todos']]) {
      const elegida = control.value;
      if (elegida && !opciones.has(elegida)) opciones.set(elegida, control.selectedOptions[0].textContent);
      control.replaceChildren(opcion('', todos), ...[...opciones].sort((a, b) => a[1].localeCompare(b[1], 'es')).map(([valor, texto]) => opcion(valor, texto)));
      control.value = elegida;
    }
  }

  function pintarRegistro() {
    const { persona, tipo } = filtros;
    const elegidas = registro.entradas.filter((e) => (!persona.value || e.quien === persona.value) && (!tipo.value || e.tipo === tipo.value));
    pagina = Math.max(0, Math.min(pagina, Math.ceil(elegidas.length / POR_PAGINA) - 1));
    const inicio = pagina * POR_PAGINA;
    const vistas = elegidas.slice(inicio, inicio + POR_PAGINA);
    ponerEstado('estado-registro', elegidas.length ? '' : 'No hay nada apuntado con esos filtros.');
    $('lista-registro').hidden = !elegidas.length;
    const dias = [...new Set(vistas.map((e) => e.fecha))];
    $('lista-registro').replaceChildren(...dias.map((fecha) => crear('section', {},
      crear('h2', {}, mayuscula(diaLargo(fecha)), fecha.slice(0, 4) === hoy().slice(0, 4) ? '' : ` de ${fecha.slice(0, 4)}`),
      crear('ul', { role: 'list' }, ...vistas.filter((e) => e.fecha === fecha).map((e) => crear('li', {},
        crear('time', { datetime: e.cuando }, e.hora), crear('p', {}, crear('strong', {}, e.nombre), ` ${e.texto.replaceAll(' €', '\u00a0€')}.`)))))));
    $('paginas-registro').hidden = elegidas.length <= POR_PAGINA;
    $('cuenta-registro').textContent = `${numero(inicio + 1)} a ${numero(inicio + vistas.length)} de ${numero(elegidas.length)}`;
    $('registro-nuevas').disabled = pagina === 0;
    $('registro-viejas').disabled = inicio + POR_PAGINA >= elegidas.length;
  }

  const pasarPagina = (cuantas) => () => {
    pagina += cuantas;
    pintarRegistro();
    $('form-registro').scrollIntoView({ block: 'start' });
  };
  $('registro-nuevas').addEventListener('click', pasarPagina(-1));
  $('registro-viejas').addEventListener('click', pasarPagina(1));
  $('form-registro').addEventListener('submit', (e) => e.preventDefault());
  $('form-registro').addEventListener('change', (e) => {
    pagina = 0;
    if (e.target.type === 'date') cargarRegistro();
    else if (registro) pintarRegistro();
  });

  // ---------- Fichajes ----------
  let mesVisto = hoy().slice(0, 7);
  let de = null; // Para el dueño: "todos", "mios" o el id de uno. Los demás solo ven los suyos.
  let consultaFichajes = 0;
  let personas = []; // Lo último que ha llegado de todos, para el dueño.
  const soyDueno = () => yo.pestanas.includes('trabajadores');

  const enTiempo = (minutos) => [Math.floor(minutos / 60) && `${numero(Math.floor(minutos / 60))} h`, minutos % 60 && `${minutos % 60} min`].filter(Boolean).join(' ') || '0 h';
  const horaDe = ({ hora, otro_dia: otro }) => (otro ? `${hora} (${enFecha(otro, { day: 'numeric', month: 'short' })})` : hora);

  async function cargarFichajes() {
    consultaFichajes += 1;
    const mia = consultaFichajes;
    de ??= soyDueno() ? 'todos' : 'mios';
    $('mes-fichajes').textContent = nombreMes(mesVisto);
    $('mes-siguiente').disabled = mesVisto >= hoy().slice(0, 7);
    $('fichajes-de').hidden = !soyDueno();
    $('descargar-fichajes').hidden = !soyDueno();
    if (!$('fichajes').children.length) ponerEstado('estado-fichajes', 'Cargando los fichajes…');
    try {
      const datos = await enCola(() => api('GET', `fichajes${soyDueno() ? '/todos' : ''}?mes=${mesVisto}`));
      if (mia !== consultaFichajes) return;
      ponerEstado('estado-fichajes', '');
      if (soyDueno()) pintarDeTodos(datos);
      else $('fichajes').replaceChildren(...detalleDe(datos, null));
    } catch (error) {
      if (mia !== consultaFichajes || error.estado === 401) return;
      $('fichajes').replaceChildren();
      ponerEstado('estado-fichajes', error.message, cargarFichajes);
    }
  }

  function pintarDeTodos({ trabajadores: lista, danadas, por_revisar: porRevisar }) {
    personas = lista;
    const id = de === 'mios' ? yo.trabajador.id : de;
    for (const b of $('fichajes-de').children) b.setAttribute('aria-pressed', String(b.dataset.de === (id === yo.trabajador.id ? 'mios' : de)));
    const aviso = danadas ? crear('p', { class: 'error' }, `Hay ${plural(danadas, 'línea dañada', 'líneas dañadas')} en datos/fichajes.jsonl: lo que decían no sale aquí. No borres ese fichero.`) : null;
    // Lo que falta puede ser de otro mes: se dice, para que no se quede sin arreglar.
    const otroMes = porRevisar.total && porRevisar.mes !== mesVisto && !lista.some((p) => p.incidencias)
      ? crear('p', { class: 'p-aviso-demo' }, `${plural(porRevisar.total, 'turno por revisar', 'turnos por revisar')} en otros meses. `, crear('button', { type: 'button', class: 'p-ver-mas', onclick: () => verMes(porRevisar.mes) }, `Ir a ${nombreMes(porRevisar.mes).toLowerCase()}`)) : null;
    const persona = de === 'todos' ? null : lista.find((p) => p.id === id);
    $('fichajes').replaceChildren(...[aviso, otroMes, ...(persona ? detalleDe(persona, persona) : de === 'todos' ? [resumenDe(lista)] : [crear('p', { class: 'p-secundario' }, 'Este mes no hay nada fichado.')])].filter(Boolean));
  }

  // Una línea por persona, con el total del mes. Al pulsarla se ven sus días.
  const resumenDe = (lista) => crear('ul', { class: 'p-equipo', role: 'list', 'aria-label': 'Horas de cada trabajador' }, ...lista.map((p) => crear('li', {},
    crear('button', { type: 'button', class: 'p-tarjeta p-persona p-resumen-persona', onclick: () => verA(p.id) },
      crear('span', {}, crear('strong', {}, p.nombre), crear('small', {}, `${p.dias.length ? plural(p.dias.length, 'día', 'días') : 'Nada fichado este mes'}${p.activo ? '' : ' · Desactivado'}`),
        p.incidencias ? crear('small', { class: 'p-falta' }, plural(p.incidencias, 'turno por revisar', 'turnos por revisar')) : null),
      crear('strong', {}, enTiempo(p.minutos)), icono('derecha')))));

  // Los días de uno. "persona" solo la lleva el dueño: con ella salen los botones de corregir.
  function detalleDe({ dias, minutos, incidencias }, persona) {
    return [
      persona && persona.id !== yo.trabajador.id ? crear('button', { type: 'button', class: 'p-ver-mas', onclick: () => verA('todos') }, 'Volver a todo el equipo') : null,
      crear('div', { class: 'p-total-mes' },
        crear('div', {}, persona ? crear('h3', { tabindex: '-1' }, persona.nombre) : null,
          crear('p', {}, crear('strong', {}, enTiempo(minutos)), ` en ${plural(dias.length, 'día', 'días')}`),
          incidencias ? crear('p', { class: 'p-falta' }, `${plural(incidencias, 'turno', 'turnos')} sin contar: falta la entrada o la salida. ${persona ? 'Corrígelo abajo.' : 'Díselo al dueño para que lo corrija.'}`) : null),
        persona ? boton('Añadir un fichaje', () => abrirCorreccion(persona, null)) : null),
      ...(dias.length ? dias.map((d) => nodoDia(d, persona)) : [crear('p', { class: 'p-secundario' }, 'Este mes no hay nada fichado.')]),
    ].filter(Boolean);
  }

  const nodoDia = ({ fecha, tramos, anuladas, minutos }, persona) => crear('section', { class: 'p-tarjeta p-dia-fichado' },
    crear('div', { class: 'p-cabecera' }, crear('h3', {}, mayuscula(diaLargo(fecha))), crear('strong', {}, tramos.some((t) => t.minutos !== null) ? enTiempo(minutos) : '–')),
    crear('ul', { role: 'list' },
      ...tramos.map((t) => crear('li', {},
        crear('div', {},
          crear('p', { class: t.incidencia ? 'p-falta' : '' }, t.entrada ? horaDe(t.entrada) : 'Falta la entrada', ' – ', t.salida ? horaDe(t.salida) : t.abierto ? 'dentro ahora' : 'Falta la salida',
            t.minutos === null ? null : crear('span', { class: 'p-secundario' }, ` · ${enTiempo(t.minutos)}`)),
          ...[t.entrada, t.salida].filter(Boolean).flatMap(notasDe)),
        persona ? boton('Corregir', () => abrirCorreccion(persona, { ...t, fecha }), { 'aria-label': `Corregir el turno de ${t.entrada ? horaDe(t.entrada) : horaDe(t.salida)}, ${diaLargo(fecha)}` }) : null)),
      ...anuladas.map((m) => crear('li', { class: 'p-anulada' }, crear('div', {}, crear('p', {}, crear('s', {}, `${mayuscula(m.marca)} ${horaDe(m)}`), ' Anulada'), ...notasDe(m))))));

  // Qué se corrigió, quién y por qué. La hora que se fichó sigue a la vista.
  const notasDe = (m) => m.correcciones.map((c) => crear('p', { class: 'p-nota-correccion' }, {
    anadir: () => `${mayuscula(m.marca)} de las ${horaDe(c.despues)} añadida a mano.`,
    cambiar: () => `${mayuscula(m.marca)} cambiada de ${horaDe(c.antes)} a ${horaDe(c.despues)}.`,
    anular: () => `${mayuscula(m.marca)} de las ${horaDe(c.antes)} anulada.`,
  }[c.que](), ` Motivo: ${c.motivo}. ${c.autor}, ${enFecha(c.creada.fecha, { day: 'numeric', month: 'short' })} a las ${c.creada.hora}.`));

  function verA(quien) {
    de = quien;
    window.scrollTo(0, 0);
    return cargarFichajes().then(() => $('fichajes').querySelector('h3')?.focus({ preventScroll: true }));
  }
  function verMes(mes) {
    mesVisto = mes;
    return cargarFichajes();
  }
  for (const b of $('fichajes-de').children) b.addEventListener('click', () => verA(b.dataset.de));
  const moverMes = (dias) => () => verMes(sumarDias(`${mesVisto}-15`, dias).slice(0, 7));
  $('mes-anterior').addEventListener('click', moverMes(-30));
  $('mes-siguiente').addEventListener('click', moverMes(30));

  $('descargar-fichajes').addEventListener('click', async () => {
    const uno = de === 'todos' ? null : personas.find((p) => p.id === (de === 'mios' ? yo.trabajador.id : de));
    if (!(uno ? [uno] : personas).some((p) => p.dias.length)) return avisar('Este mes no hay nada que descargar.');
    try {
      const fichero = await enCola(() => api('GET', `fichajes.csv?${new URLSearchParams({ mes: mesVisto, ...(uno && { trabajador: uno.id }) })}`));
      h.descargar(fichero, `fichajes-${mesVisto}${uno ? `-${uno.nombre.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : ''}.csv`);
    } catch (error) {
      avisarError(error);
    }
  });

  // ---- Corregir: un apunte nuevo, con su motivo. Solo el dueño.
  let corrigiendo = null; // { persona, entrada (la del turno, si la hay), opciones: [{ que, marca, sobre, fecha, hora, texto }] }
  const elegida = () => corrigiendo.opciones[Number(correccion.form.elements.que.value)];
  const correccion = prepararDialogo('dialogo-correccion', 'x', async ({ fecha, hora, motivo }) => {
    const { que, marca, sobre } = elegida();
    if (que !== 'anular' && !fecha.value) throw errorEn('fecha', 'Elige un día.');
    if (que !== 'anular' && !hora.value) throw errorEn('hora', 'Indica la hora.');
    await enCola(() => api('POST', 'fichajes/correcciones', {
      trabajador: corrigiendo.persona.id, que, marca, sobre, motivo: motivo.value, ...(que !== 'anular' && { fecha: fecha.value, hora: hora.value }),
    }));
    avisar('Corrección guardada.');
    await cargarFichajes();
    await h.refrescarSesion(); // Por si era un turno suyo.
  });

  function abrirCorreccion(persona, tramo) {
    const cambiar = (m) => (m ? [{ que: 'cambiar', marca: m.marca, sobre: m.id, fecha: m.fecha, hora: m.hora, texto: `Cambiar la ${m.marca} de las ${horaDe(m)}` }] : []);
    const anular = (m) => (m ? [{ que: 'anular', marca: m.marca, sobre: m.id, texto: `Anular la ${m.marca} de las ${horaDe(m)}` }] : []);
    const anadir = (marca, fecha, texto) => ({ que: 'anadir', marca, sobre: null, fecha, hora: '', texto });
    const { entrada, salida, fecha } = tramo ?? {};
    const opciones = tramo
      ? [...(salida ? [] : [anadir('salida', fecha, 'Añadir la salida que falta')]), ...(entrada ? [] : [anadir('entrada', fecha, 'Añadir la entrada que falta')]),
        ...cambiar(entrada), ...cambiar(salida), ...anular(entrada), ...anular(salida)]
      : [anadir('entrada', hoy(), 'Añadir una entrada'), anadir('salida', hoy(), 'Añadir una salida')];
    corrigiendo = { persona, opciones, entrada };
    $('titulo-correccion').textContent = `${tramo ? 'Corregir un turno' : 'Añadir un fichaje'} de ${persona.nombre}`;
    $('x-que').replaceChildren(...opciones.map((o, i) => opcion(String(i), o.texto)));
    $('x-motivo').value = '';
    ponerMomento();
    correccion.abrir($('x-que'));
  }
  function ponerMomento() {
    const { que, fecha, hora } = elegida();
    $('x-momento').hidden = que === 'anular';
    $('x-fecha').max = hoy();
    $('x-fecha').value = fecha ?? '';
    $('x-hora').value = hora ?? '';
  }
  $('x-que').addEventListener('change', ponerMomento);
  // Una salida a las 00:30 de quien entró por la tarde es del día siguiente: se pone solo ese día, a la vista.
  $('x-hora').addEventListener('change', () => {
    const { entrada } = corrigiendo;
    if (!entrada || elegida().marca !== 'salida' || !$('x-hora').value) return;
    const siguiente = sumarDias(entrada.fecha, 1);
    if (![entrada.fecha, siguiente].includes($('x-fecha').value)) return;
    $('x-fecha').value = $('x-hora').value < entrada.hora && siguiente <= hoy() ? siguiente : entrada.fecha;
  });

  // Desde "Pendiente", en Hoy.
  function irAFichajes(mes) {
    de = 'todos';
    mesVisto = mes;
    return h.irA('fichajes');
  }

  return { pintarYo, cargarTrabajadores, cargarRegistro, cargarFichajes, irAFichajes };
};
