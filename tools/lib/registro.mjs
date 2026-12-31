// El registro de cambios: quién hizo qué y cuándo. Solo recibe y devuelve datos; las entradas se guardan de una en una, al final del
// fichero (almacen.mjs), y no se cambian ni se borran.
//
// Cada entrada es { cuando, quien, accion, datos }:
//   cuando   la hora del servidor
//   quien    el id del trabajador, "web" (un cliente), "sistema" (la hora programada), "terminal" (quien está ante el ordenador del
//            servidor) o null, si no se sabe
//   accion   una de ACCIONES. Con "datos" se escribe la frase que se lee en el panel
//
// De un cliente nunca se apunta el nombre, el teléfono, el email ni lo que escribe: solo el id de su reserva, su solicitud o su
// mensaje. El nombre se busca al enseñarlo; si se ha borrado al cliente, ya no está y se lee "cliente borrado". Tampoco se apuntan
// contraseñas, ni el motivo de un cierre, que puede llevar el nombre de alguien.
import { ALERGENOS } from './carta.mjs';
import { ErrorDatos } from './errores.mjs';
import { ahoraEnElBar, fechaLarga, instanteEnElBar, MESES, sumarDias } from './fechas.mjs';
import { ROLES } from './permisos.mjs';
import { enEs } from './traducible.mjs';

export const TIPOS = {
  carta: 'Carta', publicar: 'Publicar y descartar', galeria: 'Galería', textos: 'Textos', paginas: 'Páginas', emails: 'Emails', idiomas: 'Idiomas',
  ajustes: 'Ajustes', reservas: 'Reservas y cierres', clientes: 'Clientes y mensajes', trabajadores: 'Trabajadores', accesos: 'Entradas al panel', fichajes: 'Fichajes',
};

const euros = (n) => `${Number.isInteger(n) ? n : n.toFixed(2).replace('.', ',')} €`;
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
const lista = (partes) => (partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0] ?? '');
const siNo = (valor) => (valor ? 'sí' : 'no');
const LARGO = 60; // Un texto más largo no se copia: se dice que cambió.

// ---------- Antes y después ----------
// "campos" es { clave: { rotulo, ver } }. Sin "ver", solo se dice que cambió. Devuelve [{ campo, antes, despues }] de los distintos.
function comparar(antes, despues, campos) {
  return Object.entries(campos)
    .filter(([campo]) => JSON.stringify(antes[campo] ?? null) !== JSON.stringify(despues[campo] ?? null))
    .map(([campo, { rotulo, ver }]) => {
      const [a, b] = ver ? [ver(antes[campo]), ver(despues[campo])] : [null, null];
      const cabe = ver && a.length <= LARGO && b.length <= LARGO;
      return { campo: rotulo, ...(cabe && { antes: a, despues: b }) };
    });
}
const comoTexto = (valor) => String(valor ?? '');
const oNada = (valor) => (valor ? `“${valor}”` : 'nada');
const contarCambio = ({ campo, antes, despues }) => (antes === undefined ? campo : `${campo} de ${antes || 'nada'} a ${despues || 'nada'}`);
const contarCambios = (cambios) => cambios.map(contarCambio).join('; ');

// ---------- Carta ----------
const nombreAlergeno = (id) => ALERGENOS.find((a) => a.id === id)?.nombre ?? id;
const CAMPOS_PLATO = {
  nombre: { rotulo: 'nombre', ver: comoTexto }, precio: { rotulo: 'precio', ver: euros }, descripcion: { rotulo: 'descripción' },
  formato: { rotulo: 'formato', ver: oNada }, categoria: { rotulo: 'categoría', ver: comoTexto },
  alergenos: { rotulo: 'alérgenos', ver: (ids) => (ids?.length ? ids.map(nombreAlergeno).join(', ') : 'ninguno') },
  revisado: { rotulo: 'alérgenos revisados', ver: siNo }, disponible: { rotulo: 'disponible', ver: siNo },
};
const aplanar = (carta) => new Map(carta.categorias.flatMap((c) => c.platos.map((p) => [p.id, {
  nombre: enEs(p.nombre), descripcion: enEs(p.descripcion), formato: enEs(p.formato) ?? '', precio: p.precio, categoria: enEs(c.nombre),
  alergenos: p.alergenos ?? [], revisado: p.revisado === true, disponible: p.disponible !== false,
}])));

