// Los idiomas de la web: sus textos fijos, sus fechas y sus direcciones. Solo trabaja con datos: ni ficheros ni red.
//
// El castellano está en la raíz de la web y los demás, en eu/, en/ y fr/, con los mismos nombres de fichero. Cada función que escribe
// una página recibe un idioma (la "i" de los demás ficheros) y le pide los textos por su clave: i.t('comun.carta'). Qué idiomas hay
// está en idiomas/lista.mjs; cómo escribe cada uno las fechas y los precios, en idiomas/formas.mjs.
import { ErrorDatos } from './errores.mjs';
import { DOMINIO, escapar } from './html.mjs';
import en from './idiomas/en.mjs';
import es from './idiomas/es.mjs';
import eu from './idiomas/eu.mjs';
import { FORMAS } from './idiomas/formas.mjs';
import fr from './idiomas/fr.mjs';
import { BASE, carpetaDe, encendidosEn } from './idiomas/lista.mjs';
import { enEs, traduccionDe } from './traducible.mjs';

const DICCIONARIOS = { es, eu, en, fr };
export const CLAVES = Object.entries(es).flatMap(([seccion, textos]) => Object.keys(textos).map((c) => `${seccion}.${c}`));
const buscar = (diccionario, clave) => {
  const punto = clave.indexOf('.');
  const texto = diccionario[clave.slice(0, punto)]?.[clave.slice(punto + 1)];
  if (texto === undefined) throw new Error(`No existe el texto "${clave}" en los diccionarios de tools/lib/idiomas/.`);
  return texto;
};
export const textoFijo = (idioma, clave) => buscar(DICCIONARIOS[idioma], clave);

// Los datos entre llaves, de una sola pasada: si un dato lleva llaves, sale tal cual.
export const variablesDe = (texto) => [...new Set([...texto.matchAll(/\{([a-z_]+)\}/g)].map((v) => v[1]))].sort();
const rellenar = (texto, valores) => texto.replace(/\{([a-z_]+)\}/g, (entera, v) => (Object.hasOwn(valores, v) ? String(valores[v]) : entera));
const mayuscula = (texto) => texto[0].toUpperCase() + texto.slice(1);

