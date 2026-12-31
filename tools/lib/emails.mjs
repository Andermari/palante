// Reglas de los emails: textos originales, validación de lo que cambia el gerente y composición en texto y en HTML.
// Solo reciben y devuelven datos: no leen ficheros, no envían nada ni saben de HTTP.
// Los emails al cliente tienen también su versión en los demás idiomas (idiomas/emails-eu.mjs...), que se cambia en la pestaña Idiomas.
import { ErrorDatos } from './errores.mjs';
import { escapar } from './html.mjs';
import { CASTELLANO } from './idiomas.mjs';
import emailsEn from './idiomas/emails-en.mjs';
import emailsEu from './idiomas/emails-eu.mjs';
import emailsFr from './idiomas/emails-fr.mjs';
import { BASE } from './idiomas/lista.mjs';
import { celebracionesEn } from './solicitudes.mjs';
import { huella, traduccionDe } from './traducible.mjs';
import { exigirCampos, textoLargo } from './validar.mjs';

const ASUNTO_MAXIMO = 120;
const TEXTO_MAXIMO = 1500;
const FIRMA_MAXIMA = 300;

// ---------- Datos que se rellenan solos ----------
const VARIABLES = {
  nombre: 'Nombre',
  fecha: 'Fecha',
  hora: 'Hora',
  comensales: 'Comensales',
  servicio: 'Comida o cena',
  celebracion: 'Qué celebran',
  menu: 'Menú que interesa',
  telefono: 'Teléfono',
  email: 'Email',
  notas: 'Notas',
  mensaje: 'Mensaje',
  enlace_cancelar: 'Enlace para cancelar',
  enlace_calendario: 'Enlace al calendario',
  enlace_baja: 'Enlace para darse de baja',
  enlace_panel: 'Enlace al panel',
};
// En la versión HTML, cada enlace es un botón con este rótulo: la clave de su texto. "enlace_panel" solo va al bar.
const BOTONES = { enlace_cancelar: 'emails.cancelar', enlace_baja: 'emails.baja', enlace_panel: null };
const ABRIR_PANEL = 'Abrir el panel';
// Los secundarios, un enlace de texto.
const DISCRETOS = { enlace_calendario: 'emails.al_calendario' };
const esEnlace = (variable) => variable in BOTONES || variable in DISCRETOS;

const DE_LA_RESERVA = ['nombre', 'fecha', 'hora', 'comensales'];
const DEL_GRUPO = ['nombre', 'fecha', 'servicio', 'comensales', 'celebracion', 'menu'];