// Lo que cambia entre dos cartas, plato a plato: [{ accion, datos }]. Sirve para cualquier cambio, también la tabla de alérgenos.
export function cambiosDeCarta(antes, despues) {
  const [previos, nuevos] = [aplanar(antes), aplanar(despues)];
  const altas = [...nuevos].filter(([id]) => !previos.has(id));
  const bajas = [...previos].filter(([id]) => !nuevos.has(id));
  const cambios = [...nuevos].filter(([id]) => previos.has(id))
    .map(([id, plato]) => ({ id, nombre: previos.get(id).nombre, cambios: comparar(previos.get(id), plato, CAMPOS_PLATO) }))
    .filter((c) => c.cambios.length);
  const fotos = despues.categorias.filter((c) => {
    const previa = antes.categorias.find((x) => x.id === c.id);
    return previa && (previa.imagen ?? null) !== (c.imagen ?? null);
  });
  return [
    ...altas.map(([id, p]) => ({ accion: 'plato_alta', datos: { plato: id, nombre: p.nombre, precio: p.precio, categoria: p.categoria } })),
    ...cambios.map(({ id, nombre, cambios: suyos }) => ({ accion: 'plato_cambio', datos: { plato: id, nombre, cambios: suyos } })),
    ...bajas.map(([id, p]) => ({ accion: 'plato_baja', datos: { plato: id, nombre: p.nombre, precio: p.precio } })),
    ...fotos.map((c) => ({ accion: 'foto_seccion', datos: { nombre: enEs(c.nombre), quitada: !c.imagen } })),
  ];
}

const deSugerencia = (s) => ({
  nombre: enEs(s.nombre), descripcion: enEs(s.descripcion), precio: s.precio, alergenos: s.alergenos, revisado: s.revisado === true,
  vigencia: JSON.stringify([s.desde, s.hasta, s.dias]),
});
export const cambiosDeSugerencia = (antes, despues) => comparar(deSugerencia(antes), deSugerencia(despues), {
  nombre: CAMPOS_PLATO.nombre, precio: CAMPOS_PLATO.precio, descripcion: CAMPOS_PLATO.descripcion, alergenos: CAMPOS_PLATO.alergenos,
  revisado: CAMPOS_PLATO.revisado, vigencia: { rotulo: 'cuándo se ofrece' },
});

// ---------- Ajustes ----------
// Los datos legales, el contacto de los avisos y Telegram son de personas o secretos: se dice qué cambió, no los valores.
const NOMBRES_BLOQUES = {
  contacto: 'el contacto de la web', bar: 'los datos del bar', horario: 'el horario', idiomas: 'los idiomas de la web', legal: 'los datos legales',
  avisos: 'el contacto de los avisos', reservas: 'las reservas', telegram: 'los avisos de Telegram', mesas: 'los QR de las mesas',
};
const visto = (rotulo, ver = comoTexto) => ({ rotulo, ver });
const CAMPOS_AJUSTES = {
  contacto: { telefono: visto('teléfono'), email: visto('email') },
  bar: { nombre: visto('nombre'), calle: visto('calle'), codigo_postal: visto('código postal'), localidad: visto('localidad'), provincia: visto('provincia') },
  idiomas: { eu: visto('euskera', siNo), en: visto('inglés', siNo), fr: visto('francés', siNo) },
  reservas: { admitir: visto('admitir reservas por la web', siNo), aforo: visto('aforo por servicio') },
  legal: { titular: { rotulo: 'titular' }, nif: { rotulo: 'NIF' }, domicilio: { rotulo: 'domicilio' }, email: { rotulo: 'email' }, registro: { rotulo: 'datos registrales' } },
};
export function cambiosDeAjustes(bloque, antes, despues) {
  if (JSON.stringify(antes ?? null) === JSON.stringify(despues ?? null)) return null;
  const campos = CAMPOS_AJUSTES[bloque];
  return { bloque, cambios: campos ? comparar(antes ?? {}, despues ?? {}, campos) : [] };
}

