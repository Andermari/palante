// Dejar de recibir el email de cumpleaños, desde el enlace de ese email.
window.abrirEnlace({
  parametro: 'c',
  ruta: 'baja',
  cargando: 'Comprobando el enlace…',
  errorEnlace: 'Este enlace no es válido o ya te has dado de baja.',
  pintar({ apuntado }, { decir }) {
    document.getElementById('explicacion').hidden = !apuntado;
    if (apuntado) decir('', { accion: true });
    else decir('Hecho. Hemos borrado tu fecha de cumpleaños y no volveremos a escribirte por ese motivo.');
  },
});
