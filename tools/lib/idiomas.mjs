// Los idiomas de la web: sus textos fijos, sus fechas y sus direcciones. Solo trabaja con datos: ni ficheros ni red.
//
// El castellano está en la raíz de la web y el euskera, en eu/, con los mismos nombres de fichero. Cada función que escribe una
// página recibe un idioma (la "i" de los demás ficheros) y le pide los textos por su clave: i.t('comun.carta').
import { ErrorDatos } from './errores.mjs';
import { DOMINIO, escapar } from './html.mjs';
import es from './idiomas/es.mjs';
import eu from './idiomas/eu.mjs';

const DICCIONARIOS = { es, eu };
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

// ---------- Números y fechas en euskera ----------
// La terminación depende de cómo se lee el número: "bat", "bost" y "hamar" acaban en consonante (5a, 5ean, 2025eko) y "hamaika",
// en a (11, 11n, 2031ko). Los números van de veinte en veinte.
function terminacion(n) {
  const resto = n % 20;
  if ([1, 5, 10, 15].includes(resto)) return { a: 'a', en: 'ean', ko: 'eko' };
  return resto === 11 ? { a: '', en: 'n', ko: 'ko' } : { a: 'a', en: 'an', ko: 'ko' };
}
// De "astelehena" salen "astelehenean", "astelehenetik" y "astelehenera"; de "asteartea", "asteartean", "asteartetik" y "asteartera".
function declinar(dia) {
  const raiz = dia.replace(/a$/, '');
  const vocal = /[aeiou]$/.test(raiz);
  return { en: `${raiz}${vocal ? 'an' : 'ean'}`, desde: `${raiz}${vocal ? 'tik' : 'etik'}`, hasta: `${raiz}${vocal ? 'ra' : 'era'}` };
}

const UNIDADES = {
  es: [
    'cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce',
    'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés',
    'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve',
  ],
  eu: [
    'zero', 'bat', 'bi', 'hiru', 'lau', 'bost', 'sei', 'zazpi', 'zortzi', 'bederatzi', 'hamar', 'hamaika', 'hamabi', 'hamahiru',
    'hamalau', 'hamabost', 'hamasei', 'hamazazpi', 'hemezortzi', 'hemeretzi',
  ],
};
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const VEINTENAS = ['', 'hogei', 'berrogei', 'hirurogei', 'laurogei'];
const EN_LETRA = {
  es: (n) => UNIDADES.es[n] ?? DECENAS[Math.floor(n / 10)] + (n % 10 ? ` y ${UNIDADES.es[n % 10]}` : ''),
  eu: (n) => UNIDADES.eu[n] ?? VEINTENAS[Math.floor(n / 20)] + (n % 20 ? `ta ${UNIDADES.eu[n % 20]}` : ''),
};

