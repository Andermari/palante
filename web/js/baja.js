// Dejar de recibir el email de cumpleaños, desde el enlace de ese email.
window.abrirEnlace({
  parametro: 'c',
  ruta: 'baja',
  cargando: 'enlaces_avisos.comprobando',
  errorEnlace: 'enlaces_avisos.baja_mal',
  pintar({ apuntado }, { decir }) {
    document.getElementById('explicacion').hidden = !apuntado;
    if (apuntado) decir('', { accion: true });
    else decir(window.decir('enlaces_avisos.baja_hecha'));
  },
});
