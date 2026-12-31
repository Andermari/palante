// Reglas de la galería de fotos. Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP.
// Pasan por el borrador y salen en la web al publicar.
//
// La galería es { fotos, solo_secciones, subidas }:
//   fotos            las de la página Galería, en su orden
//   solo_secciones   las que no salen en la Galería, pero se pueden elegir en la carta y en las demás páginas
//   subidas          ficheros que ha creado el panel: los únicos que el panel puede borrar del disco
import { frase } from './borradores.mjs';
import { enLinea } from './carta.mjs';
import { ErrorDatos } from './errores.mjs';
import { leerImagen } from './imagen.mjs';
import { enEs, ponerEs, validarCampo } from './traducible.mjs';
import { exigirCampos, texto } from './validar.mjs';

export const MAXIMO_FOTOS = 80;
export const GRANDE = { nombre: 'La foto', lado: 1600, peso: 2 * 1024 * 1024 };
export const MINIATURA = { nombre: 'La miniatura', lado: 480, peso: 300 * 1024 };
const CARPETA = 'img/galeria/';

const todas = ({ fotos, solo_secciones: otras }) => [...fotos, ...otras];
const ficherosDe = ({ imagen, miniatura }) => [imagen, miniatura];

// ---------- Validación ----------
const validarDescripcion = (valor) =>
  validarCampo(valor, (es) => texto(es, { campo: 'descripcion', etiqueta: 'Descripción de la foto', maximo: 140 }));

function validarFoto(foto) {
  const esRuta = (r) => typeof r === 'string' && /^img\/[\w-]+(\/[\w-]+)*\.(webp|jpe?g)$/i.test(r);
  const esMedida = (n) => Number.isInteger(n) && n > 0;
  if (typeof foto?.id !== 'string' || !foto.id || !ficherosDe(foto).every(esRuta)
    || ![foto.ancho, foto.alto, foto.miniatura_ancho, foto.miniatura_alto].every(esMedida)) {
    throw new Error(`web/data/galeria.json: la foto "${foto?.id}" no está bien escrita.`);
  }
  return { ...foto, descripcion: validarDescripcion(foto.descripcion) };
}

// Para comprobar galeria.json, que también se puede editar a mano.
export function validarGaleria({ fotos, solo_secciones: otras = [], subidas = [] }) {
  const galeria = { fotos: fotos.map(validarFoto), solo_secciones: otras.map(validarFoto), subidas };
  const ids = todas(galeria).map((f) => f.id);
  const repetida = ids.find((id, i) => ids.indexOf(id) !== i);
  if (repetida !== undefined) throw new Error(`web/data/galeria.json: la foto "${repetida}" está dos veces.`);
  return galeria;
}

// "limite" es GRANDE o MINIATURA. Las medidas y el tipo salen del propio fichero, no de lo que diga quien lo envía.
export function revisarFichero(bytes, limite) {
  if (bytes.length > limite.peso) throw new ErrorDatos(`${limite.nombre} ocupa demasiado.`, { estado: 413 });
  const datos = leerImagen(bytes);
  if (!datos) throw new ErrorDatos(`${limite.nombre} no es un WebP o un JPEG válido.`);
  if (Math.max(datos.ancho, datos.alto) > limite.lado) {
    throw new ErrorDatos(`${limite.nombre} tiene que medir como máximo ${limite.lado} píxeles de lado.`);
  }
  return datos;
}

// ---------- Lectura ----------
export function buscarFoto(galeria, id) {
  const foto = todas(galeria).find((f) => f.id === id);
  if (!foto) throw new ErrorDatos('Esa foto ya no existe.', { estado: 404 });
  return foto;
}

function buscarEnGaleria(galeria, id) {
  const foto = galeria.fotos.find((f) => f.id === id);
  if (!foto) throw new ErrorDatos('Esa foto ya no está en la galería.', { estado: 404 });
  return foto;
}