// ---------- Emails ----------
// "rotulos": la clave del texto de un botón, si en ese email tiene que decir otra cosa.
// "obligatoria": variable que el texto no puede perder. Sin ella, quien recibe el cumpleaños no podría darse de baja.
const PLANTILLAS = {
  reserva_nueva: {
    nombre: 'Reserva nueva',
    cuando: 'Al bar · al entrar una petición',
    descripcion: 'Al email de avisos de Ajustes, cada vez que entra una petición.',
    destino: 'bar',
    activo: true,
    variables: [...DE_LA_RESERVA, 'telefono', 'email', 'notas', 'enlace_panel'],
    asunto: () => 'Reserva nueva: {nombre}, {fecha} a las {hora}',
    texto: () => `Ha entrado una petición de reserva.

Nombre: {nombre}
Fecha: {fecha}
Hora: {hora}
Comensales: {comensales}
Teléfono: {telefono}
Email: {email}
Notas: {notas}

Confírmala o recházala en el panel: {enlace_panel}`,
  },
  peticion_recibida: {
    nombre: 'Petición recibida',
    cuando: 'Al cliente · al enviar el formulario',
    descripcion: 'Al cliente, al enviar el formulario. Solo a quien dejó su email.',
    destino: 'cliente',
    activo: true,
    variables: [...DE_LA_RESERVA, 'enlace_cancelar'],
    asunto: () => 'Hemos recibido tu petición de reserva',
    texto: (bar) => `Hola, {nombre}:

Hemos recibido tu petición para el {fecha} a las {hora}, mesa para {comensales}, en ${bar}.

Todavía no es una reserva: te avisaremos cuando la revisemos.

Gracias por contar con nosotros.`,
  },
  lista_espera: {
    nombre: 'Lista de espera',
    cuando: 'Al cliente · al apuntarse, si no hay sitio',
    descripcion: 'Al cliente, cuando el servicio está completo y se apunta a la lista de espera. Solo a quien dejó su email.',
    destino: 'cliente',
    activo: true,
    variables: [...DE_LA_RESERVA, 'enlace_cancelar'],
    rotulos: { enlace_cancelar: 'emails.salir_espera' },
    asunto: (bar) => `Estás en la lista de espera de ${bar}`,
    texto: (bar) => `Hola, {nombre}:

Estás en la lista de espera de ${bar} para el {fecha} a las {hora}, mesa para {comensales}.

Ahora mismo ese servicio está completo, así que todavía no tienes reserva. Si queda sitio, te avisaremos.

Si ya no te interesa, sal de la lista aquí: {enlace_cancelar}

Gracias por contar con nosotros.`,
  },
  reserva_confirmada: {
    nombre: 'Reserva confirmada',
    cuando: 'Al cliente · cuando la confirmas',
    descripcion: 'Al cliente, cuando aceptas su petición. Solo a quien dejó su email.',
    destino: 'cliente',
    activo: true,
    variables: [...DE_LA_RESERVA, 'enlace_calendario', 'enlace_cancelar'],
    asunto: (bar) => `Tu reserva en ${bar} está confirmada`,
    texto: (bar) => `Hola, {nombre}:

Tu reserva en ${bar} está confirmada: {fecha} a las {hora}, mesa para {comensales}.

Para que no se te olvide, guárdala en el móvil: {enlace_calendario}

Si no puedes venir, cancélala aquí hasta 24 horas antes: {enlace_cancelar}

Si falta menos, llámanos. Te esperamos.`,
  },
  reserva_rechazada: {
    nombre: 'Reserva rechazada',
    cuando: 'Al cliente · cuando la rechazas',
    descripcion: 'Al cliente, cuando rechazas su petición. Solo a quien dejó su email.',
    destino: 'cliente',
    activo: true,
    variables: DE_LA_RESERVA,
    asunto: () => 'No podemos confirmar tu reserva',
    texto: (bar) => `Hola, {nombre}:

Sentimos no poder confirmar tu reserva en ${bar} para el {fecha} a las {hora}, mesa para {comensales}.

Si te viene bien otro día u otra hora, haz otra petición en la web o llámanos.

Gracias por contar con nosotros.`,
  },
  reserva_cancelada: {
    nombre: 'Reserva cancelada',
    cuando: 'Al cliente · si la cancelas tú, cuando marcas avisarle',
    descripcion: 'Al cliente, cuando cancelas su reserva desde el panel y marcas la casilla de avisarle.',
    destino: 'cliente',
    activo: true,
    variables: DE_LA_RESERVA,
    asunto: () => 'Hemos cancelado tu reserva',
    texto: (bar) => `Hola, {nombre}:

Sentimos decirte que hemos tenido que cancelar tu reserva en ${bar} para el {fecha} a las {hora}, mesa para {comensales}.

Si te viene bien otro día u otra hora, haz otra petición en la web o llámanos.

Gracias por contar con nosotros.`,
  },
  solicitud_grupo: {
    nombre: 'Solicitud de grupo',
    cuando: 'Al bar · al pedir presupuesto para un grupo',
    descripcion: 'Al email de avisos de Ajustes, cuando alguien pide presupuesto en la página Grupos y celebraciones.',
    destino: 'bar',
    activo: true,
    variables: [...DEL_GRUPO, 'telefono', 'email', 'notas', 'enlace_panel'],
    asunto: () => 'Solicitud de grupo: {nombre}, {comensales} personas, {fecha}',
    texto: () => `Han pedido presupuesto para un grupo. No es una reserva: no ocupa plazas hasta que la conviertas.

Nombre: {nombre}
Fecha: {fecha}
Servicio: {servicio}
Personas: {comensales}
Celebración: {celebracion}
Menú: {menu}
Teléfono: {telefono}
Email: {email}
Notas: {notas}

Ábrela en el panel, en Reservas: {enlace_panel}`,
  },
  grupo_recibida: {
    nombre: 'Solicitud de grupo recibida',
    cuando: 'Al cliente · al pedir presupuesto para un grupo',
    descripcion: 'Al cliente, cuando pide presupuesto para un grupo. Solo a quien dejó su email.',
    destino: 'cliente',
    activo: true,
    variables: DEL_GRUPO,
    asunto: () => 'Hemos recibido tu solicitud para un grupo',
    texto: (bar) => `Hola, {nombre}:

Hemos recibido tu solicitud para {comensales} personas en ${bar}, el {fecha} ({servicio}).

Todavía no es una reserva: te contestaremos para darte presupuesto y acordar los detalles.

Gracias por contar con nosotros.`,
  },
  mensaje_contacto: {
    nombre: 'Mensaje de contacto',
    cuando: 'Al bar · al escribir desde la página Contacto',
    descripcion: 'Al email de avisos de Ajustes, cuando alguien escribe desde la página Contacto.',
    destino: 'bar',
    activo: true,
    variables: ['nombre', 'email', 'telefono', 'mensaje', 'enlace_panel'],
    asunto: () => 'Mensaje desde la web: {nombre}',
    texto: () => `Han escrito desde la página Contacto.

Nombre: {nombre}
Email: {email}
Teléfono: {telefono}

{mensaje}

Contéstale a su email o a su teléfono. El mensaje también está en el panel, en Clientes: {enlace_panel}`,
  },
  recordatorio: {
    nombre: 'Recordatorio',
    cuando: 'Al cliente · el día anterior, con enlace para cancelar',
    descripcion: 'Al cliente, el día anterior a la reserva. Solo a quien dejó su email.',
    destino: 'cliente',
    activo: true,
    variables: [...DE_LA_RESERVA, 'enlace_cancelar'],
    asunto: (bar) => `Mañana te esperamos en ${bar}`,
    texto: (bar) => `Hola, {nombre}:

Te recordamos tu reserva en ${bar} para el {fecha} a las {hora}, mesa para {comensales}.

Si no puedes venir, cancélala aquí hasta 24 horas antes: {enlace_cancelar}

Te esperamos.`,
  },
  cumpleanos: {
    nombre: 'Cumpleaños',
    cuando: 'Solo a quien lo aceptó · 10 días antes',
    descripcion: 'Diez días antes de su cumpleaños, solo a quien marcó la casilla al reservar.',
    destino: 'cliente',
    activo: false,
    variables: ['nombre', 'enlace_baja'],
    obligatoria: 'enlace_baja',
    asunto: () => 'Se acerca tu cumpleaños',
    texto: (bar) => `Hola, {nombre}:

Dentro de unos días es tu cumpleaños y queremos felicitarte.

Si te apetece celebrarlo en ${bar}, reserva tu mesa en la web o llámanos.

Te escribimos porque nos lo pediste al reservar. Si prefieres que no lo hagamos, date de baja aquí: {enlace_baja}`,
  },
};

