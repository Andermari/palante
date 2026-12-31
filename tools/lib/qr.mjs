// Codificador de códigos QR (ISO/IEC 18004). Solo recibe un texto y devuelve la matriz: no lee ficheros ni dibuja nada.
// Lo justo para una dirección web: modo byte, corrección de nivel M (se lee con hasta un 15 % tapado) y versiones de 1 a 10.
//
// Una versión es un tamaño: la 1 tiene 21 módulos de lado y cada una, 4 más que la anterior.

export const VERSION_MAXIMA = 10;
// Por versión, en nivel M: códigos de corrección de cada bloque, y los bloques como [cuántos, códigos de datos].
const BLOQUES = [
  null,
  [10, [1, 16]], [16, [1, 28]], [26, [1, 44]], [18, [2, 32]], [24, [2, 43]],
  [16, [4, 27]], [18, [4, 31]], [22, [2, 38], [2, 39]], [22, [3, 36], [2, 37]], [26, [4, 43], [1, 44]],
];
// Centros de los cuadros de alineación, en filas y en columnas.
const ALINEACION = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

const datosDe = (version) => BLOQUES[version].slice(1).reduce((suma, [cuantos, datos]) => suma + cuantos * datos, 0);
const bitsDeLargo = (version) => (version < 10 ? 8 : 16);
// Cuántos bytes caben: a los datos se les quitan los 4 bits del modo y los del largo.
export const capacidad = (version) => Math.floor((datosDe(version) * 8 - 4 - bitsDeLargo(version)) / 8);

// ---------- Corrección de errores (Reed-Solomon en GF(256)) ----------
const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i += 1) {
  EXP[i] = x;
  EXP[i + 255] = x;
  LOG[x] = i;
  x = x & 0x80 ? (x << 1) ^ 0x11d : x << 1;
}
const por = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function generador(grado) {
  let polinomio = [1];
  for (let i = 0; i < grado; i += 1) {
    const siguiente = new Array(polinomio.length + 1).fill(0);
    polinomio.forEach((c, j) => {
      siguiente[j] ^= c;
      siguiente[j + 1] ^= por(c, EXP[i]);
    });
    polinomio = siguiente;
  }
  return polinomio;
}

export function correccion(datos, grado) {
  const polinomio = generador(grado);
  const resto = [...datos, ...new Array(grado).fill(0)];
  for (let i = 0; i < datos.length; i += 1) {
    const factor = resto[i];
    if (factor) polinomio.forEach((c, j) => { resto[i + j] ^= por(c, factor); });
  }
  return resto.slice(datos.length);
}

// ---------- Del texto a los códigos ----------
function codigosDeDatos(bytes, version) {
  const bits = [];
  const anadir = (valor, cuantos) => { for (let i = cuantos - 1; i >= 0; i -= 1) bits.push((valor >> i) & 1); };
  anadir(0b0100, 4); // Modo byte.
  anadir(bytes.length, bitsDeLargo(version));
  for (const b of bytes) anadir(b, 8);
  const total = datosDe(version) * 8;
  anadir(0, Math.min(4, total - bits.length));
  while (bits.length % 8) bits.push(0);
  const codigos = [];
  for (let i = 0; i < bits.length; i += 8) codigos.push(bits.slice(i, i + 8).reduce((v, b) => v * 2 + b, 0));
  for (let relleno = 0xec; codigos.length < total / 8; relleno ^= 0xec ^ 0x11) codigos.push(relleno);
  return codigos;
}

// Reparte los datos en bloques, calcula la corrección de cada uno y los entrelaza.
export function entrelazar(datos, version) {
  const [deCorreccion, ...grupos] = BLOQUES[version];
  let desde = 0;
  const bloques = grupos.flatMap(([cuantos, largo]) => Array.from({ length: cuantos }, () => datos.slice(desde, desde += largo)));
  const correcciones = bloques.map((b) => correccion(b, deCorreccion));
  const porColumnas = (filas) => Array.from({ length: Math.max(...filas.map((f) => f.length)) }, (_, i) => filas.map((f) => f[i]))
    .flat().filter((c) => c !== undefined);
  return [...porColumnas(bloques), ...porColumnas(correcciones)];
}

// ---------- Información de formato y de versión ----------
// El valor y detrás el resto de dividirlo entre "divisor": con él se corrigen los fallos al leerlo.
function conResto(valor, divisor, bits) {
  let resto = valor << bits;
  const grado = (n) => 31 - Math.clz32(n);
  while (resto && grado(resto) >= bits) resto ^= divisor << (grado(resto) - bits);
  return (valor << bits) | resto;
}
// El nivel M se escribe 00, así que solo queda la máscara.
export const formato = (mascara) => conResto(mascara, 0b10100110111, 10) ^ 0b101010000010010;
export const informacionVersion = (version) => conResto(version, 0b1111100100101, 12);

