// Panel del gerente: carta, reservas, textos y ajustes. Habla con la API del servidor (/api/...).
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
    constructor(mensaje, { estado, campo } = {}) {
      super(mensaje);
      this.estado = estado;
      this.campo = campo;
    }
  }

  async function api(metodo, ruta, datos) {
    let respuesta;
    let cuerpo;
    try {
      respuesta = await fetch(`/api/${ruta}`, {
        method: metodo,
        ...(datos && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) }),
      });
      cuerpo = await respuesta.json();
    } catch {
      throw new ErrorApi('No hay conexión con el servidor. Comprueba que sigue arrancado.');
    }
    if (respuesta.ok) return cuerpo;
    if (respuesta.status === 401 && ruta !== 'sesion') mostrarAcceso('La sesión ha terminado. Vuelve a entrar.');
    throw new ErrorApi(cuerpo.error ?? 'Algo ha fallado.', { estado: respuesta.status, campo: cuerpo.campo });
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

  function confirmar({ titulo, texto, accion, peligro = false }) {
    const dialogo = $('dialogo');
    $('dialogo-titulo').textContent = titulo;
    $('dialogo-texto').textContent = texto;
    $('dialogo-si').textContent = accion;
    $('dialogo-si').className = `boton ${peligro ? 'p-fondo-peligro' : 'p-negro'}`;
    dialogo.returnValue = '';
    dialogo.showModal();
    return new Promise((resolver) => {
      dialogo.addEventListener('close', () => resolver(dialogo.returnValue === 'si'), { once: true });
    });
  }

  function ponerError(id, mensaje, control) {
    $(id).textContent = mensaje;
    $(id).hidden = !mensaje;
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
    if ($('dialogo').open) $('dialogo').close();
    $('arranque').hidden = true;
    $('panel').hidden = true;
    $('acceso').hidden = false;
    $('acceso-motivo').textContent = motivo;
    $('acceso-motivo').hidden = !motivo;
    $('clave').focus();
  }

  function mostrarPanel() {
    $('arranque').hidden = true;
    $('acceso').hidden = true;
    $('panel').hidden = false;
    cambiarVista();
  }

  $('form-acceso').addEventListener('submit', async (e) => {
    e.preventDefault();
    const boton = e.target.querySelector('[type="submit"]');
    if (boton.disabled) return;
    ponerError('error-clave', '', $('clave'));
    boton.disabled = true;
    try {
      await api('POST', 'sesion', { clave: $('clave').value });
      $('clave').value = '';
      mostrarPanel();
    } catch (error) {
      ponerError('error-clave', error.message, $('clave'));
      $('clave').select();
    } finally {
      boton.disabled = false;
    }
  });

  $('cerrar-sesion').addEventListener('click', async () => {
    if (!(await puedeDejarFormulario()) || !(await puedeDejarTarjetas())) return;
    try {
      await enCola(() => api('DELETE', 'sesion'));
      window.location.replace(window.location.pathname); // Recargar borra de la página los datos que se veían.
    } catch (error) {
      avisarError(error);
    }
  });

  // ---------- Pestañas ----------
  const VISTAS = ['carta', 'reservas', 'textos', 'ajustes'];
  let vista = null;

  function cambiarVista() {
    const pedida = window.location.hash.slice(1);
    vista = VISTAS.includes(pedida) ? pedida : 'carta';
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
    if (vista !== 'reservas') $(`vista-${vista}`).querySelector('.p-cabecera').after($('barra-publicar'));
    $('barra-publicar').hidden = !pendiente;
    ({ carta: cargarCarta, reservas: cargarReservas, textos: () => cargarGrupo('textos'), ajustes: () => cargarGrupo('ajustes') })[vista]();
  }
  window.addEventListener('hashchange', () => { if (!$('panel').hidden) cambiarVista(); });

  // ---------- Cambios sin publicar: carta, textos y ajustes juntos ----------
  let pendiente = null; // { cambios, detalle } de la última respuesta del servidor.

  function pintarBarra({ cambios, detalle }) {
    pendiente = { cambios, detalle };
    const [titulo, resto] = $('cambios').children;
    const partes = [
      detalle.anadidos && plural(detalle.anadidos, 'plato añadido', 'platos añadidos'),
      detalle.modificados && plural(detalle.modificados, 'plato modificado', 'platos modificados'),
      detalle.eliminados && plural(detalle.eliminados, 'plato eliminado', 'platos eliminados'),
      detalle.textos && plural(detalle.textos, 'texto', 'textos'),
      detalle.ajustes && plural(detalle.ajustes, 'ajuste', 'ajustes'),
    ].filter(Boolean);
    $('barra-publicar').hidden = false;
    titulo.textContent = cambios ? `${plural(cambios, 'cambio', 'cambios')} sin publicar.` : 'Todo publicado.';
    resto.textContent = cambios
      ? `${partes.join(', ')}. La web sigue mostrando la versión anterior.`
      : 'La web muestra lo mismo que ves aquí.';
    // No se usa "disabled": el botón tiene que responder aunque el último cambio se esté guardando todavía.
    $('aviso-imprimir').hidden = !cambios;
    for (const id of ['publicar', 'descartar']) $(id).setAttribute('aria-disabled', String(!cambios));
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
  }

  function pintarCategorias() {
    const caja = $('categorias');
    if (!caja.children.length) {
      caja.append(...carta.categorias.map((c) => crear('button', {
        type: 'button', 'data-id': c.id, onclick: () => elegirCategoria(c.id),
      }, c.nombre)));
      $('p-categoria').append(...carta.categorias.map((c) => crear('option', { value: c.id }, c.nombre)));
      $('p-alergenos').append(...carta.alergenos.map((a) => crear('label', { class: 'p-casilla' },
        crear('input', { type: 'checkbox', name: 'alergenos', value: a.id }), crear('span', {}, a.nombre))));
    }
    for (const boton of caja.children) boton.setAttribute('aria-pressed', String(boton.dataset.id === categoria));
    $('imprimir-seccion').href = `../imprimir/${encodeURIComponent(categoria)}.html`;
  }

  function elegirCategoria(id) {
    categoria = id;
    pintarCategorias();
    pintarPlatos();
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
    $('tabla-platos').hidden = !platos.length;
    ponerEstado('estado-carta', platos.length ? '' : 'No hay platos en esta categoría. Añade el primero.');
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

  const preciosSinGuardar = () => [...filas.values()].some((f) => f.precio.hasAttribute('aria-invalid'));

  $('publicar').addEventListener('click', async () => {
    if (!(await puedeDejarFormulario('publicar')) || !(await puedeDejarTarjetas('publicar'))) return;
    await cola;
    if (preciosSinGuardar()) return avisar('Hay un precio mal escrito. Corrígelo antes de publicar.');
    if (!pendiente?.cambios) return avisar('No hay cambios que publicar.');
    try {
      await enCola(async () => {
        const { publicados, ...nueva } = await api('POST', 'carta/publicar');
        aplicarCarta(nueva);
        const [pagina, rotulo] = {
          carta: ['carta', 'Ver la carta'], textos: ['sobre-nosotros', 'Ver la página'],
        }[vista] ?? ['index', 'Ver la web'];
        avisar(
          `Web publicada: ${plural(publicados, 'cambio', 'cambios')}.`,
          crear('a', { href: `../${pagina}.html`, target: '_blank', rel: 'noopener' }, rotulo),
        );
      });
    } catch (error) {
      avisarError(error);
    }
  });

  $('descartar').addEventListener('click', async () => {
    await cola;
    if (!pendiente?.cambios) return avisar('No hay cambios que descartar.');
    const seguro = await confirmar({
      titulo: 'Descartar cambios',
      texto: `Se perderán ${plural(pendiente.cambios, 'cambio', 'cambios')} sin publicar, de la carta, de los textos y de los ajustes, y volverás a lo que se ve en la web.`,
      accion: 'Descartar',
      peligro: true,
    });
    if (!seguro) return;
    try {
      await enCola(async () => {
        const nueva = await api('POST', 'carta/descartar');
        filas.clear();
        cerrarFormulario();
        aplicarCarta(nueva);
        for (const grupo of Object.keys(GRUPOS)) {
          if (grupoPintado(grupo)) aplicarGrupo(grupo, await api('GET', grupo), { repintar: PUBLICOS });
        }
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
    abrirFormulario(null, { nombre: '', descripcion: '', precio: null, formato: '', categoria, alergenos: [], disponible: true });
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
    if ((editando && camposTocados().length) || tarjetasTocadas().length) e.preventDefault();
  });

  // ---------- Reservas ----------
  const enElBar = () => new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid' });
  const servicios = [...document.querySelectorAll('[name="r-servicio"]')];
  const PESOS = [[1, 'Menú o carta (1)'], [0.5, 'Bocadillo o ligero (0,5)']];
  const ESTADOS = { pendiente: 'Pendiente', aceptada: 'Aceptada', rechazada: 'Rechazada' };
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
  }

  function pintarServicio() {
    const { ocupadas, limite, libres, supera, plazasAceptadas, plazasPendientes, reservas, pendientes } = servicioVisto;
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

    const foco = document.activeElement?.dataset.foco;
    $('reservas').replaceChildren(...(reservas.length
      ? reservas.map(nodoReserva)
      : [crear('li', { class: 'p-estado' }, 'No hay reservas para este servicio.')]));
    if (foco) [...$('reservas').querySelectorAll('[data-foco]')].find((n) => n.dataset.foco === foco)?.focus({ preventScroll: true });
  }

  function irAServicio({ fecha, servicio }) {
    $('r-fecha').value = fecha;
    servicios.find((s) => s.value === servicio).checked = true;
    cargarReservas();
  }

  function nodoReserva(r) {
    const peso = PESOS.find(([valor]) => valor === r.peso)?.[1];
    const decidir = r.estado === 'pendiente' || cambiando.has(r.id);
    return crear('li', { class: `p-reserva p-${r.estado}`, tabindex: '-1', 'data-foco': r.id },
      crear('div', { class: 'p-reserva-datos' },
        crear('span', { class: 'p-hora' }, r.hora),
        crear('span', { class: 'p-quien' }, r.nombre),
        crear('span', { class: 'p-situacion' }, ESTADOS[r.estado]),
        crear('span', { class: 'p-detalle' },
          plural(r.comensales, 'comensal', 'comensales') +
          (peso ? `, ${peso.toLowerCase()}: ocupa ${plural(r.plazas, 'plaza', 'plazas')}` : '')),
        r.comentario ? crear('span', { class: 'p-detalle' }, r.comentario) : null,
        crear('span', { class: 'p-detalle' }, crear('a', { href: `tel:${r.telefono.replace(/[^\d+]/g, '')}` }, r.telefono))),
      decidir ? nodoDecision(r) : crear('div', { class: 'p-decision' }, crear('button', {
        type: 'button', class: 'boton p-borde', 'data-foco': `cambiar-${r.id}`, 'aria-label': `Cambiar la respuesta a ${r.nombre}`,
        onclick: () => {
          cambiando.add(r.id);
          pintarServicio();
          $('reservas').querySelector(`[data-foco="${r.id}"]`)?.focus({ preventScroll: true });
        },
      }, 'Cambiar')));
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
          type: 'button', class: 'boton p-borde p-peligro', 'aria-label': `Rechazar a ${r.nombre}`, onclick: () => responder(r, 'rechazada'),
        }, 'Rechazar')));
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
      $('reservas').querySelector(`[data-foco="${r.id}"]`)?.focus({ preventScroll: true });
      avisar(`Reserva de ${r.nombre} ${estado}. Avísale por teléfono: ${r.telefono}.`);
    } catch (error) {
      avisarError(error);
    }
  }

  // Calcula cómo queda el servicio con datos recién leídos y, si se pasa del límite, pregunta.
  async function cabeOSeConfirma(r, peso) {
    const datos = await api('GET', `reservas?fecha=${r.fecha}&servicio=${r.servicio}`);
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

  $('r-fecha').addEventListener('change', () => cargarReservas());
  servicios.forEach((s) => s.addEventListener('change', () => cargarReservas()));
  $('actualizar').addEventListener('click', () => cargarReservas());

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
    if (mirando && !$('servicio').hidden) cargarReservas({ callado: true });
  }, 15000);

  // ---------- Tarjetas: textos y ajustes ----------
  // Cada tarjeta es un formulario que guarda su bloque. Lo público pasa por el borrador; lo privado vale al guardar.
  const PUBLICOS = ['contacto', 'bar', 'horario', 'presentacion', 'bloque1', 'bloque2', 'bloque3'];
  const DIAS = [
    ['lunes', 'Lunes'], ['martes', 'Martes'], ['miercoles', 'Miércoles'], ['jueves', 'Jueves'],
    ['viernes', 'Viernes'], ['sabado', 'Sábado'], ['domingo', 'Domingo'],
  ];
  const TRAMOS = [['comida', 'Comida'], ['cena', 'Cena']];

  // ---- Tarjetas de los tres bloques de "Sobre nosotros". La foto solo se enseña.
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
        crear('p', { class: 'p-secundario' }, 'Foto, título y texto. La foto no se cambia desde aquí.')),
      crear('div', { class: 'p-con-foto' },
        crear('img', { id: `foto-${bloque}`, alt: '', width: 96, height: 120 }),
        crear('div', {},
          campo('input', 'antetitulo', 'Antetítulo', { type: 'text', maxlength: 60 }),
          campo('input', 'titulo', 'Título', { type: 'text', maxlength: 80 }))),
      campo('textarea', 'texto', 'Texto', { rows: 4, maxlength: 400 }),
      crear('p', { class: 'error', id: `error-a-${bloque}`, role: 'alert', hidden: true }),
      crear('div', { class: 'p-pie-tarjeta' },
        crear('button', { class: 'boton p-negro', type: 'submit' }, 'Guardar'),
        crear('label', { class: 'p-casilla' }, crear('input', { type: 'checkbox', name: 'visible' }), 'Mostrar este bloque en la web')));
  }
  $('tarjetas-textos').append(...[1, 2, 3].map(crearTarjetaBloque));

  function contarPresentacion() {
    const { value, maxLength } = $('a-presentacion-texto');
    $('cuenta-presentacion').textContent = `${value.length} de ${maxLength} caracteres`;
  }
  $('a-presentacion-texto').addEventListener('input', contarPresentacion);

  // Lo que devuelve la API de textos, repartido en tarjetas.
  function repartirTextos({ presentacion, bloques, ...resto }) {
    const datos = { ...resto, presentacion: { texto: presentacion } };
    bloques.forEach(({ imagen, antetitulo, titulo, texto, visible }, i) => {
      const foto = $(`foto-bloque${i + 1}`);
      if (!foto.hasAttribute('src')) foto.src = `../${imagen}`;
      datos[`bloque${i + 1}`] = { antetitulo, titulo, texto, visible };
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
    if (bloque === 'reservas') return { admitir: elements.admitir.checked, aforo: Number(elements.aforo.value) };
    const textos = Object.fromEntries(camposTexto(bloque).map((c) => [c.name, c.value.trim()]));
    if (bloque === 'avisos') return { mismos: elements.mismos.checked, ...textos };
    return elements.visible ? { ...textos, visible: elements.visible.checked } : textos;
  }

  function pintarTarjeta(bloque, datos) {
    const { elements } = $(`form-${bloque}`);
    if (bloque === 'horario') {
      for (const [dia] of DIAS) {
        cerradoDia(dia).checked = datos?.[dia].cerrado ?? false;
        for (const [tramo] of TRAMOS) {
          for (const momento of ['abre', 'cierra']) campoDia(dia, tramo, momento).value = datos?.[dia][tramo]?.[momento] ?? '';
        }
      }
    } else {
      for (const [campo, valor] of Object.entries(datos)) {
        if (typeof valor === 'boolean') elements[campo].checked = valor;
        else elements[campo].value = valor;
      }
    }
    limpiarTarjeta(bloque);
    ajustarDesactivados();
    if (bloque === 'presentacion') contarPresentacion();
    inicial.set(bloque, JSON.stringify(leerTarjeta(bloque)));
  }

  const grupoPintado = (grupo) => tarjetasDe(grupo).some((t) => inicial.has(t.dataset.bloque));
  const tarjetasTocadas = () => [...inicial].filter(([bloque, antes]) => JSON.stringify(leerTarjeta(bloque)) !== antes).map(([bloque]) => bloque);

  async function puedeDejarTarjetas(motivo) {
    const tocadas = tarjetasTocadas();
    if (!tocadas.length) return true;
    const titulos = tocadas.map((bloque) => $(`titulo-${bloque}`).textContent).join(', ');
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
    pintarBarra(datos);
    ponerEstado(`estado-${grupo}`, '');
    $(`tarjetas-${grupo}`).hidden = false;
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
        const mensaje = REGLAS[campo]?.(valor);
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

  // ---------- Arranque ----------
  (async () => {
    $('arranque').hidden = false;
    try {
      const { sesion } = await api('GET', 'sesion');
      if (sesion) mostrarPanel();
      else mostrarAcceso();
    } catch {
      $('arranque').textContent = 'El panel solo funciona con el servidor arrancado (node tools/servidor-local.mjs).';
    }
  })();
})();
