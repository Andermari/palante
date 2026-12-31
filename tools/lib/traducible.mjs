// Un texto que escribe el bar y sus traducciones. Solo recibe y devuelve datos.
//
// Es una cadena, si solo está en castellano, o { es, eu: { texto, de, revisado }, en: { ... }, fr: { ... } }:
//   de        huella del castellano del que se tradujo. Si el castellano cambia, deja de coincidir y la traducción vuelve a estar
//             pendiente de revisar, lo haya cambiado el panel o alguien a mano en el fichero
//   revisado  true si alguien del bar la ha dado por buena. Sin él está pendiente
// Antes solo había euskera y se guardaba como { es, eu: 'texto', de, revisado }. Se sigue leyendo; se guarda siempre como arriba.
import { createHash } from 'node:crypto';
import { BASE, TRADUCCIONES } from './idiomas/lista.mjs';

export const huella = (texto) => createHash('sha256').update(texto).digest('hex').slice(0, 8);

export const enEs = (campo) => (typeof campo === 'string' ? campo : campo?.es ?? '');
const esObjeto = (valor) => valor !== null && typeof valor === 'object';

// { texto, de, revisado } en un idioma; sin traducir, un objeto vacío.
const NINGUNA = {};
export function traduccionDe(campo, codigo) {
  const valor = codigo !== BASE && esObjeto(campo) ? campo[codigo] : undefined;
  if (typeof valor === 'string') return valor ? { texto: valor, de: campo.de, revisado: campo.revisado } : NINGUNA; // La forma antigua.
  return valor?.texto ? valor : NINGUNA;
}

// Cambia el castellano y conserva las traducciones, que pasan a pendientes porque su "de" ya no coincide.
export const ponerEs = (previo, es) => (esObjeto(previo) ? { ...previo, es } : es);

// Solo las traducciones de un texto, siempre en el mismo orden y con los mismos campos: { eu: {...}, en: {...} }.
export const traduccionesDe = (campo) => Object.fromEntries(TRADUCCIONES.flatMap((codigo) => {
  const { texto, de, revisado } = traduccionDe(campo, codigo);
  return texto ? [[codigo, { texto: String(texto), de, ...(revisado === true && { revisado }) }]] : [];
}));
// Cambia la de un idioma y deja las demás. Con el texto vacío, la quita.
export const ponerTraduccion = (campo, codigo, traduccion) => traduccionesDe({ ...traduccionesDe(campo), [codigo]: traduccion });

// "validar" comprueba el castellano. Las traducciones se comprueban al guardarlas.
export const validarCampo = (valor, validar) => (esObjeto(valor) ? { es: validar(valor.es), ...traduccionesDe(valor) } : validar(valor));

export function situacionDe(campo, codigo) {
  const es = enEs(campo);
  const { texto = '', de, revisado } = traduccionDe(campo, codigo);
  const cambiado = Boolean(texto) && de !== huella(es);
  return { es, texto, cambiado, revisado: Boolean(texto) && revisado === true && !cambiado };
}

// Aplica una función a cada texto con traducciones de unos datos, estén donde estén, y deja lo demás igual.
function enCadaTexto(valor, cambiar) {
  if (Array.isArray(valor)) return valor.map((v) => enCadaTexto(v, cambiar));
  if (!esObjeto(valor)) return valor;
  if (typeof valor.es === 'string') return cambiar(valor);
  return Object.fromEntries(Object.entries(valor).map(([clave, v]) => [clave, enCadaTexto(v, cambiar)]));
}
// Los mismos datos, solo con el castellano: para comparar lo que cambia el resto del panel sin contar las traducciones.
export const soloEs = (datos) => enCadaTexto(datos, (campo) => campo.es);
// Los mismos datos con todos sus textos en la forma de ahora.
export const alDia = (datos) => enCadaTexto(datos, (campo) => ({ es: campo.es, ...traduccionesDe(campo) }));
