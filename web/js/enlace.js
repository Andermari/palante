// Común a cancelar.html y baja.html, las páginas que se abren desde un enlace con código secreto de un email.
// Al abrirlas solo se consulta: muchos programas de correo abren los enlaces solos. Nada cambia hasta pulsar el botón.
// "cargando" y "errorEnlace" son claves de los textos (js/comun.js).
window.abrirEnlace = ({ parametro, ruta, cargando, errorEnlace, pintar }) => {
  const { api, decir: texto } = window;
  const $ = (id) => document.getElementById(id);
  const boton = $('accion');
  const codigo = new URLSearchParams(window.location.search).get(parametro) || 'vacio';

  // Enseña el mensaje; con "llamar", también el teléfono, y con "accion", el botón.
  const decir = (mensaje, { llamar = false, accion = false } = {}) => {
    $('estado').textContent = mensaje;
    $('llamar').hidden = !llamar;
    boton.hidden = !accion;
  };

  const pedir = async (metodo) => {
    try {
      const respuesta = await fetch(api(`${ruta}/${encodeURIComponent(codigo)}`), {
        method: metodo,
        ...(metodo === 'POST' && { headers: { 'Content-Type': 'application/json' }, body: '{}' }),
        signal: AbortSignal.timeout(10000),
      });
      return { estado: respuesta.status, ...(await respuesta.json()) };
    } catch {
      return { estado: 0 }; // Sin servidor o sin conexión.
    }
  };

  const consultar = async () => {
    decir(texto(cargando));
    const datos = await pedir('GET');
    if (datos.estado === 200) pintar(datos, { hecho: false, decir });
    else if (datos.estado === 404) decir(texto(errorEnlace), { llamar: true });
    else decir(texto(datos.estado === 429 ? 'enlaces_avisos.muchas_peticiones' : 'enlaces_avisos.sin_conexion'), { llamar: true });
  };

  boton.addEventListener('click', async () => {
    if (boton.disabled) return;
    const rotulo = boton.textContent;
    boton.disabled = true;
    boton.textContent = texto('enlaces_avisos.un_momento');
    const datos = await pedir('POST');
    boton.disabled = false;
    boton.textContent = rotulo;
    if (datos.estado === 200) pintar(datos, { hecho: true, decir });
    else if ([404, 409].includes(datos.estado)) await consultar(); // Ha cambiado mientras la página estaba abierta.
    else decir(texto('enlaces_avisos.no_completado'), { llamar: true, accion: true });
    $('estado').focus();
  });

  consultar();
};