// Aviso interno al bar cuando un cliente cancela. No se edita ni se apaga: afecta a las mesas del servicio.
const CANCELACION = {
  asunto: 'Reserva cancelada: {nombre}, {fecha} a las {hora}',
  texto: `El cliente ha cancelado su reserva desde el enlace del email. Su mesa vuelve a estar libre.

Nombre: {nombre}
Fecha: {fecha}
Hora: {hora}
Comensales: {comensales}
Teléfono: {telefono}

Puedes verla en el panel: {enlace_panel}`,
};

// Lo mismo cuando quien se va estaba en la lista de espera: no tenía mesa que liberar.
const SALIDA_ESPERA = {
  asunto: 'Sale de la lista de espera: {nombre}, {fecha} a las {hora}',
  texto: CANCELACION.texto.replace(/^.*\n/, 'El cliente ha salido de la lista de espera desde el enlace del email. No tenía mesa guardada.\n'),
};

// El aviso de siempre al bar, cuando la petición entra en la lista de espera. Va delante de lo que haya escrito el gerente.
export const paraEspera = ({ asunto, texto, ...mensaje }) => ({
  ...mensaje,
  asunto: `Lista de espera. ${asunto}`,
  texto: `Es para la lista de espera: ahora no hay sitio en ese servicio. El panel te avisará si lo hay.\n\n${texto}`,
});