// ---------- Un idioma ----------
// "correcciones" es lo que el bar ha cambiado en el panel: { 'fijo:comun.carta': { eu: { texto }, fr: { texto } } }. "encendidos": los
// idiomas que tiene la web. Con más de uno, cada página lleva el desplegable y enlaza con sus gemelas.
export function crearIdioma(codigo, { correcciones = {}, encendidos = [BASE] } = {}) {
  const forma = FORMAS[codigo];
  const crudo = (clave) => forma.pulir((codigo !== BASE && traduccionDe(correcciones[`fijo:${clave}`], codigo).texto) || textoFijo(codigo, clave));
  const t = (clave, valores = {}) => rellenar(crudo(clave), valores);
  const carpeta = carpetaDe(codigo);

  const partes = (fecha) => {
    const d = new Date(`${fecha}T00:00:00Z`);
    return { semana: d.getUTCDay() || 7, dia: d.getUTCDate(), mes: d.getUTCMonth() + 1, ano: d.getUTCFullYear() };
  };

  return {
    codigo,
    encendidos,
    t,
    pulir: forma.pulir,
    // Lo mismo, listo para HTML. Los "valores" ya tienen que ser HTML.
    html: (clave, valores = {}) => rellenar(escapar(crudo(clave)), valores),

    // Un texto que escribe el bar, con sus traducciones o solo en castellano. Si le falta la de este idioma sale en castellano, y
    // "marca" lo dice.
    campo(valor) {
      const castellano = enEs(valor);
      if (codigo === BASE || !castellano) return { texto: castellano, marca: '' };
      const { texto } = traduccionDe(valor, codigo);
      return texto ? { texto: forma.pulir(texto), marca: '' } : { texto: castellano, marca: ` lang="${BASE}"` };
    },

    // ---- Direcciones. "ruta" es la de la página en castellano.
    carpeta,
    recurso: (ruta) => `${carpeta && '../'}${ruta}`, // Fotos, estilos y guiones: hay una sola copia, en la raíz.
    url: (ruta) => `${DOMINIO}/${carpeta}${ruta}`,

    // ---- Fechas, números y precios
    // "sábado 9 de enero". Con "en", dentro de una frase: en euskera, "larunbatean, urtarrilaren 9an".
    fecha: (fecha, { en = false } = {}) => forma.fecha(partes(fecha), t, { en }),
    diaDeLaSemana: (fecha) => t(`fechas.dia_${partes(fecha).semana}`),
    mesYAno: (fecha) => forma.mesYAno(partes(fecha), t),
    // Días seguidos del horario, de 0 (lunes) a 6: "Lunes a viernes", "Astelehenetik ostiralera".
    dias(desde, hasta) {
      const [uno, otro] = [t(`fechas.dia_${desde + 1}`), t(`fechas.dia_${hasta + 1}`)];
      if (desde === hasta) return mayuscula(uno);
      if (hasta - desde === 6) return mayuscula(t('comun.todos_los_dias'));
      if (hasta - desde === 1) return mayuscula(t('comun.uno_y_otro', { uno, otro }));
      return mayuscula(t('comun.uno_a_otro', forma.entreDias(uno, otro)));
    },
    // Con letra hasta 99, para abrir frase ("Cincuenta platos"); a partir de ahí, con cifras.
    enLetra: (n) => (n > 99 ? String(n) : mayuscula(forma.enLetra(n))),
    // "32,00 €", o "32 €" con "corto" si no hay céntimos. En inglés, "€32.00".
    euros: (importe, { corto = false } = {}) => forma.euros(corto && Number.isInteger(importe) ? String(importe) : importe.toFixed(2)),
    // Lo que necesita el navegador para escribir una fecha dentro de una frase (js/comun.js).
    fechasDelNavegador: () => forma.navegador(t),
  };
}

export const CASTELLANO = crearIdioma(BASE);

// Un objeto por cada idioma que tiene la web, con el castellano delante. "correcciones", los textos de traducciones.json.
export function idiomasDeLaWeb(ajustes, correcciones) {
  const encendidos = encendidosEn(ajustes);
  return encendidos.map((codigo) => crearIdioma(codigo, { correcciones, encendidos }));
}

// ---------- Textos que pinta el JavaScript ----------
const DEL_NAVEGADOR = ['mesa', 'filtro', 'visor', 'formularios', 'enlaces_avisos'];
export const textosDelNavegador = (i) => ({
  idioma: i.codigo,
  fechas: i.fechasDelNavegador(),
  ...Object.fromEntries(CLAVES
    .filter((c) => DEL_NAVEGADOR.includes(c.split('.')[0]) || ['comun.abrir_menu', 'comun.cerrar_menu'].includes(c))
    .map((c) => [c, i.t(c)])),
});

// ---------- Trozos según el ancho ----------
// "Ver(la| la carta) entera": lo de antes de la barra se ve en el móvil y lo de después, en pantallas grandes.
export const porAncho = (html, { movil, escritorio }) => html.replace(/\(([^()|]*)\|([^()|]*)\)/, (_, corto, largo) =>
  `${corto && `<span class="${movil}">${corto}</span>`}${largo && `<span class="${escritorio}">${largo}</span>`}`);

// ---------- Errores que ve quien usa la web ----------
// El mensaje va en castellano; si la petición viene de eu/, en/ o fr/, el servidor lo pide en ese idioma con "enIdioma". "valores"
// recibe el idioma, por si lleva una fecha.
export function errorWeb(clave, opciones = {}, valores = () => ({})) {
  const enIdioma = (i) => i.t(`formularios.${clave}`, valores(i));
  return new ErrorDatos(enIdioma(CASTELLANO), { ...opciones, enIdioma });
}
export const mensajeEn = (i, error) => {
  if (i.codigo === BASE) return error.message;
  return error.enIdioma?.(i) ?? i.t(error.campo ? 'formularios.revisa' : 'formularios.no_enviado');
};
