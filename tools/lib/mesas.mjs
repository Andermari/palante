// Reglas de los códigos QR de las mesas: qué se guarda en Ajustes y qué lleva cada tarjeta. Solo recibe y devuelve datos.
import { ErrorDatos } from './errores.mjs';
import { exigirCampos, texto } from './validar.mjs';

export const MESAS_INICIALES = { direccion: '', numero: null, nombres: {} };
const MESAS_MAXIMAS = 80;
const DIRECCION_MAXIMA = 150; // Con lo que se le añade, el código sigue siendo fácil de leer.
const NOMBRE_MAXIMO = 24;

// La dirección con la que se entra en la web desde un móvil. Se guarda sin la barra del final.
function validarDireccion(valor) {
  const campo = 'direccion';
  const escrita = texto(valor, { campo, etiqueta: 'Dirección pública', maximo: DIRECCION_MAXIMA });
  if (!escrita) return '';
  const mal = (mensaje) => new ErrorDatos(`Dirección pública: ${mensaje}`, { campo });
  let url;
  try {
    url = new URL(escrita);
  } catch {
    throw mal('escríbela entera, como https://www.ejemplo.com.');
  }
  if (!['http:', 'https:'].includes(url.protocol)) throw mal('tiene que empezar por https://.');
  if (url.username || url.password || url.search || url.hash) throw mal('solo la dirección de la portada, sin nada detrás.');
  if (/^(localhost|127\.|0\.0\.0\.0|\[)/.test(url.hostname)) throw mal('esa solo funciona en este ordenador. Hace falta la de internet.');
  if (!url.hostname.includes('.')) throw mal('escríbela entera, como https://www.ejemplo.com.');
  const limpia = `${url.origin}${url.pathname.replace(/(index\.html)?$/, '').replace(/\/+$/, '')}`;
  if (limpia.length > DIRECCION_MAXIMA) throw mal(`como máximo ${DIRECCION_MAXIMA} caracteres.`);
  return limpia;
}

// "nombres" es { 12: 'Terraza 1' }: solo las mesas que tienen uno. Los de las que ya no caben se olvidan.
export function validarMesas(datos) {
  exigirCampos(datos, Object.keys(MESAS_INICIALES));
  const { numero, nombres = {} } = datos;
  if (numero !== null && (!Number.isInteger(numero) || numero < 1 || numero > MESAS_MAXIMAS)) {
    throw new ErrorDatos(`Número de mesas: indica un número entero entre 1 y ${MESAS_MAXIMAS}.`, { campo: 'numero' });
  }
  if (nombres === null || typeof nombres !== 'object' || Array.isArray(nombres) || Object.keys(nombres).some((n) => !/^[1-9]\d?$/.test(n))) {
    throw new ErrorDatos('Nombres de las mesas: no tienen el formato esperado.', { campo: 'nombres' });
  }
  const limpios = Object.entries(nombres)
    .map(([mesa, nombre]) => [mesa, texto(nombre, { campo: 'nombres', etiqueta: `Nombre de la mesa ${mesa}`, maximo: NOMBRE_MAXIMO })])
    .filter(([mesa, nombre]) => nombre && Number(mesa) <= (numero ?? 0));
  return { direccion: validarDireccion(datos.direccion), numero, nombres: Object.fromEntries(limpios) };
}

// Lo que falta para poder hacer los códigos, para decirlo en el panel; o null.
export function faltaParaQr({ direccion, numero }) {
  if (!direccion) return 'Falta la dirección pública de la web. Sin ella, los códigos no sabrían a qué página llevar.';
  return numero ? null : 'Falta decir cuántas mesas hay.';
}

// { numero, nombre, url } de cada mesa. "nombre" va vacío si no tiene uno propio: entonces es "Mesa 7", en cada idioma.
export function tarjetasDeMesas(mesas) {
  const falta = faltaParaQr(mesas);
  if (falta) throw new ErrorDatos(falta, { estado: 409 });
  return Array.from({ length: mesas.numero }, (_, i) => i + 1)
    .map((numero) => ({ numero, nombre: mesas.nombres[numero] ?? '', url: `${mesas.direccion}/carta.html?mesa=${numero}` }));
}