const plantillaDe = (clave) => {
  if (!Object.hasOwn(PLANTILLAS, clave)) throw new ErrorDatos('Ese email no existe.', { estado: 404 });
  return PLANTILLAS[clave];
};

const original = (clave, { bar }) => {
  const { asunto, texto, activo } = plantillaDe(clave);
  return { activo, asunto: asunto(bar.nombre), texto: texto(bar.nombre) };
};
const firmaOriginal = ({ bar, contacto }) => `El equipo de ${bar.nombre}\n${bar.calle} · ${bar.localidad}\n${contacto.telefono}`;

// ---------- Validación ----------
const lista = (variables) => variables.map((v) => `{${v}}`).join(', ');

function comprobarVariables(valor, admitidas, { campo, etiqueta }) {
  const resto = valor.replace(/\{([^{}]*)\}/g, (_, nombre) => {
    if (admitidas.includes(nombre)) return '';
    const motivo = Object.hasOwn(VARIABLES, nombre) ? 'no se puede usar aquí' : 'no existe';
    throw new ErrorDatos(`${etiqueta}: {${nombre.slice(0, 40)}} ${motivo}. Puedes usar ${lista(admitidas)}.`, { campo });
  });
  if (/[{}]/.test(resto)) {
    throw new ErrorDatos(`${etiqueta}: hay una llave suelta. Los datos se escriben enteros, como {nombre}.`, { campo });
  }
}

// Un salto de línea en el asunto permitiría colar cabeceras en el email: se rechaza, no se limpia.
function validarAsunto(valor, admitidas) {
  const datos = { campo: 'asunto', etiqueta: 'Asunto' };
  if (typeof valor === 'string' && /[\p{Cc}\u2028\u2029]/u.test(valor)) {
    throw new ErrorDatos('Asunto: tiene que ir en una sola línea.', { campo: 'asunto' });
  }
  const asunto = textoLargo(valor, { ...datos, maximo: ASUNTO_MAXIMO, obligatorio: true });
  comprobarVariables(asunto, admitidas.filter((v) => !esEnlace(v) && !['notas', 'mensaje'].includes(v)), datos);
  return asunto;
}

// Lo mismo para una traducción, campo a campo: "campo" es asunto, texto o firma.
export function validarTraduccion(clave, campo, valor) {
  if (clave === 'firma') return validarFirma(valor);
  const { asunto, texto } = original(clave, { bar: { nombre: '' } });
  return validarMensaje(clave, { asunto, texto, [campo]: valor })[campo];
}

export function validarMensaje(clave, { asunto, texto }) {
  const { variables, obligatoria } = plantillaDe(clave);
  const datos = { campo: 'texto', etiqueta: 'Texto' };
  const mensaje = {
    asunto: validarAsunto(asunto, variables),
    texto: textoLargo(texto, { ...datos, maximo: TEXTO_MAXIMO, obligatorio: true }),
  };
  comprobarVariables(mensaje.texto, variables, datos);
  if (obligatoria && !mensaje.texto.includes(`{${obligatoria}}`)) {
    throw new ErrorDatos(`Texto: tiene que llevar {${obligatoria}}, para que se pueda dejar de recibir.`, { campo: 'texto' });
  }
  return mensaje;
}

export const validarFirma = (valor) =>
  textoLargo(valor, { campo: 'firma', etiqueta: 'Firma', maximo: FIRMA_MAXIMA, obligatorio: true });

// ---------- Personalización ----------
// "cambios" es lo que ha cambiado el gerente: { firma, emails: { clave: { activo, asunto, texto } } }. Lo que no está vale
// como en el original. Los originales llevan el nombre y el contacto de "ajustes", así que siguen a lo publicado.
export const emailActual = (cambios, clave, ajustes) => ({ ...original(clave, ajustes), ...cambios.emails?.[clave] });
export const rotulosDe = (clave) => plantillaDe(clave).rotulos;
export const firmaActual = (cambios, ajustes) => cambios.firma ?? firmaOriginal(ajustes);

