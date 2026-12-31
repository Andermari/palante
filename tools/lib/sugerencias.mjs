// Fuera de carta: sugerencias que caducan solas. Solo recibe y devuelve datos.
//
// Valen al guardar, como los cierres: no pasan por Publicar ni cuentan como cambios. Cada una es
//   { id, nombre, descripcion, precio, alergenos, revisado, desde, hasta, dias, creada }
//   nombre y descripcion   como los de un plato: en castellano o con sus traducciones (traducible.mjs)
//   desde, hasta           días en los que se ofrece, los dos incluidos. "hasta" null: sin fecha de fin
//   dias                   null, todos los días; o cuáles, de 0 (lunes) a 6 (domingo)
//   retirada, retirada_el  true y qué día, si el bar la quitó antes de que caducara
import { ALERGENOS, estaRevisado, ponerAlergenos, validarAlergenos } from './carta.mjs';
import { ErrorDatos } from './errores.mjs';
import { ahoraEnElBar, diaDeLaSemana, sumarDias } from './fechas.mjs';
import { comprobarFecha } from './reservas.mjs';
import { enEs, ponerEs } from './traducible.mjs';
import { exigirCampos, precioValido, texto } from './validar.mjs';

export const MAXIMO_ACTIVAS = 12;
const ANTERIORES_GUARDADAS = 40; // Las más antiguas se olvidan.
const DIAS_VISTA = 365;
const CAMPOS = ['nombre', 'descripcion', 'precio', 'alergenos', 'revisado', 'cuando', 'hasta', 'dias'];

// ---------- Vigencia ----------
// "fecha" es un día en el reloj del bar: a medianoche de Madrid cambia, y con él lo que se ofrece.
export const seOfrece = ({ desde, hasta, dias, retirada }, fecha) =>
  !retirada && fecha >= desde && (!hasta || fecha <= hasta) && (!dias || dias.includes(diaDeLaSemana(fecha)));
export const vigentes = (sugerencias, fecha) => sugerencias.filter((s) => seOfrece(s, fecha));

// El primer día, de "fecha" en adelante, en que se ofrece; null si ya no vuelve.
export function proximoDia(sugerencia, fecha) {
  const primero = fecha > sugerencia.desde ? fecha : sugerencia.desde;
  for (let i = 0; i < 7; i += 1) if (seOfrece(sugerencia, sumarDias(primero, i))) return sumarDias(primero, i);
  return null;
}
export const activas = (sugerencias, fecha) => sugerencias.filter((s) => proximoDia(s, fecha));

// "cuando" es "hoy", "hasta" (con su fecha) o "dias" (con cuáles y, si se quiere, fecha de fin). Siempre empieza hoy.
function leerVigencia({ cuando, hasta, dias }, hoy) {
  if (cuando === 'hoy') return { desde: hoy, hasta: hoy, dias: null };
  if (!['hasta', 'dias'].includes(cuando)) throw new ErrorDatos('Elige cuándo se ofrece: solo hoy, hasta un día o algunos días de la semana.', { campo: 'cuando' });
  const fin = cuando === 'dias' && !hasta ? null : comprobarFecha(hasta, { campo: 'hasta', etiqueta: 'Hasta' });
  if (fin && fin < hoy) throw new ErrorDatos('Hasta: no puede ser anterior a hoy.', { campo: 'hasta' });
  if (fin && fin > sumarDias(hoy, DIAS_VISTA)) throw new ErrorDatos('Hasta: como máximo, dentro de un año.', { campo: 'hasta' });
  if (cuando === 'hasta') return { desde: hoy, hasta: fin, dias: null };
  if (!Array.isArray(dias) || !dias.length || dias.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) {
    throw new ErrorDatos('Marca al menos un día de la semana.', { campo: 'dias' });
  }
  const vigencia = { desde: hoy, hasta: fin, dias: [0, 1, 2, 3, 4, 5, 6].filter((d) => dias.includes(d)) };
  if (!proximoDia(vigencia, hoy)) throw new ErrorDatos('Ninguno de esos días cae antes de la fecha de fin.', { campo: 'hasta' });
  return vigencia;
}

// ---------- Cambios. Cada función devuelve la lista nueva; la que recibe no se toca. ----------
export function buscarSugerencia(sugerencias, id) {
  const sugerencia = sugerencias.find((s) => s.id === id);
  if (!sugerencia) throw new ErrorDatos('Esa sugerencia ya no está.', { estado: 404 });
  return sugerencia;
}

