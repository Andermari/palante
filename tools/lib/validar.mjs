// Comprobaciones comunes a la carta y a las reservas. Sin ficheros ni red.
import { ErrorDatos } from './errores.mjs';

export function exigirCampos(datos, permitidos) {
  if (datos === null || typeof datos !== 'object' || Array.isArray(datos)) {
    throw new ErrorDatos('Los datos enviados no tienen el formato esperado.');
  }
  const sobra = Object.keys(datos).find((clave) => !permitidos.includes(clave));
  if (sobra !== undefined) throw new ErrorDatos(`Campo no admitido: ${sobra.slice(0, 40)}.`);
}

// Texto en una línea: quita caracteres de control y espacios repetidos.
export function texto(valor, { campo, etiqueta, maximo, obligatorio = false }) {
  if (valor === undefined || valor === null) valor = '';
  if (typeof valor !== 'string') throw new ErrorDatos(`${etiqueta}: tiene que ser un texto.`, { campo });
  const limpio = valor.replace(/[\p{Cc}\s]+/gu, ' ').trim();
  if (obligatorio && !limpio) throw new ErrorDatos(`${etiqueta}: es obligatorio.`, { campo });
  if (limpio.length > maximo) throw new ErrorDatos(`${etiqueta}: como máximo ${maximo} caracteres.`, { campo });
  return limpio;
}