// ---------- Un idioma ----------
// "correcciones" es lo que el bar ha cambiado en el panel: { 'fijo:comun.carta': { eu } }. "conOtros": la web tiene los dos
// idiomas, así que cada página enlaza con su gemela.
export function crearIdioma(codigo, { correcciones = {}, conOtros = false } = {}) {
  const crudo = (clave) => (codigo === 'eu' && correcciones[`fijo:${clave}`]?.eu) || textoFijo(codigo, clave);
  const t = (clave, valores = {}) => rellenar(crudo(clave), valores);
  const enEuskera = codigo === 'eu';

  const partes = (fecha) => {
    const d = new Date(`${fecha}T00:00:00Z`);
    return { semana: d.getUTCDay() || 7, dia: d.getUTCDate(), mes: d.getUTCMonth() + 1, ano: d.getUTCFullYear() };
  };
  const mesGenitivo = (mes) => t(`fechas.mes_${mes}`).replace(/a?$/, 'aren');

  return {
    codigo,
    conOtros,
    t,
    // Lo mismo, listo para HTML. Los "valores" ya tienen que ser HTML.
    html: (clave, valores = {}) => rellenar(escapar(crudo(clave)), valores),

    // Un texto que escribe el bar, { es, eu } o solo castellano. Si le falta el euskera sale en castellano, y "marca" lo dice.
    campo(valor) {
      const castellano = typeof valor === 'string' ? valor : valor?.es ?? '';
      if (!enEuskera || !castellano) return { texto: castellano, marca: '' };
      return valor.eu ? { texto: valor.eu, marca: '' } : { texto: castellano, marca: ' lang="es"' };
    },

    // ---- Direcciones. "ruta" es la de la página en castellano.
    carpeta: enEuskera ? 'eu/' : '',
    recurso: (ruta) => `${enEuskera ? '../' : ''}${ruta}`, // Fotos, estilos y guiones: hay una sola copia, en la raíz.
    url: (ruta) => `${DOMINIO}/${enEuskera ? 'eu/' : ''}${ruta}`,

    // ---- Fechas y números
    // "sábado 9 de enero" y "urtarrilaren 9a, larunbata". Con "en", dentro de una frase: "larunbatean, urtarrilaren 9an".
    fecha(fecha, { en = false } = {}) {
      const { semana, dia, mes } = partes(fecha);
      const nombre = t(`fechas.dia_${semana}`);
      if (!enEuskera) return `${nombre} ${dia} de ${t(`fechas.mes_${mes}`)}`;
      return en
        ? `${declinar(nombre).en}, ${mesGenitivo(mes)} ${dia}${terminacion(dia).en}`
        : `${mesGenitivo(mes)} ${dia}${terminacion(dia).a}, ${nombre}`;
    },
    diaDeLaSemana: (fecha) => t(`fechas.dia_${partes(fecha).semana}`),
    mesYAno(fecha) {
      const { mes, ano } = partes(fecha);
      const nombre = t(`fechas.mes_${mes}`);
      return enEuskera ? `${ano}${terminacion(ano).ko} ${nombre}` : `${nombre} de ${ano}`;
    },
    // Días seguidos del horario, de 0 (lunes) a 6: "Lunes a viernes", "Astelehenetik ostiralera".
    dias(desde, hasta) {
      const [uno, otro] = [t(`fechas.dia_${desde + 1}`), t(`fechas.dia_${hasta + 1}`)];
      if (desde === hasta) return mayuscula(uno);
      if (hasta - desde === 6) return mayuscula(t('comun.todos_los_dias'));
      if (hasta - desde === 1) return mayuscula(t('comun.uno_y_otro', { uno, otro }));
      return mayuscula(t('comun.uno_a_otro', enEuskera ? { uno: declinar(uno).desde, otro: declinar(otro).hasta } : { uno, otro }));
    },
    // Con letra hasta 99, para abrir frase ("Cincuenta platos"); a partir de ahí, con cifras.
    enLetra: (n) => (n > 99 ? String(n) : mayuscula(EN_LETRA[codigo](n))),
    // Lo que necesita el navegador para escribir una fecha dentro de una frase (js/comun.js).
    fechasDelNavegador: () => ({
      patron: enEuskera ? '{semana}, {mes} {dia}' : '{semana} {dia} de {mes}',
      semana: Array.from({ length: 7 }, (_, k) => (enEuskera ? declinar(t(`fechas.dia_${k + 1}`)).en : t(`fechas.dia_${k + 1}`))),
      mes: Array.from({ length: 12 }, (_, k) => (enEuskera ? mesGenitivo(k + 1) : t(`fechas.mes_${k + 1}`))),
      dia: Array.from({ length: 31 }, (_, k) => (enEuskera ? `${k + 1}${terminacion(k + 1).en}` : String(k + 1))),
    }),
  };
}

export const CASTELLANO = crearIdioma('es');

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
// El mensaje va en castellano; si la petición viene de eu/, el servidor lo pide en euskera con "enIdioma". "valores" recibe el
// idioma, por si lleva una fecha.
export function errorWeb(clave, opciones = {}, valores = () => ({})) {
  const enIdioma = (i) => i.t(`formularios.${clave}`, valores(i));
  return new ErrorDatos(enIdioma(CASTELLANO), { ...opciones, enIdioma });
}
export const mensajeEn = (i, error) => {
  if (i.codigo === 'es') return error.message;
  return error.enIdioma?.(i) ?? i.t(error.campo ? 'formularios.revisa' : 'formularios.no_enviado');
};
