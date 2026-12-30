// Un texto que escribe el bar y su euskera. Solo recibe y devuelve datos.
//
// Es una cadena, si solo está en castellano, o { es, eu, de, revisado }:
//   de        huella del castellano del que se tradujo. Si el castellano cambia, deja de coincidir y el euskera vuelve a estar
//             pendiente de revisar, lo haya cambiado el panel o alguien a mano en el fichero
//   revisado  true si alguien del bar lo ha dado por bueno. Sin él está pendiente
import { createHash } from 'node:crypto';

export const huella = (texto) => createHash('sha256').update(texto).digest('hex').slice(0, 8);

export const enEs = (campo) => (typeof campo === 'string' ? campo : campo?.es ?? '');
const esObjeto = (valor) => valor !== null && typeof valor === 'object';

// Cambia el castellano y conserva el euskera, que pasa a pendiente porque "de" ya no coincide.
export const ponerEs = (previo, es) => (esObjeto(previo) ? { ...previo, es } : es);

// "validar" comprueba el castellano. El euskera se comprueba al guardarlo.
export function validarCampo(valor, validar) {
  if (!esObjeto(valor)) return validar(valor);
  return conEuskera(validar(valor.es), valor);
}
export const conEuskera = (es, { eu, de, revisado }) =>
  ({ es, ...(eu && { eu: String(eu), de, ...(revisado === true && { revisado }) }) });

export function situacionDe(campo) {
  const es = enEs(campo);
  const eu = (esObjeto(campo) && campo.eu) || '';
  const cambiado = Boolean(eu) && campo.de !== huella(es);
  return { es, eu, cambiado, revisado: Boolean(eu) && campo.revisado === true && !cambiado };
}

// Los mismos datos, solo con el castellano: para comparar lo que cambia el resto del panel sin contar las traducciones.
export function soloEs(valor) {
  if (Array.isArray(valor)) return valor.map(soloEs);
  if (!esObjeto(valor)) return valor;
  if (typeof valor.es === 'string') return valor.es;
  return Object.fromEntries(Object.entries(valor).map(([clave, v]) => [clave, soloEs(v)]));
}
