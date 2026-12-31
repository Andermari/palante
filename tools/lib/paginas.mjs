// Reglas de las páginas que se encienden y se apagan: "Grupos y celebraciones", "Agenda y noticias" y "Bonos regalo".
// Solo reciben y devuelven datos: no leen ficheros ni saben de HTTP. Pasan por el borrador y salen en la web al publicar.
//
// Una página apagada ("visible": false) puede estar a medias. Para encenderla tiene que tener lo mínimo: ver loQueFalta.
import { frase } from './borradores.mjs';
import { ErrorDatos } from './errores.mjs';
import { comprobarFecha, COMENSALES_MAXIMO } from './reservas.mjs';
import { descripcionDe } from './textos.mjs';
import { enEs, ponerEs, soloEs, validarCampo } from './traducible.mjs';
import * as validar from './validar.mjs';

const { exigirCampos, precioValido } = validar;
// Cada texto lleva sus traducciones (traducible.mjs), que se cambian en traducciones.mjs: aquí se comprueba el castellano.
const texto = (valor, reglas) => validarCampo(valor, (es) => validar.texto(es, reglas));
const textoLargo = (valor, reglas) => validarCampo(valor, (es) => validar.textoLargo(es, reglas));

export const MAXIMO_OFERTAS = 12; // Menús de grupo o bonos.
export const MAXIMO_ENTRADAS = 30;

export const PAGINAS = {
  grupos: { nombre: 'Grupos y celebraciones', fichero: 'grupos.html' },
  agenda: { nombre: 'Agenda y noticias', fichero: 'agenda.html' },
  bonos: { nombre: 'Bonos regalo', fichero: 'bonos.html' },
};
const CLAVES = Object.keys(PAGINAS);

// ---------- Validación ----------
const siONo = (valor, campo, etiqueta) => {
  if (typeof valor !== 'boolean') throw new ErrorDatos(`${etiqueta}: tiene que ser sí o no.`, { campo });
  return valor;
};

function personas(valor, { campo, etiqueta, opcional = false }) {
  if (opcional && (valor === null || valor === undefined)) return null;
  if (!Number.isInteger(valor) || valor < 2 || valor > COMENSALES_MAXIMO) {
    throw new ErrorDatos(`${etiqueta}: indica un número entre 2 y ${COMENSALES_MAXIMO}.`, { campo });
  }
  return valor;
}

const ruta = (imagen) => {
  if (imagen === null || imagen === undefined) return null;
  if (typeof imagen !== 'string' || !/^img\/[\w-]+(\/[\w-]+)*\.(webp|jpe?g)$/i.test(imagen)) {
    throw new Error(`web/data/paginas.json: la foto "${imagen}" no está bien escrita.`);
  }
  return imagen;
};

const conFoto = ({ imagen, imagen_alt: alt }, prefijo = '', donde = '') => ({
  imagen: ruta(imagen),
  imagen_alt: imagen ? texto(alt, { campo: `${prefijo}imagen_alt`, etiqueta: `${donde}Descripción de la foto`, maximo: 140 }) : '',
});

// Cada elemento de una lista dice en sus errores cuál es: "menus.0.precio" y "Menú 1, precio".
function listaDe(lista, { clave, uno, varios, maximo }, validar) {
  if (!Array.isArray(lista)) throw new ErrorDatos('Los datos enviados no tienen el formato esperado.');
  if (lista.length > maximo) throw new ErrorDatos(`Caben ${maximo} ${varios} como máximo.`, { campo: clave });
  const validos = lista.map((elemento, i) => {
    const donde = (campo, etiqueta) => ({ campo: `${clave}.${i}.${campo}`, etiqueta: `${uno} ${i + 1}, ${etiqueta}` });
    if (typeof elemento?.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(elemento.id)) throw new ErrorDatos(`${uno} ${i + 1}: le falta el identificador.`);
    return { id: elemento.id, ...validar(elemento, donde, i) };
  });
  if (new Set(validos.map((v) => v.id)).size !== validos.length) throw new ErrorDatos(`Hay ${varios} con el mismo identificador.`);
  return validos;
}