// ---------- En los demás idiomas ----------
// "traducciones" es lo que ha corregido el bar: { 'email:recordatorio.asunto': { eu: { texto, de, revisado } } }. Se envía aunque esté
// pendiente de revisar: encender un idioma lo decide el bar.
const TRADUCIDOS = { eu: emailsEu, en: emailsEn, fr: emailsFr };
export const idEmail = (clave, campo) => `email:${clave}.${campo}`;
const borradorDe = (codigo, clave, ajustes) => {
  const { asunto, texto } = TRADUCIDOS[codigo].emails[clave];
  return { asunto: asunto(ajustes.bar.nombre), texto: texto(ajustes.bar.nombre) };
};
const corregido = (traducciones, codigo, clave, campo) => traduccionDe(traducciones[idEmail(clave, campo)], codigo).texto;
export function emailTraducido(codigo, traducciones, clave, ajustes) {
  const { asunto, texto } = borradorDe(codigo, clave, ajustes);
  return { asunto: corregido(traducciones, codigo, clave, 'asunto') ?? asunto, texto: corregido(traducciones, codigo, clave, 'texto') ?? texto };
}
export const firmaTraducida = (codigo, traducciones, ajustes) => corregido(traducciones, codigo, 'firma', 'texto') ?? TRADUCIDOS[codigo].firma(ajustes);

// Los textos de los emails al cliente, para la pestaña Idiomas. "de": la huella del castellano del que salió el borrador.
export function textosParaTraducir(codigo, cambios, ajustes) {
  const deEmails = Object.keys(PLANTILLAS).filter((clave) => PLANTILLAS[clave].destino === 'cliente').flatMap((clave) => {
    const [base, actual, traducido] = [original(clave, ajustes), emailActual(cambios, clave, ajustes), borradorDe(codigo, clave, ajustes)];
    return [['asunto', 'Asunto', ASUNTO_MAXIMO], ['texto', 'Texto', TEXTO_MAXIMO]].map(([campo, rotulo, maximo]) => ({
      clave, campo, seccion: PLANTILLAS[clave].nombre, rotulo, maximo, es: actual[campo], texto: traducido[campo], de: huella(base[campo]),
    }));
  });
  return [...deEmails, {
    clave: 'firma', campo: 'texto', seccion: 'Firma', rotulo: 'Texto', maximo: FIRMA_MAXIMA,
    es: firmaActual(cambios, ajustes), texto: TRADUCIDOS[codigo].firma(ajustes), de: huella(firmaOriginal(ajustes)),
  }];
}

const conEmail = (cambios, clave, valor) => {
  const { [clave]: _, ...resto } = cambios.emails ?? {};
  return { ...cambios, emails: Object.keys(valor).length ? { ...resto, [clave]: valor } : resto };
};

export function cambiarEmail(cambios, clave, datos, ajustes) {
  const base = original(clave, ajustes);
  exigirCampos(datos, ['activo', 'asunto', 'texto']);
  if (typeof datos.activo !== 'boolean') throw new ErrorDatos('Enviar este email: tiene que ser sí o no.', { campo: 'activo' });
  const nuevo = { activo: datos.activo, ...validarMensaje(clave, datos) };
  return conEmail(cambios, clave, Object.fromEntries(Object.entries(nuevo).filter(([campo, valor]) => valor !== base[campo])));
}

// Vuelve al asunto y al texto originales; que esté activo o apagado no cambia.
export function restaurarEmail(cambios, clave) {
  plantillaDe(clave);
  const { asunto, texto, ...resto } = cambios.emails?.[clave] ?? {};
  return conEmail(cambios, clave, resto);
}

export function cambiarFirma(cambios, datos, ajustes) {
  exigirCampos(datos, ['firma']);
  const firma = validarFirma(datos.firma);
  return firma === firmaOriginal(ajustes) ? restaurarFirma(cambios) : { ...cambios, firma };
}

export function restaurarFirma({ firma: _, ...resto }) {
  return resto;
}

export function vistaEmails(cambios, ajustes) {
  return {
    firma: firmaActual(cambios, ajustes),
    firma_cambiada: 'firma' in cambios,
    emails: Object.entries(PLANTILLAS).map(([clave, { nombre, cuando, descripcion, destino, variables }]) => {
      const propios = cambios.emails?.[clave] ?? {};
      return {
        clave, nombre, cuando, descripcion, destino,
        variables: variables.map((v) => ({ nombre: v, rotulo: VARIABLES[v], enlace: esEnlace(v) })),
        ...emailActual(cambios, clave, ajustes),
        cambiado: 'asunto' in propios || 'texto' in propios,
      };
    }),
  };
}

