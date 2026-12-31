// Reglas de los ajustes del bar. Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP.
// Los públicos (contacto, bar, horario, idiomas, legal) pasan por el borrador y salen en la web al publicar.
// Los privados (avisos, reservas, telegram, mesas) valen desde que se guardan y nunca salen en la web.
import { TELEGRAM_INICIAL, validarTelegram } from './avisos.mjs';
import { frase } from './borradores.mjs';
import { ErrorDatos } from './errores.mjs';
import { CASTELLANO } from './idiomas.mjs';
import { IDIOMAS, TRADUCCIONES } from './idiomas/lista.mjs';
import { MESAS_INICIALES, validarMesas } from './mesas.mjs';
import { direccionEmail, exigirCampos, texto } from './validar.mjs';

export const PRIVADOS_INICIALES = {
  avisos: { mismos: true, telefono: '', email: '' },
  reservas: { admitir: true, aforo: 60 },
  telegram: TELEGRAM_INICIAL,
  mesas: MESAS_INICIALES,
};
export const LEGAL_INICIAL = { titular: '', nif: '', domicilio: '', email: '', registro: '' };

const AFORO_MAXIMO = 500;
const FIN_NOCHE = '06:00'; // Una cena puede cerrar pasada la medianoche, como muy tarde a esta hora.
export const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const NOMBRES_DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
const DIAS_SCHEMA = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SERVICIOS = ['comida', 'cena'];

// ---------- Validación ----------
function validarTelefono(valor, etiqueta) {
  const telefono = texto(valor, { campo: 'telefono', etiqueta, maximo: 25, obligatorio: true });
  const cifras = telefono.replace(/\D/g, '').length;
  if (!/^\+?\d[\d ]*$/.test(telefono) || cifras < 9 || cifras > 15) {
    throw new ErrorDatos(`${etiqueta}: solo cifras y espacios, con un + delante si hace falta. Entre 9 y 15 cifras.`, { campo: 'telefono' });
  }
  return telefono;
}

const validarEmail = (valor, etiqueta) => direccionEmail(valor, { etiqueta, obligatorio: true });

function validarContacto(datos) {
  exigirCampos(datos, ['telefono', 'email']);
  return { telefono: validarTelefono(datos.telefono, 'Teléfono'), email: validarEmail(datos.email, 'Email') };
}

function validarBar(datos) {
  exigirCampos(datos, ['nombre', 'calle', 'codigo_postal', 'localidad', 'provincia']);
  const leer = (campo, etiqueta, maximo) => texto(datos[campo], { campo, etiqueta, maximo, obligatorio: true });
  const bar = {
    nombre: leer('nombre', 'Nombre', 60),
    calle: leer('calle', 'Calle y número', 100),
    codigo_postal: leer('codigo_postal', 'Código postal', 10),
    localidad: leer('localidad', 'Localidad', 60),
    provincia: leer('provincia', 'Provincia', 60),
  };
  if (!/^\d{5}$/.test(bar.codigo_postal)) {
    throw new ErrorDatos('Código postal: tiene que tener 5 cifras.', { campo: 'codigo_postal' });
  }
  return bar;
}

// Un tramo es { abre, cierra }, o null si ese día no se abre en ese servicio.
function validarTramo(datos, dia, servicio) {
  if (datos === undefined || datos === null) return null;
  const lugar = { campo: `${DIAS[dia]}.${servicio}` };
  const nombre = `${NOMBRES_DIAS[dia]}, ${servicio}`;
  const etiqueta = nombre[0].toUpperCase() + nombre.slice(1);
  exigirCampos(datos, ['abre', 'cierra']);
  const { abre = '', cierra = '' } = datos;
  if (abre === '' && cierra === '') return null;
  if (abre === '' || cierra === '') throw new ErrorDatos(`${etiqueta}: faltan la hora de abrir o la de cerrar.`, lugar);
  for (const hora of [abre, cierra]) {
    if (typeof hora !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) {
      throw new ErrorDatos(`${etiqueta}: escribe las horas como 13:00.`, lugar);
    }
  }
  const pasaMedianoche = servicio === 'cena' && cierra < abre && cierra <= FIN_NOCHE;
  if (cierra <= abre && !pasaMedianoche) throw new ErrorDatos(`${etiqueta}: la hora de cerrar tiene que ser posterior a la de abrir.`, lugar);
  return { abre, cierra };
}

