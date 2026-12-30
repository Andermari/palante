// Reglas de la carta. Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP,
// para poder llevarlas más adelante a otro alojamiento sin cambiarlas.
import { frase } from './borradores.mjs';
import { ErrorDatos } from './errores.mjs';
import { exigirCampos, texto } from './validar.mjs';

const IDIOMA = 'es';
const PRECIO_MAXIMO = 999.99;

// Los 14 alérgenos de la normativa europea (Reglamento UE 1169/2011).
export const ALERGENOS = [
  { id: 'gluten', nombre: 'gluten' },
  { id: 'crustaceos', nombre: 'crustáceos' },
  { id: 'huevo', nombre: 'huevo' },
  { id: 'pescado', nombre: 'pescado' },
  { id: 'cacahuetes', nombre: 'cacahuetes' },
  { id: 'soja', nombre: 'soja' },
  { id: 'lacteos', nombre: 'lácteos' },
  { id: 'frutos-de-cascara', nombre: 'frutos de cáscara' },
  { id: 'apio', nombre: 'apio' },
  { id: 'mostaza', nombre: 'mostaza' },
  { id: 'sesamo', nombre: 'sésamo' },
  { id: 'sulfitos', nombre: 'sulfitos' },
  { id: 'altramuces', nombre: 'altramuces' },
  { id: 'moluscos', nombre: 'moluscos' },
];

// Lo que dice la carta, la web y la impresa, de los alérgenos de un plato. Sin revisar no dice nada, aunque tenga alguno
// marcado: que no haya ninguno solo significa "no contiene ninguno" cuando el bar lo ha revisado.
export const estaRevisado = (plato) => plato.revisado === true;
export function textoAlergenos(plato) {
  if (!estaRevisado(plato)) return '';
  // Una clave mal escrita a mano en carta.json no puede acabar en "sin ninguno": mejor que no se genere la página.
  const mal = Array.isArray(plato.alergenos) ? plato.alergenos.find((id) => !ALERGENOS.some((a) => a.id === id)) : 'falta la lista';
  if (mal !== undefined) throw new Error(`Alérgenos de "${plato.id}" en carta.json: ${mal} no es de la lista oficial.`);
  const nombres = ALERGENOS.filter((a) => plato.alergenos.includes(a.id)).map((a) => a.nombre);
  return nombres.length ? `Contiene: ${nombres.join(', ')}` : `Sin ninguno de los ${ALERGENOS.length} alérgenos declarables`;
}

const CAMPOS = ['nombre', 'descripcion', 'precio', 'formato', 'categoria', 'alergenos', 'revisado', 'disponible'];

// ---------- Validación ----------
export function comprobarIdPlato(id) {
  if (typeof id !== 'string' || id.length > 90 || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id)) {
    throw new ErrorDatos('El identificador del plato no es válido.');
  }
  return id;
}

// "revisado" dice que el bar ha comprobado los 14: solo entonces se enseñan en la web.
function validarAlergenos({ alergenos, revisado }) {
  if (!Array.isArray(alergenos) || alergenos.some((a) => !ALERGENOS.some((b) => b.id === a))) {
    throw new ErrorDatos('Alérgenos: hay alguno que no está en la lista oficial.', { campo: 'alergenos' });
  }
  if (typeof revisado !== 'boolean') {
    throw new ErrorDatos('Alérgenos revisados: tiene que ser sí o no.', { campo: 'revisado' });
  }
  return { alergenos: ALERGENOS.map((a) => a.id).filter((id) => alergenos.includes(id)), revisado };
}

function validarPlato(datos, carta) {
  const { precio, categoria, disponible } = datos;
  if (typeof precio !== 'number' || !Number.isFinite(precio) || precio <= 0 || precio > PRECIO_MAXIMO) {
    throw new ErrorDatos('Precio: tiene que ser un número mayor que 0 y menor que 1000.', { campo: 'precio' });
  }
  if (Math.abs(precio * 100 - Math.round(precio * 100)) > 1e-6) {
    throw new ErrorDatos('Precio: como máximo dos decimales.', { campo: 'precio' });
  }
  if (!carta.categorias.some((c) => c.id === categoria)) {
    throw new ErrorDatos('Categoría: elige una de las de la carta.', { campo: 'categoria' });
  }
  const revision = validarAlergenos(datos);
  if (typeof disponible !== 'boolean') {
    throw new ErrorDatos('Disponible: tiene que ser sí o no.', { campo: 'disponible' });
  }
  return {
    nombre: texto(datos.nombre, { campo: 'nombre', etiqueta: 'Nombre', maximo: 80, obligatorio: true }),
    descripcion: texto(datos.descripcion, { campo: 'descripcion', etiqueta: 'Descripción', maximo: 200 }),
    precio: Math.round(precio * 100) / 100,
    formato: texto(datos.formato, { campo: 'formato', etiqueta: 'Formato', maximo: 30 }),
    categoria,
    ...revision,
    disponible,
  };
}

