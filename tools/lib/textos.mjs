// Reglas de los textos de la página "Sobre nosotros". Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP.
// Pasan por el borrador y salen en la web al publicar. Las fotos no se cambian desde el panel.
import { ErrorDatos } from './errores.mjs';
import { exigirCampos, texto } from './validar.mjs';

const obligatorio = (valor, campo, etiqueta, maximo) => texto(valor, { campo, etiqueta, maximo, obligatorio: true });

const validarPresentacion = (valor) => obligatorio(valor, 'texto', 'Presentación', 400);

function validarBloque({ antetitulo, titulo, texto: cuerpo, visible }) {
  if (typeof visible !== 'boolean') throw new ErrorDatos('Mostrar este bloque: tiene que ser sí o no.', { campo: 'visible' });
  return {
    antetitulo: obligatorio(antetitulo, 'antetitulo', 'Antetítulo', 60),
    titulo: obligatorio(titulo, 'titulo', 'Título', 80),
    texto: obligatorio(cuerpo, 'texto', 'Texto', 400),
    visible,
  };
}

// Cada función devuelve los textos completos; los que recibe no se tocan.
export function cambiarPresentacion(textos, datos) {
  exigirCampos(datos, ['texto']);
  return { ...textos, presentacion: validarPresentacion(datos.texto) };
}

// "numero" empieza en 1, como en el panel.
export function cambiarBloque(textos, numero, datos) {
  if (!textos.bloques[numero - 1]) throw new ErrorDatos('Ese bloque no existe.', { estado: 404 });
  exigirCampos(datos, ['antetitulo', 'titulo', 'texto', 'visible']);
  const nuevo = validarBloque(datos);
  return { ...textos, bloques: textos.bloques.map((b, i) => (i === numero - 1 ? { ...b, ...nuevo } : b)) };
}

// Para comprobar textos.json, que también se puede editar a mano.
export const validarTextos = ({ presentacion, bloques }) => ({
  presentacion: validarPresentacion(presentacion),
  bloques: bloques.map((b) => ({ ...b, ...validarBloque(b) })),
});

// Tarjetas del panel distintas de lo publicado: "presentacion", "bloque1"... Cada una cuenta como un cambio.
export function textosCambiados(borrador, publicados) {
  const bloques = borrador.bloques
    .map((b, i) => (JSON.stringify(b) === JSON.stringify(publicados.bloques[i]) ? null : `bloque${i + 1}`))
    .filter(Boolean);
  return borrador.presentacion === publicados.presentacion ? bloques : ['presentacion', ...bloques];
}