const cabecera = ({ visible, titulo, presentacion }) => ({
  visible: siONo(visible, 'visible', 'Mostrar esta página'),
  titulo: texto(titulo, { campo: 'titulo', etiqueta: 'Titular', maximo: 60 }),
  presentacion: texto(presentacion, { campo: 'presentacion', etiqueta: 'Presentación', maximo: 400 }),
});

const VALIDAR = {
  grupos: (p) => ({
    ...cabecera(p),
    ...conFoto(p),
    menus: listaDe(p.menus, { clave: 'menus', uno: 'Menú', varios: 'menús', maximo: MAXIMO_OFERTAS }, (m, donde) => ({
      nombre: texto(m.nombre, { ...donde('nombre', 'nombre'), maximo: 60, obligatorio: true }),
      precio: precioValido(m.precio, donde('precio', 'precio por persona')),
      incluye: textoLargo(m.incluye, { ...donde('incluye', 'qué incluye'), maximo: 800, obligatorio: true }),
      minimo: personas(m.minimo, { ...donde('minimo', 'mínimo de personas'), opcional: true }),
      nota: texto(m.nota, { ...donde('nota', 'nota'), maximo: 140 }),
    })),
    condiciones: textoLargo(p.condiciones, { campo: 'condiciones', etiqueta: 'Condiciones', maximo: 1500 }),
    minimo: personas(p.minimo, { campo: 'minimo', etiqueta: 'Mínimo de personas' }),
  }),
  agenda: (p) => ({
    ...cabecera(p),
    entradas: listaDe(p.entradas, { clave: 'entradas', uno: 'Entrada', varios: 'entradas', maximo: MAXIMO_ENTRADAS }, (e, donde, i) => {
      if (!['evento', 'noticia'].includes(e.tipo)) throw new ErrorDatos(`Entrada ${i + 1}: elige evento o noticia.`, { campo: donde('tipo').campo });
      const evento = e.tipo === 'evento';
      if (evento && !/^([01]\d|2[0-3]):[0-5]\d$/.test(e.hora ?? '')) {
        throw new ErrorDatos(`Entrada ${i + 1}, hora: escribe a qué hora empieza.`, { campo: donde('hora').campo });
      }
      return {
        tipo: e.tipo,
        titulo: texto(e.titulo, { ...donde('titulo', 'título'), maximo: 80, obligatorio: true }),
        texto: textoLargo(e.texto, { ...donde('texto', 'texto'), maximo: 1000, obligatorio: true }),
        ...conFoto(e, `entradas.${i}.`, `Entrada ${i + 1}, `),
        fecha: evento ? comprobarFecha(e.fecha, donde('fecha', 'fecha')) : '',
        hora: evento ? e.hora : '',
        visible_hasta: !evento && e.visible_hasta ? comprobarFecha(e.visible_hasta, donde('visible_hasta', 'visible hasta')) : '',
        creada: new Date(e.creada).toISOString(),
      };
    }),
  }),
  bonos: (p) => ({
    ...cabecera(p),
    ...conFoto(p),
    bonos: listaDe(p.bonos, { clave: 'bonos', uno: 'Bono', varios: 'bonos', maximo: MAXIMO_OFERTAS }, (b, donde) => ({
      nombre: texto(b.nombre, { ...donde('nombre', 'nombre'), maximo: 60, obligatorio: true }),
      precio: precioValido(b.precio, donde('precio', 'importe')),
      incluye: textoLargo(b.incluye, { ...donde('incluye', 'qué incluye'), maximo: 400, obligatorio: true }),
    })),
    como: textoLargo(p.como, { campo: 'como', etiqueta: 'Cómo conseguirlo', maximo: 800 }),
    condiciones: textoLargo(p.condiciones, { campo: 'condiciones', etiqueta: 'Condiciones', maximo: 1500 }),
  }),
};

