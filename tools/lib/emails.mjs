// Reglas de los emails: textos originales, validación de lo que cambia el gerente y composición en texto y en HTML.
// Solo reciben y devuelven datos: no leen ficheros, no envían nada ni saben de HTTP.
import { ErrorDatos } from './errores.mjs';
import { fechaLarga } from './fechas.mjs';
import { escapar } from './html.mjs';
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
  telefono: 'Teléfono',
  email: 'Email',
  notas: 'Notas',
  enlace_cancelar: 'Enlace para cancelar',
  enlace_calendario: 'Enlace al calendario',
  enlace_baja: 'Enlace para darse de baja',
  enlace_panel: 'Enlace al panel',
};
// En la versión HTML, cada enlace es un botón con este rótulo.
const BOTONES = { enlace_cancelar: 'Cancelar la reserva', enlace_baja: 'Darme de baja', enlace_panel: 'Abrir el panel' };
// Los secundarios, un enlace de texto.
const DISCRETOS = { enlace_calendario: 'Añadir al calendario' };
const esEnlace = (variable) => variable in BOTONES || variable in DISCRETOS;

const DE_LA_RESERVA = ['nombre', 'fecha', 'hora', 'comensales'];

// ---------- Emails ----------
// "rotulos": el texto de un botón, si en ese email tiene que decir otra cosa.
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
    rotulos: { enlace_cancelar: 'Salir de la lista de espera' },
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
  comprobarVariables(asunto, admitidas.filter((v) => !esEnlace(v) && v !== 'notas'), datos);
  return asunto;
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
export const valoresReserva = (reserva, base) => ({
  nombre: reserva.nombre,
  fecha: fechaLarga(reserva.fecha),
  hora: reserva.hora,
  comensales: String(reserva.comensales),
  telefono: reserva.telefono || 'No lo ha dejado',
  email: reserva.email || 'No lo ha dejado',
  notas: reserva.comentario || 'Sin notas',
  enlace_cancelar: `${base}/cancelar.html?r=${reserva.codigo}`,
  enlace_calendario: `${base}/calendario.ics?r=${reserva.codigo}`,
  enlace_panel: `${base}/panel/#reservas`,
});
export const valoresContacto = (contacto, base) => ({ nombre: contacto.nombre, enlace_baja: `${base}/baja.html?c=${contacto.codigo}` });

export const EMAIL_EJEMPLO = 'maite@ejemplo.com';
export const valoresEjemplo = (base) => ({
  ...valoresReserva({
    nombre: 'Maite', fecha: '2027-01-09', hora: '21:00', comensales: 4, telefono: '600 000 000', email: EMAIL_EJEMPLO,
    comentario: 'Necesitamos una trona', codigo: 'ejemplo',
  }, base),
  ...valoresContacto({ nombre: 'Maite', codigo: 'ejemplo' }, base),
});

// ---------- Composición ----------
// De una sola pasada: si un cliente escribe "{enlace_cancelar}" como nombre, sale tal cual.
const rellenar = (texto, valores) => texto.replace(/\{([a-z_]+)\}/g, (entera, v) => (Object.hasOwn(valores, v) ? valores[v] : entera));

// El texto, en párrafos, botones y enlaces: { lineas: [...] }, { boton, url } o { enlace, url }. Un enlace parte su párrafo en dos.
function enBloques(texto, valores, rotulos) {
  return texto.split(/\n{2,}/).flatMap((parrafo) => {
    const trozos = parrafo.split(/\{(enlace_[a-z]+)\}/); // En las posiciones impares, los enlaces.
    return trozos.flatMap((trozo, i) => {
      if (i % 2) {
        const rotulo = trozo in DISCRETOS ? { enlace: DISCRETOS[trozo] } : { boton: rotulos?.[trozo] ?? BOTONES[trozo] };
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
const enHtml = ({ asunto, bloques, firma }, { base, bar }) => `<!doctype html>
<html lang="es">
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
export function componer({ asunto, texto, firma, rotulos }, valores, { base, ajustes }) {
  const partes = {
    asunto: rellenar(asunto, valores).replace(/[\p{Cc}\u2028\u2029]+/gu, ' '),
    bloques: enBloques(texto, valores, rotulos),
    firma: firma.split('\n'),
  };
  return { ...partes, texto: `${rellenar(texto, valores)}\n\n-- \n${firma}\n`, html: enHtml(partes, { base, bar: ajustes.bar }) };
}

export const avisoCancelacion = (cambios, ajustes, { de_espera: deEspera }) =>
  ({ ...(deEspera ? SALIDA_ESPERA : CANCELACION), firma: firmaActual(cambios, ajustes) });