function componer(datos, previa, { id, instante }) {
  exigirCampos(datos, CAMPOS);
  const limpio = {
    nombre: texto(datos.nombre, { campo: 'nombre', etiqueta: 'Nombre', maximo: 80, obligatorio: true }),
    descripcion: texto(datos.descripcion, { campo: 'descripcion', etiqueta: 'Descripción', maximo: 200 }),
    precio: precioValido(datos.precio, { campo: 'precio', etiqueta: 'Precio' }),
    ...validarAlergenos({ alergenos: [], revisado: false, ...datos }),
    ...leerVigencia(datos, ahoraEnElBar(instante).fecha),
  };
  const { revisado, retirada, retirada_el: _, ...anterior } = previa ?? {};
  return ponerAlergenos({
    ...anterior, id, nombre: ponerEs(previa?.nombre, limpio.nombre), descripcion: ponerEs(previa?.descripcion, limpio.descripcion),
    precio: limpio.precio, alergenos: limpio.alergenos, desde: limpio.desde, hasta: limpio.hasta, dias: limpio.dias,
    creada: previa?.creada ?? instante.toISOString(),
  }, limpio);
}

// Pone una sugerencia nueva al final, o la que ya estaba en su sitio, y comprueba que no haya demasiadas a la vez.
function poner(sugerencias, nueva, instante) {
  const { fecha } = ahoraEnElBar(instante);
  const lista = sugerencias.some((s) => s.id === nueva.id) ? sugerencias.map((s) => (s.id === nueva.id ? nueva : s)) : [...sugerencias, nueva];
  if (activas(lista, fecha).length > MAXIMO_ACTIVAS) {
    throw new ErrorDatos(`Puede haber ${MAXIMO_ACTIVAS} sugerencias a la vez. Retira alguna antes.`, { estado: 409 });
  }
  return podar(lista, fecha);
}

const terminada = (s) => s.retirada_el ?? s.hasta ?? s.desde;
function podar(lista, fecha) {
  const pasadas = lista.filter((s) => !proximoDia(s, fecha)).sort((a, b) => terminada(b).localeCompare(terminada(a)));
  const sobran = new Set(pasadas.slice(ANTERIORES_GUARDADAS).map((s) => s.id));
  return sobran.size ? lista.filter((s) => !sobran.has(s.id)) : lista;
}

export const anadirSugerencia = (sugerencias, datos, { id, instante }) => poner(sugerencias, componer(datos, null, { id, instante }), instante);
export const cambiarSugerencia = (sugerencias, id, datos, instante) =>
  poner(sugerencias, componer(datos, buscarSugerencia(sugerencias, id), { id, instante }), instante);

// Una que ya pasó, otra vez, solo por hoy: con sus textos, su precio y sus alérgenos. Va al final, como una recién escrita.
export function repetirSugerencia(sugerencias, id, instante) {
  const { retirada, retirada_el: _, ...previa } = buscarSugerencia(sugerencias, id);
  const { fecha } = ahoraEnElBar(instante);
  if (seOfrece({ ...previa, retirada }, fecha)) throw new ErrorDatos('Esa sugerencia ya se ofrece hoy.', { estado: 409 });
  if (!retirada && proximoDia(previa, fecha)) throw new ErrorDatos('Esa sugerencia sigue en pie para otros días. Cámbiala con "Editar".', { estado: 409 });
  return poner(sugerencias.filter((s) => s.id !== id), { ...previa, desde: fecha, hasta: fecha, dias: null }, instante);
}

// Se ha acabado: deja de verse y pasa a las anteriores.
export function retirarSugerencia(sugerencias, id, instante) {
  const sugerencia = buscarSugerencia(sugerencias, id);
  const { fecha } = ahoraEnElBar(instante);
  if (!proximoDia(sugerencia, fecha)) return sugerencias;
  return podar(sugerencias.map((s) => (s === sugerencia ? { ...s, retirada: true, retirada_el: fecha } : s)), fecha);
}

export const borrarSugerencia = (sugerencias, id) => {
  buscarSugerencia(sugerencias, id);
  return sugerencias.filter((s) => s.id !== id);
};

// ---------- Para el panel ----------
export function verSugerencias(sugerencias, instante) {
  const { fecha } = ahoraEnElBar(instante);
  const vistas = sugerencias.map((s) => ({
    id: s.id, nombre: enEs(s.nombre), descripcion: enEs(s.descripcion), precio: s.precio, alergenos: s.alergenos, revisado: estaRevisado(s),
    desde: s.desde, hasta: s.hasta, dias: s.dias, cuando: s.dias ? 'dias' : s.desde === s.hasta ? 'hoy' : 'hasta',
    hoy: seOfrece(s, fecha), proxima: proximoDia(s, fecha), terminada: terminada(s),
  }));
  return {
    fecha,
    maximo: MAXIMO_ACTIVAS,
    alergenos: ALERGENOS,
    hoy: vistas.filter((s) => s.hoy),
    proximas: vistas.filter((s) => !s.hoy && s.proxima).sort((a, b) => a.proxima.localeCompare(b.proxima)),
    anteriores: vistas.filter((s) => !s.proxima).sort((a, b) => b.terminada.localeCompare(a.terminada)),
  };
}
