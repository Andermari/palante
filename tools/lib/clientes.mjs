// La lista de clientes, sacada de las reservas: no se guarda aparte. Solo recibe y devuelve datos.
import { createHash } from 'node:crypto';
import { ErrorDatos } from './errores.mjs';
import { ahoraEnElBar, fechaLarga, instanteEnElBar, MESES } from './fechas.mjs';
import { exigirCampos, textoLargo } from './validar.mjs';

const VIVAS = ['pendiente', 'aceptada'];
const NOTA_MAXIMA = 500;

// "600 123 123", "+34600123123" y "0034 600-123-123" son el mismo teléfono: se comparan las cifras, sin el prefijo de España.
export function normalizarTelefono(telefono) {
  const cifras = (telefono ?? '').replace(/\D/g, '').replace(/^00/, '');
  return cifras.length === 11 && cifras.startsWith('34') ? cifras.slice(2) : cifras;
}

const minusculas = (email) => (email ?? '').toLowerCase();

// Quién es: por teléfono; sin él, por email; sin ninguno, cada reserva es un cliente aparte.
function claveDe({ id, telefono, email }) {
  const cifras = normalizarTelefono(telefono);
  if (cifras) return `telefono ${cifras}`;
  return email ? `email ${minusculas(email)}` : `reserva ${id}`;
}

// El identificador va en las direcciones de la API: no puede llevar el teléfono ni el email a la vista.
const identificador = (clave) => createHash('sha256').update(clave).digest('hex').slice(0, 24);

const momento = (r) => instanteEnElBar(r.fecha, r.hora);
const cuando = (r) => `${r.fecha} ${r.hora}`;

// ---------- Notas del bar ----------
// "notas" es { clave del cliente: { nota, habitual } }. Van aparte de las reservas para que valgan en todas las suyas.
const SIN_NOTA = { nota: '', habitual: false };
const notaDe = (notas, clave) => (Object.hasOwn(notas, clave) ? notas[clave] : SIN_NOTA);

const ponerNota = (notas, clave, valor) => {
  const { [clave]: _, ...resto } = notas;
  return valor.nota || valor.habitual ? { ...resto, [clave]: valor } : resto;
};

// Las reservas, cada una con la nota de quien la hizo.
export const conNotas = (reservas, notas) => reservas.map((r) => ({ ...r, ...notaDe(notas, claveDe(r)) }));

// Tras corregir el teléfono o el email de una reserva. Si era la única de ese cliente, su nota se va con ella: si no, se
// quedaría guardada sin que nadie la viera ni pudiera borrarla. "reservas" son las que hay después del cambio.
export function seguirNota(notas, antes, despues, reservas) {
  const [vieja, nueva] = [claveDe(antes), claveDe(despues)];
  if (vieja === nueva || !Object.hasOwn(notas, vieja) || reservas.some((r) => claveDe(r) === vieja)) return notas;
  const [suya, otra] = [notas[vieja], notaDe(notas, nueva)];
  return ponerNota(ponerNota(notas, vieja, SIN_NOTA), nueva, {
    nota: [...new Set([otra.nota, suya.nota])].filter(Boolean).join('\n').slice(0, NOTA_MAXIMA),
    habitual: suya.habitual || otra.habitual,
  });
}

// Cada grupo: { id, clave, reservas (la más reciente primero, por fecha de la mesa), emails, contactos (de cumpleaños) }.
function agrupar(reservas, contactos) {
  const grupos = new Map();
  for (const r of reservas) {
    const clave = claveDe(r);
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(r);
  }
  return [...grupos].map(([clave, suyas]) => {
    const emails = new Set(suyas.map((r) => minusculas(r.email)).filter(Boolean));
    return {
      id: identificador(clave),
      clave,
      reservas: suyas.sort((a, b) => cuando(b).localeCompare(cuando(a))),
      emails,
      contactos: contactos.filter((c) => emails.has(minusculas(c.email))),
    };
  });
}

function resumir({ id, clave, reservas, contactos }, notas, ahora) {
  const porAlta = [...reservas].sort((a, b) => b.creada.localeCompare(a.creada)); // La última apuntada, primero.
  const ultimoDato = (campo) => porAlta.find((r) => r[campo])?.[campo] ?? '';
  const vivas = reservas.filter((r) => VIVAS.includes(r.estado));
  const contacto = contactos[0];
  return {
    id,
    nombre: porAlta[0].nombre,
    telefono: ultimoDato('telefono'),
    email: ultimoDato('email'),
    reservas: reservas.length,
    comensales: vivas.reduce((suma, r) => suma + r.comensales, 0),
    ultima: vivas.find((r) => momento(r) <= ahora)?.fecha ?? null,
    proxima: vivas.findLast((r) => momento(r) > ahora)?.fecha ?? null,
    cancelaciones: reservas.filter((r) => r.estado === 'cancelada' && !r.de_espera).length,
    no_presentados: reservas.filter((r) => r.asistencia === 'no_presentado').length,
    ...notaDe(notas, clave),
    cumple: contacto ? { dia: contacto.dia, mes: contacto.mes } : null,
    alta: ahoraEnElBar(new Date(porAlta[0].creada)).fecha,
  };
}