// ---------- Encender ----------
// Lo mínimo de cada página: [campo, cómo se llama]. Una agenda sin entradas sí se puede encender: dice que no hay nada anunciado.
const MINIMO = {
  grupos: [['titulo', 'el titular'], ['presentacion', 'la presentación'], ['imagen', 'la foto'], ['menus', 'al menos un menú']],
  agenda: [['titulo', 'el titular'], ['presentacion', 'la presentación']],
  bonos: [['titulo', 'el titular'], ['presentacion', 'la presentación'], ['imagen', 'la foto'], ['bonos', 'al menos un bono'], ['como', 'cómo conseguirlo']],
};
const tiene = (valor) => (Array.isArray(valor) ? valor : enEs(valor)).length > 0;
const faltan = (clave, pagina) => MINIMO[clave].filter(([campo]) => !tiene(pagina[campo]));
export const loQueFalta = (clave, pagina) => faltan(clave, pagina).map(([, nombre]) => nombre);

function validarPagina(clave, datos) {
  const pagina = VALIDAR[clave](datos);
  const falta = faltan(clave, pagina);
  if (pagina.visible && falta.length) {
    const nombres = falta.map(([, nombre]) => nombre);
    const juntos = nombres.length > 1 ? `${nombres.slice(0, -1).join(', ')} y ${nombres.at(-1)}` : nombres[0];
    throw new ErrorDatos(
      `Para mostrar la página en la web falta: ${juntos}. Complétala, o apágala y guarda lo que llevas.`,
      { campo: falta[0][0] === 'imagen' ? 'foto' : falta[0][0] },
    );
  }
  return pagina;
}

// Para comprobar paginas.json, que también se puede editar a mano.
export const validarPaginas = (paginas) => Object.fromEntries(CLAVES.map((clave) => [clave, validarPagina(clave, paginas[clave])]));

// ---------- Cambios ----------
const CAMPOS = {
  grupos: ['visible', 'titulo', 'presentacion', 'foto', 'imagen_alt', 'menus', 'condiciones', 'minimo'],
  agenda: ['visible', 'titulo', 'presentacion', 'entradas'],
  bonos: ['visible', 'titulo', 'presentacion', 'foto', 'imagen_alt', 'bonos', 'como', 'condiciones'],
};
const LISTAS = {
  grupos: ['menus', ['nombre', 'precio', 'incluye', 'minimo', 'nota']],
  agenda: ['entradas', ['tipo', 'titulo', 'texto', 'foto', 'imagen_alt', 'fecha', 'hora', 'visible_hasta']],
  bonos: ['bonos', ['nombre', 'precio', 'incluye']],
};

// "foto" es el id de una de la galería, null para quitarla, o nada para dejar la que había.
function ponerFoto({ foto, ...datos }, previa, buscarFoto, altEscrito) {
  if (foto === undefined || foto === null) return { ...datos, imagen: foto === null ? null : previa?.imagen ?? null };
  const elegida = buscarFoto(foto);
  const otra = elegida.imagen !== previa?.imagen && elegida.descripcion !== undefined;
  return { ...datos, imagen: elegida.imagen, ...(otra && { imagen_alt: descripcionDe(elegida, altEscrito) }) };
}

// Los textos que llegan del panel van solo en castellano: cada uno conserva las traducciones que tenía.
const TEXTOS = ['titulo', 'presentacion', 'imagen_alt', 'condiciones', 'como', 'nombre', 'incluye', 'nota', 'texto'];
const conservarTraducciones = (datos, previa) => Object.fromEntries(Object.entries(datos).map(([campo, valor]) =>
  [campo, TEXTOS.includes(campo) && typeof valor === 'string' ? ponerEs(previa?.[campo], valor) : valor]));

