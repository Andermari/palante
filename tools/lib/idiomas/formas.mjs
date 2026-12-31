// Cómo escribe cada idioma las fechas, los números y los precios. Solo trabaja con texto.
//
// De cada idioma:
//   fecha       una fecha suelta: "sábado 9 de enero". Con "en", dentro de una frase, si cambia algo
//   mesYAno     "enero de 2027"
//   entreDias   lo que va en "{uno} a {otro}" del horario
//   enLetra     un número del 0 al 99
//   euros       un importe ya redondeado, sin el signo: dónde va el signo y si lleva coma o punto
//   navegador   las piezas con las que js/comun.js escribe una fecha dentro de una frase
//   pulir       la tipografía de un texto, justo antes de enseñarlo
// Reciben "t", para pedir los nombres de los días y los meses, y la fecha en partes: { semana, dia, mes, ano }.
const lista = (cuantos, hacer) => Array.from({ length: cuantos }, (_, n) => hacer(n + 1));
const igual = (texto) => texto;
const conComa = (importe) => `${importe.replace('.', ',')}\u00a0€`;

// Las que solo cambian en el orden de las palabras. "ordinal" escribe el día del mes.
const conPatron = (patron, ordinal = String) => ({
  fecha: ({ semana, dia, mes }, t) => patron.replace('{semana}', t(`fechas.dia_${semana}`)).replace('{dia}', ordinal(dia)).replace('{mes}', t(`fechas.mes_${mes}`)),
  entreDias: (uno, otro) => ({ uno, otro }),
  navegador: (t) => ({ patron, semana: lista(7, (n) => t(`fechas.dia_${n}`)), mes: lista(12, (n) => t(`fechas.mes_${n}`)), dia: lista(31, ordinal) }),
});

// ---------- Castellano ----------
const ES = [
  'cero', 'un', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce',
  'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiún', 'veintidós', 'veintitrés',
  'veinticuatro', 'veinticinco', 'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve',
];
const DECENAS_ES = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];

// ---------- Euskera ----------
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
const mesGenitivo = (t, mes) => t(`fechas.mes_${mes}`).replace(/a?$/, 'aren');
const EU = [
  'zero', 'bat', 'bi', 'hiru', 'lau', 'bost', 'sei', 'zazpi', 'zortzi', 'bederatzi', 'hamar', 'hamaika', 'hamabi', 'hamahiru',
  'hamalau', 'hamabost', 'hamasei', 'hamazazpi', 'hemezortzi', 'hemeretzi',
];
const VEINTENAS_EU = ['', 'hogei', 'berrogei', 'hirurogei', 'laurogei'];

// ---------- Inglés ----------
const EN = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen',
  'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen',
];
const DECENAS_EN = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

// ---------- Francés ----------
const FR = [
  'zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze',
  'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf',
];
const DECENAS_FR = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
// Del 70 al 79 y del 90 al 99 se cuenta desde 60 y desde 80: "soixante et onze", "quatre-vingt-onze".
function enLetraFrances(n) {
  if (n < 20) return FR[n];
  const decena = Math.floor(n / 10);
  const resto = [7, 9].includes(decena) ? 10 + (n % 10) : n % 10;
  if (!resto) return decena === 8 ? 'quatre-vingts' : DECENAS_FR[decena];
  return `${DECENAS_FR[decena]}${[1, 11].includes(resto) && decena < 8 ? ' et ' : '-'}${FR[resto]}`;
}
// Delante de ":", ";", "!", "?", "»", "€" y "%", y detrás de "«", va un espacio que no parte la línea. Lo pone la web, para que quien
// corrige en el panel no tenga que saber escribirlo.
const tipografiaFrancesa = (texto) => texto.replace(/ +(?=[:;!?»€%])/g, '\u00a0').replace(/« +/g, '«\u00a0');

export const FORMAS = {
  es: {
    ...conPatron('{semana} {dia} de {mes}'),
    mesYAno: ({ mes, ano }, t) => `${t(`fechas.mes_${mes}`)} de ${ano}`,
    enLetra: (n) => ES[n] ?? DECENAS_ES[Math.floor(n / 10)] + (n % 10 ? ` y ${ES[n % 10]}` : ''),
    euros: conComa,
    pulir: igual,
  },
  eu: {
    // "urtarrilaren 9a, larunbata" y, dentro de una frase, "larunbatean, urtarrilaren 9an".
    fecha: ({ semana, dia, mes }, t, { en }) => (en
      ? `${declinar(t(`fechas.dia_${semana}`)).en}, ${mesGenitivo(t, mes)} ${dia}${terminacion(dia).en}`
      : `${mesGenitivo(t, mes)} ${dia}${terminacion(dia).a}, ${t(`fechas.dia_${semana}`)}`),
    mesYAno: ({ mes, ano }, t) => `${ano}${terminacion(ano).ko} ${t(`fechas.mes_${mes}`)}`,
    entreDias: (uno, otro) => ({ uno: declinar(uno).desde, otro: declinar(otro).hasta }),
    enLetra: (n) => EU[n] ?? VEINTENAS_EU[Math.floor(n / 20)] + (n % 20 ? `ta ${EU[n % 20]}` : ''),
    euros: conComa,
    navegador: (t) => ({
      patron: '{semana}, {mes} {dia}', semana: lista(7, (n) => declinar(t(`fechas.dia_${n}`)).en),
      mes: lista(12, (n) => mesGenitivo(t, n)), dia: lista(31, (n) => `${n}${terminacion(n).en}`),
    }),
    pulir: igual,
  },
  en: {
    ...conPatron('{semana} {dia} {mes}'), // "Saturday 9 January"
    mesYAno: ({ mes, ano }, t) => `${t(`fechas.mes_${mes}`)} ${ano}`,
    enLetra: (n) => EN[n] ?? DECENAS_EN[Math.floor(n / 10)] + (n % 10 ? `-${EN[n % 10]}` : ''),
    euros: (importe) => `€${importe}`,
    pulir: igual,
  },
  fr: {
    ...conPatron('{semana} {dia} {mes}', (n) => (n === 1 ? '1er' : String(n))), // "samedi 9 janvier", "vendredi 1er janvier"
    mesYAno: ({ mes, ano }, t) => `${t(`fechas.mes_${mes}`)} ${ano}`,
    enLetra: enLetraFrances,
    euros: conComa,
    pulir: tipografiaFrancesa,
  },
};