// Lo que el panel necesita para pintar la pestaña. "carta" y "textos" son los borradores.
export function vistaGaleria(galeria, publicada, carta, textos) {
  const antes = new Set(publicada.fotos.map((f) => f.id));
  const resumir = ({ id, miniatura, descripcion }) => ({ id, miniatura, descripcion: enEs(descripcion) });
  return {
    fotos: galeria.fotos.map((f) => ({ ...resumir(f), nueva: !antes.has(f.id) })),
    solo_secciones: galeria.solo_secciones.map(resumir),
    secciones: carta.categorias.map(({ id, nombre, imagen }) => {
      const foto = imagen ? todas(galeria).find((f) => f.imagen === imagen) : null;
      // Una foto puesta a mano en carta.json puede no estar en la galería: se enseña igualmente.
      return { id, nombre: nombre.es, foto: foto?.id ?? null, miniatura: foto?.miniatura ?? imagen ?? null };
    }),
    bloques: fotosDeBloques(galeria, textos),
  };
}

// Qué foto de la galería es un fichero. Una puesta a mano en los datos puede no estar: se enseña igualmente.
export function fotoDeImagen(galeria, imagen) {
  const foto = imagen ? todas(galeria).find((f) => f.imagen === imagen) : null;
  return { foto: foto?.id ?? null, miniatura: foto?.miniatura ?? imagen ?? null };
}

// La foto de cada bloque de "Sobre nosotros", en su orden.
export const fotosDeBloques = (galeria, { bloques }) => bloques.map(({ imagen }) => fotoDeImagen(galeria, imagen));

// Diferencias del borrador respecto a lo publicado. Mover fotos cuenta como un solo cambio.
export function contarCambiosGaleria(borrador, publicada) {
  const antes = new Map(publicada.fotos.map((f) => [f.id, f]));
  const ahora = new Set(borrador.fotos.map((f) => f.id));
  const siguen = borrador.fotos.filter((f) => antes.has(f.id));
  const ordenAntes = publicada.fotos.filter((f) => ahora.has(f.id));
  const cambios = {
    fotos_anadidas: borrador.fotos.length - siguen.length,
    fotos_borradas: publicada.fotos.length - siguen.length,
    descripciones: siguen.filter((f) => enEs(f.descripcion) !== enEs(antes.get(f.id).descripcion)).length,
    orden_fotos: siguen.some((f, i) => f.id !== ordenAntes[i].id) ? 1 : 0,
  };
  return { ...cambios, total: Object.values(cambios).reduce((a, b) => a + b, 0) };
}

const nombreFoto = ({ descripcion }) => enEs(descripcion) || 'sin descripción';
export function resumirGaleria(borrador, publicada) {
  const antes = new Map(publicada.fotos.map((f) => [f.id, f]));
  const ahora = new Set(borrador.fotos.map((f) => f.id));
  const nombres = (fotos) => fotos.map(nombreFoto);
  const foto = { uno: 'una foto', varios: 'fotos' };
  return [
    frase('Quitaría', nombres(publicada.fotos.filter((f) => !ahora.has(f.id))), foto),
    frase('Añadiría', nombres(borrador.fotos.filter((f) => !antes.has(f.id))), foto),
    frase('Cambiaría la descripción de', nombres(borrador.fotos.filter((f) => antes.has(f.id) && enEs(antes.get(f.id).descripcion) !== enEs(f.descripcion))), foto),
    contarCambiosGaleria(borrador, publicada).orden_fotos ? 'Cambiaría el orden de las fotos.' : null,
  ];
}

// ---------- Cambios. Cada función devuelve una galería nueva; la que recibe no se toca. ----------
export function comprobarHueco({ fotos }) {
  if (fotos.length >= MAXIMO_FOTOS) {
    throw new ErrorDatos(`La galería está llena: caben ${MAXIMO_FOTOS} fotos. Borra alguna antes de añadir más.`, { estado: 409 });
  }
}