// ---------- Emails y páginas ----------
export const cambiosDeEmail = (antes, despues) => comparar(antes, despues, {
  activo: visto('se envía', siNo), asunto: { rotulo: 'asunto' }, texto: { rotulo: 'texto' },
});
const ROTULOS_PAGINA = {
  titulo: 'titular', presentacion: 'presentación', imagen: 'foto', imagen_alt: 'descripción de la foto', menus: 'menús', entradas: 'entradas', bonos: 'bonos',
  condiciones: 'condiciones', minimo: 'mínimo de personas', como: 'cómo conseguirlo',
};
export const cambiosDePagina = (antes, despues) => comparar(antes, despues, {
  visible: visto('se muestra en la web', siNo), ...Object.fromEntries(Object.entries(ROTULOS_PAGINA).map(([campo, rotulo]) => [campo, { rotulo }])),
});

// ---------- Reservas ----------
// De la mesa, todo; de la persona, solo qué se cambió.
export const deMesa = ({ id, fecha, servicio, hora, comensales, estado }) => ({ reserva: id, fecha, servicio, hora, comensales, estado });
export const cambiosDeReserva = (antes, despues) => comparar(antes, despues, {
  fecha: visto('día', fechaLarga), servicio: visto('servicio'), hora: visto('hora'), comensales: visto('comensales'),
  peso: visto('peso', (p) => (p === null || p === undefined ? 'sin decidir' : String(p).replace('.', ','))),
  nombre: { rotulo: 'nombre' }, telefono: { rotulo: 'teléfono' }, email: { rotulo: 'email' }, comentario: { rotulo: 'comentario' }, idioma: { rotulo: 'idioma' },
});

// ---------- La frase de cada acción ----------
// Va detrás de quién lo hizo: "Marta" + "publicó la web". "n" da los nombres que se buscan al enseñarlo:
//   n.reserva(id), n.solicitud(id), n.mensaje(id)   el nombre del cliente, o "cliente borrado"
//   n.trabajador(id)                                 el nombre del trabajador
const mesa = (d) => `${fechaLarga(d.fecha)}, ${d.servicio}, ${d.hora}, ${plural(d.comensales, 'persona', 'personas')}`;
const deReserva = (verbo) => (d, n) => `${verbo} la reserva de ${n.reserva(d.reserva)} (${mesa(d)})`;
const QUE_CIERRA = { dia: 'todo el día', comida: 'la comida', cena: 'la cena' };
const diasDe = ({ desde, hasta }) => (desde === hasta ? `el ${fechaLarga(desde)}` : `del ${fechaLarga(desde)} al ${fechaLarga(hasta)}`);
const cuando = (instante) => {
  const { fecha, hora } = ahoraEnElBar(new Date(instante));
  return `el ${fechaLarga(fecha)} a las ${hora}`;
};
// Con un solo cambio, una frase: "cambió el precio de Pikillos de 9,50 € a 10 €". Con varios, la lista.
const ARTICULOS = { precio: 'el precio', nombre: 'el nombre', formato: 'el formato', 'descripción': 'la descripción', 'categoría': 'la categoría' };
function cambiarCosa({ cambios }, cosa) {
  const [{ campo, antes, despues }] = cambios;
  if (cambios.length > 1) return `cambió ${cosa}: ${contarCambios(cambios)}`;
  if (campo === 'disponible') return `marcó ${cosa} como ${despues === 'sí' ? 'disponible' : 'no disponible'}`;
  if (!ARTICULOS[campo]) return `cambió ${cosa}: ${contarCambio(cambios[0])}`;
  return `cambió ${ARTICULOS[campo]} de ${cosa}${antes === undefined ? '' : ` de ${antes || 'nada'} a ${despues || 'nada'}`}`;
}
function cambiarNota({ nota, habitual, reserva }, n) {
  const marca = { true: 'marcó como habitual a', false: 'quitó la marca de habitual a' }[habitual];
  return `${[nota && (marca ? 'cambió la nota y' : 'cambió la nota de'), marca].filter(Boolean).join(' ')} ${n.reserva(reserva)}`;
}

