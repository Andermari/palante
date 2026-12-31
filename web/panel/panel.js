// Panel del bar: hoy y calendario, carta, reservas, clientes, estadísticas, galería, páginas, textos, emails, idiomas y ajustes. Habla con la API del servidor (/api/...).
// Quién ha entrado, los trabajadores, el registro y los fichajes están en equipo.js.
// Los datos se pintan siempre como texto (textContent), nunca como HTML.
(() => {
  const $ = (id) => document.getElementById(id);

  // Crea un elemento: crear('button', { type: 'button', class: 'boton', onclick: f }, 'Texto', otroNodo)
  function crear(etiqueta, atributos = {}, ...hijos) {
    const nodo = document.createElement(etiqueta);
    for (const [nombre, valor] of Object.entries(atributos)) {
      if (nombre.startsWith('on')) nodo.addEventListener(nombre.slice(2), valor);
      else if (valor === true) nodo.setAttribute(nombre, '');
      else if (valor !== false && valor != null) nodo.setAttribute(nombre, valor);
    }
    nodo.append(...hijos.filter((h) => h != null));
    return nodo;
  }

  function icono(nombre) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    const uso = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    svg.setAttribute('class', 'p-icono');
    svg.setAttribute('aria-hidden', 'true');
    uso.setAttribute('href', `#i-${nombre}`);
    svg.append(uso);
    return svg;
  }

  const numero = (n) => n.toLocaleString('es-ES');
  const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
  const escribirPrecio = (n) => n.toFixed(2).replace('.', ',');
  // Devuelve null si no es un precio: admite "3", "3,7", "3.70" y "3,70 €".
  function leerPrecio(texto) {
    const limpio = texto.replace(/[\s€]/g, '').replace(',', '.');
    return /^\d+(\.\d{1,2})?$/.test(limpio) ? Number(limpio) : null;
  }
  const PRECIO_MAL = 'Escribe un precio como 3,70.';

  // ---------- Conexión con el servidor ----------
  class ErrorApi extends Error {
    constructor(mensaje, { estado, campo, faltan, cerrado, afectadas } = {}) {
      super(mensaje);
      this.estado = estado;
      this.campo = campo;
      this.faltan = faltan; // Plazas que faltan, si la reserva no cabe.
      this.cerrado = cerrado; // Si ese servicio está cerrado.
      this.afectadas = afectadas; // Reservas en lo que se quiere cerrar.
    }
  }

  async function api(metodo, ruta, datos) {
    let respuesta;
    let cuerpo;
    try {
      respuesta = await fetch(`/api/${ruta}`, {
        method: metodo,
        ...(datos && (datos instanceof Blob
          ? { headers: { 'Content-Type': 'application/octet-stream' }, body: datos }
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) })),
      });
      const esCsv = respuesta.headers.get('Content-Type')?.startsWith('text/csv');
      cuerpo = await (esCsv ? respuesta.blob() : respuesta.json());
    } catch {
      throw new ErrorApi('No hay conexión con el servidor. Comprueba que sigue arrancado.');
    }
    if (respuesta.ok) return cuerpo;
    if (respuesta.status === 401 && ruta !== 'sesion') mostrarAcceso('La sesión ha terminado. Vuelve a entrar.');
    if (respuesta.status === 403) refrescarSesion(); // Quizá le han cambiado el rol, o en otra pestaña ha entrado otra persona.
    throw new ErrorApi(cuerpo.error ?? 'Algo ha fallado.', { ...cuerpo, estado: respuesta.status });
  }

  // Las escrituras van de una en una: así "Publicar" espera al precio que se acaba de cambiar.
  let cola = Promise.resolve();
  function enCola(tarea) {
    const resultado = cola.then(tarea);
    cola = resultado.catch(() => {});
    return resultado;
  }

  // ---------- Mensaje y diálogo ----------
  let relojMensaje;
  function avisar(texto, enlace) {
    const caja = $('mensaje');
    caja.hidden = false;
    caja.querySelector('p').replaceChildren(texto, ...(enlace ? [' ', enlace] : []));
    clearTimeout(relojMensaje);
    relojMensaje = setTimeout(() => { caja.hidden = true; }, 12000);
  }
  $('mensaje').querySelector('button').addEventListener('click', () => { $('mensaje').hidden = true; });
  const avisarError = (error) => { if (error.estado !== 401) avisar(error.message); };

  // Con "casilla" (su texto), añade una marcada de inicio. Devuelve false, o { casilla: true o false }.
  function confirmar({ titulo, texto, accion, casilla, volver = 'Cancelar', peligro = false }) {
    const dialogo = $('dialogo');
    $('dialogo-titulo').textContent = titulo;
    $('dialogo-texto').textContent = texto;
    $('dialogo-si').textContent = accion;
    $('dialogo-no').textContent = volver;
    $('dialogo-casilla').parentElement.hidden = !casilla;
    $('dialogo-casilla').checked = Boolean(casilla);
    $('dialogo-casilla-texto').textContent = casilla ?? '';
    $('dialogo-si').className = `boton ${peligro ? 'p-fondo-peligro' : 'p-negro'}`;
    dialogo.returnValue = '';
    dialogo.showModal();
    return new Promise((resolver) => {
      dialogo.addEventListener('close', () => resolver(dialogo.returnValue === 'si' && { casilla: $('dialogo-casilla').checked }), { once: true });
    });
  }

  // "caja" es donde va el mensaje, o su id.
  function ponerError(caja, mensaje, control) {
    const nodo = typeof caja === 'string' ? $(caja) : caja;
    nodo.textContent = mensaje;
    nodo.hidden = !mensaje;
    if (mensaje) control?.setAttribute('aria-invalid', 'true');
    else control?.removeAttribute('aria-invalid');
  }

  // Texto de estado de una vista; con "reintentar", añade un botón.
  function ponerEstado(id, texto, reintentar) {
    $(id).replaceChildren(
      texto,
      ...(reintentar ? [crear('button', { type: 'button', class: 'boton p-borde', onclick: reintentar }, 'Reintentar')] : []),
    );
  }

  // ---------- Acceso ----------
  function mostrarAcceso(motivo = '') {
    for (const abierto of document.querySelectorAll('dialog[open]')) abierto.close();
    $('arranque').hidden = true;
    $('panel').hidden = true;
    $('acceso').hidden = false;
    $('acceso-motivo').textContent = motivo;
    $('acceso-motivo').hidden = !motivo;
    $($('usuario').value ? 'clave' : 'usuario').focus();
  }

  // "yo" es lo que dice el servidor de quien ha entrado: { trabajador, pestanas, fichaje }.
  let yo = null;
  function mostrarPanel(sesion) {
    // Si entra otra persona, o la misma con otro rol, se empieza de cero: en la página quedan datos de la anterior.
    if (yo && (yo.trabajador.id !== sesion.trabajador.id || yo.trabajador.rol !== sesion.trabajador.rol)) return window.location.reload();
    yo = sesion;
    equipo.pintarYo(yo);
    for (const v of VISTAS) document.querySelector(`.p-pestanas a[href="#${v}"]`).hidden = !yo.pestanas.includes(v);
    // Botones que no todos los roles tienen dentro de Clientes. El servidor los niega igualmente (403).
    $('borrar-cliente').hidden = !yo.botones?.borrar_cliente;
    $('descargar-clientes').hidden = !yo.botones?.descargar_clientes;
    $('arranque').hidden = true;
    $('acceso').hidden = true;
    if (!$('panel').hidden) return undefined; // Ya estaba dentro: solo se ha puesto al día quién es.
    $('panel').hidden = false;
    return cambiarVista();
  }

  async function refrescarSesion() {
    try {
      const sesion = await api('GET', 'sesion');
      if (!sesion.sesion) mostrarAcceso('La sesión ha terminado. Vuelve a entrar.');
      else if (!$('panel').hidden) mostrarPanel(sesion);
    } catch {
      // Sin conexión: ya lo dirá lo siguiente que se haga.
    }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !$('panel').hidden) refrescarSesion(); });

  $('form-acceso').addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = e.target.querySelector('[type="submit"]');
    if (boton.disabled) return;
    for (const campo of ['usuario', 'clave']) ponerError('error-acceso', '', $(campo));
    boton.disabled = true;
    try {
      const sesion = await api('POST', 'sesion', { usuario: $('usuario').value, clave: $('clave').value });
      $('clave').value = '';
      mostrarPanel(sesion);
    } catch (error) {
      ponerError('error-acceso', error.message, $(error.campo ?? 'clave'));
      $(error.campo ?? 'clave').select();
    } finally {
      boton.disabled = false;
    }
  });

  $('cerrar-sesion').addEventListener('click', async () => {
    guardarTabla();
    if (haySubidas() || !(await puedeDejarFormulario()) || !(await puedeDejarTarjetas()) || !(await puedeDejarEmails())
      || !(await puedeDejarMesa()) || !(await puedeDejarSugerencia()) || !(await puedeDejarNota())) return;
    try {
      await enCola(() => api('DELETE', 'sesion'));
      window.location.replace(window.location.pathname); // Recargar borra de la página los datos que se veían.
    } catch (error) {
      avisarError(error);
    }
  });

  // ---------- Pestañas ----------
  const NOMBRES_IDIOMAS = { es: 'castellano', eu: 'euskera', en: 'inglés', fr: 'francés' }; // Los de tools/lib/idiomas/lista.mjs.
  const enOtroIdioma = ({ idioma = 'es' }) => (idioma === 'es' ? null : NOMBRES_IDIOMAS[idioma]);

  const VISTAS = ['hoy', 'carta', 'reservas', 'clientes', 'estadisticas', 'galeria', 'paginas', 'textos', 'emails', 'idiomas', 'ajustes', 'trabajadores', 'registro', 'fichajes'];
  let vista = null;

  function cambiarVista() {
    const pedida = window.location.hash.slice(1);
    vista = yo.pestanas.includes(pedida) ? pedida : yo.pestanas[0];
    $('mensaje').hidden = true;
    for (const v of VISTAS) {
      $(`vista-${v}`).hidden = v !== vista;
      const enlace = document.querySelector(`.p-pestanas a[href="#${v}"]`);
      if (v !== vista) {
        enlace.removeAttribute('aria-current');
        continue;
      }
      enlace.setAttribute('aria-current', 'page');
      // En un móvil muy estrecho la fila se desplaza: la activa tiene que verse entera.
      const fila = enlace.parentElement;
      fila.scrollTo({ left: enlace.offsetLeft - fila.offsetLeft - 20 });
    }
    // Hay una sola barra de publicar: se lleva a la vista que se abre, debajo del título.
    // Las demás pestañas no tienen nada que publicar.
    if (['carta', 'galeria', 'paginas', 'textos', 'idiomas', 'ajustes'].includes(vista)) {
      $(`vista-${vista}`).querySelector('.p-cabecera').after($('desfasados'), $('barra-publicar'));
    }
    $('barra-publicar').hidden = !pendiente;
    return cargarVista();
  }
  // Abre otra pestaña desde un botón y espera a que esté cargada. Con "atrás" se vuelve a la de antes.
  function irA(otra) {
    window.history.pushState(null, '', `#${otra}`);
    window.scrollTo(0, 0);
    return cambiarVista();
  }
  const cargarVista = () => ({
    hoy: () => cargarHoy(), carta: () => Promise.all([cargarCarta(), enFuera && cargarFuera()]), estadisticas: () => cargarEstadisticas(), reservas: () => Promise.all([cargarReservas(), cargarSolicitudes()]), clientes: () => Promise.all([cargarClientes(), cargarBuzon()]),
    galeria: cargarGaleria, paginas: cargarPaginas, emails: cargarEmails, idiomas: () => cargarTraducciones(), textos: () => cargarGrupo('textos'), ajustes: () => cargarGrupo('ajustes'),
    trabajadores: () => equipo.cargarTrabajadores(), registro: () => equipo.cargarRegistro(), fichajes: () => equipo.cargarFichajes(),
  })[vista]();
  window.addEventListener('hashchange', () => { if (!$('panel').hidden) cambiarVista(); });

  // ---------- Cambios sin publicar: carta, galería, páginas, textos, ajustes y traducciones juntos ----------
  let pendiente = null; // { cambios, detalle, desfasados, programacion, deshacer } de la última respuesta del servidor.

  function pintarBarra({ cambios, detalle, desfasados, programacion, deshacer }) {
    const otros = JSON.stringify(desfasados) !== JSON.stringify(pendiente?.desfasados);
    pendiente = { cambios, detalle, desfasados, programacion, deshacer };
    pintarProgramacion();
    $('ultima-publicacion').hidden = !deshacer;
    if (deshacer) {
      $('ultima-publicacion').querySelector('p').textContent = `Última publicación: ${momentoEnElBar(deshacer.cuando)}${deshacer.quien ? `, por ${deshacer.quien}` : ''} (${plural(deshacer.cambios, 'cambio', 'cambios')}).`;
    }
    if (otros) pintarDesfasados();
    const [titulo, resto] = $('cambios').children;
    const partes = [
      detalle.anadidos && plural(detalle.anadidos, 'plato añadido', 'platos añadidos'),
      detalle.modificados && plural(detalle.modificados, 'plato modificado', 'platos modificados'),
      detalle.eliminados && plural(detalle.eliminados, 'plato eliminado', 'platos eliminados'),
      detalle.secciones && plural(detalle.secciones, 'foto de sección', 'fotos de sección'),
      detalle.fotos_anadidas && plural(detalle.fotos_anadidas, 'foto añadida', 'fotos añadidas'),
      detalle.fotos_borradas && plural(detalle.fotos_borradas, 'foto borrada', 'fotos borradas'),
      detalle.descripciones && plural(detalle.descripciones, 'descripción de foto', 'descripciones de fotos'),
      detalle.orden_fotos && 'orden de las fotos',
      detalle.paginas && plural(detalle.paginas, 'página', 'páginas'),
      detalle.textos && plural(detalle.textos, 'texto', 'textos'),
      detalle.ajustes && plural(detalle.ajustes, 'ajuste', 'ajustes'),
      ...Object.entries(detalle.traducciones).map(([codigo, n]) => n && plural(n, `texto en ${NOMBRES_IDIOMAS[codigo]}`, `textos en ${NOMBRES_IDIOMAS[codigo]}`)),
    ].filter(Boolean);
    $('barra-publicar').hidden = false;
    titulo.textContent = cambios ? `${plural(cambios, 'cambio', 'cambios')} sin publicar.` : desfasados.length ? 'Sin cambios nuevos.' : 'Todo publicado.';
    resto.textContent = cambios
      ? `${partes.join(', ')}. La web sigue mostrando la versión anterior.`
      : 'La web muestra lo mismo que ves aquí.';
    if (desfasados.length && cambios) resto.textContent += ' Para publicar, descarta antes los cambios antiguos de arriba.';
    // No se usa "disabled": el botón tiene que responder aunque el último cambio se esté guardando todavía.
    $('aviso-imprimir').hidden = !cambios;
    $('publicar').setAttribute('aria-disabled', String(!cambios || desfasados.length > 0));
    $('programar').setAttribute('aria-disabled', String(!cambios || desfasados.length > 0));
    $('descartar').setAttribute('aria-disabled', String(!cambios));
  }

  // ---- Publicación programada: solo cabe una. Mientras está puesta se puede seguir cambiando todo.
  const cuandoSera = ({ fecha, hora }) => `${diaLargo(fecha)} a las ${hora.replace(/^0/, '')}`;
  let relojProgramada;
  function pintarProgramacion() {
    const { programada, ultima } = pendiente.programacion;
    $('programar').hidden = Boolean(programada);
    $('programada').hidden = !programada;
    $('ultima-programada').hidden = !ultima;
    if (programada) {
      $('programada').querySelector('p').replaceChildren(
        crear('strong', {}, `Se publicará el ${cuandoSera(programada)}.`),
        pendiente.desfasados.length ? ' Pero antes hay que descartar los cambios antiguos de arriba: con ellos no se publicará nada.'
          : ' A partir de esa hora, en menos de una hora. Puedes seguir cambiando cosas: se publicará lo que haya entonces.',
      );
    }
    if (ultima) {
      const comoFue = {
        publicada: `Se publicó lo programado para el ${cuandoSera(ultima)}: ${plural(ultima.cambios, 'cambio', 'cambios')}.${ultima.tarde ? ` El servidor estaba apagado a esa hora: se publicó ${momentoEnElBar(ultima.terminada)}.` : ''}`,
        vacia: `El ${cuandoSera(ultima)} no había cambios que publicar.`,
        fallida: `No se publicó lo programado para el ${cuandoSera(ultima)}.`,
      }[ultima.estado];
      $('ultima-programada').classList.toggle('p-fallida', ultima.estado === 'fallida');
      $('ultima-programada').querySelector('p').replaceChildren(crear('strong', {}, comoFue), ultima.motivo ? ` ${ultima.motivo}` : '');
    }
    // Con el panel abierto a esa hora, se vuelve a mirar cómo ha quedado.
    clearTimeout(relojProgramada);
    const falta = programada ? Date.parse(programada.momento) - Date.now() + 3000 : 0;
    if (programada && falta < 2 ** 31) relojProgramada = setTimeout(() => { if (!$('panel').hidden) cargarVista(); }, Math.max(falta, 60000));
  }
  const momentoEnElBar = (instante) => {
    const [fecha, hora] = new Date(instante).toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' }).split(' ');
    return `el ${cuandoSera({ fecha, hora: hora.slice(0, 5) })}`;
  };

  const formProgramar = $('form-programar');
  const cerrarProgramar = () => $('dialogo-programar').close();
  $('salir-programar').addEventListener('click', cerrarProgramar);
  $('programar').addEventListener('click', async () => {
    if (!(await listoParaPublicar())) return;
    const { fecha, hora } = formProgramar.elements;
    for (const c of [fecha, hora]) ponerError(`error-g-${c.name}`, '', c);
    ponerError('error-g', '');
    fecha.min = enElBar().slice(0, 10);
    fecha.value = sumarDias(fecha.min, 1);
    hora.value = '09:00';
    $('dialogo-programar').showModal();
  });
  formProgramar.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = formProgramar.querySelector('[type="submit"]');
    if (boton.disabled) return;
    const { fecha, hora } = formProgramar.elements;
    for (const c of [fecha, hora]) ponerError(`error-g-${c.name}`, c.value ? '' : c === fecha ? 'Elige un día.' : 'Indica una hora.', c);
    ponerError('error-g', '');
    const vacio = [fecha, hora].find((c) => !c.value);
    if (vacio) return vacio.focus();
    boton.disabled = true;
    try {
      pintarBarra(await enCola(() => api('POST', 'publicacion', { fecha: fecha.value, hora: hora.value })));
      cerrarProgramar();
      avisar(`Programado: se publicará el ${cuandoSera(pendiente.programacion.programada)}.`);
      $('cancelar-programada').focus({ preventScroll: true });
    } catch (error) {
      if (error.estado === 401) return;
      const control = ['fecha', 'hora'].includes(error.campo) ? formProgramar.elements[error.campo] : null;
      ponerError(control ? `error-g-${error.campo}` : 'error-g', error.message, control);
      control?.focus();
    } finally {
      boton.disabled = false;
    }
  });
  $('cancelar-programada').addEventListener('click', async () => {
    try {
      pintarBarra(await enCola(() => api('DELETE', 'publicacion')));
      avisar('Programación cancelada. Los cambios siguen aquí, sin publicar.');
      $('programar').focus({ preventScroll: true });
    } catch (error) {
      avisarError(error);
      if (error.estado === 404) cargarVista(); // Se acaba de publicar.
    }
  });
  $('olvidar-ultima').addEventListener('click', async () => {
    try {
      pintarBarra(await enCola(() => api('DELETE', 'publicacion/ultima')));
      $('publicar').focus({ preventScroll: true });
    } catch (error) {
      avisarError(error);
    }
  });

  // ---- Deshacer la última publicación: la web vuelve a como estaba antes de ella.
  $('deshacer-publicacion').addEventListener('click', async () => {
    if (haySubidas() || !(await puedeDejarFormulario('publicar')) || !(await puedeDejarTarjetas('publicar'))) return;
    guardarTabla();
    await cola;
    const { deshacer, cambios, desfasados, programacion } = pendiente;
    if (!deshacer) return;
    const seguro = await confirmar({
      titulo: 'Deshacer la última publicación',
      texto: [
        `La web volverá a verse como antes de publicar ${momentoEnElBar(deshacer.cuando)} (${plural(deshacer.cambios, 'cambio', 'cambios')}${deshacer.quien ? `, de ${deshacer.quien}` : ''}).`,
        (cambios || desfasados.length) && 'Los cambios sin publicar hechos sobre lo que se deshace quedarán como antiguos: podrás ver qué eran, pero solo descartarlos.',
        programacion.programada && 'La publicación programada se cancela.',
      ].filter(Boolean).join(' '),
      accion: 'Deshacer',
      peligro: true,
    });
    if (!seguro) return;
    try {
      await enCola(async () => {
        const { deshechos, ...nueva } = await api('POST', 'publicacion/deshacer', { version: deshacer.version });
        await repintarTodo(nueva);
        avisar(`Publicación deshecha: ${plural(deshechos, 'cambio', 'cambios')}. La web vuelve a estar como antes.`,
          crear('a', { href: '../index.html', target: '_blank', rel: 'noopener' }, 'Ver la web'));
      });
    } catch (error) {
      avisarError(error);
      cargarVista();
    }
  });

  // Borradores hechos sobre una versión anterior de lo publicado. No se pueden publicar ni seguir: solo descartar.
  function pintarDesfasados() {
    const { desfasados } = pendiente;
    $('desfasados').hidden = !desfasados.length;
    $('desfasados').replaceChildren(...desfasados.map((d) => crear('section', { class: 'p-desfase' },
      crear('div', { role: 'status' },
        crear('p', {}, crear('strong', {}, `Hay cambios guardados sobre una versión antigua ${d.de}.`), ' Lo publicado ha cambiado desde entonces.'),
        crear('p', {}, 'Aquí ves lo publicado. Si se publicaran esos cambios:'),
        crear('ul', {}, ...d.resumen.map((linea) => crear('li', {}, linea)))),
      crear('button', { type: 'button', class: 'boton p-borde', onclick: () => descartarDesfasado(d) }, 'Descartar esos cambios'))));
    // Mientras tanto, esa parte solo se puede mirar.
    for (const nodo of document.querySelectorAll('[data-parte]')) {
      nodo.disabled = desfasados.some((d) => d.parte === nodo.dataset.parte);
    }
  }

  async function descartarDesfasado({ parte, de }) {
    const seguro = await confirmar({
      titulo: 'Descartar esos cambios',
      texto: `Se borrarán los cambios guardados sobre la versión antigua ${de}. La web no cambia: sigue como la ves ahora.`,
      accion: 'Descartar',
      peligro: true,
    });
    if (!seguro) return;
    try {
      pintarBarra(await enCola(() => api('POST', `borradores/${parte}/descartar`)));
      await cargarVista();
      avisar('Cambios antiguos descartados. Ya puedes hacer cambios nuevos.');
      $(`vista-${vista}`).querySelector('h1').scrollIntoView({ block: 'nearest' });
    } catch (error) {
      avisarError(error);
    }
  }

  // ---------- Carta ----------
  let carta = null; // Lo último que ha devuelto el servidor.
  let categoria = null;
  const filas = new Map(); // id de plato -> fila. Se reutilizan para no perder el foco ni lo que se escribe.

  const todosLosPlatos = () => carta.categorias.flatMap((c) => c.platos);
  const buscarPlato = (id) => todosLosPlatos().find((p) => p.id === id);

  async function cargarCarta() {
    if (!carta) ponerEstado('estado-carta', 'Cargando la carta…');
    try {
      aplicarCarta(await enCola(() => api('GET', 'carta')));
      guardarTabla(); // Lo que se quedó sin enviar, si la sesión caducó a medias.
    } catch (error) {
      if (carta) avisarError(error);
      else ponerEstado('estado-carta', error.message, cargarCarta);
    }
  }

  function aplicarCarta(nueva) {
    carta = nueva;
    categoria ??= carta.categorias[0].id;
    pintarBarra(carta);
    pintarCategorias();
    pintarPlatos();
    refrescarFormulario();
    pintarTabla();
  }

  function pintarCategorias() {
    const caja = $('categorias');
    if (!caja.children.length) {
      caja.append(crear('button', { type: 'button', 'data-id': '', onclick: () => elegirCategoria(categoria, { todas: true }) }, 'Todos'), ...carta.categorias.map((c) => crear('button', {
        type: 'button', 'data-id': c.id, onclick: () => elegirCategoria(c.id),
      }, c.nombre)));
      $('p-categoria').append(...carta.categorias.map((c) => crear('option', { value: c.id }, c.nombre)));
      $('p-alergenos').append(...carta.alergenos.map((a) => crear('label', { class: 'p-casilla' },
        crear('input', { type: 'checkbox', name: 'alergenos', value: a.id }), crear('span', {}, a.nombre))));
    }
    caja.hidden = enFuera;
    caja.firstElementChild.hidden = !enTabla; // "Todos" es solo para la tabla de alérgenos.
    const elegida = enTabla && todas ? '' : categoria;
    for (const boton of caja.children) boton.setAttribute('aria-pressed', String(boton.dataset.id === elegida));
    $('imprimir-seccion').href = `../imprimir/${encodeURIComponent(categoria)}.html`;
  }

  function elegirCategoria(id, { todas: enteras = false } = {}) {
    categoria = id;
    todas = enteras;
    pintarCategorias();
    pintarPlatos();
    pintarTabla();
    // Desplaza solo la fila de categorías, no la página.
    const caja = $('categorias');
    const boton = caja.querySelector('[aria-pressed="true"]');
    caja.scrollTo({ left: boton.offsetLeft - caja.offsetLeft - 20 });
  }

  function etiquetaDe(plato) {
    const { nuevo, cambiados, disponible } = plato;
    const partes = [];
    if (!disponible) partes.push('Agotado');
    if (nuevo) partes.push('Nuevo');
    else if (cambiados.length === 1 && cambiados[0] === 'precio') partes.push('Precio cambiado');
    else if (cambiados.length && !(cambiados.length === 1 && cambiados[0] === 'disponible' && !disponible)) partes.push('Modificado');
    return partes.join(' · ');
  }

  function crearFila(id) {
    const nombre = crear('span');
    const formato = crear('small');
    const etiqueta = crear('span', { class: 'p-etiqueta' });
    const precio = crear('input', {
      class: 'p-precio', type: 'text', inputmode: 'decimal', autocomplete: 'off',
      oninput: () => {
        fila.escribiendo = true;
        $('publicar').setAttribute('aria-disabled', 'false'); // Se puede pulsar sin salir antes del campo.
      },
      onchange: () => guardarPrecio(id, fila),
      onkeydown: (e) => {
        if (e.key === 'Enter') precio.blur();
        if (e.key === 'Escape') {
          fila.escribiendo = false;
          precio.removeAttribute('aria-invalid');
          fila.pintar(buscarPlato(id));
        }
      },
    });
    const disponible = crear('input', {
      type: 'checkbox',
      onchange: () => guardarCampo(id, { disponible: disponible.checked }).catch((error) => {
        disponible.checked = !disponible.checked;
        avisarError(error);
      }),
    });
    const editar = crear('button', { type: 'button', class: 'p-boton-icono', onclick: () => abrirPlato(id) }, icono('editar'));
    const eliminar = crear('button', { type: 'button', class: 'p-boton-icono p-peligro', onclick: () => eliminarPlato(id) }, icono('eliminar'));
    const nodo = crear('li', { class: 'p-fila' },
      crear('span', { class: 'p-nombre' }, nombre, formato),
      precio,
      crear('span', { class: 'p-marcas' }, crear('label', { class: 'p-casilla' }, disponible, 'Disponible'), etiqueta),
      crear('span', { class: 'p-botones' }, editar, eliminar));
    const fila = {
      nodo,
      precio,
      escribiendo: false,
      pintar(plato) {
        nombre.textContent = plato.nombre;
        formato.textContent = plato.formato ? ` / ${plato.formato}` : '';
        etiqueta.textContent = etiquetaDe(plato);
        if (!fila.escribiendo) precio.value = escribirPrecio(plato.precio);
        disponible.checked = plato.disponible;
        precio.setAttribute('aria-label', `Precio de ${plato.nombre}`);
        disponible.setAttribute('aria-label', `Disponible: ${plato.nombre}`);
        editar.setAttribute('aria-label', `Editar ${plato.nombre}`);
        eliminar.setAttribute('aria-label', `Eliminar ${plato.nombre}`);
        nodo.classList.toggle('p-agotado', !plato.disponible);
        nodo.classList.toggle('p-elegido', editando?.id === id);
      },
    };
    return fila;
  }

  function pintarPlatos() {
    const { platos } = carta.categorias.find((c) => c.id === categoria);
    const vivos = new Set(todosLosPlatos().map((p) => p.id));
    for (const id of filas.keys()) if (!vivos.has(id)) filas.delete(id);
    const nodos = platos.map((plato) => {
      if (!filas.has(plato.id)) filas.set(plato.id, crearFila(plato.id));
      const fila = filas.get(plato.id);
      fila.pintar(plato);
      return fila.nodo;
    });
    // Solo se tocan los nodos si cambia la lista: recolocarlos quitaría el foco.
    const lista = $('platos');
    if (nodos.length !== lista.children.length || nodos.some((n, i) => n !== lista.children[i])) lista.replaceChildren(...nodos);
    $('tabla-platos').hidden = !platos.length || enTabla || enFuera;
    ponerEstado('estado-carta', platos.length || enFuera || (enTabla && todas) ? '' : 'No hay platos en esta categoría. Añade el primero.');
  }

  const guardarCampo = (id, datos) => enCola(async () => aplicarCarta(await api('PUT', `platos/${id}`, datos)));

  async function guardarPrecio(id, fila) {
    const escrito = fila.precio.value;
    const valor = leerPrecio(escrito);
    try {
      if (valor === null) throw new ErrorApi(PRECIO_MAL);
      await enCola(async () => {
        const nueva = await api('PUT', `platos/${id}`, { precio: valor });
        // Si mientras tanto se ha seguido escribiendo, se respeta lo nuevo.
        if (fila.precio.value === escrito) fila.escribiendo = false;
        fila.precio.removeAttribute('aria-invalid');
        aplicarCarta(nueva);
      });
    } catch (error) {
      fila.precio.setAttribute('aria-invalid', 'true');
      const nombre = buscarPlato(id)?.nombre;
      avisarError(new ErrorApi(nombre ? `${nombre}. ${error.message}` : error.message, error));
    }
  }

  async function eliminarPlato(id) {
    const plato = buscarPlato(id);
    const seguro = await confirmar({
      titulo: `Eliminar ${plato.nombre}`,
      texto: 'Desaparecerá de la web cuando publiques. Si solo se ha acabado hoy, es mejor quitar la marca de "Disponible".',
      accion: 'Eliminar',
      peligro: true,
    });
    if (!seguro) return;
    try {
      await enCola(async () => {
        const nueva = await api('DELETE', `platos/${id}`);
        if (editando?.id === id) cerrarFormulario();
        aplicarCarta(nueva);
      });
      avisar(`${plato.nombre}: eliminado del borrador.`);
      $('anadir').focus({ preventScroll: true });
    } catch (error) {
      avisarError(error);
    }
  }

  // ---------- Alérgenos: la tabla ----------
  // Una fila por plato y una casilla por alérgeno. Lo que se marca se guarda solo en el borrador, por lotes: se espera un
  // instante a que se deje de marcar y va todo junto. En el móvil el CSS la convierte en una lista con los nombres escritos.
  let enTabla = false; // Si se ve la tabla en lugar de la lista de platos.
  let todas = false; // Si la tabla enseña todas las categorías o solo "categoria".
  let relojTabla;
  const sinGuardar = new Map(); // id de plato -> { alergenos, revisado } todavía sin enviar o sin respuesta.
  const filasAlergenos = new Map(); // id de plato -> fila
  const tabla = $('tabla-alergenos');

  const alergenosDe = (plato) => sinGuardar.get(plato.id) ?? { alergenos: plato.alergenos, revisado: plato.revisado };

  function crearFilaAlergenos(id) {
    const nombre = crear('span');
    const situacion = crear('span');
    const nota = crear('small');
    const casilla = () => crear('input', {
      type: 'checkbox', tabindex: -1, onchange: () => anotarAlergenos(id, { alergenos: suyos.flatMap((c, i) => (c.checked ? [carta.alergenos[i].id] : [])), revisado: revisado.checked }),
    });
    const revisado = casilla();
    const suyos = carta.alergenos.map(casilla);
    const nodo = crear('tr', { role: 'row' },
      crear('th', { scope: 'row', role: 'rowheader' }, nombre),
      crear('td', { role: 'gridcell' }, crear('label', {}, revisado, crear('span', {}, situacion, nota))),
      ...suyos.map((c, i) => crear('td', { role: 'gridcell' }, crear('label', {}, c, crear('span', {}, carta.alergenos[i].nombre)))));
    return {
      nodo,
      pintar(plato) {
        const actual = alergenosDe(plato);
        nombre.textContent = plato.disponible ? plato.nombre : `${plato.nombre} (agotado)`;
        revisado.checked = actual.revisado;
        revisado.setAttribute('aria-label', `${plato.nombre}: revisado`);
        situacion.textContent = actual.revisado ? 'Revisado' : 'Sin revisar';
        nota.textContent = actual.revisado && !actual.alergenos.length ? 'No contiene ninguno' : '';
        nodo.classList.toggle('p-revisado', actual.revisado);
        suyos.forEach((c, i) => {
          c.checked = actual.alergenos.includes(carta.alergenos[i].id);
          c.setAttribute('aria-label', `${plato.nombre}: ${carta.alergenos[i].nombre}`);
        });
      },
    };
  }

  function pintarTabla() {
    for (const boton of $('ver-carta').children) boton.setAttribute('aria-pressed', String(boton.dataset.ver === (enTabla ? 'alergenos' : enFuera ? 'fuera' : 'platos')));
    $('revision').hidden = !enTabla;
    $('fuera').hidden = !enFuera;
    $('vista-carta').classList.toggle('p-en-fuera', enFuera); // Sin la barra de Publicar: aquí no hace falta.
    for (const id of ['imprimir-carta', 'anadir', 'edicion']) $(id).hidden = enTabla || enFuera;
    if (!enTabla) return;
    if (!tabla.tHead) {
      const rotulo = (texto) => crear('th', { scope: 'col', role: 'columnheader' }, crear('span', {}, texto));
      tabla.append(crear('thead', { role: 'rowgroup' }, crear('tr', { role: 'row' },
        rotulo('Plato'), rotulo('Estado'), ...carta.alergenos.map((a) => rotulo(a.nombre)))));
    }
    const vistas = carta.categorias.filter((c) => (todas || c.id === categoria) && c.platos.length);
    const vivos = new Set(todosLosPlatos().map((p) => p.id));
    for (const id of filasAlergenos.keys()) if (!vivos.has(id)) filasAlergenos.delete(id);
    for (const plato of vistas.flatMap((c) => c.platos)) {
      if (!filasAlergenos.has(plato.id)) filasAlergenos.set(plato.id, crearFilaAlergenos(plato.id));
      filasAlergenos.get(plato.id).pintar(plato);
    }
    // Las filas solo se recolocan si cambia la lista: hacerlo siempre quitaría el foco.
    const orden = JSON.stringify(vistas.map((c) => [c.id, ...c.platos.map((p) => p.id)]));
    if (tabla.dataset.orden !== orden) {
      tabla.dataset.orden = orden;
      for (const cuerpo of [...tabla.tBodies]) cuerpo.remove();
      tabla.append(...vistas.map((c) => crear('tbody', { role: 'rowgroup' },
        todas ? crear('tr', { role: 'row', class: 'p-fila-categoria' }, crear('th', { colspan: carta.alergenos.length + 2, scope: 'rowgroup', role: 'rowheader' }, crear('span', {}, c.nombre))) : null,
        ...c.platos.map((p) => filasAlergenos.get(p.id).nodo))));
      tabla.parentElement.scrollTo(0, 0);
      if (!tabla.querySelector('[tabindex="0"]')) tabla.querySelector('input')?.setAttribute('tabindex', '0');
    }
    tabla.parentElement.hidden = !vistas.length;
    pintarRecuento();
  }

  function pintarRecuento() {
    const platos = todosLosPlatos().map(alergenosDe);
    $('cuenta-revisados').textContent = `${platos.filter((p) => p.revisado).length} de ${plural(platos.length, 'plato revisado', 'platos revisados')}`;
    const amedias = platos.filter((p) => !p.revisado && p.alergenos.length).length;
    $('marcados-sin-revisar').hidden = !amedias;
    $('marcados-sin-revisar').textContent = amedias === 1
      ? 'Un plato tiene alérgenos marcados y sigue sin revisar: la web no los enseña.'
      : `${amedias} platos tienen alérgenos marcados y siguen sin revisar: la web no los enseña.`;
    $('revisar-categoria').hidden = todas;
    $('revisar-categoria').setAttribute('aria-disabled', String(!porRevisar().length));
  }
  const porRevisar = () => carta.categorias.find((c) => c.id === categoria).platos.filter((p) => !alergenosDe(p).revisado);

  function anotarAlergenos(id, cambio) {
    sinGuardar.set(id, cambio);
    filasAlergenos.get(id)?.pintar(buscarPlato(id));
    pintarRecuento();
    $('publicar').setAttribute('aria-disabled', 'false'); // Se puede pulsar sin esperar a que se guarde.
    ponerEstado('estado-alergenos', 'Guardando…');
    clearTimeout(relojTabla);
    relojTabla = setTimeout(guardarTabla, 600);
  }

  function guardarTabla() {
    clearTimeout(relojTabla);
    if (!sinGuardar.size) return cola;
    return enCola(async () => {
      const lote = [...sinGuardar];
      if (!lote.length) return;
      try {
        const nueva = await api('PUT', 'carta/alergenos', { platos: Object.fromEntries(lote) });
        // Lo que se ha marcado mientras tanto en esos platos sigue pendiente y saldrá en el lote siguiente.
        for (const [id, cambio] of lote) if (sinGuardar.get(id) === cambio) sinGuardar.delete(id);
        aplicarCarta(nueva);
        if (!sinGuardar.size) ponerEstado('estado-alergenos', 'Guardado. Se verá en la web al publicar.');
      } catch (error) {
        if (!error.estado) ponerEstado('estado-alergenos', `Sin guardar. ${error.message}`, guardarTabla);
        else if (error.estado !== 401) {
          // El servidor no lo admite (por ejemplo, el plato ya no existe): se vuelve a lo que hay guardado, y se dice.
          sinGuardar.clear();
          ponerEstado('estado-alergenos', `No se han guardado los últimos alérgenos que has marcado. ${error.message}`);
          aplicarCarta(await api('GET', 'carta'));
        }
      }
    }).catch(avisarError);
  }

  for (const boton of $('ver-carta').children) {
    boton.addEventListener('click', async () => {
      const { ver } = boton.dataset;
      if (!carta || boton.getAttribute('aria-pressed') === 'true' || !(await puedeDejarFormulario()) || !(await puedeDejarSugerencia())) return;
      cerrarFormulario();
      cerrarSugerencia();
      enTabla = ver === 'alergenos';
      enFuera = ver === 'fuera';
      if (enFuera) cargarFuera();
      ponerEstado('estado-alergenos', '');
      elegirCategoria(categoria);
    });
  }

  $('revisar-categoria').addEventListener('click', async () => {
    const platos = porRevisar();
    const { nombre } = carta.categorias.find((c) => c.id === categoria);
    if (!platos.length) return avisar(`${nombre}: ya están todos revisados.`);
    const vacios = platos.filter((p) => !alergenosDe(p).alergenos.length).length;
    const seguro = await confirmar({
      titulo: `Marcar ${nombre} como revisada`,
      texto: `${platos.length === 1 ? 'Se dará por revisado 1 plato' : `Se darán por revisados ${platos.length} platos`}.${vacios
        ? ` ${vacios === 1 ? 'Uno no tiene' : `${vacios} no tienen`} ningún alérgeno marcado: la web dirá que no ${vacios === 1 ? 'contiene' : 'contienen'} ninguno de los 14. Hazlo solo si lo has comprobado.`
        : ' La web enseñará sus alérgenos cuando publiques.'}`,
      accion: 'Marcar como revisada',
    });
    if (!seguro) return;
    for (const plato of platos) anotarAlergenos(plato.id, { ...alergenosDe(plato), revisado: true });
    guardarTabla();
  });

  // Con el teclado, la tabla es una sola parada del tabulador: dentro se va con las flechas y el espacio marca.
  tabla.addEventListener('focusin', (e) => {
    tabla.querySelector('[tabindex="0"]')?.setAttribute('tabindex', '-1');
    e.target.setAttribute('tabindex', '0');
    // Que no quede bajo las cabeceras fijas. Con el ratón no hace falta, y mover la caja a mitad del clic lo perdería.
    if (e.target.matches(':focus-visible')) e.target.closest('td').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  });
  tabla.addEventListener('keydown', (e) => {
    if (e.altKey || e.metaKey || e.shiftKey) return;
    const lineas = [...tabla.querySelectorAll('tr:has(input)')].map((f) => [...f.querySelectorAll('input')]);
    const y = lineas.findIndex((linea) => linea.includes(e.target));
    if (y === -1) return;
    const x = lineas[y].indexOf(e.target);
    const ultima = lineas[y].length - 1;
    const destino = {
      ArrowLeft: [y, x - 1], ArrowRight: [y, x + 1], ArrowUp: [y - 1, x], ArrowDown: [y + 1, x],
      Home: [e.ctrlKey ? 0 : y, 0], End: [e.ctrlKey ? lineas.length - 1 : y, ultima],
    }[e.key];
    if (!destino) return;
    e.preventDefault();
    lineas[destino[0]]?.[destino[1]]?.focus();
  });

  // ---------- Fuera de carta ----------
  // Sugerencias que caducan solas. Valen al guardar: aquí no se toca la barra de Publicar.
  const formSugerencia = $('form-sugerencia');
  const sug = formSugerencia.elements;
  const CAMPOS_SUGERENCIA = ['nombre', 'precio', 'descripcion', 'hasta', 'dias'];
  const ANTERIORES_VISTAS = 5;
  let enFuera = false; // Si se ven las sugerencias en lugar de los platos.
  let sugerencias = null; // Lo último que ha devuelto el servidor.
  let sugiriendo = null; // { id, inicial } del formulario abierto; id null si es nueva.
  let verAnteriores = false;

  const marcadas = (caja) => [...$(caja).querySelectorAll('input:checked')].map((c) => c.value);
  const leerSugerencia = () => ({
    nombre: sug.nombre.value.trim(), descripcion: sug.descripcion.value.trim(), precio: sug.precio.value.trim(), cuando: sug.cuando.value,
    hasta: sug.hasta.value, dias: marcadas('s-dias').map(Number), alergenos: marcadas('s-alergenos'), revisado: sug.revisado.checked,
  });
  const sugerenciaTocada = () => Boolean(sugiriendo) && JSON.stringify(leerSugerencia()) !== sugiriendo.inicial;
  const puedeDejarSugerencia = async () => !sugerenciaTocada() || confirmar({
    titulo: 'Hay una sugerencia sin guardar', texto: 'Lo que has escrito se perderá.', accion: 'Seguir sin guardar',
  });

  async function cargarFuera() {
    if (!sugerencias) ponerEstado('estado-fuera', 'Cargando las sugerencias…');
    try {
      aplicarSugerencias(await enCola(() => api('GET', 'sugerencias')));
    } catch (error) {
      if (sugerencias) avisarError(error);
      else ponerEstado('estado-fuera', error.message, cargarFuera);
    }
  }

  function aplicarSugerencias(nuevas) {
    sugerencias = nuevas;
    ponerEstado('estado-fuera', '');
    $('listas-fuera').hidden = false;
    if (!$('s-dias').querySelector('input')) {
      $('s-dias').querySelector('.p-dias-semana').append(...DIAS_SEMANA.map((dia, i) => crear('label', {},
        crear('input', { type: 'checkbox', name: 'dias', value: i }), crear('span', { 'aria-hidden': 'true' }, dia.slice(0, 2)), crear('span', { class: 'oculto' }, dia))));
      $('s-alergenos').append(...sugerencias.alergenos.map((a) => crear('label', { class: 'p-casilla' },
        crear('input', { type: 'checkbox', name: 'alergenos', value: a.id }), crear('span', {}, a.nombre))));
    }
    const { hoy, proximas, anteriores } = sugerencias;
    $('sin-sugerencias').hidden = hoy.length > 0;
    $('sugerencias-hoy').replaceChildren(...hoy.map(filaSugerencia));
    $('otros-dias').hidden = !proximas.length;
    $('sugerencias-proximas').replaceChildren(...proximas.map(filaSugerencia));
    $('las-anteriores').hidden = !anteriores.length;
    $('sugerencias-anteriores').replaceChildren(...anteriores.slice(0, verAnteriores ? undefined : ANTERIORES_VISTAS).map(filaAnterior));
    $('mas-anteriores').hidden = verAnteriores || anteriores.length <= ANTERIORES_VISTAS;
    $('mas-anteriores').textContent = `Ver las ${anteriores.length} anteriores`;
  }

  const fechaBreve = (fecha) => enFecha(fecha, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '');
  function cuandoSeOfrece({ cuando, hasta, dias, proxima, hoy }) {
    if (cuando === 'hoy') return 'Solo hoy';
    if (cuando === 'hasta') return `Hasta el ${fechaBreve(hasta)}`;
    const nombres = dias.map((d) => DIAS_SEMANA[d].toLowerCase());
    const cuales = dias.length === 7 ? 'Todos los días'
      : dias.length === 1 ? `Todos los ${nombres[0].replace(/o$/, 'os')}` : mayuscula(`${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}`);
    return [cuales, hasta && `hasta el ${fechaBreve(hasta)}`, !hoy && `la próxima vez, el ${fechaBreve(proxima)}`].filter(Boolean).join(', ');
  }
  const alergenosEnTexto = ({ alergenos, revisado }) => (!revisado ? 'Alérgenos sin revisar: la web no dice nada'
    : alergenos.length ? `Contiene: ${sugerencias.alergenos.filter((a) => alergenos.includes(a.id)).map((a) => a.nombre).join(', ')}` : 'Sin ninguno de los 14 alérgenos');
  const datosSugerencia = (s, cuando) => crear('div', {},
    crear('strong', {}, s.nombre), ` ${escribirPrecio(s.precio)} €`,
    s.descripcion ? crear('small', {}, s.descripcion) : null, crear('small', {}, cuando), crear('small', {}, alergenosEnTexto(s)));

  const filaSugerencia = (s) => crear('li', { 'data-id': s.id }, datosSugerencia(s, cuandoSeOfrece(s)), crear('div', {},
    crear('button', { type: 'button', class: 'boton p-borde', 'aria-label': `Editar ${s.nombre}`, onclick: () => abrirSugerencia(s) }, 'Editar'),
    crear('button', { type: 'button', class: 'boton p-borde', 'aria-label': `Retirar ${s.nombre}`, onclick: () => retirarSugerencia(s) }, 'Retirar')));
  const filaAnterior = (s) => crear('li', { 'data-id': s.id }, datosSugerencia(s, `Hasta el ${fechaBreve(s.terminada)}`), crear('div', {},
    crear('button', { type: 'button', class: 'boton p-borde', 'aria-label': `Volver a ofrecer hoy: ${s.nombre}`, onclick: () => repetirSugerencia(s) }, 'Volver a ofrecer hoy'),
    crear('button', { type: 'button', class: 'p-boton-icono p-peligro', 'aria-label': `Borrar ${s.nombre}`, onclick: () => borrarSugerencia(s) }, icono('eliminar'))));

  // Guarda y vuelve a pintar; el botón pulsado puede haber desaparecido, así que el foco va al título.
  async function cambiarSugerencias(metodo, ruta, texto, conEnlace) {
    try {
      aplicarSugerencias(await enCola(() => api(metodo, ruta)));
      avisar(texto, conEnlace && enlaceFuera());
      $('titulo-fuera').focus({ preventScroll: true });
    } catch (error) {
      avisarError(error);
      if (error.estado === 404) cargarFuera();
    }
  }
  const enlaceFuera = () => crear('a', { href: '../carta.html#fuera-de-carta', target: '_blank', rel: 'noopener' }, 'Ver la carta');
  const repetirSugerencia = (s) => cambiarSugerencias('POST', `sugerencias/${s.id}/repetir`, `${s.nombre}: ya se ve en la web, solo por hoy.`, true);
  const retirarSugerencia = (s) => cambiarSugerencias('POST', `sugerencias/${s.id}/retirar`, `${s.nombre}: retirada. La tienes en Anteriores.`);
  async function borrarSugerencia(s) {
    const seguro = await confirmar({ titulo: `Borrar ${s.nombre}`, texto: 'Ya no podrás volver a ofrecerla con un clic. La web no cambia.', accion: 'Borrar', peligro: true });
    if (seguro) cambiarSugerencias('DELETE', `sugerencias/${s.id}`, `${s.nombre}: borrada.`);
  }

  function ajustarSugerencia() {
    const cuando = sug.cuando.value;
    $('s-dias').hidden = cuando !== 'dias';
    $('s-hasta-campo').hidden = cuando === 'hoy';
    $('s-hasta-rotulo').textContent = cuando === 'dias' ? 'Hasta (opcional)' : 'Hasta';
    sug.hasta.min = enElBar().slice(0, 10);
    const cuantos = marcadas('s-alergenos').length;
    $('s-resumen-alergenos').textContent = `Alérgenos: ${sug.revisado.checked ? cuantos || 'ninguno' : cuantos ? `${cuantos} sin revisar` : 'sin revisar'}`;
  }
  function limpiarSugerencia() {
    for (const campo of CAMPOS_SUGERENCIA) ponerError(`error-s-${campo}`, '', campo === 'dias' ? null : sug[campo]);
    ponerError('error-sugerencia', '');
  }

  async function abrirSugerencia(s) {
    if (!(await puedeDejarSugerencia())) return;
    formSugerencia.reset();
    limpiarSugerencia();
    formSugerencia.querySelector('details').open = false;
    if (s) {
      sug.nombre.value = s.nombre;
      sug.descripcion.value = s.descripcion;
      sug.precio.value = escribirPrecio(s.precio);
      sug.cuando.value = s.cuando;
      sug.hasta.value = s.cuando === 'hoy' ? '' : s.hasta ?? '';
      sug.revisado.checked = s.revisado;
      for (const c of $('s-dias').querySelectorAll('input')) c.checked = Boolean(s.dias?.includes(Number(c.value)));
      for (const c of $('s-alergenos').querySelectorAll('input')) c.checked = s.alergenos.includes(c.value);
    }
    ajustarSugerencia();
    sugiriendo = { id: s?.id ?? null, inicial: JSON.stringify(leerSugerencia()) };
    $('titulo-sugerencia').textContent = s ? 'Editar sugerencia' : 'Sugerencia nueva';
    formSugerencia.hidden = false;
    formSugerencia.scrollIntoView({ block: 'start' });
    sug.nombre.focus({ preventScroll: true });
  }
  function cerrarSugerencia() {
    sugiriendo = null;
    formSugerencia.hidden = true;
  }

  $('anadir-sugerencia').addEventListener('click', () => { if (sugerencias) abrirSugerencia(null); });
  $('cerrar-sugerencia').addEventListener('click', async () => {
    if (!(await puedeDejarSugerencia())) return;
    cerrarSugerencia();
    $('anadir-sugerencia').focus();
  });
  $('mas-anteriores').addEventListener('click', () => {
    verAnteriores = true;
    aplicarSugerencias(sugerencias);
    $('sugerencias-anteriores').children[ANTERIORES_VISTAS]?.querySelector('button').focus();
  });
  formSugerencia.addEventListener('change', ajustarSugerencia);
  formSugerencia.addEventListener('input', ({ target }) => { // Al corregir un campo, su error se va.
    if (target.name === 'cuando') limpiarSugerencia();
    else if (CAMPOS_SUGERENCIA.includes(target.name)) ponerError(`error-s-${target.name}`, '', target);
  });

  formSugerencia.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = formSugerencia.querySelector('[type="submit"]');
    if (boton.disabled) return;
    limpiarSugerencia();
    const datos = leerSugerencia();
    const precio = leerPrecio(datos.precio);
    if (!datos.nombre) ponerError('error-s-nombre', 'Escribe el nombre.', sug.nombre);
    if (precio === null) ponerError('error-s-precio', PRECIO_MAL, sug.precio);
    if (datos.cuando === 'hasta' && !datos.hasta) ponerError('error-s-hasta', 'Elige el último día.', sug.hasta);
    const primero = formSugerencia.querySelector('[aria-invalid]');
    if (primero) return primero.focus();
    if (datos.cuando === 'dias' && !datos.dias.length) {
      ponerError('error-s-dias', 'Marca al menos un día.');
      $('s-dias').querySelector('input').focus();
      return;
    }

    const { id } = sugiriendo;
    boton.disabled = true;
    try {
      const nuevas = await enCola(() => api(id ? 'PUT' : 'POST', id ? `sugerencias/${id}` : 'sugerencias', { ...datos, precio }));
      cerrarSugerencia();
      aplicarSugerencias(nuevas);
      const despues = nuevas.proximas.find((s) => s.id === nuevas.id);
      avisar(despues ? `${datos.nombre}: guardada. Saldrá en la web el ${fechaBreve(despues.proxima)}.` : `${datos.nombre}: ya se ve en la web.`, despues ? null : enlaceFuera());
      $('titulo-fuera').focus({ preventScroll: true });
      $('fuera').querySelector(`[data-id="${nuevas.id}"]`)?.scrollIntoView({ block: 'center' });
    } catch (error) {
      if (error.estado === 401) return;
      const conSitio = CAMPOS_SUGERENCIA.includes(error.campo);
      const control = conSitio && error.campo !== 'dias' ? sug[error.campo] : null;
      ponerError(conSitio ? `error-s-${error.campo}` : 'error-sugerencia', error.message, control);
      control?.focus();
    } finally {
      boton.disabled = false;
    }
  });

  const preciosSinGuardar = () => [...filas.values()].some((f) => f.precio.hasAttribute('aria-invalid'));

  // Si se puede publicar o programar ahora mismo; si no, dice por qué.
  async function listoParaPublicar() {
    const noTodavia = (motivo) => { avisar(motivo); return false; };
    if (pendiente?.desfasados.length) return noTodavia('No se puede publicar todavía. Descarta antes los cambios antiguos, en el aviso de arriba.');
    if (haySubidas() || !(await puedeDejarFormulario('publicar')) || !(await puedeDejarTarjetas('publicar'))) return false;
    guardarTabla();
    await cola;
    if (haySubidas()) return false;
    if (sinGuardar.size) return noTodavia('Hay alérgenos sin guardar. Vuelve a intentarlo cuando haya conexión.');
    if (descripcionesSinGuardar()) return noTodavia('Hay una descripción de foto sin guardar. Corrígela antes de publicar.');
    if (preciosSinGuardar()) return noTodavia('Hay un precio mal escrito. Corrígelo antes de publicar.');
    if (traduccionSinGuardar()) return noTodavia(`Hay un texto en ${NOMBRES_IDIOMAS[idiomaVisto]} sin guardar. Corrígelo antes de publicar.`);
    if (!pendiente?.cambios) return noTodavia('No hay cambios que publicar.');
    return true;
  }

  $('publicar').addEventListener('click', async () => {
    if (!(await listoParaPublicar())) return;
    try {
      const programada = pendiente.programacion.programada;
      await enCola(async () => {
        const { publicados, ...nueva } = await api('POST', 'carta/publicar');
        aplicarCarta(nueva);
        if (galeria) aplicarGaleria(await api('GET', 'galeria'));
        if (paginas) aplicarPaginas(await api('GET', 'paginas'));
        if (traducciones) aplicarTraducciones(await pedirTraducciones());
        const { fichero, en_web: enWeb } = paginas?.paginas[paginaVista] ?? {};
        const [pagina, rotulo] = {
          carta: ['carta', 'Ver la carta'], galeria: ['galeria', 'Ver la galería'], textos: ['sobre-nosotros', 'Ver la página'],
          ...(cuentaDe(idiomaVisto)?.encendido && { idiomas: [`${idiomaVisto}/index`, `Ver la web en ${NOMBRES_IDIOMAS[idiomaVisto]}`] }),
          ...(enWeb && { paginas: [fichero.replace('.html', ''), 'Ver la página'] }),
        }[vista] ?? ['index', 'Ver la web'];
        avisar(
          `Web publicada: ${plural(publicados, 'cambio', 'cambios')}.${programada ? ' La programación ya no hace falta y se ha quitado.' : ''}`,
          crear('a', { href: `../${pagina}.html`, target: '_blank', rel: 'noopener' }, rotulo),
        );
      });
    } catch (error) {
      avisarError(error);
    }
  });

  // Tras descartar o deshacer: lo que se había pintado de cada pestaña ya no vale.
  async function repintarTodo(nueva) {
    sinGuardar.clear();
    ponerEstado('estado-alergenos', '');
    filas.clear();
    cerrarFormulario();
    aplicarCarta(nueva);
    filasFotos.clear();
    $('subidas').replaceChildren();
    $('subidas').hidden = true;
    if (galeria) aplicarGaleria(await api('GET', 'galeria'));
    if (paginas) aplicarPaginas(await api('GET', 'paginas'), { todas: true });
    if (traducciones) aplicarTraducciones(await pedirTraducciones(), { todas: true });
    for (const grupo of Object.keys(GRUPOS)) {
      if (grupoPintado(grupo)) aplicarGrupo(grupo, await api('GET', grupo), { repintar: PUBLICOS });
    }
  }

  $('descartar').addEventListener('click', async () => {
    if (haySubidas()) return;
    guardarTabla();
    await cola;
    if (!pendiente?.cambios) return avisar('No hay cambios que descartar.');
    const seguro = await confirmar({
      titulo: 'Descartar cambios',
      texto: `Se perderán ${plural(pendiente.cambios, 'cambio', 'cambios')} sin publicar, de la carta, de la galería, de las páginas, de los textos, de los ajustes y de las traducciones, y volverás a lo que se ve en la web.${pendiente.programacion.programada ? ' También se cancela la publicación programada.' : ''}`,
      accion: 'Descartar',
      peligro: true,
    });
    if (!seguro) return;
    try {
      await enCola(async () => {
        await repintarTodo(await api('POST', 'carta/descartar'));
      });
      avisar('Cambios descartados.');
    } catch (error) {
      avisarError(error);
    }
  });

  // ---------- Formulario de plato ----------
  const formulario = $('form-plato');
  const campos = formulario.elements;
  let editando = null; // { id, inicial }: id es null si el plato es nuevo.

  const casillas = () => [...$('p-alergenos').querySelectorAll('input')];
  const leerFormulario = () => ({
    nombre: campos.nombre.value.trim(),
    descripcion: campos.descripcion.value.trim(),
    precio: campos.precio.value.trim(),
    formato: campos.formato.value.trim(),
    categoria: campos.categoria.value,
    alergenos: casillas().filter((c) => c.checked).map((c) => c.value),
    revisado: campos.revisado.checked,
    disponible: campos.disponible.checked,
  });
  const camposTocados = () => {
    const ahora = leerFormulario();
    return Object.keys(ahora).filter((c) => JSON.stringify(ahora[c]) !== JSON.stringify(editando.inicial[c]));
  };

  function rellenarFormulario(plato) {
    for (const campo of ['nombre', 'descripcion', 'formato', 'categoria']) campos[campo].value = plato[campo];
    campos.precio.value = plato.precio === null ? '' : escribirPrecio(plato.precio);
    campos.disponible.checked = plato.disponible;
    campos.revisado.checked = plato.revisado;
    for (const casilla of casillas()) casilla.checked = plato.alergenos.includes(casilla.value);
    editando.inicial = leerFormulario();
  }

  function limpiarErrores() {
    for (const campo of ['nombre', 'descripcion', 'precio', 'formato']) ponerError(`error-p-${campo}`, '', campos[campo]);
    ponerError('error-plato', '');
  }

  function abrirFormulario(id, plato) {
    editando = { id };
    limpiarErrores();
    rellenarFormulario(plato);
    $('titulo-plato').textContent = id ? 'Editar plato' : 'Añadir plato';
    $('eliminar-plato').hidden = !id;
    $('sin-plato').hidden = true;
    formulario.hidden = false;
    pintarPlatos();
    formulario.parentElement.scrollTop = 0;
    if (window.matchMedia('(max-width: 1099px)').matches) formulario.parentElement.scrollIntoView({ block: 'start' });
    (id ? $('titulo-plato') : campos.nombre).focus({ preventScroll: true });
  }

  function cerrarFormulario() {
    editando = null;
    formulario.hidden = true;
    $('sin-plato').hidden = false;
  }

  // Tras un cambio hecho en la lista, el formulario abierto se pone al día si no se ha tocado.
  function refrescarFormulario() {
    if (!editando?.id) return;
    const plato = buscarPlato(editando.id);
    if (!plato) cerrarFormulario();
    else if (!camposTocados().length) rellenarFormulario(plato);
  }

  async function puedeDejarFormulario(motivo) {
    if (!editando || !camposTocados().length) return true;
    return confirmar({
      titulo: 'Hay un plato sin guardar',
      texto: motivo === 'publicar'
        ? 'Lo que has escrito en el formulario no se publicará si no pulsas antes "Guardar plato".'
        : 'Lo que has escrito en el formulario se perderá.',
      accion: motivo === 'publicar' ? 'Publicar sin ello' : 'Seguir sin guardar',
    });
  }

  async function abrirPlato(id) {
    if (editando?.id !== id && !(await puedeDejarFormulario())) return;
    const plato = buscarPlato(id);
    if (plato) abrirFormulario(id, plato);
  }

  $('anadir').addEventListener('click', async () => {
    if (!carta || !(await puedeDejarFormulario())) return;
    abrirFormulario(null, { nombre: '', descripcion: '', precio: null, formato: '', categoria, alergenos: [], revisado: false, disponible: true });
  });

  $('cerrar-plato').addEventListener('click', async () => {
    if (!(await puedeDejarFormulario())) return;
    const fila = filas.get(editando?.id);
    cerrarFormulario();
    pintarPlatos();
    (fila?.nodo.isConnected ? fila.precio : $('anadir')).focus();
  });

  $('eliminar-plato').addEventListener('click', () => eliminarPlato(editando.id));

  formulario.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = formulario.querySelector('[type="submit"]');
    if (boton.disabled) return;
    limpiarErrores();
    const datos = leerFormulario();
    const { id } = editando;
    const precio = leerPrecio(datos.precio);
    if (!datos.nombre) ponerError('error-p-nombre', 'Escribe el nombre del plato.', campos.nombre);
    if (precio === null) ponerError('error-p-precio', PRECIO_MAL, campos.precio);
    const primero = formulario.querySelector('[aria-invalid]');
    if (primero) return primero.focus();

    datos.precio = precio;
    // Al modificar solo se mandan los campos tocados, para no pisar un cambio hecho en la lista.
    const envio = id ? Object.fromEntries(camposTocados().map((c) => [c, datos[c]])) : datos;
    boton.disabled = true;
    try {
      await enCola(async () => {
        const nueva = id ? await api('PUT', `platos/${id}`, envio) : await api('POST', 'platos', envio);
        categoria = datos.categoria;
        cerrarFormulario();
        aplicarCarta(nueva);
        elegirCategoria(categoria);
        avisar(`${datos.nombre}: guardado. Se verá en la web cuando publiques.`);
        filas.get(nueva.id)?.precio.focus({ preventScroll: true });
        filas.get(nueva.id)?.nodo.scrollIntoView({ block: 'center' });
      });
    } catch (error) {
      const control = campos[error.campo];
      if (control && $(`error-p-${error.campo}`)) {
        ponerError(`error-p-${error.campo}`, error.message, control);
        control.focus();
      } else if (error.estado !== 401) {
        ponerError('error-plato', error.message);
      }
    } finally {
      boton.disabled = false;
    }
  });

  window.addEventListener('beforeunload', (e) => {
    if ($('panel').hidden) return;
    if ((editando && camposTocados().length) || tarjetasTocadas().length || paginasTocadas().length || emailTocado() || firmaTocada()
      || mesaTocada() || sugerenciaTocada() || notaTocada() || subiendo || descripcionesSinGuardar() || sinGuardar.size) e.preventDefault();
  });

  // ---------- Reservas ----------
  const enElBar = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' });
  const servicios = [...document.querySelectorAll('[name="r-servicio"]')];
  const PESOS = [[1, 'Menú o carta (1)'], [0.5, 'Bocadillo o ligero (0,5)']];
  const ESTADOS = {
    pendiente: 'Pendiente', aceptada: 'Aceptada', rechazada: 'Rechazada', cancelada: 'Cancelada por el cliente',
    en_espera: 'Lista de espera', caducada: 'Caducada',
  };
  const ASISTENCIAS = { vino: 'Vino', no_presentado: 'No se presentó' };
  function estadoDe(r) {
    if (r.asistencia) return ASISTENCIAS[r.asistencia];
    if (r.hay_sitio) return 'Ahora hay sitio';
    if (r.de_espera) return 'Salió de la lista de espera';
    return r.cancelada_por === 'bar' ? 'Cancelada por el bar' : ESTADOS[r.estado];
  }
  let servicioVisto = null; // Lo último que ha devuelto el servidor.
  let consulta = 0; // Para no pintar una respuesta que llega tarde.
  const pesosElegidos = new Map(); // id de reserva -> peso marcado y todavía sin confirmar
  const cambiando = new Set(); // reservas ya respondidas que se están volviendo a decidir

  $('r-fecha').value = enElBar().slice(0, 10);
  servicios[enElBar().slice(11, 13) < '17' ? 0 : 1].checked = true;

  const fechaElegida = () => $('r-fecha').value;
  const servicioElegido = () => servicios.find((s) => s.checked).value;
  const fechaCorta = (fecha) =>
    new Date(`${fecha}T12:00:00`).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
  const pedirServicio = () => api('GET', `reservas?fecha=${fechaElegida()}&servicio=${servicioElegido()}`);

  async function cargarReservas({ callado = false } = {}) {
    if (!fechaElegida()) {
      $('servicio').hidden = true;
      ponerEstado('estado-reservas', 'Elige una fecha.');
      return;
    }
    consulta += 1;
    const mia = consulta;
    if (!callado) {
      $('servicio').hidden = true;
      ponerEstado('estado-reservas', 'Cargando las reservas…');
    }
    try {
      const datos = await pedirServicio();
      if (mia === consulta) aplicarServicio(datos);
    } catch (error) {
      if (mia !== consulta || callado) return;
      ponerEstado('estado-reservas', error.message, () => cargarReservas());
    }
  }

  function aplicarServicio(datos, { repintar = false } = {}) {
    const igual = JSON.stringify(datos) === JSON.stringify(servicioVisto);
    const mismoServicio = servicioVisto?.fecha === datos.fecha && servicioVisto?.servicio === datos.servicio;
    servicioVisto = datos;
    $('servicio').hidden = false;
    ponerEstado('estado-reservas', '');
    if (!mismoServicio || document.activeElement !== $('r-limite')) {
      $('r-limite').value = datos.limite;
      ponerError('error-limite', '', $('r-limite'));
    }
    if (!igual || repintar) pintarServicio();
    if (editandoMesa) ajustarMesa(); // Ya se sabe qué emails están apagados.
  }

  function pintarServicio() {
    const { ocupadas, limite, libres, supera, plazasAceptadas, plazasPendientes, reservas, pendientes, cierre: cerrado } = servicioVisto;
    $('aviso-cierre').hidden = !cerrado;
    if (cerrado) {
      $('aviso-cierre').textContent = `${textoCierre(cerrado)}. La web no admite reservas para este servicio. ${
        cerrado.tipo === 'semanal' ? 'Se cambia en Ajustes, en el horario.' : 'Se reabre en Hoy, en "Cerrar días".'}`;
    }
    $('ocupadas').textContent = `${numero(ocupadas)} de ${numero(limite)}`;
    $('libres').textContent = `${plural(libres, 'plaza libre', 'plazas libres')}. Aceptadas: ${numero(plazasAceptadas)}. Pendientes: ${numero(plazasPendientes)}.`;
    $('barra').style.width = `${Math.min(100, (ocupadas / limite) * 100)}%`;
    $('servicio').classList.toggle('p-supera', supera);
    ponerError('aviso-aforo', supera ? `Se supera el aforo en ${plural(ocupadas - limite, 'plaza', 'plazas')}.` : '');

    $('pendientes').hidden = !pendientes.length;
    $('lista-pendientes').replaceChildren(...pendientes.map((p) => crear('li', {}, crear('button', {
      type: 'button',
      'aria-pressed': String(p.fecha === servicioVisto.fecha && p.servicio === servicioVisto.servicio),
      onclick: () => irAServicio(p),
    }, `${fechaCorta(p.fecha)}, ${p.servicio}: ${p.total}`))));

    // La lista de espera va aparte, por orden de llegada, con las que han caducado al final.
    const deEspera = (r) => ['en_espera', 'caducada'].includes(r.estado);
    const esperando = reservas.filter(deEspera)
      .sort((a, b) => (a.estado === 'caducada') - (b.estado === 'caducada') || a.creada.localeCompare(b.creada));
    const mesas = reservas.filter((r) => !deEspera(r));
    conservandoFoco($('servicio'), () => {
      $('reservas').replaceChildren(...(mesas.length
        ? mesas.map(nodoReserva)
        : [crear('li', { class: 'p-estado' }, 'No hay reservas para este servicio.')]));
      $('grupo-espera').hidden = !esperando.length;
      $('espera').replaceChildren(...esperando.map(nodoReserva));
    });
  }

  // ---- Solicitudes de presupuesto para grupos: van aparte, no ocupan plazas
  const ESTADOS_SOLICITUD = { nueva: 'Nueva', contestada: 'Contestada', convertida: 'Convertida en reserva', descartada: 'Descartada' };
  let solicitudes = null; // Lo último que ha devuelto el servidor.

  async function cargarSolicitudes({ callado = false } = {}) {
    try {
      aplicarSolicitudes(await api('GET', 'solicitudes'));
    } catch (error) {
      if (!callado) avisarError(error);
    }
  }

  function aplicarSolicitudes(nuevas) {
    if (JSON.stringify(nuevas) === JSON.stringify(solicitudes)) return;
    solicitudes = nuevas;
    const { abiertas, anteriores } = solicitudes;
    $('solicitudes').hidden = !abiertas.length && !anteriores.length;
    conservandoFoco($('solicitudes'), () => {
      $('solicitudes-abiertas').replaceChildren(...(abiertas.length ? abiertas.map(nodoSolicitud) : [crear('li', { class: 'p-estado' }, 'No hay ninguna esperando.')]));
      $('solicitudes-anteriores').replaceChildren(...anteriores.map(nodoSolicitud));
    });
    $('solicitudes-otras').hidden = !anteriores.length;
    $('solicitudes-otras').querySelector('summary').textContent = `Anteriores (${numero(anteriores.length)})`;
  }

  const precioCorto = (n) => `${Number.isInteger(n) ? n : escribirPrecio(n)}\u00a0€`;
  const menuDe = ({ menu }) => (menu ? `${menu.nombre}, ${precioCorto(menu.precio)} por persona` : 'Menú sin decidir');

  function nodoSolicitud(s) {
    const pasada = s.fecha < enElBar().slice(0, 10);
    const boton = (clave, rotulo, clase, alPulsar) => crear('button', {
      type: 'button', class: clase, 'data-foco': `${clave}-${s.id}`, 'aria-label': `${rotulo}: solicitud de ${s.nombre}`, onclick: alPulsar,
    }, rotulo);
    const pasarA = (estado) => () => cambiarSolicitud(s, estado);
    return crear('li', { class: `p-reserva p-solicitud p-${s.estado}` },
      crear('div', { class: 'p-reserva-datos' },
        crear('span', { class: 'p-quien' }, s.nombre),
        crear('span', { class: 'p-situacion' }, ESTADOS_SOLICITUD[s.estado]),
        crear('span', { class: 'p-detalle p-nota-bar' }, `${mayuscula(enBreve(s.fecha))}, ${s.servicio}. ${plural(s.comensales, 'persona', 'personas')}.`),
        crear('span', { class: 'p-detalle' }, `${s.celebracion}. ${menuDe(s)}`),
        s.cierre && !pasada ? crear('span', { class: 'p-detalle p-cierre' }, `Servicio cerrado${s.cierre.tipo === 'semanal' ? ' por el cierre semanal' : s.cierre.motivo ? ` (${s.cierre.motivo})` : ''}.`) : null,
        enOtroIdioma(s) ? crear('span', { class: 'p-detalle' }, `La pidió en ${enOtroIdioma(s)}`) : null,
        s.comentario ? crear('span', { class: 'p-detalle' }, s.comentario) : null,
        crear('span', { class: 'p-detalle' }, crear('a', { href: `tel:${s.telefono.replace(/[^\d+]/g, '')}` }, s.telefono)),
        s.email ? crear('span', { class: 'p-detalle' }, crear('a', { href: `mailto:${s.email}` }, s.email)) : null),
      crear('div', { class: 'p-decision' }, crear('div', { class: 'p-acciones' },
        !['nueva', 'contestada'].includes(s.estado) || pasada ? null : boton('convertir', 'Convertir en reserva', 'boton p-negro', () => convertirSolicitud(s)),
        s.estado === 'nueva' ? boton('contestada', 'Marcar como contestada', 'boton p-borde', pasarA('contestada')) : null,
        ['contestada', 'descartada'].includes(s.estado) ? boton('nueva', 'Volver a nueva', 'boton p-borde', pasarA('nueva')) : null,
        ['nueva', 'contestada'].includes(s.estado) ? boton('descartar', 'Descartar', 'boton p-borde', pasarA('descartada')) : null,
        boton('borrar', 'Borrar', 'boton p-borde p-peligro', () => borrarSolicitud(s)))));
  }

  async function cambiarSolicitud(s, estado) {
    try {
      aplicarSolicitudes(await enCola(() => api('PUT', `solicitudes/${s.id}`, { estado })));
      $('titulo-solicitudes').focus({ preventScroll: true });
      avisar(`Solicitud de ${s.nombre}: ${ESTADOS_SOLICITUD[estado].toLowerCase()}. Al cliente no se le envía nada.`);
    } catch (error) {
      avisarError(error);
    }
  }

  async function borrarSolicitud(s) {
    const seguro = await confirmar({
      titulo: `Borrar la solicitud de ${s.nombre}`,
      texto: `Se borran sus datos y sus emails guardados. No se puede deshacer.${s.estado === 'convertida' ? ' La reserva se queda.' : ''}`,
      accion: 'Borrar',
      peligro: true,
    });
    if (!seguro) return;
    try {
      aplicarSolicitudes(await enCola(() => api('DELETE', `solicitudes/${s.id}`)));
      avisar(`Solicitud de ${s.nombre} borrada.`);
      ($('solicitudes').hidden ? $('titulo-vista-reservas') : $('titulo-solicitudes')).focus({ preventScroll: true });
    } catch (error) {
      avisarError(error);
    }
  }

  // Abre el formulario de reserva ya relleno: solo falta la hora. Al guardarla, la solicitud queda como convertida.
  const convertirSolicitud = (s) => abrirMesa({
    solicitud: s.id, fecha: s.fecha, servicio: s.servicio, hora: '', comensales: s.comensales, nombre: s.nombre, telefono: s.telefono, email: s.email,
    comentario: [`Grupo: ${s.celebracion.toLowerCase()}`, menuDe(s), s.comentario].filter(Boolean).join('. ').slice(0, 500), estado: 'aceptada', idioma: s.idioma,
  });

  const filaDe = (id) => $('servicio').querySelector(`[data-foco="${id}"]`);

  function irAServicio({ fecha, servicio }) {
    $('r-fecha').value = fecha;
    servicios.find((s) => s.value === servicio).checked = true;
    cargarReservas();
  }

  function nodoReserva(r) {
    const peso = PESOS.find(([valor]) => valor === r.peso)?.[1];
    const decidir = ['pendiente', 'en_espera'].includes(r.estado) || cambiando.has(r.id);
    const pasada = r.fecha < enElBar().slice(0, 10);
    const editar = (clase) => crear('button', {
      type: 'button', class: clase, 'data-foco': `editar-${r.id}`, 'aria-label': `Editar la reserva de ${r.nombre}`, onclick: () => abrirMesa(r),
    }, 'Editar');
    return crear('li', { class: `p-reserva p-${r.estado}${r.hay_sitio ? ' p-hay-sitio' : ''}`, tabindex: '-1', 'data-foco': r.id },
      crear('div', { class: 'p-reserva-datos' },
        crear('span', { class: 'p-hora' }, r.hora),
        crear('span', { class: 'p-quien' }, r.nombre),
        crear('span', { class: 'p-situacion' }, estadoDe(r)),
        crear('span', { class: 'p-detalle' },
          plural(r.comensales, 'comensal', 'comensales') +
          (peso ? `, ${peso.toLowerCase()}: ocupa ${plural(r.plazas, 'plaza', 'plazas')}` : '')),
        enOtroIdioma(r) ? crear('span', { class: 'p-detalle' }, `${r.origen === 'bar' ? 'Se le escribe' : 'La pidió'} en ${enOtroIdioma(r)}`) : null,
        r.origen === 'bar' ? crear('span', { class: 'p-detalle' }, 'Apuntada por el bar') : null,
        r.habitual || r.nota ? crear('span', { class: 'p-detalle p-nota-bar' },
          [r.habitual && 'Habitual', r.nota && `Nota: ${abreviar(r.nota, 80)}`].filter(Boolean).join(' · ')) : null,
        r.comentario ? crear('span', { class: 'p-detalle' }, r.comentario) : null,
        !r.telefono ? crear('span', { class: 'p-detalle' }, 'Sin teléfono') : crear('span', { class: 'p-detalle' }, crear('a', { href: `tel:${r.telefono.replace(/[^\d+]/g, '')}` }, r.telefono)),
        r.email ? crear('span', { class: 'p-detalle' }, crear('a', { href: `mailto:${r.email}` }, r.email)) : null,
        decidir ? crear('span', { class: 'p-detalle' }, comoSeAvisa(r)) : null),
      botonesReserva(r, { decidir, pasada, editar }));
  }

  // Pendiente y en espera: responder o editar. Aceptada: editar, cancelar y, si ya es el día, decir si vinieron. Rechazada:
  // responder otra vez. Cancelada y caducada: nada.
  function botonesReserva(r, { decidir, pasada, editar }) {
    if (['cancelada', 'caducada'].includes(r.estado)) return null;
    if (decidir) {
      const decision = nodoDecision(r);
      if (r.estado !== 'rechazada') decision.append(editar('p-ver-mas'));
      return decision;
    }
    if (r.estado === 'aceptada') {
      return crear('div', { class: 'p-decision' }, crear('div', { class: 'p-acciones' }, editar('boton p-borde'),
        pasada ? null : crear('button', {
          type: 'button', class: 'boton p-borde p-peligro', 'aria-label': `Cancelar la reserva de ${r.nombre}`, onclick: () => cancelarMesa(r),
        }, 'Cancelar reserva')),
      r.fecha > enElBar().slice(0, 10) ? null : crear('div', { class: 'p-acciones', role: 'group', 'aria-label': `Si vino ${r.nombre}` },
        ...Object.entries(ASISTENCIAS).map(([valor, rotulo]) => crear('button', {
          type: 'button', class: 'boton p-borde', 'data-foco': `${valor}-${r.id}`, 'aria-pressed': String(r.asistencia === valor),
          onclick: () => marcar(r, r.asistencia === valor ? null : valor),
        }, rotulo))));
    }
    return crear('div', { class: 'p-decision' }, crear('button', {
        type: 'button', class: 'boton p-borde', 'data-foco': `cambiar-${r.id}`, 'aria-label': `Cambiar la respuesta a ${r.nombre}`,
        onclick: () => {
          cambiando.add(r.id);
          pintarServicio();
          filaDe(r.id)?.focus({ preventScroll: true });
        },
      }, 'Cambiar'));
  }

  // Pulsar la que ya está marcada la quita. Al cliente no se le envía nada.
  async function marcar(r, asistencia) {
    try {
      consulta += 1;
      const datos = await enCola(() => api('PUT', `reservas/${r.id}/asistencia`, { asistencia }));
      if (datos.fecha === fechaElegida() && datos.servicio === servicioElegido()) aplicarServicio(datos, { repintar: true });
      avisar(`${r.nombre}: ${asistencia ? ASISTENCIAS[asistencia].toLowerCase() : 'sin marcar'}.`);
    } catch (error) {
      avisarError(error);
    }
  }

  // Si el cliente recibirá un email con la respuesta. "respuesta", si se sabe, es la que se acaba de dar.
  function comoSeAvisa(r, respuesta) {
    if (!r.email) return r.telefono ? 'No dejó email: avísale por teléfono.' : 'No dejó email ni teléfono.';
    const { emails } = servicioVisto;
    if (respuesta) return emails[respuesta] ? 'Se avisará al cliente por email.' : 'Ese email está apagado: avísale por teléfono.';
    if (emails.aceptada && emails.rechazada) return 'Se avisará al cliente por email.';
    if (!emails.aceptada && !emails.rechazada) return 'Los emails de respuesta están apagados: avísale por teléfono.';
    return `Se avisará al cliente por email solo si ${emails.aceptada ? 'la aceptas' : 'la rechazas'}.`;
  }

  function nodoDecision(r) {
    const elegido = pesosElegidos.get(r.id) ?? r.peso ?? 1;
    const opciones = crear('div', { class: 'opciones', role: 'group', 'aria-label': 'Qué van a tomar' },
      ...PESOS.map(([valor, rotulo]) => crear('label', {},
        crear('input', {
          type: 'radio', name: `peso-${r.id}`, value: valor, checked: valor === elegido, 'data-foco': `peso-${valor}-${r.id}`,
          onchange: () => pesosElegidos.set(r.id, valor),
        }),
        crear('span', {}, rotulo))));
    const leerPeso = () => Number(opciones.querySelector('input:checked').value);
    return crear('div', { class: 'p-decision' },
      opciones,
      crear('div', { class: 'p-acciones' },
        crear('button', { type: 'button', class: 'boton p-negro', 'aria-label': `Aceptar a ${r.nombre}`, onclick: () => responder(r, 'aceptada', leerPeso()) }, 'Aceptar'),
        r.estado === 'rechazada' ? null : crear('button', {
          type: 'button', class: 'boton p-borde p-peligro', 'aria-label': r.estado === 'en_espera' ? `Quitar a ${r.nombre} de la lista de espera` : `Rechazar a ${r.nombre}`,
          onclick: () => responder(r, 'rechazada'),
        }, r.estado === 'en_espera' ? 'Quitar de la lista' : 'Rechazar')));
  }

  async function responder(r, estado, peso) {
    try {
      const seguir = await enCola(async () => {
        if (estado === 'aceptada' && !(await cabeOSeConfirma(r, peso))) return false;
        consulta += 1; // Anula cualquier lectura que estuviera en camino.
        const datos = await api('PUT', `reservas/${r.id}`, { estado, ...(peso && { peso }) });
        cambiando.delete(r.id);
        pesosElegidos.delete(r.id);
        if (datos.fecha === fechaElegida() && datos.servicio === servicioElegido()) aplicarServicio(datos, { repintar: true });
        return true;
      });
      if (!seguir) return;
      filaDe(r.id)?.focus({ preventScroll: true });
      const hecho = r.estado === 'en_espera' && estado === 'rechazada' ? `${r.nombre} ya no está en la lista de espera.` : `Reserva de ${r.nombre} ${estado}.`;
      avisar(`${hecho} ${r.estado === estado ? '' : comoSeAvisa(r, estado)}`.trim());
    } catch (error) {
      avisarError(error);
    }
  }

  // Calcula cómo queda el servicio con datos recién leídos y, si se pasa del límite, pregunta.
  async function cabeOSeConfirma(r, peso) {
    const datos = await api('GET', `reservas?fecha=${r.fecha}&servicio=${r.servicio}`);
    if (datos.cierre && r.estado !== 'aceptada' && !(await confirmar({
      titulo: 'Servicio cerrado', texto: `${textoCierre(datos.cierre)}. Puedes aceptarla igualmente.`, accion: 'Aceptar igualmente',
    }))) return false;
    const actual = datos.reservas.find((x) => x.id === r.id);
    const total = datos.ocupadas - (actual?.plazas ?? 0) + r.comensales * peso;
    if (total <= datos.limite) return true;
    const pendientes = datos.plazasPendientes - (actual?.estado === 'pendiente' ? actual.plazas : 0);
    return confirmar({
      titulo: 'Se supera el aforo',
      texto: `Con esta reserva el servicio queda en ${numero(total)} de ${numero(datos.limite)} plazas` +
        `${pendientes ? `, contando ${numero(pendientes)} de peticiones que siguen pendientes` : ''}. Puedes aceptarla igualmente.`,
      accion: 'Aceptar igualmente',
    });
  }

  async function cancelarMesa(r) {
    const { emails } = servicioVisto;
    const seguro = await confirmar({
      titulo: `Cancelar la reserva de ${r.nombre}`,
      texto: `${fechaCorta(r.fecha)}, ${r.hora}, ${plural(r.comensales, 'comensal', 'comensales')}. Sus plazas quedan libres y ya no se puede recuperar.` +
        (r.email && emails.cancelada ? '' : ` ${r.email ? 'El email "Reserva cancelada" está apagado: avísale por teléfono.' : comoSeAvisa(r)}`),
      casilla: r.email && emails.cancelada ? 'Avisar al cliente por email' : undefined,
      accion: 'Cancelar reserva',
      volver: 'Volver',
      peligro: true,
    });
    if (!seguro) return;
    try {
      consulta += 1;
      const datos = await enCola(() => api('POST', `reservas/${r.id}/cancelar`, { avisar: seguro.casilla }));
      if (datos.fecha === fechaElegida() && datos.servicio === servicioElegido()) aplicarServicio(datos, { repintar: true });
      if (editandoMesa?.id === r.id) cerrarMesa();
      filaDe(r.id)?.focus({ preventScroll: true });
      avisar(`Reserva de ${r.nombre} cancelada.${seguro.casilla ? ' Se avisará al cliente por email.' : ''}`);
    } catch (error) {
      avisarError(error);
    }
  }

  // ---- Añadir o editar una reserva
  const formMesa = $('form-mesa');
  const mesa = formMesa.elements;
  let editandoMesa = null; // { id, estado, fecha, hora, inicial }: id es null si la reserva es nueva.

  const TEXTOS_MESA = ['fecha', 'hora', 'nombre', 'telefono', 'email', 'comentario'];
  const leerMesa = () => ({
    ...Object.fromEntries(TEXTOS_MESA.map((c) => [c, mesa[c].value.trim()])),
    servicio: mesa.servicio.value,
    comensales: Number(mesa.comensales.value),
    idioma: mesa.idioma.value,
    estado: mesa.estado.value,
    peso: Number(mesa.peso.value),
  });
  const mesaTocada = () => Boolean(editandoMesa) && JSON.stringify(leerMesa()) !== editandoMesa.inicial;

  const puedeDejarMesa = async () => !mesaTocada() || confirmar({
    titulo: 'Hay una reserva sin guardar',
    texto: 'Lo que has escrito en el formulario se perderá.',
    accion: 'Seguir sin guardar',
  });

  // Qué se pregunta depende de lo escrito: el consumo, solo en las aceptadas; el email, solo si hay a quién y de qué avisar.
  function ajustarMesa() {
    const { estado, email, fecha, hora } = leerMesa();
    const aceptada = estado === 'aceptada';
    const espera = estado === 'en_espera';
    $('m-peso').hidden = !aceptada;
    // Se ofrecen los idiomas encendidos en la web y, si no lo está, el que ya tenía la reserva: con él apagado se le escribe en castellano.
    const ofrecidos = [...(servicioVisto?.idiomas ?? ['es']), editandoMesa.idioma];
    $('m-idioma').hidden = !email || new Set(ofrecidos).size < 2;
    for (const opcion of mesa.idioma) opcion.parentElement.hidden = !ofrecidos.includes(opcion.value);
    $('m-nota-pendiente').hidden = aceptada;
    $('m-nota-pendiente').textContent = espera
      ? 'En la lista de espera no ocupa plazas. Cuando haya sitio, el panel te avisa y la aceptas tú.'
      : 'Mientras esté pendiente ocupa una plaza por comensal. Al aceptarla se elige qué van a tomar.';
    const nueva = !editandoMesa.id;
    $('m-aviso').hidden = !(email && ((nueva && espera) || (aceptada && (nueva || fecha !== editandoMesa.fecha || hora !== editandoMesa.hora))));
    $('m-aviso-texto').textContent = espera ? 'Decirle por email que está en la lista de espera' : nueva ? 'Enviar confirmación por email al cliente' : 'Avisar al cliente del cambio por email';
    const apagado = servicioVisto?.emails[espera ? 'en_espera' : 'aceptada'] === false;
    mesa.avisar.disabled = apagado;
    $('m-aviso-apagado').textContent = `El email "${espera ? 'Lista de espera' : 'Reserva confirmada'}" está apagado en Emails: no se enviará.`;
    $('m-aviso-apagado').hidden = !apagado;
  }

  function limpiarErroresMesa() {
    for (const campo of [...TEXTOS_MESA, 'comensales']) ponerError(`error-m-${campo}`, '', mesa[campo]);
    ponerError('error-m', '');
  }

  async function abrirMesa(r) {
    if (!(await puedeDejarMesa())) return;
    editandoMesa = { id: r.id ?? null, estado: r.estado, fecha: r.fecha, hora: r.hora, solicitud: r.solicitud, idioma: r.idioma ?? 'es' };
    limpiarErroresMesa();
    for (const campo of [...TEXTOS_MESA, 'servicio', 'comensales', 'estado']) mesa[campo].value = r[campo];
    mesa.peso.value = String(r.peso ?? 1);
    mesa.idioma.value = r.idioma ?? 'es';
    mesa.avisar.checked = true;
    mesa.fecha.min = r.id && r.fecha < enElBar().slice(0, 10) ? '' : enElBar().slice(0, 10);
    $('titulo-mesa').textContent = r.id ? `Editar la reserva de ${r.nombre}`
      : r.solicitud ? `Convertir en reserva la solicitud de ${r.nombre}` : 'Añadir reserva';
    $('m-estado').hidden = Boolean(r.id); // Al editar, el estado se cambia con sus botones.
    formMesa.hidden = false;
    editandoMesa.inicial = JSON.stringify(leerMesa());
    ajustarMesa();
    formMesa.scrollIntoView({ block: 'start' });
    (r.id ? $('titulo-mesa') : mesa.hora).focus({ preventScroll: true });
  }

  function cerrarMesa() {
    editandoMesa = null;
    formMesa.hidden = true;
  }

  $('anadir-reserva').addEventListener('click', () => {
    const hoy = enElBar().slice(0, 10);
    abrirMesa({
      fecha: fechaElegida() > hoy ? fechaElegida() : hoy, servicio: servicioElegido(), hora: '', comensales: 2,
      nombre: '', telefono: '', email: '', comentario: '', estado: 'aceptada',
    });
  });
  $('cerrar-mesa').addEventListener('click', async () => {
    if (!(await puedeDejarMesa())) return;
    cerrarMesa();
    $('anadir-reserva').focus();
  });
  formMesa.addEventListener('input', ({ target }) => {
    if ($(`error-m-${target.name}`)) ponerError(`error-m-${target.name}`, '', target); // Se está corrigiendo.
    ajustarMesa();
  });

  // Las mismas reglas que aplica el servidor, para avisar antes de enviar.
  function comprobarMesa({ fecha, hora, comensales, nombre, telefono, email }) {
    const mismaFecha = editandoMesa.id && fecha === editandoMesa.fecha;
    return {
      fecha: !fecha ? 'Elige una fecha.' : !mismaFecha && fecha < enElBar().slice(0, 10) ? 'La fecha no puede ser anterior a hoy.' : '',
      hora: hora ? '' : 'Indica una hora aproximada.',
      comensales: Number.isInteger(comensales) && comensales >= 1 && comensales <= 100 ? '' : 'Indica un número entre 1 y 100.',
      nombre: nombre ? '' : 'Escribe el nombre.',
      telefono: telefono ? errorTelefono(telefono) : '',
      email: email ? REGLAS.email(email) : '',
    };
  }
  function errorTelefono(telefono) {
    const cifras = telefono.replace(/\D/g, '').length;
    return /^\+?[\d\s().-]+$/.test(telefono) && cifras >= 9 && cifras <= 15 ? '' : 'Revisa el teléfono: debe tener al menos 9 cifras.';
  }

  formMesa.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = formMesa.querySelector('[type="submit"]');
    if (boton.disabled) return;
    limpiarErroresMesa();
    const { estado, peso, ...datos } = leerMesa();
    for (const [campo, mensaje] of Object.entries(comprobarMesa(datos))) if (mensaje) ponerError(`error-m-${campo}`, mensaje, mesa[campo]);
    const primero = formMesa.querySelector('[aria-invalid]');
    if (primero) return primero.focus();

    const { id, solicitud } = editandoMesa;
    if (!id) datos.estado = estado;
    if (solicitud) datos.solicitud = solicitud;
    if (estado === 'aceptada') datos.peso = peso;
    datos.avisar = !$('m-aviso').hidden && !mesa.avisar.disabled && mesa.avisar.checked;
    const guardar = (extra) => enCola(() => {
      consulta += 1; // Anula cualquier lectura que estuviera en camino.
      return api(id ? 'PUT' : 'POST', id ? `reservas/${id}/datos` : 'reservas/apuntar', { ...datos, ...extra });
    });
    boton.disabled = true;
    try {
      // El servidor avisa si el servicio está cerrado o si no cabe; se puede guardar igualmente, cada cosa con su pregunta.
      let nuevos;
      const permisos = {};
      while (!nuevos) {
        try {
          nuevos = await guardar(permisos);
        } catch (error) {
          if (!error.faltan && !error.cerrado) throw error;
          const seguro = await confirmar({
            titulo: error.cerrado ? 'Servicio cerrado' : 'Se supera el aforo',
            texto: `${error.message} Puedes guardarla igualmente.`, accion: 'Guardar igualmente',
          });
          if (!seguro) return;
          permisos[error.cerrado ? 'aunque_cerrado' : 'aunque_supere'] = true;
        }
      }
      cerrarMesa();
      $('r-fecha').value = nuevos.fecha;
      servicios.find((s) => s.value === nuevos.servicio).checked = true;
      const { id: guardada, ...servicio } = nuevos;
      aplicarServicio(servicio, { repintar: true });
      if (solicitud) await cargarSolicitudes();
      const fila = filaDe(guardada);
      fila?.focus({ preventScroll: true });
      fila?.scrollIntoView({ block: 'center' });
      avisar(`Reserva de ${datos.nombre} guardada.${datos.avisar ? ' Se avisará al cliente por email.' : ''}`);
    } catch (error) {
      if (error.estado === 401) return;
      const control = TEXTOS_MESA.includes(error.campo) || error.campo === 'comensales' ? mesa[error.campo] : null;
      ponerError(control ? `error-m-${error.campo}` : 'error-m', error.message, control);
      control?.focus();
    } finally {
      boton.disabled = false;
    }
  });

  $('r-fecha').addEventListener('change', () => cargarReservas());
  servicios.forEach((s) => s.addEventListener('change', () => cargarReservas()));
  $('actualizar').addEventListener('click', () => {
    cargarReservas();
    cargarSolicitudes();
  });

  $('form-limite').addEventListener('submit', async (e) => {
    e.preventDefault();
    const { fecha, servicio } = servicioVisto;
    const limite = Number($('r-limite').value);
    ponerError('error-limite', '', $('r-limite'));
    try {
      consulta += 1;
      const datos = await enCola(() => api('PUT', 'aforo', { fecha, servicio, limite }));
      if (fecha === fechaElegida() && servicio === servicioElegido()) aplicarServicio(datos);
      avisar(`Límite guardado: ${plural(limite, 'plaza', 'plazas')} el ${fechaCorta(fecha)}, ${servicio}.`);
    } catch (error) {
      if (error.estado !== 401) ponerError('error-limite', error.message, $('r-limite'));
    }
  });

  // Las peticiones nuevas aparecen solas mientras se mira la pestaña de reservas.
  setInterval(() => {
    const mirando = !$('panel').hidden && vista === 'reservas' && !document.hidden && !$('dialogo').open;
    if (mirando) cargarSolicitudes({ callado: true });
    if (mirando && !$('servicio').hidden) cargarReservas({ callado: true });
  }, 15000);

  // ---------- Hoy ----------
  const SERVICIOS = { comida: 'Comida', cena: 'Cena' };
  const DIAS_SEMANA = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
  const NOMBRES_POR_SERVICIO = 8; // En la vista de semana; el resto se cuenta.
  const estrecha = window.matchMedia('(max-width: 699px)');
  let hoyVisto = null; // Lo último que ha devuelto el servidor.
  let mesVisto = null;
  let consultaHoy = 0; // Para no pintar una respuesta que llega tarde.
  let vistaCalendario = null; // "mes" o "semana", cuando se elige; mientras, según el ancho.
  let diaVisto = null; // El día por el que se está mirando el calendario.
  let diaConFoco = null; // El único día del mes al que se llega con el tabulador; a los demás, con las flechas.

  const mayuscula = (texto) => texto[0].toUpperCase() + texto.slice(1);
  const enFecha = (fecha, opciones) => new Date(`${fecha}T12:00:00`).toLocaleDateString('es-ES', opciones);
  const sumarDias = (fecha, dias) => new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * 864e5).toISOString().slice(0, 10);
  const diaDeLaSemana = (fecha) => (new Date(`${fecha}T00:00:00Z`).getUTCDay() + 6) % 7; // 0 es lunes.
  const lunesDe = (fecha) => sumarDias(fecha, -diaDeLaSemana(fecha));
  const enSemana = () => (vistaCalendario ?? (estrecha.matches ? 'semana' : 'mes')) === 'semana';
  const mirandoHoy = () => !$('panel').hidden && vista === 'hoy' && !document.hidden;

  // En una línea y sin partir palabras: "Prefiere la mesa de la ventana…"
  function abreviar(texto, maximo) {
    const linea = texto.replace(/\s+/g, ' ').trim();
    if (linea.length <= maximo) return linea;
    const corte = linea.slice(0, maximo + 1).replace(/\s+\S*$/, '');
    return `${(corte.length > maximo ? corte.slice(0, maximo) : corte).replace(/[\s,.;:]+$/, '')}…`;
  }

  async function cargarHoy({ callado = false } = {}) {
    consultaHoy += 1;
    const mia = consultaHoy;
    if (!hoyVisto) ponerEstado('estado-hoy', 'Cargando el día…');
    try {
      const seguia = !diaVisto || diaVisto === hoyVisto?.fecha;
      const dia = seguia ? enElBar().slice(0, 10) : diaVisto; // Si se miraba hoy y ha pasado la medianoche, se sigue mirando hoy.
      const [datos, mes] = await Promise.all([api('GET', 'hoy'), api('GET', `mes?mes=${dia.slice(0, 7)}`)]);
      if (mia !== consultaHoy) return;
      diaVisto = dia;
      // Si no ha cambiado nada no se toca la página, y si ha cambiado se devuelve el foco a donde estaba.
      if (JSON.stringify([datos, mes]) === JSON.stringify([hoyVisto, mesVisto])) return;
      [hoyVisto, mesVisto] = [datos, mes];
      ponerEstado('estado-hoy', '');
      conservandoFoco($('vista-hoy'), () => {
        pintarHoy();
        pintarCalendario();
      });
    } catch (error) {
      if (mia !== consultaHoy || callado) return;
      if (hoyVisto) avisarError(error);
      else ponerEstado('estado-hoy', error.message, () => cargarHoy());
    }
  }

  function conservandoFoco(caja, pintar) {
    const foco = caja.contains(document.activeElement) ? document.activeElement.dataset.foco : null;
    pintar();
    if (foco) [...caja.querySelectorAll('[data-foco]')].find((n) => n.dataset.foco === foco)?.focus({ preventScroll: true });
  }

  const textoCierre = ({ tipo, motivo }) => (tipo === 'semanal' ? 'Cierre semanal' : motivo ? `Cerrado: ${motivo}` : 'Cerrado');
  const barraDe = ({ ocupadas, limite, lleno }) => {
    const relleno = crear('span');
    relleno.style.width = `${Math.min(100, (ocupadas / limite) * 100)}%`;
    return crear('span', { class: `p-barra ${lleno ? 'p-llena' : ''}`, 'aria-hidden': 'true' }, relleno);
  };

  function pintarHoy() {
    const { fecha, servicios: dos, pendiente: espera } = hoyVisto;
    $('fecha-hoy').textContent = mayuscula(enFecha(fecha, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', ''));
    $('tarjetas-hoy').hidden = false;
    for (const servicio of dos) $(`hoy-${servicio.servicio}`).replaceChildren(...tarjetaServicio(servicio));

    const abrirEn = (aviso) => () => irAReservas(aviso);
    const lineas = [
      espera.peticiones && ['peticiones', 'Peticiones sin responder', espera.peticiones.total, abrirEn(espera.peticiones)],
      espera.espera && ['espera', 'En lista de espera, ahora con sitio', espera.espera.total, abrirEn(espera.espera)],
      espera.solicitudes && ['solicitudes', 'Solicitudes de grupo sin contestar', espera.solicitudes, irASolicitudes],
      espera.mensajes && ['mensajes', 'Mensajes sin leer', espera.mensajes, irABuzon],
      espera.sin_marcar && ['sin-marcar', 'Reservas de ayer sin marcar si vinieron', espera.sin_marcar.total, abrirEn(espera.sin_marcar)],
      espera.turnos.total && ['turnos', 'Turnos sin cerrar o con algo que falta', espera.turnos.total, () => equipo.irAFichajes(espera.turnos.mes)],
      espera.programacion.ultima?.estado === 'fallida' && ['programada', 'La publicación programada no se hizo', '', () => irA(espera.parte_desfasada ?? espera.parte ?? 'carta')],
      espera.cambios && ['cambios', `Cambios sin publicar${espera.programacion.programada ? ` (programados para el ${cuandoSera(espera.programacion.programada)})` : ''}`, espera.cambios, () => irA(espera.parte ?? 'carta')],
      espera.desfasados && ['desfasados', 'Cambios antiguos por descartar', espera.desfasados, () => irA(espera.parte_desfasada)],
    ].filter(Boolean);
    $('nota-pendiente').textContent = lineas.length ? 'Lo que espera una decisión tuya.' : 'Todo al día.';
    $('lista-pendiente').hidden = !lineas.length;
    $('lista-pendiente').replaceChildren(...lineas.map(([clave, rotulo, total, abrir]) => crear('li', {},
      crear('button', { type: 'button', 'data-foco': `pendiente-${clave}`, onclick: abrir }, crear('span', {}, rotulo), crear('strong', {}, total && numero(total))))));
  }

  function tarjetaServicio(s) {
    const lista = s.reservas.filter((r) => ['aceptada', 'pendiente', 'en_espera'].includes(r.estado));
    const quedan = s.supera ? `se supera el aforo en ${numero(s.ocupadas - s.limite)}` : `quedan ${numero(s.libres)}`;
    const ocupacion = `${numero(s.ocupadas)} de ${numero(s.limite)} plazas ocupadas · ${quedan}`;
    const vacia = Boolean(s.cierre) && !lista.length;
    return [
      crear('div', {},
        crear('h2', { id: `titulo-hoy-${s.servicio}` }, SERVICIOS[s.servicio]),
        s.cierre ? crear('p', { class: 'p-cierre' }, textoCierre(s.cierre)) : null,
        vacia ? null : crear('p', { class: 'p-secundario' }, ocupacion)),
      ...(vacia ? [] : [
        barraDe(s),
        lista.length
          ? crear('ul', { class: 'p-lista-hoy', role: 'list' }, ...lista.map(filaHoy))
          : crear('p', { class: 'p-secundario' }, 'Todavía no hay reservas.'),
      ]),
    ];
  }

  function filaHoy(r) {
    const detalles = [
      plural(r.comensales, 'persona', 'personas').replace(' ', '\u00a0'), r.habitual && 'habitual', r.origen === 'bar' && 'apuntada por el bar',
      r.nota && abreviar(r.nota, 40), r.comentario && `“${abreviar(r.comentario, 40)}”`,
    ].filter(Boolean);
    const estado = r.estado === 'pendiente' ? 'Sin responder' : estadoDe(r);
    return crear('li', {}, crear('button', { type: 'button', 'data-foco': `hoy-${r.id}`, onclick: () => irAReservas(r) },
      crear('strong', {}, r.hora),
      crear('span', {}, r.nombre, crear('span', { class: 'p-secundario' }, ` · ${detalles.join(' · ')}`)),
      crear('span', { class: `p-estado-hoy${r.hay_sitio ? '' : ` p-estado-${r.estado}`}` }, estado)));
  }

  // Abre la pestaña Reservas en ese servicio y, si se dice cuál, en esa reserva.
  async function irAReservas({ fecha, servicio, id }) {
    $('r-fecha').value = fecha;
    servicios.find((s) => s.value === servicio).checked = true;
    await irA('reservas');
    const fila = id && filaDe(id);
    (fila || $('titulo-vista-reservas')).focus({ preventScroll: true });
    fila?.scrollIntoView({ block: 'center' });
  }

  async function irABuzon() {
    await irA('clientes');
    $('titulo-buzon').focus({ preventScroll: true });
    $('buzon').scrollIntoView({ block: 'start' });
  }

  async function irASolicitudes() {
    await irA('reservas');
    $('titulo-solicitudes').focus({ preventScroll: true });
    $('solicitudes').scrollIntoView({ block: 'start' });
  }

  $('anadir-hoy').addEventListener('click', async () => {
    const fecha = enElBar().slice(0, 10);
    const servicio = enElBar().slice(11, 13) < '17' ? 'comida' : 'cena';
    await irAReservas({ fecha, servicio });
    $('anadir-reserva').click();
  });

  // ---------- Calendario de reservas ----------
  const mesDe = (fecha) => fecha.slice(0, 7);
  const diaDelMes = (fecha) => Number(fecha.slice(8));
  const datosDe = (fecha) => mesVisto.dias.find((d) => d.fecha === fecha);
  const cerradoEntero = ({ comida, cena }) => Boolean(comida.cierre && cena.cierre);

  // "Sábado 16, comida 38 de 60, cena 54 de 60"
  function nombreDelDia(dia) {
    const partes = [`${DIAS_SEMANA[diaDeLaSemana(dia.fecha)]} ${diaDelMes(dia.fecha)}`];
    if (dia.fecha === hoyVisto.fecha) partes.push('hoy');
    const entero = cerradoEntero(dia);
    if (entero) partes.push([dia.comida, dia.cena].every((s) => s.cierre.tipo === 'semanal') ? 'cierre semanal' : 'cerrado');
    for (const servicio of ['comida', 'cena']) {
      const { cierre, ocupadas, limite, lleno } = dia[servicio];
      const cuenta = `${numero(ocupadas)} de ${numero(limite)}${lleno ? ', casi completa' : ''}`;
      if (!cierre) partes.push(`${servicio} ${cuenta}`);
      else if (!entero) partes.push(`${servicio} cerrada${cierre.tipo === 'semanal' ? ' por cierre semanal' : ''}${ocupadas ? ` con ${cuenta}` : ''}`);
      else if (ocupadas) partes.push(`${servicio} con ${cuenta}`);
    }
    const sinResponder = dia.comida.pendientes + dia.cena.pendientes;
    if (sinResponder) partes.push(`${plural(sinResponder, 'petición', 'peticiones')} sin responder`);
    return partes.join(', ');
  }

  // El servicio que se abre al pulsar un día: el que espera respuesta y, si no, el que tiene reservas.
  function abrirDia({ fecha, comida, cena }) {
    const primero = (cumple) => (cumple(comida) ? 'comida' : cumple(cena) ? 'cena' : null);
    irAReservas({ fecha, servicio: primero((s) => s.pendientes) ?? primero((s) => s.reservas.length) ?? primero((s) => !s.cierre) ?? 'comida' });
  }

  function pintarCalendario() {
    const semana = enSemana();
    $('calendario').hidden = false;
    const [desde, hasta] = [lunesDe(diaVisto), sumarDias(lunesDe(diaVisto), 6)];
    const deMes = (fecha) => enFecha(fecha, { month: 'long' });
    const ano = desde.slice(0, 4) === hasta.slice(0, 4) && hasta.slice(0, 4) === hoyVisto.fecha.slice(0, 4) ? '' : ` de ${hasta.slice(0, 4)}`;
    $('titulo-calendario').textContent = semana
      ? `Del ${diaDelMes(desde)}${mesDe(desde) === mesDe(hasta) ? '' : ` de ${deMes(desde)}`} al ${diaDelMes(hasta)} de ${deMes(hasta)}${ano}`
      : mayuscula(enFecha(diaVisto, { month: 'long', year: 'numeric' }));
    $('nota-calendario').replaceChildren(...(semana
      ? ['Plazas ocupadas y reservas de cada servicio. En rojo, casi lleno.']
      : ['Cada día: comida arriba y cena abajo. En rojo, casi lleno. Con un punto, hay peticiones sin responder.',
        crear('span', { class: 'p-solo-estrecho' }, ' En gris, cerrado. Con una raya, ese servicio está cerrado.')]));
    $('anterior').setAttribute('aria-label', semana ? 'Semana anterior' : 'Mes anterior');
    $('siguiente').setAttribute('aria-label', semana ? 'Semana siguiente' : 'Mes siguiente');
    for (const boton of document.querySelectorAll('[data-vista]')) boton.setAttribute('aria-pressed', String((boton.dataset.vista === 'semana') === semana));
    $('dias-calendario').replaceChildren(semana ? pintarSemana(desde) : pintarMes());
  }

  function pintarMes() {
    const delMes = mesVisto.dias.filter((d) => mesDe(d.fecha) === mesVisto.mes);
    if (!delMes.some((d) => d.fecha === diaConFoco)) diaConFoco = delMes.find((d) => d.fecha === hoyVisto.fecha)?.fecha ?? delMes[0].fecha;
    const semanas = Array.from({ length: mesVisto.dias.length / 7 }, (_, i) => mesVisto.dias.slice(i * 7, i * 7 + 7));
    return crear('div', { class: 'p-mes', role: 'grid', 'aria-labelledby': 'titulo-calendario' },
      crear('div', { role: 'row' }, ...DIAS_SEMANA.map((d, i) => crear('span', { role: 'columnheader', 'aria-label': d }, 'LMXJVSD'[i]))),
      ...semanas.map((dias) => crear('div', { role: 'row' }, ...dias.map((dia) => crear('div', { role: 'gridcell' },
        mesDe(dia.fecha) === mesVisto.mes ? celdaDia(dia) : null)))));
  }

  function celdaDia(dia) {
    const entero = cerradoEntero(dia);
    const semanal = entero && [dia.comida, dia.cena].every((s) => s.cierre.tipo === 'semanal');
    // Un servicio cerrado con reservas dentro, como un evento privado, enseña también su barra.
    const linea = (servicio) => {
      const { cierre, ocupadas } = dia[servicio];
      if (!cierre || ocupadas) return barraDe(dia[servicio]);
      return entero ? null : crear('span', { class: 'p-servicio-cerrado' }, crear('span', {}, `${SERVICIOS[servicio]} cerrada`));
    };
    return crear('button', {
      type: 'button', class: entero ? 'p-dia-cerrado' : '', 'data-foco': `dia-${dia.fecha}`, 'data-fecha': dia.fecha,
      tabindex: dia.fecha === diaConFoco ? '0' : '-1', 'aria-current': dia.fecha === hoyVisto.fecha && 'date',
      'aria-label': nombreDelDia(dia), onclick: () => abrirDia(dia),
    },
    crear('span', { class: 'p-numero' }, String(diaDelMes(dia.fecha)), dia.comida.pendientes + dia.cena.pendientes ? crear('i') : null),
    ...(entero ? [crear('small', {}, semanal ? 'Cierre semanal' : 'Cerrado')] : []),
    ...[linea('comida'), linea('cena')].filter(Boolean));
  }

  function pintarSemana(lunes) {
    return crear('ul', { class: 'p-semana', role: 'list' }, ...Array.from({ length: 7 }, (_, i) => datosDe(sumarDias(lunes, i))).map((dia) =>
      crear('li', { class: `${dia.fecha === hoyVisto.fecha ? 'p-es-hoy' : ''} ${cerradoEntero(dia) ? 'p-dia-cerrado' : ''}` },
        crear('button', {
          type: 'button', 'data-foco': `dia-${dia.fecha}`, 'data-fecha': dia.fecha, 'aria-current': dia.fecha === hoyVisto.fecha && 'date',
          'aria-label': nombreDelDia(dia), onclick: () => abrirDia(dia),
        }, mayuscula(enFecha(dia.fecha, { weekday: 'short' })), ` ${diaDelMes(dia.fecha)}`),
        ...['comida', 'cena'].map((servicio) => servicioDeSemana(servicio, dia[servicio])))));
  }

  function servicioDeSemana(servicio, s) {
    const marcas = { pendiente: ' · sin responder', en_espera: ' · en espera' };
    const sobran = s.reservas.length - NOMBRES_POR_SERVICIO;
    return crear('div', {},
      crear('p', {}, crear('strong', {}, SERVICIOS[servicio]),
        s.cierre ? ` ${s.cierre.tipo === 'semanal' ? 'Cierre semanal' : 'Cerrada'}` : '',
        !s.cierre || s.ocupadas ? ` ${numero(s.ocupadas)} de ${numero(s.limite)}` : ''),
      !s.cierre || s.ocupadas ? barraDe(s) : null,
      s.reservas.length ? crear('ul', { role: 'list' },
        ...s.reservas.slice(0, NOMBRES_POR_SERVICIO).map((r) => crear('li', { class: `p-estado-${r.estado}` }, `${r.nombre}, ${r.comensales}${marcas[r.estado] ?? ''}`)),
        sobran > 0 ? crear('li', {}, `y ${sobran} más`) : null) : null);
  }

  // Cambia el día por el que se mira. Solo se pregunta al servidor al salir del mes que ya se tiene.
  async function mirarDia(fecha, { enfocar = false } = {}) {
    diaVisto = fecha;
    if (enfocar) diaConFoco = fecha;
    consultaHoy += 1;
    const mia = consultaHoy;
    try {
      const mes = mesVisto.mes === mesDe(fecha) ? mesVisto : await api('GET', `mes?mes=${mesDe(fecha)}`);
      if (mia !== consultaHoy) return;
      mesVisto = mes;
      pintarCalendario();
      if (enfocar) $('dias-calendario').querySelector(`[data-fecha="${fecha}"]`)?.focus();
    } catch (error) {
      if (mia !== consultaHoy) return;
      diaVisto = `${mesVisto.mes}-01`;
      avisarError(error);
    }
  }

  function pasar(sentido) {
    if (enSemana()) return mirarDia(sumarDias(diaVisto, 7 * sentido));
    const [ano, mes] = mesVisto.mes.split('-').map(Number);
    const otro = new Date(Date.UTC(ano, mes - 1 + sentido, 1)).toISOString().slice(0, 10);
    return mirarDia(mesDe(otro) === mesDe(hoyVisto.fecha) ? hoyVisto.fecha : otro);
  }
  $('anterior').addEventListener('click', () => pasar(-1));
  $('siguiente').addEventListener('click', () => pasar(1));
  $('ir-a-hoy').addEventListener('click', () => {
    diaConFoco = hoyVisto.fecha;
    mirarDia(hoyVisto.fecha);
  });
  for (const boton of document.querySelectorAll('[data-vista]')) {
    boton.addEventListener('click', () => {
      vistaCalendario = boton.dataset.vista;
      pintarCalendario();
    });
  }
  estrecha.addEventListener('change', () => { if (mesVisto && !vistaCalendario) conservandoFoco($('calendario'), pintarCalendario); });

  // Flechas: de día en día y, en el mes, arriba y abajo de semana en semana. Intro abre, como en cualquier botón.
  $('dias-calendario').addEventListener('keydown', (e) => {
    const salto = enSemana() ? 1 : 7;
    const dias = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -salto, ArrowDown: salto }[e.key];
    const { fecha } = e.target.dataset;
    if (!dias || !fecha || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    mirarDia(sumarDias(fecha, dias), { enfocar: true });
  });

  setInterval(() => { if (mirandoHoy()) cargarHoy({ callado: true }); }, 60000);
  document.addEventListener('visibilitychange', () => { if (mirandoHoy()) cargarHoy({ callado: true }); });

  // ---------- Cerrar días ----------
  const formCierre = $('form-cierre');
  const cierre = formCierre.elements;
  const CAMPOS_CIERRE = ['desde', 'hasta', 'motivo'];
  let conAfectadas = false; // Ya se han enseñado las reservas de lo que se quiere cerrar.

  const enBreve = (fecha) => enFecha(fecha, { weekday: 'short', day: 'numeric', month: 'short', ...(fecha.slice(0, 4) !== enElBar().slice(0, 4) && { year: 'numeric' }) });
  const lineaReserva = (r) => `${enBreve(r.fecha)}, ${r.hora}, ${r.nombre}, ${plural(r.comensales, 'persona', 'personas')}`
    + `${{ pendiente: ', sin responder', en_espera: ', en lista de espera' }[r.estado] ?? ''}`;

  function limpiarCierre() {
    for (const campo of CAMPOS_CIERRE) ponerError(`error-k-${campo}`, '', cierre[campo]);
    ponerError('error-k', '');
    conAfectadas = false;
    $('afectadas').hidden = true;
    $('guardar-cierre').textContent = 'Guardar cierre';
  }

  function pintarCierres({ cierres }) {
    $('cierres').replaceChildren(...cierres.map((c) => {
      const dias = c.desde === c.hasta ? enBreve(c.desde) : `${enBreve(c.desde)} a ${enBreve(c.hasta)}`;
      const que = { dia: 'todo el día', comida: 'solo comida', cena: 'solo cena' }[c.que];
      return crear('li', {},
        crear('div', {}, crear('strong', {}, mayuscula(dias)), crear('small', {}, [que, c.motivo].filter(Boolean).join(' · ')),
          c.afectadas.length ? crear('details', {},
            crear('summary', {}, `${plural(c.afectadas.length, 'reserva', 'reservas')} por gestionar`),
            crear('ul', { role: 'list' }, ...c.afectadas.map((r) => crear('li', {}, crear('button', {
              type: 'button', class: 'p-ver-mas', onclick: () => {
                $('dialogo-cierres').close();
                irAReservas(r);
              },
            }, lineaReserva(r)))))) : null),
        crear('button', { type: 'button', class: 'boton p-borde', 'aria-label': `Reabrir: ${dias}, ${que}`, onclick: () => reabrirCierre(c.id, dias) }, 'Reabrir'));
    }));
    $('estado-cierres').textContent = cierres.length ? '' : 'No hay ninguno.';
  }

  async function reabrirCierre(id, dias) {
    try {
      pintarCierres(await enCola(() => api('DELETE', `cierres/${id}`)));
      $('estado-cierres').textContent = `Reabierto: ${dias}.`;
      $('titulo-proximos').focus();
      cargarHoy({ callado: true });
    } catch (error) {
      if (error.estado !== 401) $('estado-cierres').textContent = error.message;
    }
  }

  $('cerrar-dias').addEventListener('click', async () => {
    try {
      const datos = await enCola(() => api('GET', 'cierres'));
      formCierre.reset();
      limpiarCierre();
      cierre.desde.min = enElBar().slice(0, 10);
      cierre.hasta.min = cierre.desde.min;
      pintarCierres(datos);
      $('dialogo-cierres').showModal();
      cierre.desde.focus();
    } catch (error) {
      avisarError(error);
    }
  });
  $('salir-cierres').addEventListener('click', () => $('dialogo-cierres').close());
  formCierre.addEventListener('input', ({ target }) => {
    if (target.name !== 'motivo') limpiarCierre(); // Lo que se enseñó era de otras fechas.
    else ponerError('error-k-motivo', '', target);
    if (target.name === 'desde') cierre.hasta.min = cierre.desde.value || enElBar().slice(0, 10);
  });

  formCierre.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = $('guardar-cierre');
    if (boton.disabled) return;
    const aunque = conAfectadas;
    limpiarCierre();
    if (!cierre.desde.value) {
      ponerError('error-k-desde', 'Elige un día.', cierre.desde);
      cierre.desde.focus();
      return;
    }
    boton.disabled = true;
    try {
      pintarCierres(await enCola(() => api('POST', 'cierres', {
        desde: cierre.desde.value, hasta: cierre.hasta.value, que: cierre.que.value, motivo: cierre.motivo.value, aunque_haya: aunque,
      })));
      formCierre.reset();
      $('estado-cierres').textContent = 'Cerrado. La web ya no admite reservas ahí.';
      $('titulo-proximos').focus();
      cargarHoy({ callado: true });
    } catch (error) {
      if (error.estado === 401) return;
      if (error.afectadas) {
        conAfectadas = true;
        $('texto-afectadas').textContent = error.message;
        $('lista-afectadas').replaceChildren(...error.afectadas.map((r) => crear('li', {}, lineaReserva(r))));
        $('afectadas').hidden = false;
        boton.textContent = 'Cerrar igualmente';
        $('afectadas').focus();
        return;
      }
      const control = CAMPOS_CIERRE.includes(error.campo) ? cierre[error.campo] : null;
      ponerError(control ? `error-k-${error.campo}` : 'error-k', error.message, control);
      control?.focus();
    } finally {
      boton.disabled = false;
    }
  });

  // ---------- Clientes ----------
  let clientes = null; // Lo último que ha devuelto el servidor.
  let cliente = null; // La ficha abierta.

  const sinAcentos = (texto) => texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  // Como en el servidor: solo las cifras, sin el prefijo de España.
  const cifrasDe = (telefono) => telefono.replace(/^(\+|00)\s*34/, '').replace(/\D/g, '').replace(/^34(?=\d{9}$)/, '');
  const fechaConAno = (fecha) => (fecha
    ? new Date(`${fecha}T12:00:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' })
    : '-');
  const diaYMes = (cumple) => (cumple
    ? new Date(2024, cumple.mes - 1, cumple.dia).toLocaleDateString('es-ES', { day: 'numeric', month: 'long' })
    : 'No');

  async function cargarClientes() {
    if (!clientes) ponerEstado('estado-clientes', 'Cargando los clientes…');
    try {
      ({ clientes } = await enCola(() => api('GET', 'clientes')));
      ponerEstado('estado-clientes', '');
      pintarClientes();
      if (cliente) await abrirCliente(cliente.id, { callado: true });
      else verLista();
    } catch (error) {
      if (clientes) avisarError(error);
      else ponerEstado('estado-clientes', error.message, cargarClientes);
    }
  }

  // ---- Mensajes de la página Contacto. Solo se leen: el bar contesta por su correo o por teléfono.
  let buzon = null;
  async function cargarBuzon({ callado = false } = {}) {
    try {
      pintarBuzon(await api('GET', 'mensajes'));
    } catch (error) {
      if (!callado) avisarError(error);
    }
  }

  function pintarBuzon({ mensajes }) {
    if (JSON.stringify(mensajes) === JSON.stringify(buzon)) return;
    buzon = mensajes;
    $('buzon').hidden = !mensajes.length;
    conservandoFoco($('buzon'), () => $('lista-buzon').replaceChildren(...mensajes.map(nodoMensaje)));
  }

  function nodoMensaje(m) {
    const boton = (clave, rotulo, clase, alPulsar) => crear('button', {
      type: 'button', class: clase, 'data-foco': `${clave}-${m.id}`, 'aria-label': `${rotulo}: mensaje de ${m.nombre}`, onclick: alPulsar,
    }, rotulo);
    return crear('li', { class: `p-reserva p-solicitud ${m.leido ? 'p-contestada' : ''}` },
      crear('div', { class: 'p-reserva-datos' },
        crear('span', { class: 'p-quien' }, m.nombre),
        crear('span', { class: 'p-situacion' }, m.leido ? 'Leído' : 'Nuevo'),
        crear('span', { class: 'p-detalle' }, mayuscula(momentoEnElBar(m.creado).replace(/^el /, ''))),
        crear('span', { class: 'p-detalle p-nota-bar p-mensaje-web' }, m.mensaje),
        enOtroIdioma(m) ? crear('span', { class: 'p-detalle' }, `Escrito desde la web en ${enOtroIdioma(m)}`) : null,
        m.telefono ? crear('span', { class: 'p-detalle' }, crear('a', { href: `tel:${m.telefono.replace(/[^\d+]/g, '')}` }, m.telefono)) : null,
        m.email ? crear('span', { class: 'p-detalle' }, crear('a', { href: `mailto:${m.email}` }, m.email)) : null),
      crear('div', { class: 'p-decision' }, crear('div', { class: 'p-acciones' },
        boton('leido', m.leido ? 'Marcar como no leído' : 'Marcar como leído', 'boton p-borde', () => marcarMensaje(m)),
        boton('borrar', 'Borrar', 'boton p-borde p-peligro', () => borrarMensaje(m)))));
  }

  async function marcarMensaje(m) {
    try {
      pintarBuzon(await enCola(() => api('PUT', `mensajes/${m.id}`, { leido: !m.leido })));
    } catch (error) {
      avisarError(error);
    }
  }

  async function borrarMensaje(m) {
    const seguro = await confirmar({
      titulo: `Borrar el mensaje de ${m.nombre}`, texto: 'Se borran el mensaje, sus datos y el email guardado. No se puede deshacer.', accion: 'Borrar', peligro: true,
    });
    if (!seguro) return;
    try {
      pintarBuzon(await enCola(() => api('DELETE', `mensajes/${m.id}`)));
      avisar(`Mensaje de ${m.nombre} borrado.`);
      if (!$('buzon').hidden) $('titulo-buzon').focus({ preventScroll: true });
    } catch (error) {
      avisarError(error);
    }
  }
  setInterval(() => {
    if (!$('panel').hidden && vista === 'clientes' && !document.hidden && !$('dialogo').open) cargarBuzon({ callado: true });
  }, 60000);

  function verLista() {
    cliente = null;
    $('ficha-cliente').hidden = true;
    $('lista-clientes').hidden = false;
  }

  function filtrarClientes() {
    const buscado = sinAcentos($('c-buscar').value.trim());
    if (!buscado) return clientes;
    const cifras = /^[+\d\s().-]+$/.test(buscado) ? cifrasDe(buscado) : '';
    return clientes.filter(({ nombre, telefono, email }) => sinAcentos(nombre).includes(buscado) || email.toLowerCase().includes(buscado)
      || (cifras && cifrasDe(telefono).includes(cifras)));
  }

  function pintarClientes() {
    const vistos = filtrarClientes();
    const total = plural(clientes.length, 'cliente', 'clientes');
    $('cuenta-clientes').textContent = vistos.length === clientes.length ? total : `${numero(vistos.length)} de ${total}`;
    const dato = (rotulo, valor, clase = '') => crear('span', { class: `p-dato ${clase}` }, crear('span', { class: 'p-rotulo' }, `${rotulo}: `), String(valor));
    $('clientes').replaceChildren(...(vistos.length ? vistos.map((c) => crear('li', { class: 'p-cliente' },
      crear('button', { type: 'button', 'data-id': c.id, onclick: () => abrirCliente(c.id) }, c.nombre, c.habitual ? crear('small', {}, ' · Habitual') : null),
      crear('span', { class: 'p-contacto' }, crear('span', {}, c.telefono || 'Sin teléfono'), c.email ? crear('span', {}, c.email) : null),
      dato('Reservas', numero(c.reservas)), dato('Comensales', numero(c.comensales)),
      dato('Última reserva', fechaConAno(c.ultima)), dato('Próxima reserva', fechaConAno(c.proxima)),
      dato('Canceladas', numero(c.cancelaciones)), dato('No presentados', numero(c.no_presentados)), dato('Aviso de cumpleaños', diaYMes(c.cumple))))
      : [crear('li', { class: 'p-estado' }, clientes.length ? 'Nadie coincide con lo que buscas.' : 'Todavía no hay clientes. Aparecen con la primera reserva.')]));
  }
  $('c-buscar').addEventListener('input', pintarClientes);

  // La nota y "Habitual" son de la ficha abierta.
  const formNota = $('form-nota');
  const leerNota = () => ({ nota: formNota.elements.nota.value.trim(), habitual: formNota.elements.habitual.checked });
  const notaTocada = () => Boolean(cliente) && (leerNota().nota !== cliente.nota || leerNota().habitual !== cliente.habitual);
  const puedeDejarNota = async () => !notaTocada() || confirmar({
    titulo: 'Hay una nota sin guardar',
    texto: `Lo que has cambiado en la nota de ${cliente.nombre} se perderá.`,
    accion: 'Seguir sin guardar',
  });
  function rellenarNota() {
    formNota.elements.nota.value = cliente.nota;
    formNota.elements.habitual.checked = cliente.habitual;
    ponerError('error-nota', '', formNota.elements.nota);
  }

  formNota.addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = formNota.querySelector('[type="submit"]');
    if (boton.disabled) return;
    boton.disabled = true;
    ponerError('error-nota', '', formNota.elements.nota);
    try {
      cliente = await enCola(() => api('PUT', `clientes/${cliente.id}/nota`, leerNota()));
      rellenarNota();
      const { id, nota, habitual } = cliente;
      clientes = clientes.map((c) => (c.id === id ? { ...c, nota, habitual } : c));
      pintarClientes();
      avisar(`Nota de ${cliente.nombre} guardada.`);
    } catch (error) {
      if (error.estado !== 401) ponerError('error-nota', error.message, formNota.elements.nota);
    } finally {
      boton.disabled = false;
    }
  });

  async function abrirCliente(id, { callado = false } = {}) {
    const escrita = callado && notaTocada();
    try {
      cliente = await enCola(() => api('GET', `clientes/${id}`));
    } catch (error) {
      verLista();
      avisarError(error);
      return;
    }
    const { nombre, telefono, email, reservas, comensales, ultima, proxima, cancelaciones, no_presentados: faltas, cumple, historial } = cliente;
    if (!escrita) rellenarNota(); // Al volver a la pestaña, lo que se estaba escribiendo sigue ahí.
    $('nombre-cliente').textContent = nombre;
    ponerError('error-cliente', '');
    $('datos-cliente').replaceChildren(...[
      ['Teléfono', telefono ? crear('a', { href: `tel:${telefono.replace(/[^\d+]/g, '')}` }, telefono) : 'Sin teléfono'],
      ['Email', email ? crear('a', { href: `mailto:${email}` }, email) : 'Sin email'],
      ['Reservas', numero(reservas)], ['Comensales', numero(comensales)], ['Canceladas', numero(cancelaciones)], ['No presentados', numero(faltas)],
      ['Última reserva', fechaConAno(ultima)], ['Próxima reserva', fechaConAno(proxima)], ['Aviso de cumpleaños', diaYMes(cumple)],
    ].map(([rotulo, valor]) => crear('div', {}, crear('dt', {}, rotulo), crear('dd', {}, valor))));
    $('historial-cliente').replaceChildren(...historial.map((r) => crear('li', {},
      crear('div', {},
        crear('strong', {}, `${fechaConAno(r.fecha)}, ${r.hora}`),
        crear('small', {}, [
          r.servicio === 'cena' ? 'Cena' : 'Comida', plural(r.comensales, 'comensal', 'comensales'),
          r.origen === 'bar' && 'apuntada por el bar', r.comentario,
        ].filter(Boolean).join(' · '))),
      crear('span', { class: 'p-situacion' }, estadoDe(r)))));
    $('lista-clientes').hidden = true;
    $('ficha-cliente').hidden = false;
    if (callado) return;
    window.scrollTo(0, 0);
    $('nombre-cliente').focus({ preventScroll: true });
  }

  $('volver-clientes').addEventListener('click', async () => {
    if (!(await puedeDejarNota())) return;
    const { id } = cliente;
    verLista();
    $('clientes').querySelector(`[data-id="${id}"]`)?.focus();
  });

  $('borrar-cliente').addEventListener('click', async () => {
    const { id, nombre, reservas, historial } = cliente;
    const sinResponder = historial.filter((r) => r.estado === 'pendiente').length;
    const seguro = await confirmar({
      titulo: `Borrar a ${nombre}`,
      texto: `Se borra todo lo suyo: ${plural(reservas, 'reserva', 'reservas')}${sinResponder ? ` (${plural(sinResponder, 'petición', 'peticiones')} sin responder)` : ''}, sus solicitudes de grupo, sus mensajes, su nota, su aviso de cumpleaños y sus emails guardados. No se puede deshacer.`,
      accion: 'Borrar cliente',
      peligro: true,
    });
    if (!seguro) return;
    try {
      ({ clientes } = await enCola(() => api('DELETE', `clientes/${id}`)));
      $('c-buscar').value = '';
      verLista();
      pintarClientes();
      avisar(`${nombre}: datos borrados.`);
      cargarBuzon({ callado: true });
      $('c-buscar').focus();
    } catch (error) {
      if (error.estado !== 401) ponerError('error-cliente', error.message);
    }
  });

  function descargar(fichero, nombre) {
    const url = URL.createObjectURL(fichero);
    crear('a', { href: url, download: nombre }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  $('descargar-clientes').addEventListener('click', async () => {
    try {
      descargar(await enCola(() => api('GET', 'clientes.csv')), `clientes-${enElBar().slice(0, 10)}.csv`);
    } catch (error) {
      avisarError(error);
    }
  });

  // ---------- Estadísticas ----------
  // Todo llega en una petición. Cada gráfico lleva encima su conclusión, que es también su texto alternativo, y debajo su tabla.
  let estadisticas = null; // Lo último que ha devuelto el servidor.
  let periodoVisto = '30'; // Un atajo, o { desde, hasta }.
  let consultaEstadisticas = 0; // Para no pintar una respuesta que llega tarde.
  const formPeriodo = $('form-periodo');
  const porCiento = (n) => `${n.toLocaleString('es-ES', { maximumFractionDigits: 1 })}\u00a0%`;
  const juntarY = (nombres) => (nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0]);
  const diaLargo = (fecha) => enFecha(fecha, { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
  const diaCorto = (fecha) => enFecha(fecha, { day: 'numeric', month: 'short' });
  const direccionDe = (periodo) => new URLSearchParams(typeof periodo === 'string' ? { periodo } : periodo).toString();

  function enTiempo(minutos) {
    if (minutos < 1) return 'menos de 1 min';
    if (minutos < 60) return `${minutos} min`;
    if (minutos >= 48 * 60) return plural(Math.round(minutos / 144) / 10, 'día', 'días');
    return `${Math.floor(minutos / 60)} h${minutos % 60 ? ` ${minutos % 60} min` : ''}`;
  }

  async function cargarEstadisticas({ periodo = periodoVisto } = {}) {
    consultaEstadisticas += 1;
    const mia = consultaEstadisticas;
    if (!estadisticas) ponerEstado('estado-estadisticas', 'Calculando…');
    try {
      const datos = await enCola(() => api('GET', `estadisticas?${direccionDe(periodo)}`));
      if (mia !== consultaEstadisticas) return true;
      periodoVisto = periodo;
      estadisticas = datos;
      ponerEstado('estado-estadisticas', '');
      pintarEstadisticas();
      return true;
    } catch (error) {
      if (mia !== consultaEstadisticas || error.estado === 401) return false;
      const control = formPeriodo.elements[error.campo];
      if (control?.type === 'date') {
        ponerError(`error-e-${error.campo}`, error.message, control);
        control.focus();
      } else if (estadisticas) avisarError(error);
      else ponerEstado('estado-estadisticas', error.message, () => cargarEstadisticas());
      return false;
    }
  }

  function pintarPeriodo() {
    const { desde, hasta, dias } = estadisticas.periodo;
    const atajo = typeof periodoVisto === 'string' ? periodoVisto : 'fechas';
    for (const boton of $('periodos').children) boton.setAttribute('aria-pressed', String(boton.dataset.periodo === atajo));
    const conAno = { day: 'numeric', month: 'long', year: 'numeric' };
    $('periodo-visto').textContent = dias === 1 ? mayuscula(enFecha(desde, conAno)) : `Del ${enFecha(desde, conAno)} al ${enFecha(hasta, conAno)}`;
  }

  // ---- Cifras
  // "+12 % respecto a los 30 días anteriores". De un porcentaje se dicen los puntos; con pocos casos, solo cuánto era antes.
  function comparar({ valor, casos, antes }, { escribir = numero, puntos = false } = {}) {
    if (!antes || valor === null || antes.valor === null || estadisticas.anterior.incompleto) return '';
    const { dias } = estadisticas.periodo;
    const anteriores = dias === 1 ? 'el día anterior' : `los ${numero(dias)} días anteriores`;
    if (casos < 10 || antes.casos < 10 || !antes.valor) return `Antes, ${escribir(antes.valor)}, en ${anteriores}`;
    const respecto = `respecto ${dias === 1 ? 'al día anterior' : `a ${anteriores}`}`;
    const cambio = puntos ? Math.round((valor - antes.valor) * 10) / 10 : Math.round(((valor - antes.valor) * 100) / antes.valor);
    if (!cambio) return `Igual que en ${anteriores}`;
    const signo = cambio > 0 ? '+' : '-';
    return `${signo}${puntos ? plural(Math.abs(cambio), 'punto', 'puntos') : `${numero(Math.abs(cambio))}\u00a0%`} ${respecto}`;
  }
  const cifra = (rotulo, valor, explicacion, comparacion) => crear('div', { class: 'p-dato-clave' },
    crear('dt', {}, rotulo), crear('dd', {}, crear('strong', {}, valor), crear('span', {}, explicacion), comparacion ? crear('em', {}, comparacion) : null));

  function cifrasClave() {
    const { aceptadas, comensales, ocupacion, cancelaciones: c, ausencias, respuesta, clientes: gente } = estadisticas.cifras;
    const sinDato = 'Sin datos';
    const pocos = (casos) => (casos && casos < 10 ? ' Son pocos casos para fiarse.' : '');
    const quien = c.canceladas ? ` ${c.por_bar ? `${numero(c.por_bar)} por el bar y ${numero(c.canceladas - c.por_bar)} por el cliente.` : 'Todas por el cliente.'}` : '';
    return crear('dl', { class: 'p-cifras' },
      cifra('Reservas aceptadas', numero(aceptadas.valor), 'Con mesa confirmada para estos días.', comparar(aceptadas)),
      cifra('Comensales servidos', numero(comensales.valor), 'Personas de las reservas aceptadas cuya hora ya ha pasado, sin las que no se presentaron.', comparar(comensales)),
      cifra('Ocupación media', ocupacion.valor === null ? sinDato : porCiento(ocupacion.valor),
        ocupacion.casos ? `Plazas aceptadas entre el aforo, de media en ${plural(ocupacion.casos, 'servicio terminado', 'servicios terminados')}.${pocos(ocupacion.casos)}` : 'Aún no ha terminado ningún servicio abierto.',
        comparar(ocupacion, { escribir: porCiento, puntos: true })),
      cifra('Cancelaciones', c.valor === null ? sinDato : porCiento(c.valor),
        c.casos ? `${numero(c.canceladas)} de ${numero(c.casos)}, entre aceptadas y canceladas.${quien}${pocos(c.casos)}` : 'No hay reservas aceptadas ni canceladas.',
        comparar(c, { escribir: porCiento, puntos: true })),
      cifra('No se presentó', ausencias.valor === null ? sinDato : porCiento(ausencias.valor),
        ausencias.casos ? `${numero(ausencias.ausentes)} de ${plural(ausencias.casos, 'reserva', 'reservas')} con la asistencia marcada.${pocos(ausencias.casos)}` : 'Marca "Vino" o "No se presentó" en Reservas para saberlo.',
        comparar(ausencias, { escribir: porCiento, puntos: true })),
      cifra('Tiempo de respuesta', respuesta.valor === null ? sinDato : enTiempo(respuesta.valor),
        respuesta.casos ? `De media, desde que piden mesa en la web hasta tu respuesta, en ${plural(respuesta.casos, 'petición', 'peticiones')}. La mitad, en ${enTiempo(respuesta.mediana)} o menos.`
          : 'Desde que piden mesa en la web hasta tu respuesta. Solo se sabe de las que respondas desde ahora.',
        comparar(respuesta, { escribir: enTiempo })),
      cifra('Clientes nuevos', gente.casos ? `${numero(gente.valor)} de ${numero(gente.casos)}` : sinDato,
        gente.casos ? `Vinieron por primera vez. ${!gente.repiten ? 'Ninguno repite de antes de estas fechas.' : gente.repiten === 1 ? 'El otro ya había venido antes.' : `Los otros ${numero(gente.repiten)} ya habían venido antes.`}${
          gente.sin_identificar ? ` No ${gente.sin_identificar === 1 ? 'cuenta 1 reserva' : `cuentan ${numero(gente.sin_identificar)} reservas`} sin teléfono ni email.` : ''}`
          : 'Se reconocen por el teléfono o el email.', comparar({ valor: gente.valor, casos: gente.valor, antes: gente.antes && { ...gente.antes, casos: gente.antes.valor } })));
  }

  // ---- Gráficos
  const observadorAncho = new ResizeObserver((entradas) => {
    for (const { target, contentRect } of entradas) if (contentRect.width) target.dibujar?.(Math.floor(contentRect.width));
  });

  const tablaDatos = (titulos, filasDeTabla) => crear('details', { class: 'p-ver-datos' }, crear('summary', {}, 'Ver los datos'),
    crear('div', { tabindex: 0, role: 'region', 'aria-label': 'Tabla de datos' }, crear('table', {},
      crear('thead', {}, crear('tr', {}, ...titulos.map((t) => crear('th', { scope: 'col' }, t)))),
      crear('tbody', {}, ...filasDeTabla.map(([rotulo, ...valores]) => crear('tr', {}, crear('th', { scope: 'row' }, rotulo), ...valores.map((v) => crear('td', {}, String(v)))))))));

  // "dibujar" recibe el ancho y devuelve el <svg>. Sin "dibujar" (pocos datos) solo se ven la frase y la tabla.
  function tarjetaGrafico({ clave, titulo, nota, resumen, leyenda, dibujar, tabla: datosTabla, ancha }) {
    const caja = dibujar && crear('div', { class: 'p-grafico' });
    if (caja) {
      let previo = 0;
      caja.dibujar = (ancho) => {
        if (ancho === previo) return;
        previo = ancho;
        caja.replaceChildren(dibujar(ancho));
      };
      observadorAncho.observe(caja);
    }
    return crear('section', { class: `p-tarjeta${ancha ? ' p-ancha' : ''}`, 'aria-labelledby': `titulo-${clave}` },
      crear('div', {}, crear('h2', { id: `titulo-${clave}` }, titulo),
        crear('p', { class: 'p-resumen', 'aria-hidden': dibujar ? 'true' : null }, resumen), nota ? crear('p', { class: 'p-secundario' }, nota) : null),
      caja && leyenda, caja, datosTabla && tablaDatos(...datosTabla));
  }
  const muestra = (color, texto) => {
    const cuadro = crear('i');
    cuadro.style.background = color;
    return crear('span', {}, cuadro, texto);
  };

  function graficos() {
    const { pocas, inicio, periodo: { desde: primerDia }, por_dia: { cada, tramos }, rejilla, horas, origenes, tamanos } = estadisticas;
    const { COLOR, TONOS } = window.Graficos;
    const dibujo = (tipo, datos) => (pocas ? null : (ancho) => window.Graficos[tipo](ancho, datos));
    const semanal = cada === 'semana';

    const nombreTramo = (t) => (!semanal || t.desde === t.hasta ? diaLargo(t.desde) : `semana del ${diaCorto(t.desde)} al ${diaCorto(t.hasta)}`);
    const personas = (n) => plural(n, 'comensal', 'comensales');
    const totalDe = (t) => t.comida + t.cena;
    const maximo = Math.max(...tramos.map(totalDe));
    const conDatos = tramos.filter((t) => t.hasta >= inicio); // La media no cuenta los días de antes de empezar a apuntar aquí.
    const picos = tramos.filter((t) => totalDe(t) === maximo);
    const deDias = maximo && {
      clave: 'por-dia', ancha: true, titulo: semanal ? 'Comensales por semana' : 'Comensales por día',
      nota: semanal && 'Con más de 100 días se agrupan por semanas.',
      resumen: `${picos.length === 1 ? `Lo más alto, ${semanal ? 'la' : 'el'} ${nombreTramo(picos[0])}: ${personas(maximo)}.` : `Lo más alto, ${personas(maximo)}, ${semanal ? `en ${picos.length} semanas` : `en ${picos.length} días`}.`
      } De media, ${numero(Math.round((conDatos.reduce((n, t) => n + totalDe(t), 0) / conDatos.length) * 10) / 10)} ${semanal ? 'por semana' : 'al día'}${
        inicio > primerDia ? `, desde el ${enFecha(inicio, { day: 'numeric', month: 'long' })}` : ''}.`,
      leyenda: crear('p', { class: 'p-leyenda' }, muestra(COLOR.comida, 'Comida'), muestra(COLOR.cena, 'Cena')),
      tabla: [[semanal ? 'Semana' : 'Día', 'Comida', 'Cena', 'Total'], tramos.map((t) => [mayuscula(nombreTramo(t)), t.comida, t.cena, totalDe(t)])],
    };
    if (deDias) {
      deDias.dibujar = dibujo('columnas', {
        resumen: deDias.resumen,
        tramos: tramos.map((t) => ({ ...t, rotulo: diaCorto(t.desde), nota: `${mayuscula(nombreTramo(t))}: ${personas(totalDe(t))}. Comida, ${t.comida}; cena, ${t.cena}.` })),
      });
    }

    const conDato = rejilla.filter((c) => c.casos);
    const nombreCelda = (c) => `${c.servicio === 'cena' ? 'la cena' : 'la comida'} del ${DIAS_SEMANA[c.dia].toLowerCase()}`;
    const orden = [...conDato].sort((a, b) => b.ocupacion - a.ocupacion);
    const deRejilla = conDato.length > 0 && {
      clave: 'rejilla', titulo: 'Ocupación por día de la semana', nota: 'En %, la media de plazas aceptadas entre el aforo. Con raya, sin servicios que contar.',
      resumen: orden[0].ocupacion === orden.at(-1).ocupacion ? `Todos los servicios, igual de llenos: ${porCiento(orden[0].ocupacion)}.`
        : `Lo más lleno, ${nombreCelda(orden[0])}: ${porCiento(orden[0].ocupacion)}. Lo más vacío, ${nombreCelda(orden.at(-1))}: ${porCiento(orden.at(-1).ocupacion)}.`,
      leyenda: crear('p', { class: 'p-leyenda' }, ...TONOS.map(([color, desde], i) => muestra(color, i === TONOS.length - 1 ? `${desde}\u00a0% o más` : `${desde}-${TONOS[i + 1][1]}`))),
      tabla: [['Día', 'Comida', 'Cena'], DIAS_SEMANA.map((dia, i) => [dia, ...rejilla.filter((c) => c.dia === i)
        .map((c) => (c.casos ? `${porCiento(c.ocupacion)} (${plural(c.casos, 'servicio', 'servicios')})` : 'Sin datos'))])],
    };
    if (deRejilla) {
      deRejilla.dibujar = dibujo('rejilla', {
        resumen: deRejilla.resumen, columnas: ['L', 'M', 'X', 'J', 'V', 'S', 'D'],
        filas: ['comida', 'cena'].map((servicio) => ({ rotulo: SERVICIOS[servicio], celdas: rejilla.filter((c) => c.servicio === servicio).map((c) => ({
          valor: c.casos ? c.ocupacion : null, texto: c.casos ? `${Math.round(c.ocupacion)}%` : '-',
          nota: `${mayuscula(nombreCelda(c))}: ${c.casos ? `${porCiento(c.ocupacion)}, en ${plural(c.casos, 'servicio', 'servicios')}` : 'sin servicios que contar'}.`,
        })) })),
      });
    }

    // Las tres de barras. "frase" recibe los nombres que van en cabeza y cuántas reservas tienen.
    const deBarras = ({ clave, titulo, nota, columna, lista, frase }) => {
      const total = lista.reduce((n, f) => n + f.total, 0);
      if (!total) return null;
      const alto = Math.max(...lista.map((f) => f.total));
      const parte = (n) => (total >= 10 ? porCiento((n * 100) / total) : null);
      const conParte = (n) => [numero(n), parte(n) && `(${parte(n)})`].filter(Boolean).join(' ');
      const resumen = frase(lista.filter((f) => f.total === alto).map((f) => f.enFrase ?? f.rotulo), `${numero(alto)} de ${numero(total)}`);
      return {
        clave, titulo, nota, resumen,
        tabla: [[columna, 'Reservas', ...(total >= 10 ? [`Parte de ${numero(total)}`] : [])], lista.map((f) => [f.rotulo, numero(f.total), ...(total >= 10 ? [parte(f.total)] : [])])],
        dibujar: dibujo('barras', { resumen, filas: lista.map((f) => ({ rotulo: f.rotulo, valor: f.total, texto: conParte(f.total), nota: `${f.rotulo}: ${plural(f.total, 'reserva', 'reservas')} de ${numero(total)}.` })) }),
      };
    };
    const CADA_ORIGEN = {
      web: ['Web', 'la web'], bar: ['Apuntadas por el bar', 'lo que apunta el bar'], espera: ['Lista de espera', 'la lista de espera'], grupos: ['Grupos', 'las solicitudes de grupo'],
    };
    return [
      deDias, deRejilla,
      deBarras({
        clave: 'horas', titulo: 'Horas más pedidas', nota: 'Todas las reservas, también las rechazadas y las canceladas, de media en media hora.', columna: 'Hora',
        lista: horas.map((h) => ({ rotulo: h.hora, total: h.total })),
        frase: (cuales, cuantas) => `Lo más pedido, ${cuales.length > 1 ? `${juntarY(cuales)}, con ${cuantas} cada una` : `las ${cuales[0]}: ${cuantas}`}.`,
      }),
      deBarras({
        clave: 'origen', titulo: 'De dónde vienen', nota: 'Reservas aceptadas. Las de la lista de espera se distinguen desde esta versión del panel.', columna: 'Origen',
        lista: origenes.map((o) => ({ rotulo: CADA_ORIGEN[o.clave][0], enFrase: CADA_ORIGEN[o.clave][1], total: o.total })),
        frase: (cuales, cuantas) => `Lo que más trae, ${juntarY(cuales)}: ${cuantas}${cuales.length > 1 ? ' cada una' : ''}.`,
      }),
      deBarras({
        clave: 'tamano', titulo: 'Tamaño de las mesas', nota: 'Reservas aceptadas, según cuántos son.', columna: 'Comensales',
        lista: tamanos.map((t) => ({ rotulo: t.clave, total: t.total })),
        frase: (cuales, cuantas) => `Lo más habitual, mesas de ${juntarY(cuales)}: ${cuantas}${cuales.length > 1 ? ' cada una' : ''}.`,
      }),
    ].filter(Boolean).map(tarjetaGrafico);
  }

  // ---- Listas
  function listasCortas() {
    const { clientes: mejores, sin_atender: dias } = estadisticas;
    const lista = (clave, titulo, nota, elementos, vacia) => crear('section', { class: 'p-tarjeta', 'aria-labelledby': `titulo-${clave}` },
      crear('div', {}, crear('h2', { id: `titulo-${clave}` }, titulo), crear('p', { class: 'p-secundario' }, nota)),
      elementos.length ? crear('ol', { class: 'p-lista-corta', role: 'list' }, ...elementos.map(([nombre, detalle, valor]) =>
        crear('li', {}, crear('div', {}, nombre, crear('small', {}, detalle)), crear('strong', {}, valor)))) : crear('p', { class: 'p-secundario' }, vacia));
    return [
      lista('mejores', 'Clientes con más visitas', 'En estos días, los diez primeros.', mejores.map((c) =>
        [c.nombre, `${plural(c.comensales, 'comensal', 'comensales')}, la última el ${diaCorto(c.ultima)}`, plural(c.visitas, 'visita', 'visitas')]),
      'Nadie con teléfono o email ha venido todavía en estos días.'),
      lista('sin-atender', 'Días con demanda sin atender', 'Peticiones rechazadas o que se quedaron en la lista de espera.', dias.map((d) =>
        [mayuscula(diaLargo(d.fecha)), [d.rechazadas && plural(d.rechazadas, 'rechazada', 'rechazadas'), d.caducadas && `${numero(d.caducadas)} en espera`].filter(Boolean).join(' y '),
          plural(d.comensales, 'persona', 'personas')]),
      'Ninguna en estos días.'),
    ];
  }

  function pintarEstadisticas() {
    const { total, pocas, anterior, inicio } = estadisticas;
    pintarPeriodo();
    observadorAncho.disconnect();
    const caja = $('estadisticas');
    caja.hidden = false;
    $('descargar-reservas').setAttribute('aria-disabled', String(!total));
    if (!total) {
      caja.replaceChildren(crear('section', { class: 'p-tarjeta p-sin-datos' },
        crear('h2', {}, inicio ? 'No hay reservas en estas fechas' : 'Todavía no hay reservas'),
        crear('p', { class: 'p-secundario' }, inicio
          ? `Las primeras se apuntaron el ${enFecha(inicio, { day: 'numeric', month: 'long', year: 'numeric' })}. Prueba con un periodo más largo.`
          : 'Aquí verás cuánta gente viene, qué días se llena el bar y a qué horas piden mesa. Empieza a contar con la primera reserva.')));
      return;
    }
    const avisos = [
      pocas && `Solo hay ${plural(total, 'reserva', 'reservas')} en este periodo: los porcentajes son poco fiables. Por eso no se dibujan gráficos, pero tienes los datos en las tablas.`,
      anterior?.incompleto && `No se compara con los ${numero(estadisticas.periodo.dias)} días anteriores: las reservas se empezaron a apuntar aquí el ${enFecha(inicio, { day: 'numeric', month: 'long', year: 'numeric' })} y no los cubren enteros.`,
    ].filter(Boolean);
    caja.replaceChildren(...avisos.map((a) => crear('p', { class: 'p-aviso-demo' }, a)), cifrasClave(), crear('div', { class: 'p-graficos' }, ...graficos(), ...listasCortas()));
  }

  $('periodos').addEventListener('click', (e) => {
    const periodo = e.target.closest('button')?.dataset.periodo;
    if (!periodo) return;
    const otras = periodo === 'fechas';
    formPeriodo.hidden = !otras;
    $('periodos').lastElementChild.setAttribute('aria-expanded', String(otras));
    if (!otras) {
      cargarEstadisticas({ periodo });
      return;
    }
    const { desde, hasta } = formPeriodo.elements;
    desde.max = enElBar().slice(0, 10);
    hasta.max = desde.max;
    desde.value ||= estadisticas?.periodo.desde ?? '';
    hasta.value ||= estadisticas?.periodo.hasta ?? '';
    desde.focus();
  });
  formPeriodo.addEventListener('submit', (e) => {
    e.preventDefault();
    const fechas = ['desde', 'hasta'].map((campo) => {
      const control = formPeriodo.elements[campo];
      ponerError(`error-e-${campo}`, control.value ? '' : 'Elige un día.', control);
      return control.value;
    });
    if (fechas.every(Boolean)) cargarEstadisticas({ periodo: { desde: fechas[0], hasta: fechas[1] } });
    else formPeriodo.querySelector('[aria-invalid]').focus();
  });

  $('descargar-reservas').addEventListener('click', async () => {
    if (!estadisticas?.total) return avisar('No hay reservas que descargar en estas fechas.');
    try {
      const { desde, hasta } = estadisticas.periodo;
      descargar(await enCola(() => api('GET', `estadisticas.csv?${direccionDe({ desde, hasta })}`)), `reservas-${desde}-a-${hasta}.csv`);
    } catch (error) {
      avisarError(error);
    }
  });

  // La nota de lo que hay debajo del ratón o del dedo. Lo mismo está en la tabla.
  const notaGrafico = crear('p', { class: 'p-nota-grafico', 'aria-hidden': 'true', hidden: true });
  document.body.append(notaGrafico);
  const moverNota = (e) => {
    const marca = e.target.closest?.('.p-grafico [data-nota]');
    notaGrafico.hidden = !marca;
    if (!marca) return;
    notaGrafico.textContent = marca.dataset.nota;
    const { offsetWidth: ancho, offsetHeight: alto } = notaGrafico;
    notaGrafico.style.left = `${Math.max(8, Math.min(e.clientX - ancho / 2, document.documentElement.clientWidth - ancho - 8))}px`;
    notaGrafico.style.top = `${e.clientY - alto - 16 < 8 ? e.clientY + 24 : e.clientY - alto - 16}px`;
  };
  $('vista-estadisticas').addEventListener('pointermove', moverNota);
  $('vista-estadisticas').addEventListener('pointerdown', moverNota);
  $('vista-estadisticas').addEventListener('pointerleave', () => { notaGrafico.hidden = true; });
  window.addEventListener('scroll', () => { notaGrafico.hidden = true; }, { passive: true });

  // ---------- Galería ----------
  const FOTOS_A_LA_VISTA = 6;
  let galeria = null; // Lo último que ha devuelto el servidor.
  let aLaVista = FOTOS_A_LA_VISTA;
  let subiendo = 0; // Fotos de la tanda que todavía no han terminado.
  const filasFotos = new Map(); // id de foto -> fila. Se reutilizan para no perder el foco ni lo que se escribe.
  const filasSecciones = new Map();

  const posicionFoto = (id) => galeria.fotos.findIndex((f) => f.id === id);
  const descripcionesSinGuardar = () => [...filasFotos.values()].some((f) => f.escribiendo);

  function haySubidas() {
    if (subiendo) avisar('Espera a que terminen de subirse las fotos.');
    return subiendo > 0;
  }

  async function cargarGaleria() {
    if (!galeria) ponerEstado('estado-galeria', 'Cargando las fotos…');
    try {
      aplicarGaleria(await enCola(() => api('GET', 'galeria')));
    } catch (error) {
      if (galeria) avisarError(error);
      else ponerEstado('estado-galeria', error.message, cargarGaleria);
    }
  }

  function aplicarGaleria(nueva) {
    galeria = nueva;
    pintarBarra(galeria);
    ponerEstado('estado-galeria', '');
    $('tarjetas-galeria').hidden = false;
    pintarFotos();
    pintarSecciones();
  }

  // ---- Lista de fotos
  function crearFilaFoto(id) {
    const foto = crear('img', { alt: '', width: 88, height: 88, loading: 'lazy', decoding: 'async' });
    const orden = crear('span', { class: 'oculto' });
    const falta = crear('p', { class: 'error', id: `falta-${id}` });
    const descripcion = crear('input', {
      type: 'text', id: `d-${id}`, maxlength: 140, autocomplete: 'off', placeholder: 'Qué se ve en la foto', 'aria-describedby': `falta-${id}`,
      oninput: () => {
        fila.escribiendo = true;
        $('publicar').setAttribute('aria-disabled', 'false'); // Se puede pulsar sin salir antes del campo.
      },
      onchange: () => guardarDescripcion(id, fila),
      onblur: () => { if (descripcion.value === fila.guardada) fila.escribiendo = false; }, // Se ha dejado como estaba.
      onkeydown: (e) => {
        if (e.key === 'Enter') descripcion.blur();
        if (e.key === 'Escape') {
          fila.escribiendo = false;
          fila.pintar(galeria.fotos[posicionFoto(id)], posicionFoto(id));
        }
      },
    });
    const boton = (dibujo, accion, clase = '') => crear('button', { type: 'button', class: `p-boton-icono${clase}`, onclick: accion }, icono(dibujo));
    const subir = boton('subir', () => moverFoto(id, -1));
    const bajar = boton('bajar', () => moverFoto(id, 1));
    const borrar = boton('eliminar', () => borrarFoto(id), ' p-peligro');
    const nodo = crear('li', {}, foto,
      crear('div', { class: 'campo' }, crear('label', { for: `d-${id}` }, 'Descripción de la foto', orden), descripcion, falta),
      crear('div', { class: 'p-mover' }, subir, bajar, borrar));
    const fila = {
      nodo, descripcion, subir, bajar, borrar,
      escribiendo: false,
      pintar(datos, i) {
        fila.guardada = datos.descripcion;
        if (!foto.hasAttribute('src')) foto.src = `../${datos.miniatura}`;
        orden.textContent = ` ${i + 1}`;
        if (!fila.escribiendo) {
          descripcion.value = datos.descripcion;
          descripcion.removeAttribute('aria-invalid');
          falta.textContent = 'Falta la descripción';
          falta.hidden = Boolean(datos.descripcion);
        }
        const cual = `foto ${i + 1}${datos.descripcion ? `, ${datos.descripcion}` : ''}`;
        subir.setAttribute('aria-label', `Subir un puesto: ${cual}`);
        bajar.setAttribute('aria-label', `Bajar un puesto: ${cual}`);
        borrar.setAttribute('aria-label', `Borrar foto: ${cual}`);
        // Sin "disabled": en la primera y en la última, el botón perdería el foco.
        subir.setAttribute('aria-disabled', String(i === 0));
        bajar.setAttribute('aria-disabled', String(i === galeria.fotos.length - 1));
      },
      error(mensaje) {
        descripcion.setAttribute('aria-invalid', 'true');
        falta.textContent = mensaje;
        falta.hidden = false;
      },
    };
    return fila;
  }

  function pintarFotos() {
    const { fotos, maximo } = galeria;
    const vivas = new Set(fotos.map((f) => f.id));
    for (const id of filasFotos.keys()) if (!vivas.has(id)) filasFotos.delete(id);
    aLaVista = Math.max(aLaVista, fotos.findLastIndex((f) => f.nueva && !f.descripcion) + 1); // Las que esperan descripción se ven.
    const nodos = fotos.slice(0, aLaVista).map((foto, i) => {
      if (!filasFotos.has(foto.id)) filasFotos.set(foto.id, crearFilaFoto(foto.id));
      const fila = filasFotos.get(foto.id);
      fila.pintar(foto, i);
      return fila.nodo;
    });
    // Se mueve solo lo que ha cambiado de sitio, y nunca la fila que tiene el foco: al moverla lo perdería.
    const lista = $('fotos');
    const conFoco = nodos.find((n) => n.contains(document.activeElement));
    for (const nodo of [...lista.children]) if (!nodos.includes(nodo)) nodo.remove();
    const i = nodos.indexOf(conFoco);
    if (nodos.length !== lista.children.length || nodos.some((n, k) => n !== lista.children[k])) {
      for (const nodo of nodos.slice(0, Math.max(i, 0))) conFoco.before(nodo);
      for (const nodo of nodos.slice(i + 1)) lista.append(nodo);
    }

    const quedan = fotos.length - nodos.length;
    $('ver-fotos').hidden = !quedan;
    $('ver-fotos').textContent = quedan === 1 ? 'Ver la restante' : `Ver las ${quedan} restantes`;
    $('cuenta-fotos').textContent = !fotos.length ? 'No hay fotos en la galería. Añade la primera.'
      : `${plural(fotos.length, 'foto', 'fotos')}${fotos.length >= maximo ? ', el máximo' : ''}. El orden de aquí es el orden en la web.`;
  }

  $('ver-fotos').addEventListener('click', () => {
    const primera = galeria.fotos[aLaVista].id;
    aLaVista = Infinity;
    pintarFotos();
    filasFotos.get(primera).descripcion.focus();
  });

  async function guardarDescripcion(id, fila) {
    const escrito = fila.descripcion.value;
    try {
      await enCola(async () => {
        const nueva = await api('PUT', `galeria/fotos/${id}`, { descripcion: escrito });
        // Si mientras tanto se ha seguido escribiendo, se respeta lo nuevo.
        if (fila.descripcion.value === escrito) fila.escribiendo = false;
        aplicarGaleria(nueva);
      });
    } catch (error) {
      fila.error(error.message);
      avisarError(error);
    }
  }

  async function moverFoto(id, pasos) {
    try {
      await enCola(async () => {
        // El orden se mira aquí dentro: con varias pulsaciones seguidas, cada una parte de la anterior.
        const orden = galeria.fotos.map((f) => f.id);
        const i = orden.indexOf(id);
        const destino = i + pasos;
        if (i === -1 || destino < 0 || destino >= orden.length) return;
        orden.splice(destino, 0, ...orden.splice(i, 1));
        const nueva = await api('PUT', 'galeria/orden', { orden });
        if (destino >= aLaVista) aLaVista = Infinity; // Si no, la foto movida desaparecería de la lista.
        aplicarGaleria(nueva);
        filasFotos.get(id).nodo.scrollIntoView({ block: 'nearest' });
        $('aviso-orden').textContent = `Foto en el puesto ${destino + 1} de ${orden.length}.`;
      });
    } catch (error) {
      avisarError(error);
    }
  }

  async function borrarFoto(id) {
    const i = posicionFoto(id);
    const { descripcion } = galeria.fotos[i];
    const secciones = galeria.secciones.filter((s) => s.foto === id).map((s) => s.nombre);
    const enBloques = galeria.bloques.flatMap((b, k) => (b.foto === id ? [`el bloque ${k + 1}`] : []));
    const seguro = await confirmar({
      titulo: 'Borrar foto',
      texto: `${descripcion ? `"${descripcion}"` : `La foto ${i + 1}`} dejará de verse en la galería cuando publiques.` +
        (secciones.length ? ` Seguirá siendo la foto de ${secciones.join(' y ')} en la carta.` : '') +
        (enBloques.length ? ` Seguirá en Sobre nosotros, en ${enBloques.join(' y ')}.` : '') +
        (galeria.paginas[id].length ? ` Seguirá en ${galeria.paginas[id].join(' y ')}.` : ''),
      accion: 'Borrar foto',
      peligro: true,
    });
    if (!seguro) return;
    try {
      await enCola(async () => aplicarGaleria(await api('DELETE', `galeria/fotos/${id}`)));
      avisar('Foto quitada de la galería. Se verá en la web cuando publiques.');
      const vecina = galeria.fotos[Math.min(i, galeria.fotos.length - 1)];
      (filasFotos.get(vecina?.id)?.borrar ?? $('elegir-fotos')).focus();
    } catch (error) {
      avisarError(error);
    }
  }

  // ---- Añadir fotos: se preparan en el navegador (convertir.js) y se suben de una en una
  function enPeso(bytes) {
    if (bytes < 1024 * 1024) return `${numero(Math.max(1, Math.round(bytes / 1024)))} KB`;
    return `${(bytes / 1024 / 1024).toLocaleString('es-ES', { maximumFractionDigits: 1 })} MB`;
  }

  function crearSubida(fichero) {
    const mini = crear('span', { class: 'p-sin-foto' }, icono('imagen'));
    const detalle = crear('span', {}, ' · En espera');
    const barra = crear('progress', { max: 100, value: 0, 'aria-label': `Subida de ${fichero.name}` });
    const nodo = crear('li', {}, mini, crear('div', {}, crear('span', {}, crear('strong', {}, fichero.name), detalle), barra));
    return {
      fichero,
      nodo,
      paso(valor, texto) {
        barra.value = valor;
        detalle.textContent = ` · ${texto}`;
      },
      lista(miniatura, texto) {
        this.paso(100, texto);
        mini.replaceWith(crear('img', { src: `../${miniatura}`, alt: '', width: 48, height: 48 }));
      },
      fallo(mensaje) {
        barra.remove();
        detalle.textContent = '';
        nodo.querySelector('div').append(crear('span', { class: 'error' }, mensaje));
      },
    };
  }

  async function subirUna(subida) {
    const { fichero } = subida;
    subida.paso(15, 'Preparando…');
    const { grande, miniatura } = await window.convertirFoto(fichero);
    const ahorro = `de ${enPeso(fichero.size)} a ${enPeso(grande.size)}`;
    subida.paso(60, `Subiendo, ${ahorro}`);
    await enCola(async () => {
      const nueva = await api('POST', `galeria/fotos?miniatura=${miniatura.size}`, new Blob([miniatura, grande]));
      aplicarGaleria(nueva);
      subida.lista(nueva.fotos.find((f) => f.id === nueva.id).miniatura, ahorro);
    });
  }

  let tanda = Promise.resolve();
  function anadirFotos(ficheros) {
    if (!ficheros.length || !galeria) return;
    const lista = $('subidas');
    if (!subiendo) lista.replaceChildren(); // Las de la tanda anterior ya no hacen falta.
    const subidas = ficheros.map(crearSubida);
    lista.append(...subidas.map((s) => s.nodo));
    lista.hidden = false;
    subiendo += subidas.length;
    // Una detrás de otra: preparar varias fotos grandes a la vez puede dejar sin memoria a un móvil.
    tanda = tanda.then(async () => {
      let bien = 0;
      for (const subida of subidas) {
        try {
          await subirUna(subida);
          bien += 1;
        } catch (error) {
          subida.fallo(error.message);
        }
        subiendo -= 1;
      }
      const mal = subidas.length - bien;
      if ($('panel').hidden) return;
      avisar([
        bien && `${plural(bien, 'foto subida', 'fotos subidas')}. Ponle${bien === 1 ? '' : 's'} descripción y publica.`,
        mal && `${plural(mal, 'fichero no se ha podido', 'ficheros no se han podido')} subir.`,
      ].filter(Boolean).join(' '));
    });
  }

  $('elegir-fotos').addEventListener('click', () => $('ficheros').click());
  $('ficheros').addEventListener('change', (e) => {
    anadirFotos([...e.target.files]);
    e.target.value = ''; // Para poder elegir otra vez la misma.
  });

  // Un fichero soltado fuera del recuadro haría que el navegador lo abriera y se saliera del panel.
  const traeFicheros = (e) => e.dataTransfer?.types.includes('Files');
  for (const tipo of ['dragover', 'drop']) window.addEventListener(tipo, (e) => { if (traeFicheros(e)) e.preventDefault(); });
  $('soltar').addEventListener('dragover', (e) => { if (traeFicheros(e)) $('soltar').classList.add('p-encima'); });
  $('soltar').addEventListener('dragleave', (e) => { if (!$('soltar').contains(e.relatedTarget)) $('soltar').classList.remove('p-encima'); });
  $('soltar').addEventListener('drop', (e) => {
    $('soltar').classList.remove('p-encima');
    anadirFotos([...e.dataTransfer.files]);
  });

  // ---- Foto de cada sección de la carta
  function crearFilaSeccion({ id, nombre }) {
    const hueco = crear('span', { class: 'p-sin-foto' }, icono('imagen'));
    const foto = crear('img', { alt: '', width: 56, height: 56 });
    const situacion = crear('small');
    const boton = crear('button', { type: 'button', class: 'boton p-borde', onclick: () => elegirFotoSeccion(id) });
    return {
      nodo: crear('li', {}, hueco, foto, crear('div', {}, nombre, situacion), boton),
      pintar({ miniatura }) {
        hueco.hidden = Boolean(miniatura);
        foto.hidden = !miniatura;
        if (miniatura && foto.getAttribute('src') !== `../${miniatura}`) foto.src = `../${miniatura}`;
        situacion.textContent = miniatura ? 'Con foto' : 'Sin foto';
        boton.textContent = miniatura ? 'Cambiar' : 'Elegir';
        boton.setAttribute('aria-label', `${boton.textContent} la foto de ${nombre}`);
      },
    };
  }

  function pintarSecciones() {
    for (const seccion of galeria.secciones) {
      if (!filasSecciones.has(seccion.id)) {
        filasSecciones.set(seccion.id, crearFilaSeccion(seccion));
        $('secciones').append(filasSecciones.get(seccion.id).nodo);
      }
      filasSecciones.get(seccion.id).pintar(seccion);
    }
  }

  // Lo usan las secciones de la carta, los bloques de "Sobre nosotros" y las páginas. Llama a "alElegir" con la foto, o con null.
  function abrirSelector({ titulo, elegida, vacio, sinFoto = false }, { fotos, solo_secciones: otras }, alElegir) {
    const opcion = (atributos, marcada, foto, ...hijos) => crear('li', {}, crear('button', {
      type: 'button',
      'aria-pressed': String(marcada),
      ...atributos,
      onclick: () => {
        $('selector').close();
        alElegir(foto);
      },
    }, ...hijos));
    $('selector-titulo').textContent = titulo;
    $('selector-fotos').replaceChildren(
      ...(sinFoto ? [opcion({ class: 'p-ninguna' }, vacio, null, 'Sin foto')] : []),
      ...[...fotos, ...otras].map((f, i) => opcion(
        { 'aria-label': f.descripcion || `Foto ${i + 1}, sin descripción`, title: f.descripcion || null },
        f.id === elegida, f,
        crear('img', { src: `../${f.miniatura}`, alt: '', width: 96, height: 96, loading: 'lazy', decoding: 'async' }))));
    $('selector').showModal();
    $('selector-fotos').querySelector('[aria-pressed="true"]')?.focus();
  }

  function elegirFotoSeccion(id) {
    const seccion = galeria.secciones.find((s) => s.id === id);
    const opciones = { titulo: `Foto de ${seccion.nombre}`, elegida: seccion.foto, vacio: !seccion.miniatura, sinFoto: true };
    abrirSelector(opciones, galeria, (foto) => elegirFoto(seccion, foto?.id ?? null));
  }

  async function elegirFoto({ id, nombre }, foto) {
    try {
      await enCola(async () => aplicarGaleria(await api('PUT', `carta/categorias/${id}/foto`, { foto })));
      avisar(`${nombre}: ${foto ? 'foto elegida' : 'sin foto'}. Se verá en la web cuando publiques.`);
    } catch (error) {
      avisarError(error);
    }
  }

  // ---------- Tarjetas: textos y ajustes ----------
  // Cada tarjeta es un formulario que guarda su bloque. Lo público pasa por el borrador; lo privado vale al guardar.
  const PUBLICOS = ['contacto', 'bar', 'horario', 'idiomas', 'legal', 'presentacion', 'bloque1', 'bloque2', 'bloque3'];
  const DIAS = [
    ['lunes', 'Lunes'], ['martes', 'Martes'], ['miercoles', 'Miércoles'], ['jueves', 'Jueves'],
    ['viernes', 'Viernes'], ['sabado', 'Sábado'], ['domingo', 'Domingo'],
  ];
  const TRAMOS = [['comida', 'Comida'], ['cena', 'Cena']];

  // ---- Tarjetas de los tres bloques de "Sobre nosotros". La foto y su descripción se guardan con el resto de la tarjeta.
  function crearTarjetaBloque(n) {
    const bloque = `bloque${n}`;
    const campo = (etiqueta, nombre, rotulo, atributos) => {
      const id = `a-${bloque}-${nombre}`;
      return crear('div', { class: 'campo' },
        crear('label', { for: id }, rotulo),
        crear(etiqueta, { id, name: nombre, autocomplete: 'off', 'aria-describedby': `error-${id}`, ...atributos }),
        crear('p', { class: 'error', id: `error-${id}`, hidden: true }));
    };
    return crear('form', { class: 'p-tarjeta', id: `form-${bloque}`, 'data-bloque': bloque, 'aria-labelledby': `titulo-${bloque}`, novalidate: true },
      crear('div', {},
        crear('h2', { id: `titulo-${bloque}` }, `Bloque ${n}`),
        crear('p', { class: 'p-secundario' }, 'Foto, título y texto.')),
      crear('div', { class: 'p-con-foto' },
        crear('div', { class: 'p-foto-bloque' },
          crear('img', { id: `foto-${bloque}`, alt: '', width: 96, height: 120 }),
          crear('input', { type: 'hidden', name: 'foto' }),
          crear('button', { class: 'p-ver-mas', type: 'button', 'aria-label': `Cambiar la foto del bloque ${n}`, onclick: () => elegirFotoBloque(n) }, 'Cambiar foto')),
        crear('div', {},
          campo('input', 'antetitulo', 'Antetítulo', { type: 'text', maxlength: 60 }),
          campo('input', 'titulo', 'Título', { type: 'text', maxlength: 80 }))),
      campo('input', 'imagen_alt', 'Descripción de la foto', { type: 'text', maxlength: 140, placeholder: 'Qué se ve en la foto' }),
      campo('textarea', 'texto', 'Texto', { rows: 4, maxlength: 400 }),
      crear('p', { class: 'error', id: `error-a-${bloque}`, role: 'alert', hidden: true }),
      crear('div', { class: 'p-pie-tarjeta' },
        crear('button', { class: 'boton p-negro', type: 'submit' }, 'Guardar'),
        crear('label', { class: 'p-casilla' }, crear('input', { type: 'checkbox', name: 'visible' }), 'Mostrar este bloque en la web')));
  }
  $('tarjetas-textos').append(...[1, 2, 3].map(crearTarjetaBloque));
  const TRADUCIDOS = Object.keys(NOMBRES_IDIOMAS).filter((codigo) => codigo !== 'es');
  $('interruptores-idiomas').append(...TRADUCIDOS.map((codigo) => crear('div', {},
    crear('label', { class: 'p-interruptor' }, mayuscula(NOMBRES_IDIOMAS[codigo]),
      crear('input', { type: 'checkbox', role: 'switch', name: codigo, 'aria-describedby': `pendientes-${codigo} nota-idiomas` })),
    crear('p', { class: 'p-secundario', id: `pendientes-${codigo}` }))));
  // Las tarjetas públicas se pueden parar enteras: ver pintarDesfasados.
  for (const [parte, bloques] of [['textos', ['presentacion', 'bloque1', 'bloque2', 'bloque3']], ['ajustes', ['contacto', 'bar', 'horario', 'idiomas']]]) {
    for (const bloque of bloques) {
      const tarjeta = $(`form-${bloque}`);
      const conjunto = crear('fieldset', { class: 'p-conjunto', 'data-parte': parte, 'aria-labelledby': `titulo-${bloque}` }, ...tarjeta.childNodes);
      tarjeta.append(conjunto);
    }
  }

  const miniaturas = {}; // bloque -> miniatura de su foto guardada
  async function elegirFotoBloque(n) {
    const { foto, imagen_alt: alt } = $(`form-bloque${n}`).elements;
    try {
      const fotos = await enCola(() => api('GET', 'galeria'));
      abrirSelector({ titulo: `Foto del bloque ${n}`, elegida: foto.value }, fotos, (elegida) => {
        if (elegida.id === foto.value) return;
        foto.value = elegida.id;
        alt.value = elegida.descripcion;
        $(`foto-bloque${n}`).src = `../${elegida.miniatura}`;
        alt.focus();
        avisar('Foto elegida. Revisa su descripción y pulsa Guardar.');
      });
    } catch (error) {
      avisarError(error);
    }
  }

  function contarPresentacion() {
    const { value, maxLength } = $('a-presentacion-texto');
    $('cuenta-presentacion').textContent = `${value.length} de ${maxLength} caracteres`;
  }
  $('a-presentacion-texto').addEventListener('input', contarPresentacion);

  // Lo que devuelve la API de textos, repartido en tarjetas.
  function repartirTextos({ presentacion, bloques, ...resto }) {
    const datos = { ...resto, presentacion: { texto: presentacion } };
    bloques.forEach(({ foto, miniatura, imagen_alt: alt, antetitulo, titulo, texto, visible }, i) => {
      miniaturas[`bloque${i + 1}`] = miniatura;
      datos[`bloque${i + 1}`] = { foto: foto ?? '', imagen_alt: alt, antetitulo, titulo, texto, visible };
    });
    return datos;
  }

  // Cada grupo es una pestaña: cómo se lee lo que llega y a dónde se guarda cada tarjeta.
  const GRUPOS = {
    textos: {
      repartir: repartirTextos,
      ruta: (bloque) => (bloque === 'presentacion' ? 'textos/presentacion' : `textos/bloques/${bloque.slice(-1)}`),
    },
    ajustes: { repartir: (datos) => datos, ruta: (bloque) => `ajustes/${bloque}` },
  };
  const tarjetasDe = (grupo) => [...$(`tarjetas-${grupo}`).querySelectorAll('.p-tarjeta')];
  const inicial = new Map(); // bloque -> lo que había al pintar la tarjeta, para saber si se ha tocado

  const campoDia = (dia, tramo, momento) => $('form-horario').elements[`${dia}.${tramo}.${momento}`];
  const cerradoDia = (dia) => $('form-horario').elements[`${dia}.cerrado`];

  // "9", "930", "9.30" y "9:30" se entienden como 09:00 y 09:30. Lo que no parece una hora se deja como está.
  function leerHora(texto) {
    const limpio = texto.trim();
    const partes = /^(\d{1,2})(?:[:.,h ]?(\d{2}))?$/.exec(limpio);
    return partes ? `${partes[1].padStart(2, '0')}:${partes[2] ?? '00'}` : limpio;
  }

  function crearDia([dia, nombre]) {
    const hora = (tramo, momento, rotulo) => crear('input', {
      type: 'text', inputmode: 'numeric', maxlength: 5, autocomplete: 'off', placeholder: '--:--',
      name: `${dia}.${tramo}.${momento}`, 'aria-label': `${nombre}, ${tramo}, ${rotulo}`, 'aria-describedby': `error-${dia}`,
      onchange: (e) => { e.target.value = leerHora(e.target.value); },
    });
    return crear('div', { class: 'p-dia', role: 'group', 'aria-label': nombre },
      crear('span', { class: 'p-dia-nombre' }, nombre),
      ...TRAMOS.map(([tramo, rotulo]) => crear('div', { class: `p-tramo p-${tramo}` },
        crear('span', { class: 'p-tramo-rotulo', 'aria-hidden': 'true' }, rotulo),
        crear('div', { class: 'p-horas' },
          hora(tramo, 'abre', 'abre'), crear('span', { 'aria-hidden': 'true' }, 'a'), hora(tramo, 'cierra', 'cierra')))),
      crear('label', { class: 'p-casilla p-cerrado' },
        crear('input', { type: 'checkbox', name: `${dia}.cerrado`, 'aria-label': `${nombre}, cerrado`, onchange: ajustarDesactivados }),
        crear('span', {}, 'Cerrado')),
      crear('p', { class: 'error', id: `error-${dia}`, hidden: true }));
  }
  $('dias').append(...DIAS.map(crearDia));

  // Un día cerrado no necesita horas, ni los avisos otro contacto si se usa el de la web.
  function ajustarDesactivados() {
    for (const [dia] of DIAS) {
      for (const [tramo] of TRAMOS) {
        for (const momento of ['abre', 'cierra']) campoDia(dia, tramo, momento).disabled = cerradoDia(dia).checked;
      }
    }
    const { mismos, telefono, email } = $('form-avisos').elements;
    telefono.disabled = mismos.checked;
    email.disabled = mismos.checked;
  }
  $('form-avisos').elements.mismos.addEventListener('change', () => {
    limpiarTarjeta('avisos');
    ajustarDesactivados();
  });

  const camposTexto = (bloque) => [...$(`form-${bloque}`).elements].filter((c) => c.name && c.type !== 'checkbox');

  function leerTarjeta(bloque) {
    if (bloque === 'horario') {
      return Object.fromEntries(DIAS.map(([dia]) => [dia, {
        cerrado: cerradoDia(dia).checked,
        ...Object.fromEntries(TRAMOS.map(([tramo]) => [tramo, {
          abre: leerHora(campoDia(dia, tramo, 'abre').value),
          cierra: leerHora(campoDia(dia, tramo, 'cierra').value),
        }])),
      }]));
    }
    const { elements } = $(`form-${bloque}`);
    if (bloque === 'telegram') {
      const casillasDe = Object.fromEntries(['activo', 'reserva_nueva', 'cancelacion', 'hay_sitio', 'solicitud_grupo'].map((c) => [c, elements[c].checked]));
      return { ...casillasDe, token: elements.token.value.trim(), chat: elements.chat.value.trim() }; // Token vacío: vale el guardado.
    }
    if (bloque === 'idiomas') return Object.fromEntries(TRADUCIDOS.map((codigo) => [codigo, elements[codigo].checked]));
    if (bloque === 'mesas') {
      const numero = elements.numero.value.trim();
      return {
        direccion: elements.direccion.value.trim(), numero: numero ? Number(numero) : null,
        nombres: Object.fromEntries(nombresDeMesas().map((c) => [c.dataset.mesa, c.value.trim()]).filter(([, nombre]) => nombre)),
      };
    }
    if (bloque === 'reservas') return { admitir: elements.admitir.checked, aforo: Number(elements.aforo.value) };
    const textos = Object.fromEntries(camposTexto(bloque).map((c) => [c.name, c.value.trim()]));
    if (!textos.foto) delete textos.foto; // Una foto puesta a mano en textos.json, que no está en la galería.
    if (bloque === 'avisos') return { mismos: elements.mismos.checked, ...textos };
    return elements.visible ? { ...textos, visible: elements.visible.checked } : textos;
  }

  function pintarTarjeta(bloque, datos) {
    const { elements } = $(`form-${bloque}`);
    if (bloque === 'telegram') {
      const { token_final: final, fallo, ...resto } = datos;
      pintarToken(final);
      $('fallo-telegram').hidden = !fallo;
      if (fallo) $('fallo-telegram').textContent = `Último fallo, ${fechaYHora(fallo.fecha)}: ${fallo.mensaje}`;
      datos = { ...resto, token: '' };
    }
    if (bloque === 'horario') {
      for (const [dia] of DIAS) {
        cerradoDia(dia).checked = datos?.[dia].cerrado ?? false;
        for (const [tramo] of TRAMOS) {
          for (const momento of ['abre', 'cierra']) campoDia(dia, tramo, momento).value = datos?.[dia][tramo]?.[momento] ?? '';
        }
      }
    } else if (bloque === 'mesas') {
      elements.direccion.value = datos.direccion;
      elements.numero.value = datos.numero ?? '';
      pintarNombresMesas(datos.nombres);
    } else {
      for (const [campo, valor] of Object.entries(datos)) {
        if (typeof valor === 'boolean') elements[campo].checked = valor;
        else elements[campo].value = valor;
      }
    }
    limpiarTarjeta(bloque);
    ajustarDesactivados();
    if (bloque === 'presentacion') contarPresentacion();
    if (miniaturas[bloque]) $(`foto-${bloque}`).src = `../${miniaturas[bloque]}`;
    inicial.set(bloque, JSON.stringify(leerTarjeta(bloque)));
  }

  // ---- Telegram. El token guardado no llega nunca al navegador, solo su final: para cambiarlo se escribe otro.
  let finalToken = null;
  function pintarToken(final, { cambiando: otro = false } = {}) {
    finalToken = final;
    const { token } = $('form-telegram').elements;
    $('token-guardado').hidden = !final;
    $('token-final').textContent = otro ? `Escribe el nuevo. Hasta que guardes vale el que termina en …${final}.` : `Guardado, termina en …${final}`;
    $('cambiar-token').textContent = otro ? 'Dejar el de antes' : 'Cambiar';
    $('cambiar-token').setAttribute('aria-label', otro ? 'Dejar el token de antes' : 'Cambiar el token del bot');
    token.hidden = Boolean(final) && !otro;
    if (token.hidden) token.value = '';
  }
  $('cambiar-token').addEventListener('click', () => {
    const { token } = $('form-telegram').elements;
    ponerError('error-a-telegram-token', '', token);
    pintarToken(finalToken, { cambiando: token.hidden });
    if (!token.hidden) token.focus();
  });
  $('probar-telegram').addEventListener('click', async () => {
    const boton = $('probar-telegram');
    if (boton.disabled) return;
    if (tarjetasTocadas().includes('telegram')) return avisar('Guarda antes los cambios de la tarjeta. La prueba usa lo guardado.');
    if (!finalToken || !$('a-telegram-chat').value) return avisar('Faltan el token o el identificador del chat. Escríbelos y guarda.');
    boton.disabled = true;
    boton.textContent = 'Enviando…';
    try {
      await api('POST', 'telegram/prueba');
      avisar('Prueba enviada. Mira el Telegram del bar.');
    } catch (error) {
      avisarError(error);
    } finally {
      boton.disabled = false;
      boton.textContent = 'Enviar prueba';
    }
    if (!$('panel').hidden) cargarGrupo('ajustes'); // Pone al día el último fallo.
  });

  // ---- QR de las mesas. Un campo por mesa para su nombre, según cuántas se digan.
  const nombresDeMesas = () => [...$('nombres-mesas').querySelectorAll('input')];
  function pintarNombresMesas(nombres) {
    const cuantas = Math.trunc(Number($('a-mesas-numero').value));
    $('nombres-mesas').replaceChildren(...(cuantas >= 1 && cuantas <= 80 ? Array.from({ length: cuantas }, (_, i) => i + 1).map((n) => crear('label', {}, `Mesa ${n}`,
      crear('input', { type: 'text', maxlength: 24, autocomplete: 'off', 'data-mesa': n, value: nombres[n] ?? '' }))) : [crear('p', { class: 'p-secundario' }, 'Escribe antes cuántas mesas hay.')]));
  }
  let nombresEscritos = {}; // Al bajar el número y volver a subirlo, los nombres siguen ahí.
  $('a-mesas-numero').addEventListener('input', () => {
    nombresEscritos = { ...nombresEscritos, ...Object.fromEntries(nombresDeMesas().map((c) => [c.dataset.mesa, c.value])) };
    pintarNombresMesas(nombresEscritos);
  });
  let faltaQr = null;
  // Lo que falta para que existan los códigos y el aviso legal, dicho en su tarjeta.
  function pintarFaltas({ falta_qr: qr, falta_legal: legal }) {
    faltaQr = qr;
    $('falta-qr').textContent = qr ?? 'Antes de imprimirlos todos, prueba uno con tu móvil.';
    $('ver-hoja-mesas').setAttribute('aria-disabled', String(Boolean(qr)));
    $('falta-legal').textContent = legal.length
      ? `La web no tendrá página de aviso legal mientras falte ${juntarY(legal)}.` : 'Con estos datos la web tiene su aviso legal, enlazado al pie. Es un borrador: que lo revise un profesional.';
  }
  $('ver-hoja-mesas').addEventListener('click', () => {
    if (tarjetasTocadas().includes('mesas')) return avisar('Guarda antes los cambios de la tarjeta. La hoja usa lo guardado.');
    if (faltaQr) return avisar(faltaQr);
    window.open('/api/mesas/hoja', '_blank', 'noopener');
  });

  const grupoPintado = (grupo) => tarjetasDe(grupo).some((t) => inicial.has(t.dataset.bloque));
  const tarjetasTocadas = () => [...inicial].filter(([bloque, antes]) => JSON.stringify(leerTarjeta(bloque)) !== antes).map(([bloque]) => bloque);

  async function puedeDejarTarjetas(motivo) {
    const titulos = [
      ...tarjetasTocadas().map((bloque) => $(`titulo-${bloque}`).textContent), ...paginasTocadas().map((clave) => PAGINAS[clave].nombre),
    ].join(', ');
    if (!titulos) return true;
    return confirmar({
      titulo: 'Hay tarjetas sin guardar',
      texto: motivo === 'publicar'
        ? `Lo que has escrito en estas tarjetas no se publicará si no pulsas antes "Guardar": ${titulos}.`
        : `Se perderá lo que has escrito en: ${titulos}.`,
      accion: motivo === 'publicar' ? 'Publicar sin ello' : 'Seguir sin guardar',
    });
  }

  async function cargarGrupo(grupo) {
    if (!grupoPintado(grupo)) ponerEstado(`estado-${grupo}`, `Cargando los ${grupo}…`);
    try {
      aplicarGrupo(grupo, await enCola(() => api('GET', grupo)));
    } catch (error) {
      if (grupoPintado(grupo)) avisarError(error);
      else ponerEstado(`estado-${grupo}`, error.message, () => cargarGrupo(grupo));
    }
  }

  // Las tarjetas que se están escribiendo se respetan, salvo las de "repintar".
  function aplicarGrupo(grupo, respuesta, { repintar = [] } = {}) {
    const datos = GRUPOS[grupo].repartir(respuesta);
    const tocadas = tarjetasTocadas();
    for (const { dataset: { bloque } } of tarjetasDe(grupo)) {
      if (repintar.includes(bloque) || !tocadas.includes(bloque)) pintarTarjeta(bloque, datos[bloque]);
    }
    if (grupo === 'ajustes') {
      pintarPorRevisar(datos.traducciones);
      pintarFaltas(datos);
    }
    pintarBarra(datos);
    ponerEstado(`estado-${grupo}`, '');
    $(`tarjetas-${grupo}`).hidden = false;
  }

  // ---- Idiomas: un interruptor por cada uno. Encenderlo con textos sin revisar se puede: lo decide el bar, pero se pregunta.
  let textosPorRevisar = {}; // { eu: 12, en: 574, fr: 574 }
  function pintarPorRevisar(idiomas) {
    textosPorRevisar = Object.fromEntries(idiomas.map(({ codigo, total, revisados }) => [codigo, total - revisados]));
    for (const codigo of TRADUCIDOS) {
      $(`pendientes-${codigo}`).textContent = textosPorRevisar[codigo]
        ? `${plural(textosPorRevisar[codigo], 'texto', 'textos')} por revisar en la pestaña Idiomas.` : 'Todos los textos están revisados.';
    }
  }
  function puedeEncenderIdiomas(datos) {
    const antes = JSON.parse(inicial.get('idiomas'));
    const nuevos = TRADUCIDOS.filter((codigo) => datos[codigo] && !antes[codigo] && textosPorRevisar[codigo]);
    if (!nuevos.length) return true;
    const cuantos = nuevos.map((codigo) => `${plural(textosPorRevisar[codigo], 'texto', 'textos')} en ${NOMBRES_IDIOMAS[codigo]}`).join(' y ');
    return confirmar({
      titulo: `Encender el ${nuevos.map((codigo) => NOMBRES_IDIOMAS[codigo]).join(' y el ')}`,
      texto: `Quedan por revisar ${cuantos}. Si lo enciendes y publicas, se verán en la web tal como están ahora.`,
      accion: 'Encender igualmente',
    });
  }

  // ---- Errores: { campo: mensaje }. En el horario el campo es "lunes.cena" y el mensaje va bajo el día.
  const controlesDe = (bloque, campo) => {
    if (bloque !== 'horario') return [$(`form-${bloque}`).elements[campo]].filter(Boolean);
    const [dia, tramo] = campo.split('.');
    return ['abre', 'cierra'].map((momento) => campoDia(dia, tramo, momento));
  };
  const idError = (bloque, campo) => (bloque === 'horario' ? `error-${campo.split('.')[0]}` : `error-a-${bloque}-${campo}`);

  function limpiarTarjeta(bloque) {
    const formulario = $(`form-${bloque}`);
    for (const control of formulario.querySelectorAll('[aria-invalid]')) control.removeAttribute('aria-invalid');
    for (const error of formulario.querySelectorAll('.error')) error.hidden = true;
  }

  function ponerErrores(bloque, errores) {
    for (const [campo, mensaje] of Object.entries(errores)) {
      const caja = $(idError(bloque, campo));
      if (!caja) {
        ponerError(`error-a-${bloque}`, mensaje);
        continue;
      }
      if (caja.hidden) caja.textContent = mensaje; // Con dos errores en un día se enseña el primero.
      caja.hidden = false;
      controlesDe(bloque, campo).forEach((c) => c.setAttribute('aria-invalid', 'true'));
    }
    $(`form-${bloque}`).querySelector('[aria-invalid]')?.focus();
  }

  // Las mismas reglas que aplica el servidor, para avisar antes de enviar.
  const REGLAS = {
    telefono: (v) => {
      const cifras = v.replace(/\D/g, '').length;
      return /^\+?\d[\d ]*$/.test(v) && cifras >= 9 && cifras <= 15 ? '' : 'Solo cifras y espacios, con un + delante si hace falta. Entre 9 y 15 cifras.';
    },
    email: (v) => (/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(v) ? '' : 'Escribe una dirección completa, como nombre@ejemplo.com.'),
    nombre: (v) => (v ? '' : 'Escribe el nombre del bar.'),
    calle: (v) => (v ? '' : 'Escribe la calle y el número.'),
    codigo_postal: (v) => (/^\d{5}$/.test(v) ? '' : 'Tiene que tener 5 cifras.'),
    localidad: (v) => (v ? '' : 'Escribe la localidad.'),
    provincia: (v) => (v ? '' : 'Escribe la provincia.'),
    // Textos: del largo se ocupa el propio campo (maxlength).
    antetitulo: (v) => (v ? '' : 'Escribe el antetítulo.'),
    titulo: (v) => (v ? '' : 'Escribe el título.'),
    texto: (v) => (v ? '' : 'Escribe el texto.'),
    aforo: (v) => (Number.isInteger(v) && v >= 1 && v <= 500 ? '' : 'Indica un número entero entre 1 y 500.'),
  };

  // Las de una tarjeta, si no son las de siempre para ese campo.
  const REGLAS_DE = {
    legal: { email: (v) => (v ? REGLAS.email(v) : '') },
    mesas: {
      direccion: (v) => (!v || /^https?:\/\/[^\s/]+\.[^\s]+$/i.test(v) ? '' : 'Escríbela entera, como https://www.ejemplo.com.'),
      numero: (v) => (v === null || (Number.isInteger(v) && v >= 1 && v <= 80) ? '' : 'Indica un número entero entre 1 y 80.'),
    },
  };

  function errorTramo(tramo, { abre, cierra }) {
    if (!abre && !cierra) return '';
    if (!abre || !cierra) return 'Faltan la hora de abrir o la de cerrar.';
    if (![abre, cierra].every((h) => /^([01]\d|2[0-3]):[0-5]\d$/.test(h))) return 'Escribe las horas como 13:00.';
    const pasaMedianoche = tramo === 'cena' && cierra < abre && cierra <= '06:00';
    return cierra > abre || pasaMedianoche ? '' : 'La hora de cerrar tiene que ser posterior a la de abrir.';
  }

  function comprobarTarjeta(bloque, datos) {
    const errores = {};
    if (bloque === 'horario') {
      for (const [dia] of DIAS) {
        if (datos[dia].cerrado) continue;
        for (const [tramo] of TRAMOS) {
          const mensaje = errorTramo(tramo, datos[dia][tramo]);
          if (mensaje) errores[`${dia}.${tramo}`] = mensaje;
        }
      }
    } else if (!datos.mismos) {
      for (const [campo, valor] of Object.entries(datos)) {
        const mensaje = (REGLAS_DE[bloque]?.[campo] ?? REGLAS[campo])?.(valor);
        if (mensaje) errores[campo] = mensaje;
      }
    }
    return errores;
  }

  async function guardarTarjeta(grupo, e) {
    e.preventDefault();
    const { bloque } = e.target.dataset;
    const boton = e.target.querySelector('[type="submit"]');
    if (boton.disabled) return;
    limpiarTarjeta(bloque);
    const datos = leerTarjeta(bloque);
    const errores = comprobarTarjeta(bloque, datos);
    if (Object.keys(errores).length) return ponerErrores(bloque, errores);
    if (bloque === 'idiomas' && !(await puedeEncenderIdiomas(datos))) return;

    boton.disabled = true;
    boton.textContent = 'Guardando…';
    try {
      await enCola(async () => {
        const nuevos = await api('PUT', GRUPOS[grupo].ruta(bloque), datos.mismos ? { mismos: true } : datos);
        // Si mientras tanto se ha seguido escribiendo, se respeta lo nuevo.
        const igual = JSON.stringify(leerTarjeta(bloque)) === JSON.stringify(datos);
        if (!igual) inicial.set(bloque, JSON.stringify(datos));
        aplicarGrupo(grupo, nuevos, { repintar: igual ? [bloque] : [] });
        const pendientes = nuevos.cambiados.some((campo) => campo.split('.')[0] === bloque);
        if (!PUBLICOS.includes(bloque)) avisar('Guardado. Ya está en uso.');
        else avisar(pendientes ? 'Guardado. Se verá en la web al publicar.' : 'Guardado. Es lo mismo que ya se ve en la web.');
      });
    } catch (error) {
      if (error.estado !== 401) ponerErrores(bloque, { [error.campo ?? '']: error.message });
    } finally {
      boton.disabled = false;
      boton.textContent = 'Guardar';
    }
  }
  for (const grupo of Object.keys(GRUPOS)) {
    tarjetasDe(grupo).forEach((t) => t.addEventListener('submit', (e) => guardarTarjeta(grupo, e)));
  }

  // ---------- Páginas ----------
  // Un editor por página. Aquí se dice qué campos lleva cada una; cómo se pintan, se leen y se guardan es común.
  // Los errores los pone el servidor, que dice en qué campo: "titulo", "menus.0.precio"...
  const TITULAR = { nombre: 'titulo', rotulo: 'Titular', maximo: 60 };
  const PRESENTACION = { nombre: 'presentacion', rotulo: 'Presentación', maximo: 400, filas: 4 };
  const FOTO = { nombre: 'foto', tipo: 'foto' };
  const PAGINAS = {
    grupos: {
      nombre: 'Grupos y celebraciones',
      explica: 'Los menús para grupos y un formulario para pedir presupuesto. Las solicitudes llegan a Reservas.',
      antes: [TITULAR, PRESENTACION, FOTO],
      lista: {
        clave: 'menus', titulo: 'Menús de grupo', vacia: 'Todavía no hay ningún menú.', uno: 'menú', anadir: 'Añadir menú',
        campos: [
          { nombre: 'nombre', rotulo: 'Nombre', maximo: 60 },
          { nombre: 'precio', rotulo: 'Precio por persona (€)', tipo: 'precio', corto: true },
          { nombre: 'minimo', rotulo: 'Mínimo de personas (opcional)', tipo: 'numero', corto: true },
          { nombre: 'incluye', rotulo: 'Qué incluye', maximo: 800, filas: 6, ayuda: 'Una cosa por línea.' },
          { nombre: 'nota', rotulo: 'Nota (opcional)', maximo: 140 },
        ],
      },
      despues: [
        { nombre: 'condiciones', rotulo: 'Condiciones (opcional)', maximo: 1500, filas: 5, ayuda: 'Señal, cambios, cancelaciones...' },
        { nombre: 'minimo', rotulo: 'Desde cuántas personas es un grupo', tipo: 'numero', corto: true },
      ],
    },
    agenda: {
      nombre: 'Agenda y noticias',
      explica: 'Eventos con fecha y noticias del bar. Lo que ya ha pasado se quita solo de la web.',
      antes: [TITULAR, PRESENTACION],
      lista: {
        clave: 'entradas', titulo: 'Entradas', vacia: 'Todavía no hay ninguna. La página diría que no hay nada anunciado.', uno: 'entrada',
        anadir: 'Añadir entrada', sinOrden: true, ayuda: 'En la web salen primero los eventos, por fecha, y después las noticias, la más reciente antes.',
        campos: [
          { nombre: 'tipo', rotulo: 'Qué es', tipo: 'tipo' },
          { nombre: 'titulo', rotulo: 'Título', maximo: 80 },
          { nombre: 'fecha', rotulo: 'Fecha', tipo: 'date', corto: true, solo: 'evento' },
          { nombre: 'hora', rotulo: 'Hora', tipo: 'time', corto: true, solo: 'evento' },
          { nombre: 'visible_hasta', rotulo: 'Visible hasta (opcional)', tipo: 'date', corto: true, solo: 'noticia', ayuda: 'Ese día, incluido.' },
          { nombre: 'texto', rotulo: 'Texto', maximo: 1000, filas: 5 },
          { ...FOTO, opcional: true },
        ],
      },
      despues: [],
    },
    bonos: {
      nombre: 'Bonos regalo',
      explica: 'Qué bonos hay y cómo conseguirlos. Solo informa: por la web no se pagan ni se compran.',
      antes: [TITULAR, PRESENTACION, FOTO],
      lista: {
        clave: 'bonos', titulo: 'Bonos', vacia: 'Todavía no hay ningún bono.', uno: 'bono', anadir: 'Añadir bono',
        campos: [
          { nombre: 'nombre', rotulo: 'Nombre', maximo: 60 },
          { nombre: 'precio', rotulo: 'Importe (€)', tipo: 'precio', corto: true },
          { nombre: 'incluye', rotulo: 'Qué incluye', maximo: 400, filas: 4, ayuda: 'Una cosa por línea.' },
        ],
      },
      despues: [
        { nombre: 'como', rotulo: 'Cómo conseguirlo', maximo: 800, filas: 4 },
        { nombre: 'condiciones', rotulo: 'Condiciones (opcional)', maximo: 1500, filas: 5, ayuda: 'Por ejemplo, hasta cuándo vale.' },
      ],
    },
  };
  const NUEVO = { nombre: '', precio: null, incluye: '', minimo: null, nota: '', tipo: 'evento', titulo: '', texto: '', fecha: '', hora: '', visible_hasta: '', foto: null, miniatura: null, imagen_alt: '' };

  let paginas = null; // Lo último que ha devuelto el servidor.
  let paginaVista = 'grupos';
  let numeroCampo = 0; // Para que no se repita ningún id.
  const editores = new Map(); // clave -> editor
  const guardada = new Map(); // clave -> lo que había al pintar el editor, para saber si se ha tocado

  // ---- Un campo: { nodo, leer(), poner(datos), error(mensaje, campo) }. "leer" devuelve { nombre: valor }.
  function crearCampo(campo) {
    if (campo.tipo === 'foto') return crearCampoFoto(campo);
    if (campo.tipo === 'tipo') return crearCampoTipo(campo);
    const { nombre, rotulo, maximo, filas, tipo = 'text', corto, ayuda } = campo;
    numeroCampo += 1;
    const id = `g-${nombre}-${numeroCampo}`;
    const control = filas
      ? crear('textarea', { id, rows: filas, maxlength: maximo, 'aria-describedby': `nota-${id} error-${id}` })
      : crear('input', {
        id, autocomplete: 'off', maxlength: maximo, 'aria-describedby': `nota-${id} error-${id}`,
        ...{ precio: { type: 'text', inputmode: 'decimal', placeholder: '0,00' }, numero: { type: 'number', inputmode: 'numeric', min: 2, max: 100, step: 1 } }[tipo] ?? { type: tipo },
      });
    const nota = crear('p', { class: 'p-secundario', id: `nota-${id}`, hidden: !maximo && !ayuda });
    const contar = () => {
      nota.textContent = [ayuda, maximo && `${numero(control.value.length)} de ${numero(maximo)} caracteres.`].filter(Boolean).join(' ');
    };
    const cajaError = crear('p', { class: 'error', id: `error-${id}`, hidden: true });
    const error = (mensaje) => ponerError(cajaError, mensaje, control);
    control.addEventListener('input', () => {
      contar();
      error('');
    });
    return {
      campo,
      control,
      nodo: crear('div', { class: `campo${corto ? ' p-corto' : ''}` },
        crear('label', { for: id }, rotulo), control, nota, cajaError),
      leer() {
        const valor = control.value.trim();
        if (tipo === 'precio') return { [nombre]: leerPrecio(valor) };
        return { [nombre]: tipo === 'numero' ? (valor ? Number(valor) : null) : valor };
      },
      poner(datos) {
        const valor = datos[nombre] ?? '';
        control.value = tipo === 'precio' && valor !== '' ? escribirPrecio(valor) : valor;
        contar();
        error('');
      },
      error,
    };
  }

  function crearCampoTipo(campo) {
    numeroCampo += 1;
    const grupo = `g-tipo-${numeroCampo}`;
    const opciones = [['evento', 'Evento'], ['noticia', 'Noticia']].map(([valor, rotulo]) => ({
      valor, control: crear('input', { type: 'radio', name: grupo, value: valor }), rotulo,
    }));
    return {
      campo,
      control: opciones[0].control,
      nodo: crear('fieldset', { class: 'campo' }, crear('legend', {}, campo.rotulo),
        crear('div', { class: 'opciones' }, ...opciones.map((o) => crear('label', {}, o.control, crear('span', {}, o.rotulo))))),
      leer: () => ({ tipo: opciones.find((o) => o.control.checked).valor }),
      poner: ({ tipo }) => { for (const o of opciones) o.control.checked = o.valor === tipo; },
      error: () => {},
    };
  }

  // La foto se elige con el mismo selector que en Textos, y su descripción va con ella.
  function crearCampoFoto(campo) {
    numeroCampo += 1;
    const id = `g-foto-${numeroCampo}`;
    const cajaError = crear('p', { class: 'error', id: `error-${id}`, hidden: true });
    let elegida; // El id en la galería, null si no lleva, o nada si es una puesta a mano que no está en la galería.
    const hueco = crear('span', { class: 'p-sin-foto' }, icono('imagen'));
    const foto = crear('img', { alt: '', width: 96, height: 96 });
    const boton = crear('button', { class: 'boton p-borde', type: 'button', id, 'aria-describedby': `error-${id}` });
    const quitar = crear('button', { class: 'p-ver-mas', type: 'button', 'aria-label': 'Quitar la foto' }, 'Quitar');
    const alt = crearCampo({ nombre: 'imagen_alt', rotulo: 'Descripción de la foto', maximo: 140, ayuda: 'Qué se ve en ella.' });
    const pintar = (miniatura) => {
      hueco.hidden = Boolean(miniatura);
      foto.hidden = !miniatura;
      if (miniatura) foto.src = `../${miniatura}`;
      boton.textContent = miniatura ? 'Cambiar foto' : 'Elegir foto';
      quitar.hidden = !miniatura;
      alt.nodo.hidden = !miniatura;
    };
    const cambiado = () => boton.dispatchEvent(new Event('input', { bubbles: true }));
    boton.addEventListener('click', async () => {
      try {
        const fotos = await enCola(() => api('GET', 'galeria'));
        abrirSelector({ titulo: 'Elegir foto', elegida }, fotos, (nueva) => {
          if (nueva.id === elegida) return;
          elegida = nueva.id;
          pintar(nueva.miniatura);
          alt.poner({ imagen_alt: nueva.descripcion });
          ponerError(cajaError, '', boton);
          cambiado();
          alt.control.focus();
          avisar('Foto elegida. Revisa su descripción y pulsa Guardar.');
        });
      } catch (error) {
        avisarError(error);
      }
    });
    quitar.addEventListener('click', () => {
      elegida = null;
      pintar(null);
      alt.poner({});
      cambiado();
      boton.focus();
    });
    return {
      campo,
      control: boton,
      nodo: crear('div', { class: 'p-foto-pagina', role: 'group', 'aria-label': 'Foto' },
        crear('p', {}, campo.opcional ? 'Foto (opcional)' : 'Foto'), crear('div', {}, hueco, foto, crear('div', {}, boton, quitar)), alt.nodo, cajaError),
      leer: () => ({ ...(elegida !== undefined && { foto: elegida }), ...alt.leer() }),
      poner(datos) {
        elegida = datos.foto ?? (datos.miniatura ? undefined : null);
        pintar(datos.miniatura);
        alt.poner(datos);
        ponerError(cajaError, '', boton);
      },
      error: (mensaje, nombre) => (nombre === 'imagen_alt' ? alt.error(mensaje) : ponerError(cajaError, mensaje, boton)),
    };
  }

  const leerCampos = (campos) => Object.assign({}, ...campos.map((c) => c.leer()));
  // Devuelve el campo del error, para llevar allí el foco. El de la descripción de una foto lo lleva la foto.
  const buscarCampo = (campos, nombre) => campos.find((c) => c.campo.nombre === (nombre === 'imagen_alt' ? 'foto' : nombre));

  // ---- Un elemento de la lista (un menú, una entrada o un bono), plegado con su resumen
  function crearElemento({ lista }, datos, { abierto, mover, quitar }) {
    const campos = lista.campos.map(crearCampo);
    const [titulo, resumen] = [crear('span'), crear('small')];
    const boton = (dibujo, alPulsar, clase = '') => crear('button', { type: 'button', class: `p-boton-icono${clase}`, onclick: alPulsar }, icono(dibujo));
    const [subir, bajar] = [boton('subir', () => mover(elemento, -1)), boton('bajar', () => mover(elemento, 1))];
    const borrar = boton('eliminar', () => quitar(elemento), ' p-peligro');
    const plegado = crear('details', { open: abierto },
      crear('summary', {}, titulo, resumen), crear('div', { class: 'p-campos-pagina' }, ...campos.map((c) => c.nodo)));
    const resumir = () => {
      const v = leerCampos(campos);
      const nombre = v.nombre || v.titulo || `${mayuscula(lista.uno)} sin nombre`;
      titulo.textContent = nombre;
      resumen.textContent = v.tipo
        ? [v.tipo === 'evento' ? 'Evento' : 'Noticia', v.tipo === 'evento' ? v.fecha && enBreve(v.fecha) : v.visible_hasta && `hasta el ${enBreve(v.visible_hasta)}`, datos.se_ve === false && 'ya no se ve en la web'].filter(Boolean).join(' · ')
        : v.precio ? precioCorto(v.precio) : 'Sin precio';
      for (const c of campos) if (c.campo.solo) c.nodo.hidden = c.campo.solo !== v.tipo;
      for (const [b, rotulo] of [[subir, 'Subir un puesto'], [bajar, 'Bajar un puesto'], [borrar, 'Quitar']]) b.setAttribute('aria-label', `${rotulo}: ${nombre}`);
    };
    for (const c of campos) c.poner(datos);
    resumir();
    const elemento = {
      campos, plegado, subir, bajar, borrar,
      nodo: crear('li', {}, plegado, crear('div', { class: 'p-mover' }, ...(lista.sinOrden ? [] : [subir, bajar]), borrar)),
      leer: () => ({ ...(datos.id && { id: datos.id }), ...leerCampos(campos) }),
      vacio: () => JSON.stringify(leerCampos(campos)) === vacio,
      colocar(i, total) {
        subir.setAttribute('aria-disabled', String(i === 0));
        bajar.setAttribute('aria-disabled', String(i === total - 1));
      },
    };
    const vacio = JSON.stringify(leerCampos(campos));
    elemento.nuevo = !datos.id;
    elemento.nodo.addEventListener('input', resumir);
    return elemento;
  }

  // ---- El editor de una página
  function crearEditor(clave) {
    const pagina = PAGINAS[clave];
    const { lista } = pagina;
    const [antes, despues] = [pagina.antes, pagina.despues].map((campos) => campos.map(crearCampo));
    let elementos = [];
    const visible = crear('input', { type: 'checkbox', role: 'switch', 'aria-describedby': `situacion-${clave}` });
    const situacion = crear('p', { id: `situacion-${clave}` });
    const falta = crear('p', { class: 'p-secundario' });
    const filas = crear('ol', { class: 'p-filas p-elementos', role: 'list', 'aria-label': lista.titulo });
    const vacia = crear('p', { class: 'p-secundario' }, lista.vacia);
    const errorGeneral = crear('p', { class: 'error', role: 'alert', hidden: true });
    const errorLista = crear('p', { class: 'error', role: 'alert', hidden: true });
    const anadir = crear('button', { type: 'button', class: 'boton p-borde p-con-icono' }, icono('mas'), lista.anadir);

    const pintarLista = () => {
      if (elementos.length !== filas.children.length || elementos.some((e, i) => e.nodo !== filas.children[i])) filas.replaceChildren(...elementos.map((e) => e.nodo));
      elementos.forEach((e, i) => e.colocar(i, elementos.length));
      vacia.hidden = elementos.length > 0;
    };
    const mover = (elemento, pasos) => {
      const i = elementos.indexOf(elemento);
      if (!elementos[i + pasos]) return;
      elementos.splice(i + pasos, 0, ...elementos.splice(i, 1));
      pintarLista();
      (pasos < 0 ? elemento.subir : elemento.bajar).focus();
      $('aviso-paginas').textContent = `Puesto ${i + pasos + 1} de ${elementos.length}. Pulsa Guardar para conservar el orden.`;
    };
    const quitar = async (elemento) => {
      if (!elemento.vacio() || !elemento.nuevo) {
        const seguro = await confirmar({
          titulo: `Quitar ${elemento.plegado.querySelector('summary span').textContent}`, texto: 'Se quita de esta lista. No cambia nada hasta que pulses Guardar.', accion: 'Quitar', peligro: true,
        });
        if (!seguro) return;
      }
      elementos = elementos.filter((e) => e !== elemento);
      pintarLista();
      anadir.focus();
    };
    const nuevoElemento = (datos, abierto) => crearElemento(pagina, datos, { abierto, mover, quitar });
    anadir.addEventListener('click', () => {
      const maximo = paginas.maximos[lista.clave];
      if (elementos.length >= maximo) return avisar(`No caben más: el máximo son ${maximo}.`);
      const elemento = nuevoElemento(NUEVO, true);
      if (lista.sinOrden) elementos.unshift(elemento);
      else elementos.push(elemento);
      pintarLista();
      ponerError(errorLista, '');
      elemento.campos[0].control.focus();
    });

    const guardar = crear('button', { class: 'boton p-negro', type: 'submit' }, 'Guardar');
    const formulario = crear('form', { class: 'p-tarjeta p-editor-pagina', 'aria-labelledby': `titulo-pagina-${clave}`, novalidate: true, hidden: true },
      crear('fieldset', { class: 'p-conjunto', 'data-parte': 'paginas', 'aria-labelledby': `titulo-pagina-${clave}` },
        crear('div', {}, crear('h2', { id: `titulo-pagina-${clave}` }, pagina.nombre), crear('p', { class: 'p-secundario' }, pagina.explica)),
        crear('div', { class: 'p-situacion-pagina' }, crear('label', { class: 'p-interruptor' }, 'Mostrar esta página en la web', visible), situacion, falta),
        crear('div', { class: 'p-campos-pagina' }, ...antes.map((c) => c.nodo)),
        crear('section', { class: 'p-lista-pagina', 'aria-labelledby': `titulo-lista-${clave}` },
          crear('h3', { id: `titulo-lista-${clave}` }, lista.titulo), lista.ayuda ? crear('p', { class: 'p-secundario' }, lista.ayuda) : null,
          vacia, filas, errorLista, anadir),
        despues.length ? crear('div', { class: 'p-campos-pagina' }, ...despues.map((c) => c.nodo)) : null,
        errorGeneral, guardar));

    const leer = () => ({ visible: visible.checked, ...leerCampos(antes), [lista.clave]: elementos.map((e) => e.leer()), ...leerCampos(despues) });
    const limpiar = () => { for (const e of formulario.querySelectorAll('.error')) e.hidden = true; for (const c of formulario.querySelectorAll('[aria-invalid]')) c.removeAttribute('aria-invalid'); };

    formulario.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (guardar.disabled) return;
      limpiar();
      const datos = leer();
      guardar.disabled = true;
      guardar.textContent = 'Guardando…';
      try {
        await enCola(async () => {
          const nuevas = await api('PUT', `paginas/${clave}`, datos);
          // Si mientras tanto se ha seguido escribiendo, se respeta lo nuevo.
          const igual = JSON.stringify(leer()) === JSON.stringify(datos);
          aplicarPaginas(nuevas, { repintar: igual ? clave : null });
          const { visible: encendida, en_web: enWeb } = nuevas.paginas[clave];
          if (!nuevas.cambiadas.includes(clave)) avisar('Guardado. Es lo mismo que ya está publicado.');
          else if (encendida) avisar('Guardado. Se verá en la web al publicar.');
          else avisar(enWeb ? 'Guardado. La página dejará de verse al publicar.' : 'Guardado. La página sigue apagada.');
        });
      } catch (error) {
        if (error.estado === 401) return;
        const [nombre, i, dentro] = (error.campo ?? '').split('.');
        const elemento = elementos[i];
        const campo = elemento ? buscarCampo(elemento.campos, dentro) : buscarCampo([...antes, ...despues], nombre);
        if (elemento) elemento.plegado.open = true;
        if (campo) {
          campo.error(error.message, dentro ?? nombre);
          (formulario.querySelector('[aria-invalid]') ?? campo.control).focus();
        } else if (nombre === lista.clave) {
          ponerError(errorLista, error.message);
          anadir.focus();
        } else ponerError(errorGeneral, error.message);
      } finally {
        guardar.disabled = false;
        guardar.textContent = 'Guardar';
      }
    });

    return {
      formulario, leer,
      pintar(datos) {
        const abiertos = elementos.map((e) => e.plegado.open);
        const iguales = abiertos.length === datos[lista.clave].length;
        visible.checked = datos.visible;
        for (const c of [...antes, ...despues]) c.poner(datos);
        elementos = datos[lista.clave].map((d, i) => nuevoElemento(d, iguales && abiertos[i]));
        pintarLista();
        limpiar();
      },
      pintarSituacion({ visible: encendida, en_web: enWeb, fichero, falta: pendientes }) {
        situacion.replaceChildren(...(enWeb
          ? [`En la web: /${fichero} `, crear('a', { class: 'enlace', href: `../${fichero}`, target: '_blank', rel: 'noopener' }, 'Ver página')]
          : ['Apagada: no está en la web']));
        if (encendida !== enWeb) situacion.append(encendida ? '. Se encenderá al publicar.' : ' Se apagará al publicar.');
        falta.hidden = encendida || !pendientes.length;
        falta.textContent = `Para poder mostrarla falta: ${pendientes.length > 1 ? `${pendientes.slice(0, -1).join(', ')} y ${pendientes.at(-1)}` : pendientes[0]}.`;
      },
    };
  }

  for (const clave of Object.keys(PAGINAS)) {
    editores.set(clave, crearEditor(clave));
    $('editores-paginas').append(editores.get(clave).formulario);
    $('elegir-pagina').append(crear('button', { type: 'button', class: 'boton p-borde', 'data-pagina': clave, onclick: () => verPagina(clave) }, PAGINAS[clave].nombre));
  }

  // Cambiar de página no pierde lo escrito: cada editor sigue ahí.
  function verPagina(clave) {
    paginaVista = clave;
    for (const boton of $('elegir-pagina').children) boton.setAttribute('aria-pressed', String(boton.dataset.pagina === clave));
    for (const [otra, { formulario }] of editores) formulario.hidden = otra !== clave;
  }
  verPagina(paginaVista);

  const paginasTocadas = () => [...guardada].filter(([clave, antes]) => JSON.stringify(editores.get(clave).leer()) !== antes).map(([clave]) => clave);

  async function cargarPaginas() {
    if (!paginas) ponerEstado('estado-paginas', 'Cargando las páginas…');
    try {
      aplicarPaginas(await enCola(() => api('GET', 'paginas')));
    } catch (error) {
      if (paginas) avisarError(error);
      else ponerEstado('estado-paginas', error.message, cargarPaginas);
    }
  }

  // Los editores en los que se está escribiendo se respetan, salvo el de "repintar" o, con "todas", ninguno.
  function aplicarPaginas(nuevas, { repintar = null, todas: enteras = false } = {}) {
    const tocadas = paginasTocadas();
    paginas = nuevas;
    for (const [clave, editor] of editores) {
      const datos = paginas.paginas[clave];
      if (enteras || clave === repintar || !tocadas.includes(clave)) {
        editor.pintar(datos);
        guardada.set(clave, JSON.stringify(editor.leer()));
      }
      editor.pintarSituacion(datos);
    }
    pintarBarra(paginas);
    ponerEstado('estado-paginas', '');
    $('editores-paginas').hidden = false;
  }

  // ---------- Emails ----------
  const formEmail = $('form-email');
  const formFirma = $('form-firma');
  let emails = null; // Lo último que ha devuelto el servidor.
  let elegido = null; // Clave del email que se está editando.
  let previa = 0; // Para no pintar una vista previa que llega tarde.
  let relojPrevia;

  const emailElegido = () => emails.emails.find((e) => e.clave === elegido);
  const leerEmail = () => ({
    activo: formEmail.elements.activo.checked, asunto: formEmail.elements.asunto.value, texto: formEmail.elements.texto.value,
  });
  const emailTocado = () => {
    if (!emails) return false;
    const [ahora, guardado] = [leerEmail(), emailElegido()];
    return Object.keys(ahora).some((campo) => ahora[campo] !== guardado[campo]);
  };
  const firmaTocada = () => Boolean(emails) && $('e-firma').value !== emails.firma;

  const puedeDejarEmails = async ({ conFirma = true } = {}) => (!emailTocado() && !(conFirma && firmaTocada())) || confirmar({
    titulo: 'Hay un email sin guardar',
    texto: 'Lo que has cambiado en los emails se perderá.',
    accion: 'Seguir sin guardar',
  });

  async function cargarEmails() {
    if (!emails) ponerEstado('estado-emails', 'Cargando los emails…');
    try {
      const nuevos = await enCola(() => api('GET', 'emails'));
      aplicarEmails(nuevos, { email: !emailTocado(), firma: !firmaTocada() });
    } catch (error) {
      if (emails) avisarError(error);
      else ponerEstado('estado-emails', error.message, cargarEmails);
    }
  }

  // "email" y "firma" dicen qué formularios se vuelven a pintar: en el que se está escribiendo se respeta lo escrito.
  function aplicarEmails(nuevos, { email = false, firma = false } = {}) {
    emails = nuevos;
    elegido ??= emails.emails[0].clave;
    ponerEstado('estado-emails', '');
    $('aviso-demo').hidden = emails.envia;
    $('tarjetas-emails').hidden = false;
    if (firma) {
      $('e-firma').value = emails.firma;
      ponerError('error-e-firma', '', $('e-firma'));
    }
    $('restaurar-firma').hidden = !emails.firma_cambiada;
    pintarListaEmails();
    if (email) pintarEmail();
    else $('restaurar-email').hidden = !emailElegido().cambiado;
    pintarUltimos(emails.ultimos);
    pedirPrevia();
  }

  function pintarListaEmails() {
    const lista = $('lista-emails');
    if (!lista.children.length) {
      lista.append(...emails.emails.map((e) => crear('li', {}, crear('button', {
        type: 'button', 'data-clave': e.clave, onclick: () => elegirEmail(e.clave),
      }, crear('span', {}, e.nombre, crear('small', {}, e.cuando)), crear('span')))));
    }
    for (const boton of lista.querySelectorAll('button')) {
      const { clave, activo } = emails.emails.find((e) => e.clave === boton.dataset.clave);
      boton.setAttribute('aria-pressed', String(clave === elegido));
      boton.classList.toggle('p-apagado', !activo);
      boton.lastChild.textContent = activo ? 'Activo' : 'Apagado';
    }
  }

  function limpiarErroresEmail() {
    for (const campo of ['asunto', 'texto']) ponerError(`error-e-${campo}`, '', $(`e-${campo}`));
    ponerError('error-email', '');
  }

  function pintarEmail() {
    const { nombre, descripcion, destino, activo, asunto, texto, variables, cambiado } = emailElegido();
    limpiarErroresEmail();
    $('titulo-email').textContent = nombre;
    $('descripcion-email').textContent = descripcion;
    $('titulo-previa').textContent = destino === 'bar' ? 'Así lo verá el bar' : 'Así lo verá el cliente';
    formEmail.elements.activo.checked = activo;
    formEmail.elements.asunto.value = asunto;
    formEmail.elements.texto.value = texto;
    $('variables').replaceChildren(...variables.map((v) => crear('button', { type: 'button', onclick: () => insertar(v) }, v.rotulo)));
    $('restaurar-email').hidden = !cambiado;
  }

  async function elegirEmail(clave) {
    if (clave !== elegido) {
      if (!(await puedeDejarEmails({ conFirma: false }))) return;
      elegido = clave;
      pintarListaEmails();
      pintarEmail();
      pedirPrevia();
    }
    if (window.matchMedia('(max-width: 899px)').matches) {
      formEmail.scrollIntoView({ block: 'start' });
      $('titulo-email').focus({ preventScroll: true });
    }
  }

  // ---- Datos que se rellenan solos: se insertan en el último campo usado, donde estaba el cursor.
  let ultimoCampo = $('e-texto');
  for (const campo of ['asunto', 'texto']) $(`e-${campo}`).addEventListener('focus', (e) => { ultimoCampo = e.target; });

  function insertar({ nombre, enlace }) {
    const campo = enlace || nombre === 'notas' ? $('e-texto') : ultimoCampo; // En un asunto no caben enlaces ni notas.
    const texto = `{${nombre}}`;
    const { selectionStart: desde, selectionEnd: hasta, value, maxLength } = campo;
    if (value.length - (hasta - desde) + texto.length > maxLength) {
      avisar(`No cabe: el máximo son ${numero(maxLength)} caracteres.`);
      return;
    }
    campo.setRangeText(texto, desde, hasta, 'end');
    campo.focus();
    campo.dispatchEvent(new Event('input', { bubbles: true }));
  }

  // ---- Vista previa: la compone el servidor con las mismas reglas que el email de verdad.
  function pedirPrevia() {
    clearTimeout(relojPrevia);
    relojPrevia = setTimeout(async () => {
      previa += 1;
      const mia = previa;
      const { asunto, texto } = leerEmail();
      try {
        const datos = await api('POST', `emails/${elegido}/vista`, { asunto, texto, firma: $('e-firma').value });
        if (mia !== previa) return;
        limpiarErroresEmail();
        ponerError('error-e-firma', '', $('e-firma'));
        pintarPrevia(datos);
      } catch (error) {
        if (mia === previa && error.estado === 400) mostrarErrorEmail(error);
      }
    }, 200);
  }

  function pintarPrevia({ de, para, asunto, bloques, firma }) {
    $('previa').replaceChildren(
      crear('div', { class: 'p-previa-cabecera' }, crear('span', {}, `De: ${de} · Para: ${para}`), crear('strong', {}, asunto)),
      crear('div', { class: 'p-previa-cuerpo' },
        crear('img', { src: '../img/logo.png', alt: '' }),
        ...bloques.map(({ lineas, boton, enlace }) => {
          if (boton) return crear('span', { class: 'p-previa-boton' }, boton);
          return enlace ? crear('p', {}, crear('u', {}, enlace)) : crear('p', {}, lineas.join('\n'));
        }),
        crear('p', { class: 'p-previa-firma' }, firma.join('\n'))));
  }

  // Devuelve el campo con el error, para llevar allí el foco si se estaba guardando.
  function mostrarErrorEmail(error) {
    limpiarErroresEmail();
    const control = ['asunto', 'texto', 'firma'].includes(error.campo) ? $(`e-${error.campo}`) : null;
    ponerError(control ? `error-e-${error.campo}` : 'error-email', error.message, control);
    return control;
  }

  formEmail.addEventListener('input', pedirPrevia);
  formFirma.addEventListener('input', pedirPrevia);

  // ---- Guardar, probar y volver al original
  async function conBoton(boton, tarea) {
    if (boton.disabled) return;
    boton.disabled = true;
    try {
      await enCola(tarea);
    } catch (error) {
      if (error.estado !== 401) mostrarErrorEmail(error)?.focus();
    } finally {
      boton.disabled = false;
    }
  }

  formEmail.addEventListener('submit', (e) => {
    e.preventDefault();
    const clave = elegido;
    const datos = leerEmail();
    conBoton(formEmail.querySelector('[type="submit"]'), async () => {
      const nuevos = await api('PUT', `emails/${clave}`, datos);
      // Si mientras tanto se ha seguido escribiendo, se respeta lo nuevo.
      aplicarEmails(nuevos, { email: clave === elegido && JSON.stringify(leerEmail()) === JSON.stringify(datos) });
      avisar(datos.activo ? 'Guardado. Ya está en uso.' : 'Guardado. Este email está apagado y no se enviará.');
    });
  });

  formFirma.addEventListener('submit', (e) => {
    e.preventDefault();
    const firma = $('e-firma').value;
    conBoton(formFirma.querySelector('[type="submit"]'), async () => {
      const nuevos = await api('PUT', 'firma', { firma });
      aplicarEmails(nuevos, { firma: $('e-firma').value === firma });
      avisar('Firma guardada. Ya está en uso.');
    });
  });

  $('probar-email').addEventListener('click', () => conBoton($('probar-email'), async () => {
    const { asunto, texto } = leerEmail();
    const { ultimos } = await api('POST', `emails/${elegido}/prueba`, { asunto, texto, firma: $('e-firma').value });
    pintarUltimos(ultimos);
    avisar(emails.envia ? 'Prueba enviada al email de avisos.' : 'Prueba guardada. La tienes en "Últimos emails".');
  }));

  async function restaurar(boton, ruta, texto, repintar) {
    if (!(await confirmar({ titulo: 'Volver al texto original', texto, accion: 'Volver al original' }))) return;
    await conBoton(boton, async () => {
      aplicarEmails(await api('DELETE', ruta), repintar);
      avisar('Texto original recuperado.');
    });
  }
  $('restaurar-email').addEventListener('click', () =>
    restaurar($('restaurar-email'), `emails/${elegido}/texto`, 'Se perderán el asunto y el texto que has escrito para este email.', { email: true }));
  $('restaurar-firma').addEventListener('click', () =>
    restaurar($('restaurar-firma'), 'firma', 'Se perderá la firma que has escrito.', { firma: true }));

  // ---- Últimos emails
  const fechaYHora = (fecha) =>
    new Date(fecha).toLocaleString('es-ES', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

  function pintarUltimos(ultimos) {
    $('sin-ultimos').hidden = ultimos.length > 0;
    $('ultimos').replaceChildren(...ultimos.map(({ id, para, asunto, fecha }) => crear('li', {},
      crear('div', {}, asunto, crear('small', {}, `${para} · ${fechaYHora(fecha)}`)),
      crear('button', { type: 'button', class: 'boton p-borde', 'aria-label': `Ver el email: ${asunto}`, onclick: () => verEmail(id) }, 'Ver'))));
  }

  async function verEmail(id) {
    try {
      const { para, asunto, fecha, texto } = await api('GET', `correo/${id}`);
      $('visor-titulo').textContent = asunto;
      $('visor-datos').textContent = `Para: ${para} · ${fechaYHora(fecha)}`;
      $('visor-texto').textContent = texto;
      $('visor').querySelector('details').open = false;
      // Un marco nuevo cada vez: cambiar la dirección del que hay llenaría el historial del navegador.
      const marco = $('visor-email').cloneNode();
      marco.src = `/api/correo/${id}/html`;
      $('visor-email').replaceWith(marco);
      $('visor').showModal();
    } catch (error) {
      avisarError(error);
    }
  }

  // ---------- Idiomas: traducciones ----------
  // Se trabaja un idioma cada vez. Una tarjeta por texto: el castellano, solo para leer, y su traducción. Cada una se guarda al salir del
  // campo. Las tarjetas no se rehacen al guardar, para no perder el foco ni el sitio.
  let traducciones = null; // Lo último que ha devuelto el servidor, del idioma elegido.
  let idiomaVisto = 'eu';
  let grupoTraducciones = 'fijos';
  const GRUPOS_TRADUCCIONES = [['fijos', 'Textos fijos'], ['carta', 'Carta'], ['fuera', 'Fuera de carta'], ['nosotros', 'Sobre nosotros'], ['paginas', 'Páginas'], ['fotos', 'Fotos'], ['emails', 'Emails']];
  const tarjetasTraduccion = new Map(); // id -> tarjeta
  const textoTraducido = (id) => traducciones.textos.find((t) => t.id === id);
  const traduccionSinGuardar = () => [...tarjetasTraduccion.values()].some((t) => t.escribiendo);

  const pedirTraducciones = () => api('GET', `traducciones?idioma=${idiomaVisto}`);
  const cuentaDe = (codigo) => traducciones?.idiomas.find((i) => i.codigo === codigo);

  async function cargarTraducciones() {
    if (!traducciones) ponerEstado('estado-traducciones', 'Cargando los textos…');
    try {
      aplicarTraducciones(await enCola(pedirTraducciones));
      for (const [id, tarjeta] of tarjetasTraduccion) if (tarjeta.escribiendo) guardarTraduccion(id); // Por si la sesión caducó a medias.
    } catch (error) {
      if (traducciones) avisarError(error);
      else ponerEstado('estado-traducciones', error.message, cargarTraducciones);
    }
  }

  // Con "todas" se pierde también lo que se está escribiendo.
  function aplicarTraducciones(nuevo, { todas: enteras = false } = {}) {
    traducciones = nuevo;
    if (enteras) tarjetasTraduccion.clear();
    pintarBarra(traducciones);
    ponerEstado('estado-traducciones', '');
    $('traducciones').hidden = false;
    pintarTraducciones();
  }

  function crearTarjetaTraduccion(id) {
    const codigo = idiomaVisto; // El suyo: aunque se cambie de idioma a medias, se guarda en este.
    const [rotulo, castellano, cambiado, duda] = [crear('small'), crear('p', { lang: 'es' }), crear('p', { class: 'p-ha-cambiado' }, 'El castellano ha cambiado.'), crear('p', { class: 'p-duda' })];
    const nombre = `t-${id.replace(/[^\w-]/g, '-')}`;
    const error = crear('p', { class: 'error', id: `error-${nombre}`, hidden: true });
    const revisado = crear('input', { type: 'checkbox', tabindex: -1, onchange: () => guardarTraduccion(id, { revisado: revisado.checked }) });
    const campo = crear('textarea', {
      id: nombre, rows: 1, lang: codigo, autocomplete: 'off', 'aria-describedby': `castellano-${nombre} error-${nombre} ayuda-traducciones`,
      oninput: () => {
        tarjeta.escribiendo = true;
        $('publicar').setAttribute('aria-disabled', 'false'); // Se puede pulsar sin salir antes del campo.
      },
      onchange: () => guardarTraduccion(id),
      onblur: () => { if (campo.value === textoTraducido(id)?.texto) tarjeta.escribiendo = false; }, // Se ha dejado como estaba.
      onkeydown: (e) => {
        if (e.key === 'Escape') {
          tarjeta.escribiendo = false;
          ponerError(error, '', campo);
          tarjeta.pintar(textoTraducido(id));
        }
        if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          guardarTraduccion(id, { revisado: true });
          const campos = [...$('secciones-traducciones').querySelectorAll('textarea')];
          campos[campos.indexOf(campo) + 1]?.focus();
        } else if (e.key === 'Enter' && !textoTraducido(id).varias) e.preventDefault(); // Un texto de una línea no lleva saltos.
      },
    });
    castellano.id = `castellano-${nombre}`;
    const nodo = crear('li', { class: 'p-traduccion' },
      crear('div', {}, rotulo, castellano),
      crear('div', {},
        crear('div', { class: 'campo' }, crear('label', { class: 'oculto', for: nombre }, mayuscula(NOMBRES_IDIOMAS[codigo])), campo, error), cambiado, duda,
        crear('label', { class: 'p-casilla' }, revisado, 'Revisado')));
    const tarjeta = {
      nodo, codigo, escribiendo: false,
      leer: () => campo.value,
      error: (mensaje) => ponerError(error, mensaje, campo),
      pintar(t) {
        rotulo.textContent = t.rotulo;
        castellano.textContent = t.es;
        campo.maxLength = t.maximo;
        if (!tarjeta.escribiendo) campo.value = t.texto;
        revisado.checked = t.revisado;
        revisado.setAttribute('aria-label', `Revisado: ${abreviar(t.es, 60)}`);
        cambiado.hidden = !t.cambiado;
        duda.textContent = t.duda && `Duda: ${t.duda}`;
        nodo.classList.toggle('p-esta-revisado', t.revisado);
      },
    };
    return tarjeta;
  }

  async function guardarTraduccion(id, { revisado } = {}) {
    const tarjeta = tarjetasTraduccion.get(id);
    const escrito = tarjeta.leer();
    const texto = textoTraducido(id);
    const otro = escrito !== texto.texto;
    if (!otro && revisado === undefined) return;
    try {
      await enCola(async () => {
        const nuevo = await api('PUT', `traducciones?idioma=${tarjeta.codigo}`, { textos: { [id]: { ...(otro && { texto: escrito }), ...(revisado !== undefined && { revisado }), de: texto.de } } });
        tarjeta.error('');
        if (tarjeta.leer() === escrito) tarjeta.escribiendo = false; // Si se ha seguido escribiendo, se respeta lo nuevo.
        recibirTraducciones(nuevo);
      });
    } catch (error) {
      if (error.estado === 401) return;
      tarjeta.pintar(textoTraducido(id) ?? texto); // La casilla vuelve a como está guardada.
      tarjeta.error(error.message);
      if (error.estado === 409 && !pendiente.desfasados.length) cargarTraducciones(); // Trae el castellano de ahora.
    }
  }

  // La respuesta trae solo los textos cambiados.
  function recibirTraducciones({ textos, ...resto }) {
    if (resto.idioma !== idiomaVisto) return;
    const nuevos = new Map(textos.map((t) => [t.id, t]));
    traducciones = { ...resto, textos: traducciones.textos.map((t) => nuevos.get(t.id) ?? t) };
    for (const [id, t] of nuevos) tarjetasTraduccion.get(id)?.pintar(t);
    pintarBarra(traducciones);
    pintarCuentas();
  }

  // ---- Qué se ve. Al buscar, se busca en todos los grupos. Lo que se revisa con "Solo pendientes" puesto no desaparece hasta
  // volver a filtrar: se perdería el sitio.
  function traduccionesALaVista() {
    const buscado = sinAcentos($('t-buscar').value.trim());
    const soloPendientes = $('t-pendientes').checked;
    return traducciones.textos.filter((t) => (buscado ? sinAcentos(`${t.es} ${t.texto} ${t.rotulo}`).includes(buscado) : t.grupo === grupoTraducciones)
      && (!soloPendientes || !t.revisado || tarjetasTraduccion.get(t.id)?.escribiendo));
  }

  function pintarTraducciones() {
    const secciones = new Map();
    for (const t of traduccionesALaVista()) {
      const clave = `${t.grupo} ${t.seccion}`;
      if (!secciones.has(clave)) secciones.set(clave, []);
      secciones.get(clave).push(t);
    }
    const vivos = new Set(traducciones.textos.map((t) => t.id));
    for (const id of tarjetasTraduccion.keys()) if (!vivos.has(id)) tarjetasTraduccion.delete(id);
    for (const t of [...secciones.values()].flat()) {
      if (!tarjetasTraduccion.has(t.id)) tarjetasTraduccion.set(t.id, crearTarjetaTraduccion(t.id));
      tarjetasTraduccion.get(t.id).pintar(t);
    }
    // Solo se rehace si cambia lo que se ve.
    const caja = $('secciones-traducciones');
    const orden = JSON.stringify([...secciones.values()].map((ts) => ts.map((t) => t.id)));
    if (caja.dataset.orden !== orden || !caja.querySelector('textarea')) {
      caja.dataset.orden = orden;
      caja.replaceChildren(...[...secciones.values()].map((textos, n) => crear('section', { 'aria-labelledby': `titulo-seccion-${n}` },
        crear('div', { class: 'p-seccion-traducciones' },
          crear('h2', { id: `titulo-seccion-${n}` }, textos[0].seccion),
          crear('span', { class: 'p-secundario', 'data-cuenta': `${textos[0].grupo} ${textos[0].seccion}` }),
          crear('button', { type: 'button', class: 'boton p-borde', onclick: () => revisarSeccion(textos[0]) }, 'Marcar sección como revisada')),
        crear('ul', { role: 'list' }, ...textos.map((t) => tarjetasTraduccion.get(t.id).nodo)))));
    }
    $('nota-traducciones-fuera').hidden = !traduccionesALaVista().some((t) => t.grupo === 'fuera');
    const hay = secciones.size > 0;
    $('vacio-traducciones').hidden = hay;
    $('vacio-traducciones').textContent = hay ? '' : $('t-buscar').value.trim() ? 'Ningún texto coincide con la búsqueda.'
      : traducciones.textos.some((t) => t.grupo === grupoTraducciones) ? 'No queda nada pendiente aquí.' : 'Aquí todavía no hay textos que traducir.';
    pintarCuentas();
  }

  function pintarCuentas() {
    const contar = (textos) => [textos.filter((t) => t.revisado).length, textos.length];
    const [hechos, todos] = contar(traducciones.textos);
    pintarIdiomas();
    $('cuenta-traducciones').textContent = `${hechos} de ${todos} revisados en ${NOMBRES_IDIOMAS[idiomaVisto]}`;
    $('barra-traducciones').style.width = `${(hechos * 100) / todos}%`;
    const caja = $('grupos-traducciones');
    if (!caja.children.length) {
      caja.append(...GRUPOS_TRADUCCIONES.map(([clave]) => crear('button', { type: 'button', 'data-id': clave, onclick: () => {
        grupoTraducciones = clave;
        $('t-buscar').value = '';
        pintarTraducciones();
      } })));
    }
    GRUPOS_TRADUCCIONES.forEach(([clave, nombre], i) => {
      const [suyos, total] = contar(traducciones.textos.filter((t) => t.grupo === clave));
      caja.children[i].textContent = `${nombre} ${suyos}/${total}`;
      caja.children[i].setAttribute('aria-label', `${nombre}, ${suyos} de ${total} revisados`);
      caja.children[i].setAttribute('aria-pressed', String(!$('t-buscar').value.trim() && clave === grupoTraducciones));
    });
    for (const nodo of $('secciones-traducciones').querySelectorAll('[data-cuenta]')) {
      const [suyos, total] = contar(traducciones.textos.filter((t) => `${t.grupo} ${t.seccion}` === nodo.dataset.cuenta));
      nodo.textContent = `${suyos} de ${total} revisados`;
      nodo.nextSibling.setAttribute('aria-disabled', String(suyos === total));
    }
  }

  // La sección entera, también lo que esté filtrado: se dice cuántos son antes de hacerlo.
  async function revisarSeccion({ grupo, seccion }) {
    const deSeccion = () => traducciones.textos.filter((t) => t.grupo === grupo && t.seccion === seccion && !t.revisado);
    if (!deSeccion().length) return avisar(`${seccion}: ya está todo revisado.`);
    const seguro = await confirmar({
      titulo: `Marcar "${seccion}" como revisada`,
      texto: `Se ${deSeccion().length === 1 ? 'dará por revisado 1 texto' : `darán por revisados ${deSeccion().length} textos`} de esta sección. Hazlo solo si los has leído.`,
      accion: 'Marcar como revisada',
    });
    if (!seguro) return;
    try {
      await enCola(async () => {
        const textos = deSeccion().filter((t) => t.texto && !tarjetasTraduccion.get(t.id)?.escribiendo);
        if (textos.length) recibirTraducciones(await api('PUT', `traducciones?idioma=${idiomaVisto}`, { textos: Object.fromEntries(textos.map((t) => [t.id, { revisado: true, de: t.de }])) }));
      });
      const quedan = deSeccion().length;
      avisar(quedan ? `${seccion}: ${plural(quedan, 'texto sigue', 'textos siguen')} sin revisar, porque le falta la traducción o está a medio escribir.` : `${seccion}: revisada.${grupo === 'fuera' ? '' : ' Se guarda en el borrador.'}`);
    } catch (error) {
      avisarError(error);
      cargarTraducciones();
    }
  }

  // ---- Qué idioma se revisa. Lo que está a medio escribir se guarda antes de cambiar; si no se puede, no se cambia.
  $('idiomas-panel').append(...TRADUCIDOS.map((codigo) => crear('label', {},
    crear('input', { type: 'radio', name: 'idioma-panel', value: codigo, checked: codigo === idiomaVisto, onchange: () => elegirIdioma(codigo) }),
    crear('span', {}, mayuscula(NOMBRES_IDIOMAS[codigo]), crear('small')))));
  function pintarIdiomas() {
    for (const opcion of $('idiomas-panel').querySelectorAll('input')) {
      const { total, revisados } = cuentaDe(opcion.value);
      opcion.checked = opcion.value === idiomaVisto;
      opcion.setAttribute('aria-label', `${mayuscula(NOMBRES_IDIOMAS[opcion.value])}, ${revisados} de ${total} revisados`);
      opcion.nextSibling.querySelector('small').textContent = `${revisados}/${total}`;
    }
    $('rotulo-buscar').textContent = `Buscar en castellano o en ${NOMBRES_IDIOMAS[idiomaVisto]}`;
    $('idioma-apagado').hidden = cuentaDe(idiomaVisto).encendido;
    $('idioma-apagado').textContent = `El ${NOMBRES_IDIOMAS[idiomaVisto]} está apagado: no se ve en la web. Se enciende en Ajustes.`;
  }
  async function elegirIdioma(codigo) {
    const anterior = idiomaVisto;
    await cola;
    if (traduccionSinGuardar()) {
      pintarIdiomas();
      avisar(`Hay un texto en ${NOMBRES_IDIOMAS[anterior]} sin guardar. Corrígelo antes de cambiar de idioma.`);
      return;
    }
    idiomaVisto = codigo;
    try {
      const nuevas = await enCola(pedirTraducciones);
      if (idiomaVisto === codigo) aplicarTraducciones(nuevas, { todas: true }); // Quizá ya se ha elegido otro.
    } catch (error) {
      idiomaVisto = anterior;
      pintarIdiomas();
      avisarError(error);
    }
  }

  $('t-buscar').addEventListener('input', pintarTraducciones);
  $('t-pendientes').addEventListener('change', pintarTraducciones);

  // ---------- Trabajadores, registro y fichajes ----------
  const equipo = window.crearEquipo({
    $, crear, icono, api, enCola, avisar, avisarError, confirmar, ponerError, ponerEstado, plural, numero, mayuscula, diaLargo, enFecha, sumarDias, enElBar, descargar, irA,
    refrescarSesion,
  });

  // ---------- Arranque ----------
  (async () => {
    $('arranque').hidden = false;
    try {
      const sesion = await api('GET', 'sesion');
      if (sesion.sesion) mostrarPanel(sesion);
      else mostrarAcceso();
    } catch {
      $('arranque').textContent = 'El panel solo funciona con el servidor arrancado (node tools/servidor-local.mjs).';
    }
  })();
})();