// "clave" es un texto aleatorio que pone el servidor; "grande" y "mini" son lo que devuelve revisarFichero.
// Las nuevas van delante, en el orden en que se suben: así se ven sin buscarlas y se les pone la descripción.
export function anadirFoto(borrador, publicada, clave, grande, mini) {
  comprobarHueco(borrador);
  const id = `g-${clave}`;
  const foto = {
    id,
    imagen: `${CARPETA}${id}.${grande.tipo}`,
    ancho: grande.ancho,
    alto: grande.alto,
    miniatura: `${CARPETA}${id}-min.${mini.tipo}`,
    miniatura_ancho: mini.ancho,
    miniatura_alto: mini.alto,
    descripcion: '',
  };
  const antes = new Set(publicada.fotos.map((f) => f.id));
  const primeraVieja = borrador.fotos.findIndex((f) => antes.has(f.id));
  const i = primeraVieja === -1 ? borrador.fotos.length : primeraVieja;
  return {
    foto,
    galeria: { ...borrador, fotos: borrador.fotos.toSpliced(i, 0, foto), subidas: [...borrador.subidas, ...ficherosDe(foto)] },
  };
}

export function describirFoto(borrador, id, datos) {
  buscarEnGaleria(borrador, id);
  exigirCampos(datos, ['descripcion']);
  const cambiar = (f) => ({ ...f, descripcion: validarDescripcion(ponerEs(f.descripcion, datos.descripcion)) });
  return { ...borrador, fotos: borrador.fotos.map((f) => (f.id === id ? cambiar(f) : f)) };
}

export function ordenarFotos(borrador, datos) {
  exigirCampos(datos, ['orden']);
  const { orden } = datos;
  const porId = new Map(borrador.fotos.map((f) => [f.id, f]));
  const completo = Array.isArray(orden) && orden.length === porId.size && new Set(orden).size === porId.size && orden.every((id) => porId.has(id));
  if (!completo) throw new ErrorDatos('El orden tiene que incluir todas las fotos de la galería, una vez cada una.');
  return { ...borrador, fotos: orden.map((id) => porId.get(id)) };
}

// Si la foto la usa una sección de la carta o "Sobre nosotros", deja la galería pero se puede seguir eligiendo.
export function quitarFoto(borrador, id, seUsa) {
  const foto = buscarEnGaleria(borrador, id);
  return {
    ...borrador,
    fotos: borrador.fotos.filter((f) => f.id !== id),
    solo_secciones: seUsa ? [...borrador.solo_secciones, foto] : borrador.solo_secciones,
  };
}

// ---------- Ficheros subidos por el panel ----------
export const subidasSinPublicar = (borrador, publicada) => borrador.subidas.filter((r) => !publicada.subidas.includes(r));

// Al publicar: qué ficheros subidos siguen haciendo falta y cuáles sobran. "enUso(ruta)" dice si algo más los usa.
export function repartirSubidas(galeria, enUso) {
  const { subidas, fotos } = galeria;
  const otras = galeria.solo_secciones.filter((f) => !subidas.includes(f.imagen) || enUso(f.imagen));
  const listadas = new Set([...fotos, ...otras].flatMap(ficherosDe));
  const siguen = subidas.filter((r) => listadas.has(r) || enUso(r));
  return {
    galeria: { fotos, solo_secciones: otras, subidas: siguen },
    sobran: subidas.filter((r) => !siguen.includes(r)),
  };
}

// ---------- Texto de galeria.json ----------
// Una foto por línea, para que en git se vea cuál cambió.
export function serializarGaleria(galeria) {
  const listas = ['fotos', 'solo_secciones', 'subidas'].map((clave) => {
    const lineas = galeria[clave].map((v) => `    ${enLinea(v)}`).join(',\n');
    return `  "${clave}": ${lineas ? `[\n${lineas}\n  ]` : '[]'}`;
  });
  return `{\n${listas.join(',\n')}\n}\n`;
}
