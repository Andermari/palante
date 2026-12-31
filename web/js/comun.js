// Común a todas las páginas: los textos que pinta el JavaScript, menú móvil, número de mesa del QR, desplegable de idiomas y alto de la cabecera.

/* textos:inicio. En castellano; los escribe tools/generar-sitio.mjs con lo que hay en tools/lib/idiomas/es.mjs: no los cambies aquí.
   Las páginas de los demás idiomas cargan antes los suyos (eu/js/textos.js, en/js/textos.js...) y estos no se usan. */
window.TEXTOS ??= {
  "idioma": "es",
  "fechas": {
    "patron": "{semana} {dia} de {mes}",
    "semana": [
      "lunes",
      "martes",
      "miércoles",
      "jueves",
      "viernes",
      "sábado",
      "domingo"
    ],
    "mes": [
      "enero",
      "febrero",
      "marzo",
      "abril",
      "mayo",
      "junio",
      "julio",
      "agosto",
      "septiembre",
      "octubre",
      "noviembre",
      "diciembre"
    ],
    "dia": [
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "10",
      "11",
      "12",
      "13",
      "14",
      "15",
      "16",
      "17",
      "18",
      "19",
      "20",
      "21",
      "22",
      "23",
      "24",
      "25",
      "26",
      "27",
      "28",
      "29",
      "30",
      "31"
    ]
  },
  "comun.abrir_menu": "Abrir menú",
  "comun.cerrar_menu": "Cerrar menú",
  "filtro.contiene": "Contiene {cuales}",
  "filtro.sin_revisar": "Sin revisar: pregunta al personal",
  "filtro.quitar": "Quitar el filtro",
  "filtro.lista": "{primeros} y {ultimo}",
  "filtro.queda": "Evitando {cuales}: queda {quedan} de {total}.",
  "filtro.quedan": "Evitando {cuales}: quedan {quedan} de {total}.",
  "filtro.plato": "{n} plato",
  "filtro.platos": "{n} platos",
  "filtro.lo_contiene": "{n} lo contiene",
  "filtro.lo_contienen": "{n} lo contienen",
  "filtro.contiene_alguno": "{n} contiene alguno",
  "filtro.contienen_alguno": "{n} contienen alguno",
  "filtro.esta": "{n} está",
  "filtro.estan": "{n} están",
  "filtro.resumen": "{evitados}.",
  "filtro.resumen_con_dudas": "{evitados} y {dudosos} sin revisar: pregunta al personal.",
  "mesa.mesa": "Mesa {numero}",
  "visor.titulo": "Foto en grande",
  "visor.cerrar": "Cerrar",
  "visor.anterior": "Foto anterior",
  "visor.siguiente": "Foto siguiente",
  "visor.foto": "Foto {numero}",
  "visor.contador": "{numero} de {total}",
  "formularios.elige_fecha": "Elige una fecha.",
  "formularios.fecha_pasada": "La fecha no puede ser anterior a hoy.",
  "formularios.fecha_mal": "Fecha: elige un día válido.",
  "formularios.fecha_lejana": "Solo se puede reservar con un año de antelación como máximo.",
  "formularios.elige_servicio": "Elige comida o cena.",
  "formularios.servicio_mal": "Servicio: elige comida o cena.",
  "formularios.dia_cerrado": "El {dia} cerramos. Elige otro día o llámanos al {telefono}.",
  "formularios.servicio_cerrado": "El {dia} no abrimos para {servicio}. Elige otro servicio u otro día, o llámanos al {telefono}.",
  "formularios.para_comida": "comer",
  "formularios.para_cena": "cenar",
  "formularios.completo": "{servicio} del {dia} está completa para {personas}.",
  "formularios.la_comida": "La comida",
  "formularios.la_cena": "La cena",
  "formularios.una_persona": "{n} persona",
  "formularios.personas": "{n} personas",
  "formularios.demasiados": "Para más de {maximo} personas, llámanos.",
  "formularios.cuantos_sois": "Indica cuántos sois, como mínimo 1.",
  "formularios.comensales_mal": "Comensales: indica un número entre 1 y {maximo}.",
  "formularios.personas_mal": "Número de personas: indica un número entre 1 y {maximo}.",
  "formularios.falta_hora": "Indica una hora aproximada.",
  "formularios.hora_pasada": "Esa hora ya ha pasado.",
  "formularios.falta_nombre": "Escribe tu nombre.",
  "formularios.falta_telefono": "Escribe tu teléfono.",
  "formularios.telefono_mal": "Revisa el teléfono: debe tener al menos 9 cifras.",
  "formularios.email_mal": "Escribe una dirección completa, como nombre@ejemplo.com.",
  "formularios.email_para_cumple": "Para escribirte por tu cumpleaños necesitamos tu email.",
  "formularios.elige_cumple": "Elige el día y el mes de tu cumpleaños.",
  "formularios.cumple_mal": "Ese día no existe en ese mes.",
  "formularios.falta_casilla": "Marca la casilla para poder gestionar la reserva.",
  "formularios.falta_casilla_grupo": "Marca la casilla para poder responderte.",
  "formularios.enviando": "Enviando…",
  "formularios.no_enviado": "No se ha podido enviar.",
  "formularios.revisa": "Revisa este dato.",
  "formularios.sin_reservas": "Ahora mismo no admitimos reservas por la web. Llámanos al {telefono}.",
  "formularios.muchas_peticiones": "Hay demasiadas peticiones seguidas. Espera un minuto o llámanos.",
  "formularios.falta_contacto": "Deja tu email o tu teléfono, para poder responderte.",
  "formularios.falta_mensaje": "Escribe tu mensaje.",
  "formularios.grupo_pequeno": "Los grupos son a partir de {minimo} personas. Si sois menos, pide una reserva normal.",
  "formularios.elige_celebracion": "Elige qué celebráis.",
  "formularios.menu_no_esta": "Ese menú ya no está. Elige otro o \"Aún no lo sé\".",
  "formularios.sin_grupos": "Ahora mismo no recogemos solicitudes de grupos por la web.",
  "formularios.grupo_cerrado": "El {dia}, en principio, cerramos. Puedes pedir presupuesto igualmente: el bar te dirá si es posible.",
  "formularios.grupo_servicio_cerrado": "El {dia}, en principio, no abrimos para {servicio}. Puedes pedir presupuesto igualmente: el bar te dirá si es posible.",
  "enlaces_avisos.muchas_peticiones": "Hay demasiadas peticiones seguidas. Espera un minuto y recarga la página.",
  "enlaces_avisos.sin_conexion": "No hemos podido conectar. Recarga la página o llámanos.",
  "enlaces_avisos.un_momento": "Un momento…",
  "enlaces_avisos.no_completado": "No se ha podido completar. Vuelve a intentarlo o llámanos.",
  "enlaces_avisos.buscando": "Buscando tu reserva…",
  "enlaces_avisos.enlace_mal": "Este enlace no es válido. Comprueba que lo has abierto entero desde el email.",
  "enlaces_avisos.cancelable": "Esta es tu reserva. Puedes cancelarla hasta 24 horas antes.",
  "enlaces_avisos.tarde": "Faltan menos de 24 horas para tu reserva y ya no se puede cancelar por la web.",
  "enlaces_avisos.recien_cancelada": "Tu reserva está cancelada. No tienes que hacer nada más.",
  "enlaces_avisos.ya_cancelada": "Esta reserva ya estaba cancelada.",
  "enlaces_avisos.rechazada": "El bar no pudo confirmar esta reserva, así que no hay nada que cancelar.",
  "enlaces_avisos.pasada": "Esta reserva ya ha pasado.",
  "enlaces_avisos.espera_cancelable": "Estás en la lista de espera: todavía no tienes reserva. Si ya no te interesa, puedes salir de la lista.",
  "enlaces_avisos.espera_recien_fuera": "Has salido de la lista de espera. No tienes que hacer nada más.",
  "enlaces_avisos.espera_ya_fuera": "Ya habías salido de la lista de espera.",
  "enlaces_avisos.espera_pasada": "Ese día ya ha pasado.",
  "enlaces_avisos.lista_espera": "Lista de espera",
  "enlaces_avisos.salir_espera": "Salir de la lista de espera",
  "enlaces_avisos.comprobando": "Comprobando el enlace…",
  "enlaces_avisos.baja_mal": "Este enlace no es válido o ya te has dado de baja.",
  "enlaces_avisos.baja_hecha": "Hecho. Hemos borrado tu fecha de cumpleaños y no volveremos a escribirte por ese motivo.",
  "enlaces_avisos.no_valido": "Este enlace no es válido.",
  "enlaces_avisos.no_cancelable": "Esta reserva ya no se puede cancelar por la web.",
  "enlaces_avisos.calendario_mal": "Este enlace no es válido o la reserva ya no está activa. Si tienes dudas, llámanos al {telefono}."
};
/* textos:fin */

