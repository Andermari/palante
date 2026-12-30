// Comprobaciones comunes. Sin ficheros ni red.
import { ErrorDatos } from './errores.mjs';
import { errorWeb } from './idiomas.mjs';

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

// Texto de varias líneas: unifica los saltos, quita los demás caracteres de control y deja como mucho una línea en blanco seguida.
export function textoLargo(valor, { campo, etiqueta, maximo, obligatorio = false }) {
  if (valor === undefined || valor === null) valor = '';
  if (typeof valor !== 'string') throw new ErrorDatos(`${etiqueta}: tiene que ser un texto.`, { campo });
  const limpio = valor
    .replace(/\r\n?|[\u2028\u2029]/g, '\n')
    .replace(/[^\P{Cc}\n]/gu, ' ')
    .replace(/ +$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (obligatorio && !limpio) throw new ErrorDatos(`${etiqueta}: es obligatorio.`, { campo });
  if (limpio.length > maximo) throw new ErrorDatos(`${etiqueta}: como máximo ${maximo} caracteres.`, { campo });
  return limpio;
}

export function direccionEmail(valor, { campo = 'email', etiqueta = 'Email', obligatorio = false } = {}) {
  const email = texto(valor, { campo, etiqueta, maximo: 120, obligatorio });
  if (email && !/^[a-z0-9_+-]+(\.[a-z0-9_+-]+)*@([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(email)) {
    throw new ErrorDatos(`${etiqueta}: escribe una dirección completa, como nombre@ejemplo.com.`, { campo, enIdioma: errorWeb('email_mal').enIdioma });
  }
  return email;
}

const PRECIO_MAXIMO = 999.99;
export function precioValido(precio, { campo, etiqueta }) {
  if (typeof precio !== 'number' || !Number.isFinite(precio) || precio <= 0 || precio > PRECIO_MAXIMO) {
    throw new ErrorDatos(`${etiqueta}: tiene que ser un número mayor que 0 y menor que 1000.`, { campo });
  }
  if (Math.abs(precio * 100 - Math.round(precio * 100)) > 1e-6) {
    throw new ErrorDatos(`${etiqueta}: como máximo dos decimales.`, { campo });
  }
  return Math.round(precio * 100) / 100;
}