// ---------- Valores ----------
// "i" es el idioma del email: con él van las fechas y los enlaces a las páginas.
export const valoresReserva = (reserva, base, i = CASTELLANO) => ({
  nombre: reserva.nombre,
  fecha: i.fecha(reserva.fecha),
  hora: reserva.hora,
  comensales: String(reserva.comensales),
  telefono: reserva.telefono || 'No lo ha dejado',
  email: reserva.email || 'No lo ha dejado',
  notas: reserva.comentario || 'Sin notas',
  enlace_cancelar: `${base}/${i.carpeta}cancelar.html?r=${reserva.codigo}`,
  enlace_calendario: `${base}/calendario.ics?r=${reserva.codigo}`,
  enlace_panel: `${base}/panel/#reservas`,
});
// "Menú Uno (32 € por persona)", con el precio que tenía al pedirlo.
export function nombreDelMenu(menu, i = CASTELLANO) {
  if (!menu) return i.t('emails.sin_menu');
  // "nombre_eu": en las solicitudes de cuando solo había euskera.
  const traducido = menu.nombre_traducido ?? (i.codigo === 'eu' ? menu.nombre_eu : null);
  const nombre = (i.codigo !== BASE && traducido) || menu.nombre;
  return i.t('emails.menu', { nombre, precio: i.euros(menu.precio, { corto: true }) });
}
export const valoresSolicitud = (solicitud, base, i = CASTELLANO) => ({
  nombre: solicitud.nombre,
  fecha: i.fecha(solicitud.fecha),
  servicio: i.t(`emails.${solicitud.servicio}`),
  comensales: String(solicitud.comensales),
  celebracion: celebracionesEn(i)[solicitud.celebracion],
  menu: nombreDelMenu(solicitud.menu, i),
  telefono: solicitud.telefono,
  email: solicitud.email || 'No lo ha dejado',
  notas: solicitud.comentario || 'Sin notas',
  enlace_panel: `${base}/panel/#reservas`,
});
export const valoresContacto = (contacto, base, i = CASTELLANO) =>
  ({ nombre: contacto.nombre, enlace_baja: `${base}/${i.carpeta}baja.html?c=${contacto.codigo}` });

export const valoresMensaje = (mensaje, base) => ({
  nombre: mensaje.nombre,
  email: mensaje.email || 'No lo ha dejado',
  telefono: mensaje.telefono || 'No lo ha dejado',
  mensaje: mensaje.mensaje,
  enlace_panel: `${base}/panel/#clientes`,
});

export const EMAIL_EJEMPLO = 'maite@ejemplo.com';
const RESERVA_EJEMPLO = {
  nombre: 'Maite', fecha: '2027-01-09', hora: '21:00', comensales: 4, telefono: '600 000 000', email: EMAIL_EJEMPLO,
  comentario: 'Necesitamos una trona', codigo: 'ejemplo',
};
const SOLICITUD_EJEMPLO = { ...RESERVA_EJEMPLO, servicio: 'cena', comensales: 20, celebracion: 'cumpleanos', menu: null };
export function valoresEjemplo(base, clave) {
  if (['solicitud_grupo', 'grupo_recibida'].includes(clave)) return valoresSolicitud(SOLICITUD_EJEMPLO, base);
  if (clave === 'mensaje_contacto') return valoresMensaje({ ...RESERVA_EJEMPLO, mensaje: '¿Se puede ir con perro a la terraza?' }, base);
  return { ...valoresReserva(RESERVA_EJEMPLO, base), ...valoresContacto(RESERVA_EJEMPLO, base) };
}

// ---------- Composición ----------
// De una sola pasada: si un cliente escribe "{enlace_cancelar}" como nombre, sale tal cual.
const rellenar = (texto, valores) => texto.replace(/\{([a-z_]+)\}/g, (entera, v) => (Object.hasOwn(valores, v) ? valores[v] : entera));