// ---------- Lectura ----------
// Plato tal como lo usa el panel: en un solo idioma y con su categoría.
const aplanar = (plato, categoria) => ({
  id: plato.id,
  categoria,
  nombre: plato.nombre?.[IDIOMA] ?? '',
  descripcion: plato.descripcion?.[IDIOMA] ?? '',
  precio: plato.precio,
  formato: plato.formato?.[IDIOMA] ?? '',
  alergenos: ALERGENOS.map((a) => a.id).filter((id) => plato.alergenos?.includes(id)),
  revisado: estaRevisado(plato),
  disponible: plato.disponible !== false,
});

const platosPorId = (carta) =>
  new Map(carta.categorias.flatMap((c) => c.platos.map((p) => [p.id, aplanar(p, c.id)])));

const camposDistintos = (a, b) => CAMPOS.filter((campo) => JSON.stringify(a[campo]) !== JSON.stringify(b[campo]));

// Diferencias del borrador respecto a lo publicado.
export function contarCambios(borrador, publicada) {
  const antes = platosPorId(publicada);
  const ahora = platosPorId(borrador);
  const cambios = { anadidos: 0, modificados: 0, eliminados: 0 };
  for (const [id, plato] of ahora) {
    if (!antes.has(id)) cambios.anadidos += 1;
    else if (camposDistintos(plato, antes.get(id)).length) cambios.modificados += 1;
  }
  for (const id of antes.keys()) if (!ahora.has(id)) cambios.eliminados += 1;
  const secciones = seccionesDistintas(borrador, publicada, ['imagen']);
  return { ...cambios, secciones, total: cambios.anadidos + cambios.modificados + cambios.eliminados + secciones };
}

// Cuántas secciones tienen distinta la foto (y, si se pide, su descripción).
export const seccionesDistintas = (borrador, publicada, campos = ['imagen', 'imagen_alt']) => borrador.categorias.filter((c) => {
  const previa = publicada.categorias.find((x) => x.id === c.id);
  return campos.some((campo) => (c[campo] ?? null) !== (previa?.[campo] ?? null));
}).length;

// Lo mismo, contado con nombres. Una categoría que falta entera se dice una vez, con cuántos platos lleva.
export function resumirCarta(borrador, publicada) {
  const antes = platosPorId(publicada);
  const ahora = platosPorId(borrador);
  const solas = (una, otra) => una.categorias.filter((c) => !otra.categorias.some((x) => x.id === c.id));
  const enteras = (accion, categorias) => categorias.map((c) =>
    `${accion} la categoría ${c.nombre[IDIOMA]} y ${c.platos.length === 1 ? 'su plato' : `sus ${c.platos.length} platos`}.`);
  const [quitadas, nuevas] = [solas(publicada, borrador), solas(borrador, publicada)];
  const nombres = (platos, menos = []) => platos.filter((p) => !menos.some((c) => c.id === p.categoria)).map((p) => p.nombre);
  const plato = { uno: 'un plato', varios: 'platos' };
  const nombreDe = (id) => publicada.categorias.find((c) => c.id === id)?.nombre[IDIOMA] ?? id;
  const cual = ({ imagen }) => imagen?.replace(/\.\w+$/, ''); // La misma foto en otro formato no es otra foto.
  const conOtraFoto = borrador.categorias
    .filter((c) => publicada.categorias.some((x) => x.id === c.id && cual(x) !== cual(c)))
    .map((c) => nombreDe(c.id));
  return [
    ...enteras('Quitaría', quitadas),
    frase('Quitaría', nombres([...antes.values()].filter((p) => !ahora.has(p.id)), quitadas), plato),
    ...enteras('Añadiría', nuevas),
    frase('Añadiría', nombres([...ahora.values()].filter((p) => !antes.has(p.id)), nuevas), plato),
    frase('Cambiaría', nombres([...ahora.values()].filter((p) => antes.has(p.id) && camposDistintos(p, antes.get(p.id)).length)), plato),
    frase('Cambiaría la foto de', conOtraFoto, { uno: 'una sección', varios: 'secciones' }),
  ];
}