const ACCIONES = {
  plato_alta: ['carta', (d) => `añadió ${d.nombre} a ${d.categoria}, a ${euros(d.precio)}`],
  plato_cambio: ['carta', (d) => cambiarCosa(d, d.nombre)],
  plato_baja: ['carta', (d) => `quitó ${d.nombre} de la carta (${euros(d.precio)})`],
  foto_seccion: ['carta', (d) => `${d.quitada ? 'quitó' : 'cambió'} la foto de la sección ${d.nombre}`],
  fuera_alta: ['carta', (d) => `puso ${d.nombre} fuera de carta, a ${euros(d.precio)}`],
  fuera_cambio: ['carta', (d) => cambiarCosa(d, `${d.nombre} (fuera de carta)`)],
  fuera_repetida: ['carta', (d) => `volvió a ofrecer ${d.nombre} fuera de carta, a ${euros(d.precio)}`],
  fuera_retirada: ['carta', (d) => `retiró ${d.nombre} de fuera de carta`],
  fuera_borrada: ['carta', (d) => `borró ${d.nombre} de las sugerencias anteriores`],

  publicada: ['publicar', (d) => `publicó la web: ${plural(d.cambios, 'cambio', 'cambios')}`],
  publicada_a_su_hora: ['publicar', (d, n) => `se publicó la web: ${plural(d.cambios, 'cambio', 'cambios')}${d.programo ? `. Lo programó ${n.trabajador(d.programo)}` : ''}`],
  publicacion_fallida: ['publicar', () => 'no se publicó lo programado'],
  descartados: ['publicar', (d) => `descartó ${plural(d.cambios, 'cambio', 'cambios')} sin publicar`],
  antiguos_descartados: ['publicar', (d) => `descartó los cambios guardados sobre una versión antigua ${d.de}`],
  programada: ['publicar', (d) => `programó la publicación para el ${fechaLarga(d.fecha)} a las ${d.hora}`],
  programacion_cancelada: ['publicar', (d) => `canceló la publicación programada para el ${fechaLarga(d.fecha)} a las ${d.hora}`],
  deshecha: ['publicar', (d, n) => `deshizo la publicación hecha ${cuando(d.publicada)}${d.autor ? ` por ${n.trabajador(d.autor)}` : ''} (${plural(d.cambios, 'cambio', 'cambios')})${d.programada ? ' y se quitó la publicación programada' : ''}`],

  foto_alta: ['galeria', () => 'añadió una foto a la galería'],
  foto_descripcion: ['galeria', (d) => `cambió la descripción de una foto de ${oNada(d.antes)} a ${oNada(d.despues)}`],
  foto_orden: ['galeria', () => 'cambió el orden de las fotos'],
  foto_baja: ['galeria', (d) => `quitó una foto de la galería${d.descripcion ? `: “${d.descripcion}”` : ''}`],

  presentacion: ['textos', () => 'cambió la presentación de “Sobre nosotros”'],
  bloque: ['textos', (d) => `cambió el bloque ${d.numero} de “Sobre nosotros” (${d.titulo})${d.visible === undefined ? '' : d.visible ? ' y ahora se muestra' : ' y ahora no se muestra'}`],
  pagina: ['paginas', (d) => `cambió la página ${d.nombre}: ${contarCambios(d.cambios)}`],

  email: ['emails', (d) => `cambió el email “${d.nombre}”: ${contarCambios(d.cambios)}`],
  email_original: ['emails', (d) => `volvió al texto original del email “${d.nombre}”`],
  email_prueba: ['emails', (d) => `envió una prueba del email “${d.nombre}”`],
  firma: ['emails', () => 'cambió la firma de los emails'],
  firma_original: ['emails', () => 'volvió a la firma original de los emails'],

  traduccion: ['idiomas', (d) => {
    const partes = [d.escritos && `cambió ${plural(d.escritos, 'texto', 'textos')}`, d.revisados && `dio por ${d.revisados === 1 ? 'revisado 1 texto' : `revisados ${d.revisados} textos`}`,
      d.por_revisar && `volvió a dejar ${plural(d.por_revisar, 'texto', 'textos')} por revisar`].filter(Boolean);
    return `${lista(partes)} en ${d.idioma}`;
  }],
  ajuste: ['ajustes', (d) => `cambió ${NOMBRES_BLOQUES[d.bloque] ?? d.bloque}${d.cambios.length ? `: ${contarCambios(d.cambios)}` : ''}`],
  telegram_prueba: ['ajustes', () => 'envió un mensaje de prueba por Telegram'],

  reserva_web: ['reservas', (d, n) => `pidió mesa${d.estado === 'en_espera' ? ' en la lista de espera' : ''}: ${n.reserva(d.reserva)} (${mesa(d)})`],
  reserva_cancelada_web: ['reservas', deReserva('canceló desde el enlace')],
  reserva_alta: ['reservas', (d, n) => `apuntó a mano la reserva de ${n.reserva(d.reserva)} (${mesa(d)})${d.estado === 'en_espera' ? ', en lista de espera' : d.estado === 'pendiente' ? ', como pendiente' : ''}`],
  reserva_aceptada: ['reservas', deReserva('aceptó')],
  reserva_rechazada: ['reservas', deReserva('rechazó')],
  reserva_pendiente: ['reservas', deReserva('volvió a dejar pendiente')],
  reserva_cancelada: ['reservas', deReserva('canceló')],
  reserva_cambio: ['reservas', (d, n) => `cambió la reserva de ${n.reserva(d.reserva)} (${mesa(d)}): ${contarCambios(d.cambios)}`],
  asistencia: ['reservas', (d, n) => `${{ vino: 'apuntó que vino', no_presentado: 'apuntó que no se presentó' }[d.asistencia] ?? 'quitó si vino o no'} ${n.reserva(d.reserva)} (${mesa(d)})`],
  aforo: ['reservas', (d) => `cambió el límite de la ${d.servicio} del ${fechaLarga(d.fecha)} de ${d.antes} a ${d.despues} plazas`],
  cierre: ['reservas', (d) => `cerró ${QUE_CIERRA[d.que]} ${diasDe(d)}`],
  reapertura: ['reservas', (d) => `reabrió ${QUE_CIERRA[d.que]} ${diasDe(d)}`],
  solicitud_web: ['reservas', (d, n) => `pidió presupuesto para un grupo: ${n.solicitud(d.solicitud)} (${fechaLarga(d.fecha)}, ${d.servicio}, ${plural(d.comensales, 'persona', 'personas')})`],
  solicitud_estado: ['reservas', (d, n) => `marcó como ${d.despues} la solicitud de grupo de ${n.solicitud(d.solicitud)}`],
  solicitud_convertida: ['reservas', (d, n) => `convirtió en reserva la solicitud de grupo de ${n.solicitud(d.solicitud)}`],
  solicitud_borrada: ['reservas', () => 'borró una solicitud de grupo y sus datos'],
  reservas_descargadas: ['reservas', (d) => `descargó las reservas ${diasDe(d)} (CSV)`],

  nota: ['clientes', cambiarNota],
  cliente_borrado: ['clientes', (d) => `borró un cliente y sus datos (${plural(d.reservas, 'reserva', 'reservas')})`],
  clientes_descargados: ['clientes', () => 'descargó la lista de clientes (CSV)'],
  mensaje_web: ['clientes', (d, n) => `escribió desde la página Contacto: ${n.mensaje(d.mensaje)}`],
  mensaje_leido: ['clientes', (d, n) => `marcó como ${d.leido ? 'leído' : 'no leído'} el mensaje de ${n.mensaje(d.mensaje)}`],
  mensaje_borrado: ['clientes', () => 'borró un mensaje y sus datos'],
  baja_cumple: ['clientes', () => 'se dio de baja del aviso de cumpleaños'],

  trabajador_alta: ['trabajadores', (d, n) => `dio de alta a ${n.trabajador(d.trabajador)} como ${ROLES[d.rol]}`],
  trabajador_cambio: ['trabajadores', (d, n) => `cambió los datos de ${n.trabajador(d.trabajador)}: ${contarCambios(d.cambios)}`],
  trabajador_desactivado: ['trabajadores', (d, n) => `desactivó a ${n.trabajador(d.trabajador)}`],
  trabajador_reactivado: ['trabajadores', (d, n) => `reactivó a ${n.trabajador(d.trabajador)}`],
  clave_puesta: ['trabajadores', (d, n) => `puso una contraseña nueva a ${n.trabajador(d.trabajador)}`],
  clave_propia: ['trabajadores', () => 'cambió su contraseña'],

  entrada: ['accesos', () => 'entró en el panel'],
  salida: ['accesos', () => 'salió del panel'],
  entrada_fallida: ['accesos', (d, n) => (d.trabajador ? `no acertó la contraseña de ${n.trabajador(d.trabajador)}` : 'intentó entrar con un usuario que no existe')],

  fichajes_descargados: ['fichajes', (d, n) => `descargó los fichajes de ${d.trabajador ? n.trabajador(d.trabajador) : 'todos'}, ${mesLargo(d.mes)} (CSV)`],
  fichaje_corregido: ['fichajes', (d, n) => `corrigió los fichajes de ${n.trabajador(d.trabajador)}: ${{ anadir: 'añadió', cambiar: 'cambió', anular: 'anuló' }[d.que]} una ${d.marca}${
    d.antes ? ` del ${enTexto(d.antes)}` : ''}${d.despues ? `${d.antes ? ' al ' : ', el '}${enTexto(d.despues)}` : ''}`],
};
const mesLargo = (mes) => `${MESES[Number(mes.slice(5)) - 1]} de ${mes.slice(0, 4)}`;
function enTexto(instante) {
  const { fecha, hora } = ahoraEnElBar(new Date(instante));
  return `${fechaLarga(fecha)} a las ${hora}`;
}