// Un texto por su clave, con los datos entre llaves ya puestos: decir('mesa.mesa', { numero: 7 }).
window.decir = (clave, valores = {}) =>
  window.TEXTOS[clave].replace(/\{([a-z_]+)\}/g, (entera, v) => (Object.hasOwn(valores, v) ? valores[v] : entera));
// "2027-01-09" como se dice dentro de una frase: "sábado 9 de enero", "larunbatean, urtarrilaren 9an".
window.decirFecha = (fecha) => {
  const { patron, semana, dia, mes } = window.TEXTOS.fechas;
  const d = new Date(`${fecha}T00:00:00Z`);
  const partes = { semana: semana[(d.getUTCDay() + 6) % 7], dia: dia[d.getUTCDate() - 1], mes: mes[d.getUTCMonth()] };
  return patron.replace(/\{(\w+)\}/g, (_, parte) => partes[parte]);
};
// Las direcciones de la API. En otro idioma se le dice al servidor, que contesta y guarda la petición en él.
window.api = (ruta) => `/api/${ruta}${window.TEXTOS.idioma === 'es' ? '' : `?idioma=${window.TEXTOS.idioma}`}`;

// Lo que va con cada envío para frenar a los robots: el campo que nadie ve y cuánto hace que se abrió la página (tools/lib/trampas.mjs).
window.trampas = (form) => ({ web: form.elements.web.value, tardanza: Math.round(performance.now()) });

