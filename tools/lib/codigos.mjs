// Códigos secretos de los enlaces de los emails (cancelar una reserva, darse de baja del aviso de cumpleaños).
// node:crypto existe también en Cloudflare Workers, con la opción nodejs_compat.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export const nuevoCodigo = () => randomBytes(32).toString('base64url');

const huella = (texto) => createHash('sha256').update(texto).digest();

// Busca el elemento de la lista que tiene ese código. Un código mal formado y uno que no existe hacen el mismo
// trabajo: se recorre siempre la lista entera, sin parar al encontrarlo, para que el tiempo no dé pistas.
export function buscarPorCodigo(lista, codigo) {
  const buscada = huella(codigo);
  let encontrado = null;
  for (const elemento of lista) {
    if (timingSafeEqual(huella(elemento.codigo ?? ''), buscada) && elemento.codigo) encontrado = elemento;
  }
  return encontrado;
}