// Lo que el panel necesita para pintar la carta.
export function vistaPanel(borrador, publicada) {
  const antes = platosPorId(publicada);
  return {
    alergenos: ALERGENOS,
    categorias: borrador.categorias.map((c) => ({
      id: c.id,
      nombre: c.nombre[IDIOMA],
      platos: c.platos.map((p) => {
        const plato = aplanar(p, c.id);
        const previo = antes.get(p.id);
        return { ...plato, nuevo: !previo, cambiados: previo ? camposDistintos(plato, previo) : [] };
      }),
    })),
  };
}

// ---------- Cambios. Cada función devuelve una carta nueva; la que recibe no se toca. ----------
function identificadorNuevo(nombre, ...cartas) {
  const base = nombre
    .normalize('NFD')
    .replace(/[\p{M}'’]/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'plato';
  // También se evitan los de la carta publicada: un plato borrado y otro nuevo son dos cambios.
  const usados = new Set(cartas.flatMap((c) => c.categorias.flatMap((x) => x.platos.map((p) => p.id))));
  let id = base;
  for (let n = 2; usados.has(id); n += 1) id = `${base}-${n}`;
  return id;
}

function buscar(carta, id) {
  comprobarIdPlato(id);
  for (const categoria of carta.categorias) {
    const plato = categoria.platos.find((p) => p.id === id);
    if (plato) return { plato, categoria };
  }
  throw new ErrorDatos('Ese plato ya no está en la carta.', { estado: 404 });
}

// "revisado" solo se escribe si es que sí: un plato que no lo dice está sin revisar.
const ponerAlergenos = ({ revisado: _, ...plato }, { alergenos, revisado }) => ({ ...plato, alergenos, ...(revisado && { revisado }) });

// Pasa del formato del panel al de carta.json, conservando otros idiomas si los hubiera.
const componer = (id, datos, previo) => ponerAlergenos({
  ...previo,
  id,
  nombre: { ...previo?.nombre, [IDIOMA]: datos.nombre },
  descripcion: { ...previo?.descripcion, [IDIOMA]: datos.descripcion },
  precio: datos.precio,
  formato: datos.formato ? { ...previo?.formato, [IDIOMA]: datos.formato } : null,
  alergenos: datos.alergenos,
  disponible: datos.disponible,
}, datos);

const conPlatos = (carta, idCategoria, cambiar) => ({
  ...carta,
  categorias: carta.categorias.map((c) => (c.id === idCategoria ? { ...c, platos: cambiar(c.platos) } : c)),
});

// Al final de la categoría, salvo que ya estuviera ahí en lo publicado: entonces vuelve a su sitio.
function insertar(platos, plato, idCategoria, publicada) {
  const orden = publicada.categorias.find((c) => c.id === idCategoria)?.platos.map((p) => p.id) ?? [];
  const suSitio = orden.indexOf(plato.id);
  if (suSitio === -1) return [...platos, plato];
  const i = platos.findIndex((p) => !orden.includes(p.id) || orden.indexOf(p.id) > suSitio);
  return i === -1 ? [...platos, plato] : [...platos.slice(0, i), plato, ...platos.slice(i)];
}

export function anadirPlato(borrador, publicada, datos) {
  exigirCampos(datos, CAMPOS);
  const limpio = validarPlato({ alergenos: [], revisado: false, disponible: true, ...datos }, borrador);
  const id = identificadorNuevo(limpio.nombre, borrador, publicada);
  return { id, carta: conPlatos(borrador, limpio.categoria, (platos) => [...platos, componer(id, limpio)]) };
}

// "datos" puede traer solo los campos que cambian.
export function modificarPlato(borrador, publicada, id, datos) {
  const { plato, categoria } = buscar(borrador, id);
  exigirCampos(datos, CAMPOS);
  const { id: _, ...actual } = aplanar(plato, categoria.id);
  const limpio = validarPlato({ ...actual, ...datos }, borrador);
  const nuevo = componer(id, limpio, plato);
  if (limpio.categoria === categoria.id) {
    return conPlatos(borrador, categoria.id, (platos) => platos.map((p) => (p.id === id ? nuevo : p)));
  }
  const sinEl = conPlatos(borrador, categoria.id, (platos) => platos.filter((p) => p.id !== id));
  return conPlatos(sinEl, limpio.categoria, (platos) => insertar(platos, nuevo, limpio.categoria, publicada));
}

// La tabla de alérgenos: { platos: { id: { alergenos, revisado } } }. O valen todos, o no cambia ninguno.
export function cambiarAlergenos(borrador, datos) {
  exigirCampos(datos, ['platos']);
  const { platos } = datos;
  if (platos === null || typeof platos !== 'object' || Array.isArray(platos)) {
    throw new ErrorDatos('Los datos enviados no tienen el formato esperado.');
  }
  return Object.entries(platos).reduce((carta, [id, cambio]) => {
    const { categoria } = buscar(carta, id);
    exigirCampos(cambio, ['alergenos', 'revisado']);
    const limpio = validarAlergenos(cambio);
    return conPlatos(carta, categoria.id, (lista) => lista.map((p) => (p.id === id ? ponerAlergenos(p, limpio) : p)));
  }, borrador);
}

export function eliminarPlato(borrador, id) {
  const { categoria } = buscar(borrador, id);
  return conPlatos(borrador, categoria.id, (platos) => platos.filter((p) => p.id !== id));
}

// ---------- Foto de cada sección ----------
export const usaFoto = (carta, imagen) => carta.categorias.some((c) => c.imagen === imagen);

// "foto" es una de la galería, o null para dejar la sección sin foto.
export function ponerFoto(borrador, id, foto) {
  const categoria = borrador.categorias.find((c) => c.id === id);
  if (!categoria) throw new ErrorDatos('Esa sección no está en la carta.', { estado: 404 });
  if ((categoria.imagen ?? null) === (foto?.imagen ?? null)) return borrador;
  const nueva = { imagen: foto?.imagen ?? null, imagen_alt: foto?.descripcion ?? null };
  return { ...borrador, categorias: borrador.categorias.map((c) => (c.id === id ? { ...c, ...nueva } : c)) };
}

// Las secciones que usan una foto que va a desaparecer vuelven a la publicada.
export const cartaSinFotos = (borrador, publicada, perdidas) => ({
  ...borrador,
  categorias: borrador.categorias.map((c) => {
    if (!perdidas.includes(c.imagen)) return c;
    const previa = publicada.categorias.find((x) => x.id === c.id);
    return { ...c, imagen: previa?.imagen ?? null, imagen_alt: previa?.imagen_alt ?? null };
  }),
});

// Al cambiar la descripción de una foto, la siguen las secciones que usaban la anterior; un texto propio se respeta.
export const describirFotoDeSecciones = (borrador, { imagen, descripcion: antes }, ahora) => ({
  ...borrador,
  categorias: borrador.categorias.map((c) =>
    (c.imagen === imagen && (c.imagen_alt ?? '') === antes ? { ...c, imagen_alt: ahora } : c)),
});

// ---------- Texto de carta.json ----------
// Un plato por línea, para que en git se vea qué plato cambió.
export function enLinea(valor, clave) {
  if (Array.isArray(valor)) return `[${valor.map((v) => enLinea(v)).join(', ')}]`;
  if (valor && typeof valor === 'object') {
    return `{${Object.entries(valor).map(([k, v]) => `${JSON.stringify(k)}: ${enLinea(v, k)}`).join(', ')}}`;
  }
  if (clave === 'precio' && Number.isInteger(valor)) return valor.toFixed(1);
  return JSON.stringify(valor);
}

export function serializarCarta(carta) {
  const { categorias, ...cabecera } = carta;
  const bloques = categorias.map(({ platos, ...resto }) => [
    '    {',
    ...Object.entries(resto).map(([k, v]) => `      ${JSON.stringify(k)}: ${enLinea(v, k)},`),
    ...(platos.length
      ? ['      "platos": [', platos.map((p) => `        ${enLinea(p)}`).join(',\n'), '      ]']
      : ['      "platos": []']),
    '    }',
  ].join('\n'));
  return [
    '{',
    ...Object.entries(cabecera).map(([k, v]) => `  ${JSON.stringify(k)}: ${enLinea(v, k)},`),
    '  "categorias": [',
    bloques.join(',\n'),
    '  ]',
    '}',
    '',
  ].join('\n');
}
