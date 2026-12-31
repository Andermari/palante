// Los idiomas de la web. Es el único sitio donde se enumeran: para añadir otro hacen falta una línea aquí, sus reglas en formas.mjs,
// su diccionario, sus emails y su lista de dudas, y ponerlos en idiomas.mjs, en emails.mjs y en dudas.mjs.
//
// El castellano es el idioma base: en él escribe el bar y de él salen los demás, que se encienden y se apagan en Ajustes.
//   nombre   como se dice en el panel
//   propio   como se llama a sí mismo: así sale en el desplegable de la cabecera
//   locale   el de las tarjetas para redes sociales
export const BASE = 'es';
export const IDIOMAS = {
  es: { nombre: 'castellano', propio: 'Castellano', locale: 'es_ES' },
  eu: { nombre: 'euskera', propio: 'Euskara', locale: 'eu_ES' },
  en: { nombre: 'inglés', propio: 'English', locale: 'en_GB' },
  fr: { nombre: 'francés', propio: 'Français', locale: 'fr_FR' },
};
export const CODIGOS = Object.keys(IDIOMAS);
export const TRADUCCIONES = CODIGOS.filter((codigo) => codigo !== BASE);
export const nombreIdioma = (codigo) => IDIOMAS[codigo].nombre;

// Los que tiene la web, siempre en el mismo orden y con el castellano delante. "idiomas" es el bloque de Ajustes: { eu, en, fr }.
export const encendidosEn = ({ idiomas }) => CODIGOS.filter((codigo) => codigo === BASE || idiomas[codigo]);

// La carpeta de sus páginas: el castellano está en la raíz de la web y los demás, en eu/, en/ y fr/.
export const carpetaDe = (codigo) => (codigo === BASE ? '' : `${codigo}/`);