// ---------- Apuntar y enseñar ----------
export function nuevaEntrada({ quien, accion, datos = {} }, instante) {
  if (!Object.hasOwn(ACCIONES, accion)) throw new Error(`Acción desconocida en el registro: ${accion}.`);
  return { cuando: instante.toISOString(), quien: quien ?? null, accion, datos };
}

export const cambiosDeTrabajador = (antes, despues) => comparar(antes, despues, { nombre: visto('nombre'), rol: visto('rol', (r) => ROLES[r] ?? comoTexto(r)) });

const SIN_ID = { web: 'Cliente (web)', sistema: 'A la hora programada', terminal: 'Desde la terminal' };

// "nombres" es { trabajadores, reservas, solicitudes, mensajes }: lo que hay ahora, para poner nombre a cada id.
function buscador({ trabajadores, reservas, solicitudes, mensajes }) {
  const de = (cosas, siFalta) => {
    const porId = new Map(cosas.map((c) => [c.id, c.nombre]));
    return (id) => porId.get(id) ?? siFalta;
  };
  const trabajador = de(trabajadores, 'alguien que ya no está');
  return {
    trabajador: (id) => SIN_ID[id] ?? trabajador(id), reserva: de(reservas, 'cliente borrado'), solicitud: de(solicitudes, 'cliente borrado'), mensaje: de(mensajes, 'cliente borrado'),
  };
}

