// Cancelar una reserva desde el enlace del email.
window.abrirEnlace({
  parametro: 'r',
  ruta: 'cancelacion',
  cargando: 'enlaces_avisos.buscando',
  errorEnlace: 'enlaces_avisos.enlace_mal',
  pintar({ situacion, reserva, calendario, espera }, { hecho, decir }) {
    const $ = (id) => document.getElementById(id);
    const texto = (clave) => window.decir(`enlaces_avisos.${clave}`);
    $('f-nombre').textContent = reserva.nombre;
    $('f-dia').textContent = reserva.dia;
    $('f-hora').textContent = reserva.hora;
    $('f-comensales').textContent = reserva.comensales;
    $('ficha').hidden = false;
    $('calendario').setAttribute('href', $('calendario').getAttribute('href').split('?')[0] + window.location.search); // Con el mismo código secreto.
    $('calendario').hidden = !calendario;
    const mensajes = {
      cancelable: [texto('cancelable'), { accion: true }],
      tarde: [texto('tarde'), { llamar: true }],
      cancelada: [texto(hecho ? 'recien_cancelada' : 'ya_cancelada')],
      rechazada: [texto('rechazada')],
      pasada: [texto('pasada')],
    };
    // En la lista de espera no hay mesa que cancelar ni plazo para salir.
    const deEspera = {
      cancelable: [texto('espera_cancelable'), { accion: true }],
      cancelada: [texto(hecho ? 'espera_recien_fuera' : 'espera_ya_fuera')],
      pasada: [texto('espera_pasada')],
    };
    if (espera) {
      document.querySelector('h1').textContent = texto('lista_espera');
      $('accion').textContent = texto('salir_espera');
    }
    decir(...((espera && deEspera[situacion]) || mensajes[situacion]));
  },
});