(() => {
  const cabecera = document.querySelector('.cabecera');
  const boton = document.querySelector('.menu-boton');
  let cerrarMenu = () => {};

  if (cabecera && boton) {
    const abrir = (abierto) => {
      cabecera.classList.toggle('abierta', abierto);
      boton.setAttribute('aria-expanded', String(abierto));
      boton.setAttribute('aria-label', window.decir(abierto ? 'comun.cerrar_menu' : 'comun.abrir_menu'));
    };
    const estaAbierto = () => boton.getAttribute('aria-expanded') === 'true';
    cerrarMenu = () => abrir(false);

    boton.addEventListener('click', () => abrir(!estaAbierto()));
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && estaAbierto()) {
        abrir(false);
        boton.focus();
      }
    });
    // Se cierra al tocar fuera o al salir con el tabulador.
    document.addEventListener('click', (e) => {
      if (estaAbierto() && !cabecera.contains(e.target)) abrir(false);
    });
    cabecera.addEventListener('focusout', (e) => {
      if (estaAbierto() && e.relatedTarget && !cabecera.contains(e.relatedTarget)) abrir(false);
    });
    window.matchMedia('(min-width: 900px)').addEventListener('change', () => abrir(false));
  }

  // carta.html?mesa=7 muestra "Mesa 7" sobre el título.
  const mesa = document.getElementById('mesa');
  const numero = new URLSearchParams(window.location.search).get('mesa');
  if (mesa && numero && /^[a-z0-9]{1,4}$/i.test(numero)) {
    mesa.textContent = window.decir('mesa.mesa', { numero });
    mesa.hidden = false;
  }

  // Desplegable de idiomas. Sin este fichero también se abre y sus enlaces funcionan.
  const idiomas = document.querySelector('.idiomas');
  if (idiomas) {
    const pulsador = idiomas.querySelector('summary');
    idiomas.addEventListener('toggle', () => { if (idiomas.open) cerrarMenu(); }); // Uno cada vez.
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || !idiomas.open) return;
      idiomas.open = false;
      pulsador.focus();
    });
    // Se cierra al tocar fuera, al salir con el tabulador y al volver a esta página con "atrás".
    document.addEventListener('click', (e) => { if (!idiomas.contains(e.target)) idiomas.open = false; });
    idiomas.addEventListener('focusout', (e) => { if (e.relatedTarget && !idiomas.contains(e.relatedTarget)) idiomas.open = false; });
    window.addEventListener('pagehide', () => { idiomas.open = false; });

    // Cada enlace lleva lo mismo que esta dirección: el código de un email, la mesa y la categoría de la carta.
    const enlaces = [...idiomas.querySelectorAll('a')].map((a) => [a, a.getAttribute('href')]);
    const seguir = () => { for (const [a, href] of enlaces) a.setAttribute('href', `${href}${window.location.search}${window.location.hash}`); };
    window.addEventListener('hashchange', seguir);
    seguir();
  }

  // En el teléfono la cabecera se queda arriba: si es más alta de lo previsto, lo que va debajo tiene que saberlo (css/styles.css).
  if (cabecera && 'ResizeObserver' in window) {
    new ResizeObserver(() => {
      const alto = cabecera.getBoundingClientRect().height;
      if (window.getComputedStyle(cabecera).position === 'sticky') document.documentElement.style.setProperty('--cabecera', `${alto}px`);
      else document.documentElement.style.removeProperty('--cabecera');
    }).observe(cabecera);
  }
})();