const esDia = (d) => typeof d === 'string' && /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && sumarDias(d, 0) === d;
const DIAS_DE_INICIO = 30;
// De qué día a qué día, los dos incluidos. Sin decirlo, los últimos 30.
export function leerFechas({ desde, hasta }, instante) {
  const hoy = ahoraEnElBar(instante).fecha;
  const fechas = { desde: desde || sumarDias(hasta || hoy, 1 - DIAS_DE_INICIO), hasta: hasta || hoy };
  for (const campo of ['desde', 'hasta']) if (!esDia(fechas[campo])) throw new ErrorDatos('Elige un día válido.', { campo });
  if (fechas.hasta < fechas.desde) throw new ErrorDatos('Hasta: no puede ser anterior al primer día.', { campo: 'hasta' });
  return fechas;
}

// Lo más reciente, primero. Una acción que esta versión no conoce se enseña igualmente: es mejor que esconderla.
export function verRegistro(entradas, nombres, { desde, hasta }) {
  const [inicio, fin] = [instanteEnElBar(desde, '00:00').toISOString(), instanteEnElBar(sumarDias(hasta, 1), '00:00').toISOString()];
  const n = buscador(nombres);
  const vistas = entradas.filter((e) => e.cuando >= inicio && e.cuando < fin).map(({ cuando: momento, quien, accion, datos }) => {
    const [tipo, frase] = Object.hasOwn(ACCIONES, accion) ? ACCIONES[accion] : [null, () => `hizo un cambio (${accion})`];
    const { fecha, hora } = ahoraEnElBar(new Date(momento));
    return { cuando: momento, fecha, hora, quien: quien ?? 'nadie', nombre: quien ? n.trabajador(quien) : 'Alguien', tipo, texto: frase(datos, n) };
  }).reverse();
  return { desde, hasta, tipos: TIPOS, entradas: vistas };
}
