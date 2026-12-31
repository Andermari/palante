// Reglas de los textos de la página "Sobre nosotros". Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP.
// Pasan por el borrador y salen en la web al publicar. La foto de cada bloque se elige entre las de la galería.
// Aquí se cambia el castellano; sus traducciones (traducible.mjs), en traducciones.mjs.
import { frase } from './borradores.mjs';
import { ErrorDatos } from './errores.mjs';
import { enEs, ponerEs, soloEs, validarCampo } from './traducible.mjs';
import { exigirCampos, texto } from './validar.mjs';

const obligatorio = (valor, campo, etiqueta, maximo) => validarCampo(valor, (es) => texto(es, { campo, etiqueta, maximo, obligatorio: true }));

const validarPresentacion = (valor) => obligatorio(valor, 'texto', 'Presentación', 400);

function validarBloque({ imagen, imagen_alt: alt, antetitulo, titulo, texto: cuerpo, visible }) {
  if (typeof visible !== 'boolean') throw new ErrorDatos('Mostrar este bloque: tiene que ser sí o no.', { campo: 'visible' });
  if (visible && !imagen) throw new ErrorDatos('Foto: un bloque que se ve en la web tiene que llevar una.', { campo: 'foto' });
  return {
    imagen,
    imagen_alt: validarCampo(alt, (es) => texto(es, { campo: 'imagen_alt', etiqueta: 'Descripción de la foto', maximo: 140 })),
    antetitulo: obligatorio(antetitulo, 'antetitulo', 'Antetítulo', 60),
    titulo: obligatorio(titulo, 'titulo', 'Título', 80),
    texto: obligatorio(cuerpo, 'texto', 'Texto', 400),
    visible,
  };
}

// Cada función devuelve los textos completos; los que recibe no se tocan.
export function cambiarPresentacion(textos, datos) {
  exigirCampos(datos, ['texto']);
  return { ...textos, presentacion: validarPresentacion(ponerEs(textos.presentacion, datos.texto)) };
}

// "numero" empieza en 1, como en el panel. "foto", si se cambia, es una de la galería; sin ella, sigue la que había.
export function cambiarBloque(textos, numero, { foto: _, ...datos }, foto) {
  if (!textos.bloques[numero - 1]) throw new ErrorDatos('Ese bloque no existe.', { estado: 404 });
  exigirCampos(datos, ['imagen_alt', 'antetitulo', 'titulo', 'texto', 'visible']);
  return {
    ...textos,
    bloques: textos.bloques.map((b, i) => (i === numero - 1 ? { ...b, ...validarBloque(cambiar(b, datos, foto)) } : b)),
  };
}
function cambiar(b, { imagen_alt: alt, visible, ...textos }, foto) {
  const nuevos = Object.fromEntries(Object.entries(textos).map(([campo, es]) => [campo, ponerEs(b[campo], es)]));
  const otraFoto = foto && foto.imagen !== b.imagen;
  return {
    ...b, ...nuevos,
    ...(visible !== undefined && { visible }),
    imagen: foto?.imagen ?? b.imagen,
    imagen_alt: otraFoto ? descripcionDe(foto, alt) : alt === undefined ? b.imagen_alt : ponerEs(b.imagen_alt, alt),
  };
}

// Al elegir otra foto, su descripción viene con sus traducciones, si no se ha escrito otra. El de la foto de antes no vale.
export const descripcionDe = (foto, es) => (es === undefined || es === enEs(foto.descripcion) ? foto.descripcion : es);

// Para comprobar textos.json, que también se puede editar a mano.
export const validarTextos = ({ presentacion, bloques }) => ({
  presentacion: validarPresentacion(presentacion),
  bloques: bloques.map((b) => ({ ...b, ...validarBloque(b) })),
});

// Tarjetas del panel distintas de lo publicado: "presentacion", "bloque1"... Cada una cuenta como un cambio. Las traducciones no cuentan aquí.
export function textosCambiados(borrador, publicados) {
  const bloques = borrador.bloques
    .map((b, i) => (JSON.stringify(soloEs(b)) === JSON.stringify(soloEs(publicados.bloques[i])) ? null : `bloque${i + 1}`))
    .filter(Boolean);
  return enEs(borrador.presentacion) === enEs(publicados.presentacion) ? bloques : ['presentacion', ...bloques];
}

export const textosUsanFoto = (textos, imagen) => textos.bloques.some((b) => b.imagen === imagen);

// Los bloques que usan una foto que va a desaparecer vuelven a la publicada.
export const textosSinFotos = (borrador, publicados, perdidas) => ({
  ...borrador,
  bloques: borrador.bloques.map((b, i) => {
    if (!perdidas.includes(b.imagen)) return b;
    const { imagen, imagen_alt: alt } = publicados.bloques[i];
    return { ...b, imagen, imagen_alt: alt };
  }),
});

const NOMBRES = { presentacion: 'Presentación', bloque1: 'Bloque 1', bloque2: 'Bloque 2', bloque3: 'Bloque 3' };
export const resumirTextos = (borrador, publicados) =>
  [frase('Cambiaría', textosCambiados(borrador, publicados).map((t) => NOMBRES[t] ?? t), { uno: 'un texto', varios: 'textos' })];