// Devuelve los siete días, o null si no se ha rellenado nada: entonces la web no enseña horario.
function validarHorario(datos) {
  exigirCampos(datos, DIAS);
  const horario = {};
  DIAS.forEach((dia, i) => {
    const valor = datos[dia] ?? {};
    exigirCampos(valor, ['cerrado', ...SERVICIOS]);
    const { cerrado = false, comida, cena } = valor;
    if (typeof cerrado !== 'boolean') throw new ErrorDatos('Cerrado: tiene que ser sí o no.', { campo: `${dia}.comida` });
    horario[dia] = cerrado
      ? { cerrado, comida: null, cena: null }
      : { cerrado, comida: validarTramo(comida, i, 'comida'), cena: validarTramo(cena, i, 'cena') };
  });
  return Object.values(horario).some((d) => d.cerrado || d.comida || d.cena) ? horario : null;
}

function validarAvisos(datos, previo) {
  exigirCampos(datos, ['mismos', 'telefono', 'email']);
  if (typeof datos.mismos !== 'boolean') throw new ErrorDatos('Usar los mismos: tiene que ser sí o no.', { campo: 'mismos' });
  if (datos.mismos) return { ...previo, mismos: true }; // Los propios se conservan por si se vuelve a ellos.
  return {
    mismos: false,
    telefono: validarTelefono(datos.telefono, 'Móvil del gestor'),
    email: validarEmail(datos.email, 'Email de avisos'),
  };
}

function validarReservas(datos) {
  exigirCampos(datos, ['admitir', 'aforo']);
  const { admitir, aforo } = datos;
  if (typeof admitir !== 'boolean') throw new ErrorDatos('Admitir reservas: tiene que ser sí o no.', { campo: 'admitir' });
  if (!Number.isInteger(aforo) || aforo < 1 || aforo > AFORO_MAXIMO) {
    throw new ErrorDatos(`Aforo: indica un número entero entre 1 y ${AFORO_MAXIMO}.`, { campo: 'aforo' });
  }
  return { admitir, aforo };
}

// { eu, en, fr }: si la web tiene su versión en ese idioma, en su carpeta. Apagada no existe: ni páginas, ni enlaces, ni línea en el
// desplegable. Cuando solo había euskera se guardaba como { euskera }.
export const idiomasAlDia = ({ euskera, ...idiomas } = {}) =>
  Object.fromEntries(TRADUCCIONES.map((codigo) => [codigo, idiomas[codigo] ?? (codigo === 'eu' && euskera) ?? false]));
function validarIdiomas(datos) {
  exigirCampos(datos, ['euskera', ...TRADUCCIONES]);
  const idiomas = idiomasAlDia(datos);
  const mal = TRADUCCIONES.find((codigo) => typeof idiomas[codigo] !== 'boolean');
  if (mal) throw new ErrorDatos(`Versión en ${IDIOMAS[mal].nombre}: tiene que ser sí o no.`, { campo: mal });
  return idiomas;
}

// La letra o la cifra final de un DNI, un NIE o un NIF de empresa: con ella se descubre un número mal copiado.
function nifCorrecto(nif) {
  const persona = /^([XYZ]?)(\d{7,8})([A-Z])$/.exec(nif);
  if (persona) {
    const [, letra, cifras, control] = persona;
    if (cifras.length !== (letra ? 7 : 8)) return false;
    return 'TRWAGMYFPDXBNJZSQVHLCKE'[Number(`${letra && 'XYZ'.indexOf(letra)}${cifras}`) % 23] === control;
  }
  const empresa = /^([A-HJNP-SUVW])(\d{7})([0-9A-J])$/.exec(nif);
  if (!empresa) return false;
  const suma = [...empresa[2]].reduce((total, c, i) => {
    const n = Number(c) * (i % 2 ? 1 : 2);
    return total + (n > 9 ? n - 9 : n);
  }, 0);
  const control = (10 - (suma % 10)) % 10;
  return [String(control), 'JABCDEFGHI'[control]].includes(empresa[3]);
}

// Quién está detrás de la web, para el aviso legal. Todo puede quedar vacío: entonces esa página no existe (faltaEnLegal).
function validarLegal(datos) {
  exigirCampos(datos, Object.keys(LEGAL_INICIAL));
  const leer = (campo, etiqueta, maximo) => texto(datos[campo], { campo, etiqueta, maximo });
  const nif = leer('nif', 'NIF', 20).toUpperCase().replace(/[\s.-]/g, '');
  if (nif && !nifCorrecto(nif)) throw new ErrorDatos('NIF: revísalo, la letra o el último número no corresponde.', { campo: 'nif' });
  return {
    titular: leer('titular', 'Titular', 120), nif, domicilio: leer('domicilio', 'Domicilio', 160),
    email: direccionEmail(datos.email, { etiqueta: 'Email legal' }), registro: leer('registro', 'Datos registrales', 200),
  };
}
const OBLIGATORIOS_LEGAL = { titular: 'el titular', nif: 'el NIF', domicilio: 'el domicilio' };
export const faltaEnLegal = (legal = LEGAL_INICIAL) => Object.keys(OBLIGATORIOS_LEGAL).filter((c) => !legal[c]).map((c) => OBLIGATORIOS_LEGAL[c]);