// ---------- La matriz ----------
// Lo que no son datos: esquinas, alineación, líneas de sincronía y el sitio del formato y de la versión. null: ahí van datos.
function patrones(version) {
  const lado = version * 4 + 17;
  const m = Array.from({ length: lado }, () => new Array(lado).fill(null));
  const poner = (f, c, valor) => { if (f >= 0 && c >= 0 && f < lado && c < lado) m[f][c] = valor; };
  const anillo = (f, c) => Math.max(Math.abs(f), Math.abs(c));
  for (const [cf, cc] of [[3, 3], [3, lado - 4], [lado - 4, 3]]) {
    for (let f = -4; f <= 4; f += 1) for (let c = -4; c <= 4; c += 1) poner(cf + f, cc + c, [0, 1, 3].includes(anillo(f, c)));
  }
  for (let i = 8; i < lado - 8; i += 1) {
    m[6][i] = i % 2 === 0;
    m[i][6] = i % 2 === 0;
  }
  const centros = ALINEACION[version];
  const ultimo = centros.at(-1);
  for (const cf of centros) {
    for (const cc of centros) {
      if ((cf === 6 && (cc === 6 || cc === ultimo)) || (cf === ultimo && cc === 6)) continue; // Las esquinas.
      for (let f = -2; f <= 2; f += 1) for (let c = -2; c <= 2; c += 1) m[cf + f][cc + c] = anillo(f, c) !== 1;
    }
  }
  ponerFormato(m, 0);
  if (version >= 7) {
    const info = informacionVersion(version);
    for (let i = 0; i < 18; i += 1) {
      const bit = Boolean((info >> i) & 1);
      const [f, c] = [Math.floor(i / 3), lado - 11 + (i % 3)];
      m[f][c] = bit;
      m[c][f] = bit;
    }
  }
  return m;
}

// Va dos veces: alrededor de la esquina de arriba a la izquierda y repartida entre las otras dos.
function ponerFormato(m, mascara) {
  const lado = m.length;
  const info = formato(mascara);
  for (let i = 0; i < 15; i += 1) {
    const bit = Boolean((info >> i) & 1);
    m[i < 6 ? i : i < 8 ? i + 1 : lado - 15 + i][8] = bit;
    m[8][i < 8 ? lado - 1 - i : i === 8 ? 7 : 14 - i] = bit;
  }
  m[lado - 8][8] = true;
}

const MASCARAS = [
  (f, c) => (f + c) % 2 === 0,
  (f) => f % 2 === 0,
  (f, c) => c % 3 === 0,
  (f, c) => (f + c) % 3 === 0,
  (f, c) => (Math.floor(f / 2) + Math.floor(c / 3)) % 2 === 0,
  (f, c) => ((f * c) % 2) + ((f * c) % 3) === 0,
  (f, c) => (((f * c) % 2) + ((f * c) % 3)) % 2 === 0,
  (f, c) => (((f + c) % 2) + ((f * c) % 3)) % 2 === 0,
];

// Los datos suben y bajan en columnas de dos módulos, de derecha a izquierda, saltando la de sincronía.
export function colocar(codigos, version, mascara) {
  const m = patrones(version);
  const lado = m.length;
  let bit = 0;
  let sube = true;
  for (let derecha = lado - 1; derecha > 0; derecha -= derecha === 8 ? 3 : 2) {
    for (let paso = 0; paso < lado; paso += 1) {
      const f = sube ? lado - 1 - paso : paso;
      for (const c of [derecha, derecha - 1]) {
        if (m[f][c] !== null) continue;
        const valor = Boolean(((codigos[bit >> 3] ?? 0) >> (7 - (bit & 7))) & 1);
        m[f][c] = valor !== MASCARAS[mascara](f, c);
        bit += 1;
      }
    }
    sube = !sube;
  }
  ponerFormato(m, mascara);
  return m;
}

// Cuánto cuesta leer una matriz, según la norma: rachas largas, bloques de 2 x 2, dibujos parecidos a una esquina y desequilibrio
// entre claros y oscuros. Se elige la máscara con menos puntos.
export function puntos(m) {
  const lado = m.length;
  let total = 0;
  const lineas = [...m, ...m.map((_, c) => m.map((fila) => fila[c]))].map((l) => l.map((v) => (v ? '1' : '0')).join(''));
  for (const linea of lineas) {
    for (const racha of linea.match(/0{5,}|1{5,}/g) ?? []) total += racha.length - 2;
    for (let i = 0; i + 11 <= lado; i += 1) if (['10111010000', '00001011101'].includes(linea.slice(i, i + 11))) total += 40;
  }
  for (let f = 0; f + 1 < lado; f += 1) {
    for (let c = 0; c + 1 < lado; c += 1) if (m[f][c] === m[f][c + 1] && m[f][c] === m[f + 1][c] && m[f][c] === m[f + 1][c + 1]) total += 3;
  }
  const oscuros = m.flat().filter(Boolean).length;
  return total + 10 * Math.floor(Math.abs((oscuros * 100) / (lado * lado) - 50) / 5);
}

// { version, mascara, matriz }: "matriz" son filas de true (oscuro) y false. Se usa la versión más pequeña en la que quepa.
// "mascara" solo se fija en las comprobaciones.
export function codificarQr(texto, { mascara } = {}) {
  const bytes = [...new TextEncoder().encode(texto)];
  let version = 1;
  while (version <= VERSION_MAXIMA && bytes.length > capacidad(version)) version += 1;
  if (version > VERSION_MAXIMA) throw new RangeError(`No cabe en un código QR: ${bytes.length} bytes, y el máximo son ${capacidad(VERSION_MAXIMA)}.`);
  const codigos = entrelazar(codigosDeDatos(bytes, version), version);
  const candidatas = (mascara === undefined ? MASCARAS.map((_, n) => n) : [mascara]).map((n) => ({ version, mascara: n, matriz: colocar(codigos, version, n) }));
  return candidatas.map((c) => ({ ...c, puntos: puntos(c.matriz) })).reduce((mejor, c) => (c.puntos < mejor.puntos ? c : mejor));
}

// La matriz en un solo trazo para el "d" de un <path>, con un módulo por unidad y sin el margen.
export const trazoQr = (matriz) => matriz.map((fila, f) =>
  [...fila.map((v) => (v ? '1' : '0')).join('').matchAll(/1+/g)].map(({ index, 0: racha }) => `M${index} ${f}h${racha.length}v1h-${racha.length}z`).join('')).join('');
export const MARGEN = 4; // Módulos en blanco alrededor. La norma pide 4.