// La última reserva más reciente, primero. Quien todavía no ha venido se coloca por el día en que reservó.
export function listarClientes(reservas, contactos, notas, ahora) {
  const orden = (c) => c.ultima ?? c.alta;
  return agrupar(reservas, contactos)
    .map((g) => resumir(g, notas, ahora))
    .sort((a, b) => orden(b).localeCompare(orden(a)) || a.nombre.localeCompare(b.nombre, 'es'))
    .map(({ alta, ...cliente }) => cliente);
}

function buscarGrupo(reservas, contactos, id) {
  const grupo = agrupar(reservas, contactos).find((g) => g.id === id);
  if (!grupo) throw new ErrorDatos('Ese cliente ya no está en la lista.', { estado: 404 });
  return grupo;
}

export function verFicha(reservas, contactos, notas, id, ahora) {
  const grupo = buscarGrupo(reservas, contactos, id);
  const { alta, ...cliente } = resumir(grupo, notas, ahora);
  return {
    ...cliente,
    historial: grupo.reservas.map(({ codigo, consentimiento, telefono, email, ...r }) => r),
  };
}

// Guarda la nota y la marca de habitual de un cliente. Devuelve todas las notas.
export function anotarCliente(notas, reservas, id, datos) {
  exigirCampos(datos, ['nota', 'habitual']);
  if (typeof datos.habitual !== 'boolean') throw new ErrorDatos('Habitual: tiene que ser sí o no.', { campo: 'habitual' });
  const nota = textoLargo(datos.nota, { campo: 'nota', etiqueta: 'Nota', maximo: NOTA_MAXIMA });
  return ponerNota(notas, buscarGrupo(reservas, [], id).clave, { nota, habitual: datos.habitual });
}

export const quitarNota = (notas, clave) => ponerNota(notas, clave, SIN_NOTA);

// Qué hay que quitar para borrar a alguien. Una mesa aceptada que aún no ha pasado lo impide: el bar cuenta con ella.
export function prepararBorrado(reservas, contactos, id, ahora) {
  const grupo = buscarGrupo(reservas, contactos, id);
  const futuras = grupo.reservas.filter((r) => r.estado === 'aceptada' && momento(r) > ahora).reverse();
  if (futuras.length) {
    const dias = futuras.map((r) => `${fechaLarga(r.fecha)} a las ${r.hora}`).join(', ');
    throw new ErrorDatos(
      `No se puede borrar todavía: tiene ${futuras.length === 1 ? 'una reserva aceptada' : `${futuras.length} reservas aceptadas`} (${dias}). Cancélala${futuras.length === 1 ? '' : 's'} antes en Reservas.`,
      { estado: 409 },
    );
  }
  return {
    clave: grupo.clave, // La de su nota.
    reservas: grupo.reservas.map((r) => r.id),
    contactos: grupo.contactos.map((c) => c.id),
    telefonos: new Set(grupo.reservas.map((r) => normalizarTelefono(r.telefono)).filter(Boolean)),
    emails: grupo.emails,
  };
}

// Si un email guardado en la bandeja lleva datos de quien se borra. Los nuevos dicen de qué reserva o contacto son; en los
// que se guardaron antes de anotarlo se busca su teléfono o su email.
export function esCorreoDe({ para, texto, referencia }, { reservas, contactos, telefonos, emails }) {
  if (referencia) return reservas.includes(referencia) || contactos.includes(referencia);
  if (emails.has(minusculas(para))) return true;
  return texto.split(/[\s,;:<>()]+/).some((palabra) => emails.has(minusculas(palabra)))
    || texto.split('\n').some((linea) => telefonos.has(normalizarTelefono(linea)));
}

// ---------- CSV ----------
const COLUMNAS = [
  ['Nombre', (c) => c.nombre],
  ['Teléfono', (c) => c.telefono],
  ['Email', (c) => c.email],
  ['Reservas', (c) => c.reservas],
  ['Comensales', (c) => c.comensales],
  ['Última reserva', (c) => enCifras(c.ultima)],
  ['Próxima reserva', (c) => enCifras(c.proxima)],
  ['Cancelaciones', (c) => c.cancelaciones],
  ['No presentados', (c) => c.no_presentados],
  ['Habitual', (c) => (c.habitual ? 'Sí' : 'No')],
  ['Aviso de cumpleaños', (c) => (c.cumple ? `${c.cumple.dia} de ${MESES[c.cumple.mes - 1]}` : 'No')],
  ['Nota', (c) => c.nota],
];
const enCifras = (fecha) => (fecha ? fecha.split('-').reverse().join('/') : '');

// Una hoja de cálculo ejecuta lo que empieza por = + - @ (o un tabulador): el apóstrofo hace que lo trate como texto.
function celda(valor) {
  const texto = String(valor);
  const seguro = /^[=+\-@\t\r]/.test(texto) ? `'${texto}` : texto;
  return /[";\r\n]/.test(seguro) ? `"${seguro.replaceAll('"', '""')}"` : seguro;
}

// Con marca BOM y punto y coma: es lo que Excel en castellano abre bien con doble clic.
export function clientesEnCsv(clientes) {
  const filas = [COLUMNAS.map(([titulo]) => titulo), ...clientes.map((c) => COLUMNAS.map(([, leer]) => leer(c)))];
  return `\uFEFF${filas.map((fila) => fila.map(celda).join(';')).join('\r\n')}\r\n`;
}