const PUBLICOS = { contacto: validarContacto, bar: validarBar, horario: validarHorario, idiomas: validarIdiomas, legal: validarLegal };
const PRIVADOS = { avisos: validarAvisos, reservas: validarReservas, telegram: validarTelegram, mesas: validarMesas };

export const esPublico = (bloque) => Object.hasOwn(PUBLICOS, bloque);

// Cambia un bloque y devuelve los ajustes completos; los que recibe no se tocan.
export const cambiarPublicos = (ajustes, bloque, datos) => ({ ...ajustes, [bloque]: PUBLICOS[bloque](datos) });
export const cambiarPrivados = (ajustes, bloque, datos) => ({ ...ajustes, [bloque]: PRIVADOS[bloque](datos, ajustes[bloque]) });

// Para comprobar ajustes.json, que también se puede editar a mano.
export function validarPublicos({ contacto, bar, horario, idiomas = {}, legal = LEGAL_INICIAL }) {
  return {
    contacto: validarContacto(contacto), bar: validarBar(bar), horario: validarHorario(horario ?? {}), idiomas: validarIdiomas(idiomas),
    legal: validarLegal(legal),
  };
}

// ---------- Lectura ----------
// Campos distintos entre el borrador y lo publicado ("contacto.telefono"...). El horario cuenta como uno.
export function ajustesCambiados(borrador, publicados) {
  const campos = ['contacto', 'bar', 'idiomas', 'legal'].flatMap((bloque) => Object.keys(borrador[bloque] ?? {})
    .filter((campo) => borrador[bloque][campo] !== publicados[bloque][campo])
    .map((campo) => `${bloque}.${campo}`));
  return JSON.stringify(borrador.horario) === JSON.stringify(publicados.horario) ? campos : [...campos, 'horario'];
}

const NOMBRES_CAMPOS = {
  'contacto.telefono': 'teléfono', 'contacto.email': 'email', 'bar.nombre': 'nombre del bar', 'bar.calle': 'calle',
  'bar.codigo_postal': 'código postal', 'bar.localidad': 'localidad', 'bar.provincia': 'provincia', horario: 'horario',
  ...Object.fromEntries(TRADUCCIONES.map((codigo) => [`idiomas.${codigo}`, `versión en ${IDIOMAS[codigo].nombre}`])), 'legal.titular': 'titular', 'legal.nif': 'NIF', 'legal.domicilio': 'domicilio del titular',
  'legal.email': 'email legal', 'legal.registro': 'datos registrales',
};
export const resumirAjustes = (borrador, publicados) =>
  [frase('Cambiaría', ajustesCambiados(borrador, publicados).map((c) => NOMBRES_CAMPOS[c] ?? c), { uno: 'un ajuste', varios: 'ajustes' })];

export const contactoAvisos = (privados, publicados) => (privados.avisos.mismos ? publicados.contacto : privados.avisos);

export const enmascararEmail = (email) => `${email[0]}***${email.slice(email.lastIndexOf('@'))}`;

export const direccionCorta = ({ calle, codigo_postal: cp, localidad }) => `${calle}, ${cp} ${localidad}`;
export const direccionCompleta = (bar) => `${direccionCorta(bar)}, ${bar.provincia}`;

// Días seguidos con las mismas horas, juntos: { dias, tramos, schema }. Un día sin horas sale como cerrado.
export function agruparHorario(horario, i = CASTELLANO) {
  if (!horario) return [];
  const grupos = [];
  DIAS.forEach((dia, n) => {
    const tramos = SERVICIOS.map((s) => horario[dia][s]).filter(Boolean);
    const ultimo = grupos.at(-1);
    if (ultimo && JSON.stringify(ultimo.tramos) === JSON.stringify(tramos)) ultimo.hasta = n;
    else grupos.push({ desde: n, hasta: n, tramos });
  });
  return grupos.map(({ desde, hasta, tramos }) => ({ dias: i.dias(desde, hasta), tramos, schema: DIAS_SCHEMA.slice(desde, hasta + 1) }));
}