// Guarda una página entera y devuelve todas; las que recibe no se tocan. "buscarFoto(id)" da la foto de la galería, "nuevoId()"
// un identificador para los elementos que llegan sin él, e "instante" es ahora: ordena las noticias.
export function cambiarPagina(paginas, clave, datos, { buscarFoto, nuevoId, instante }) {
  const previa = paginas[clave];
  exigirCampos(datos, CAMPOS[clave]);
  const [lista, campos] = LISTAS[clave];
  if (!Array.isArray(datos[lista])) throw new ErrorDatos('Los datos enviados no tienen el formato esperado.');
  const elementos = datos[lista].map((elemento) => {
    exigirCampos(elemento, ['id', ...campos]);
    const anterior = previa[lista].find((e) => e.id === elemento.id);
    if (elemento.id && !anterior) throw new ErrorDatos('Alguien ha cambiado esta página en otra pestaña. Recárgala antes de seguir.', { estado: 409 });
    const traducido = conservarTraducciones(elemento, anterior);
    const completo = clave === 'agenda' ? ponerFoto(traducido, anterior, buscarFoto, elemento.imagen_alt) : traducido;
    return { ...completo, id: anterior?.id ?? nuevoId(), ...(clave === 'agenda' && { creada: anterior?.creada ?? instante.toISOString() }) };
  });
  const pagina = conservarTraducciones(datos, previa);
  const nueva = { ...(clave === 'agenda' ? pagina : ponerFoto(pagina, previa, buscarFoto, datos.imagen_alt)), [lista]: elementos };
  return { ...paginas, [clave]: validarPagina(clave, nueva) };
}

// ---------- Lectura ----------
// Páginas distintas de lo publicado. Cada una cuenta como un cambio. Las traducciones no cuentan aquí.
export const paginasCambiadas = (borrador, publicadas) =>
  CLAVES.filter((clave) => JSON.stringify(soloEs(borrador[clave])) !== JSON.stringify(soloEs(publicadas[clave])));

export const resumirPaginas = (borrador, publicadas) =>
  [frase('Cambiaría', paginasCambiadas(borrador, publicadas).map((c) => PAGINAS[c].nombre), { uno: 'una página', varios: 'páginas' })];

export const estaEncendida = (paginas, clave) => paginas[clave].visible;
export const encendidas = (paginas) => CLAVES.filter((clave) => estaEncendida(paginas, clave));

// Lo que se ve hoy en la agenda: los eventos por fecha y, detrás, las noticias, la más reciente primero. Un evento se ve hasta
// el día en que es, incluido; una noticia, hasta su "visible hasta", incluido. "hoy" es la fecha en el bar.
export const seVe = ({ tipo, fecha, visible_hasta: hasta }, hoy) => (tipo === 'evento' ? fecha >= hoy : !hasta || hasta >= hoy);
export function entradasVigentes(entradas, hoy) {
  const vigentes = entradas.filter((e) => seVe(e, hoy));
  return [
    ...vigentes.filter((e) => e.tipo === 'evento').sort((a, b) => `${a.fecha} ${a.hora}`.localeCompare(`${b.fecha} ${b.hora}`)),
    ...vigentes.filter((e) => e.tipo === 'noticia').sort((a, b) => b.creada.localeCompare(a.creada)),
  ];
}

// ---------- Fotos ----------
const imagenesDe = (pagina) => [pagina.imagen, ...(pagina.entradas ?? []).map((e) => e.imagen)].filter(Boolean);
export const paginasConFoto = (paginas, imagen) => CLAVES.filter((clave) => imagenesDe(paginas[clave]).includes(imagen));

// Al desaparecer una foto, lo que la usa vuelve a la publicada. Si tampoco la había, se queda sin foto, y una página que la
// necesita se apaga: encendida y sin ella no se podría publicar.
export function paginasSinFotos(borrador, publicadas, perdidas) {
  const cambiar = (elemento, publicado) => {
    if (!perdidas.includes(elemento.imagen)) return elemento;
    const sirve = publicado?.imagen && !perdidas.includes(publicado.imagen);
    return { ...elemento, imagen: sirve ? publicado.imagen : null, imagen_alt: sirve ? publicado.imagen_alt : '' };
  };
  return Object.fromEntries(CLAVES.map((clave) => {
    const antes = publicadas[clave];
    const { entradas, ...pagina } = borrador[clave];
    const nueva = cambiar(pagina, antes);
    if (entradas) nueva.entradas = entradas.map((e) => cambiar(e, antes.entradas.find((p) => p.id === e.id)));
    return [clave, { ...nueva, visible: nueva.visible && !loQueFalta(clave, nueva).length }];
  }));
}
