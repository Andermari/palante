// Cancelar una reserva desde el enlace del email.
window.abrirEnlace({
  parametro: 'r',
  ruta: 'cancelacion',
  cargando: 'Buscando tu reserva…',
  errorEnlace: 'Este enlace no es válido. Comprueba que lo has abierto entero desde el email.',
  pintar({ situacion, reserva, calendario }, { hecho, decir }) {
    const $ = (id) => document.getElementById(id);
    $('f-nombre').textContent = reserva.nombre;
    $('f-dia').textContent = reserva.dia;
    $('f-hora').textContent = reserva.hora;
    $('f-comensales').textContent = reserva.comensales;
    $('ficha').hidden = false;
    $('calendario').href = `calendario.ics${window.location.search}`; // Con el mismo código secreto.
    $('calendario').hidden = !calendario;
    const mensajes = {
      cancelable: ['Esta es tu reserva. Puedes cancelarla hasta 24 horas antes.', { accion: true }],
      tarde: ['Faltan menos de 24 horas para tu reserva y ya no se puede cancelar por la web.', { llamar: true }],
      cancelada: [hecho ? 'Tu reserva está cancelada. No tienes que hacer nada más.' : 'Esta reserva ya estaba cancelada.'],
      rechazada: ['El bar no pudo confirmar esta reserva, así que no hay nada que cancelar.'],
      pasada: ['Esta reserva ya ha pasado.'],
    };
    decir(...mensajes[situacion]);
  },
});