// El texto, en párrafos, botones y enlaces: { lineas: [...] }, { boton, url } o { enlace, url }. Un enlace parte su párrafo en dos.
function enBloques(texto, valores, rotulos, i) {
  const rotuloDe = (enlace) => {
    const clave = rotulos?.[enlace] ?? BOTONES[enlace];
    return clave ? i.t(clave) : ABRIR_PANEL;
  };
  return texto.split(/\n{2,}/).flatMap((parrafo) => {
    const trozos = parrafo.split(/\{(enlace_[a-z]+)\}/); // En las posiciones impares, los enlaces.
    return trozos.flatMap((trozo, k) => {
      if (k % 2) {
        const rotulo = trozo in DISCRETOS ? { enlace: i.t(DISCRETOS[trozo]) } : { boton: rotuloDe(trozo) };
        return [{ ...rotulo, url: valores[trozo] }];
      }
      const limpio = trozo.trim();
      const sobra = trozos.length > 1 && !/[\p{L}\p{N}{]/u.test(limpio); // El punto que queda detrás de un enlace.
      return !limpio || sobra ? [] : [{ lineas: rellenar(limpio, valores).split('\n') }];
    });
  });
}

const FUENTE = "font-family:Montserrat,'Helvetica Neue',Helvetica,Arial,sans-serif";
const enLineas = (lineas) => lineas.map(escapar).join('<br>');

const PARRAFO = `margin:0 0 16px;${FUENTE};font-size:16px;line-height:1.55;color:#141414`;

function htmlBloque({ lineas, boton, enlace, url }) {
  if (lineas) return `<p style="${PARRAFO}">${enLineas(lineas)}</p>`;
  if (enlace) {
    return `<p style="${PARRAFO}"><a href="${escapar(url)}" target="_blank" rel="noopener noreferrer" style="color:#141414;text-decoration:underline">${escapar(enlace)}</a></p>`;
  }
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 20px"><tr>`
    + `<td bgcolor="#141414" style="border-radius:24px;background:#141414">`
    + `<a href="${escapar(url)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:13px 22px;${FUENTE};font-size:15px;line-height:18px;font-weight:500;color:#ffffff;text-decoration:none">${escapar(boton)}</a>`
    + '</td></tr></table>';
}

// Tablas y estilos en línea, sin JavaScript ni fuentes externas: es lo que entienden los programas de correo.
const enHtml = ({ asunto, bloques, firma }, { base, bar, i }) => `<!doctype html>
<html lang="${i.codigo}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only">
<title>${escapar(asunto)}</title>
</head>
<body style="margin:0;padding:0;background:#ffffff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff"><tr><td align="center" style="padding:28px 20px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px"><tr><td align="left" style="overflow-wrap:anywhere;word-break:break-word">
<img src="${escapar(base)}/img/logo.png" alt="${escapar(bar.nombre)}" width="72" height="46" style="display:block;margin:0 0 22px;border:0;${FUENTE};font-size:16px;font-weight:600;color:#141414">
${bloques.map(htmlBloque).join('\n')}
<p style="margin:8px 0 0;padding:16px 0 0;border-top:1px solid #e4e4e4;${FUENTE};font-size:13px;line-height:1.55;color:#5e5e5e">${enLineas(firma)}</p>
</td></tr></table>
</td></tr></table>
</body>
</html>
`;

// Devuelve el email en sus dos versiones y, para la vista previa del panel, los bloques de los que salen.
export function componer({ asunto, texto, firma, rotulos }, valores, { base, ajustes, i = CASTELLANO }) {
  const partes = {
    asunto: rellenar(i.pulir(asunto), valores).replace(/[\p{Cc}\u2028\u2029]+/gu, ' '),
    bloques: enBloques(i.pulir(texto), valores, rotulos, i),
    firma: firma.split('\n'),
  };
  return { ...partes, texto: `${rellenar(i.pulir(texto), valores)}\n\n-- \n${firma}\n`, html: enHtml(partes, { base, bar: ajustes.bar, i }) };
}

export const avisoCancelacion = (cambios, ajustes, { de_espera: deEspera }) =>
  ({ ...(deEspera ? SALIDA_ESPERA : CANCELACION), firma: firmaActual(cambios, ajustes) });
