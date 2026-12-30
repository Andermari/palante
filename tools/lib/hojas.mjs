// Reparte los platos de la carta impresa en hojas A4. Solo hace cuentas: no escribe HTML ni ficheros.
// Las alturas son una estimación prudente en píxeles (96 por pulgada). Si se quedara corta, no se pierde nada:
// la hoja no tiene altura fija y el navegador pasa lo que no quepa a la siguiente (css/imprimir.css).

const ANCHO_LETRA = 0.52; // Ancho medio de una letra de Montserrat respecto a su tamaño.

export function lineas(texto, tamano, ancho) {
  const n = (texto.length * tamano * ANCHO_LETRA) / ancho;
  return n <= 1 ? 1 : Math.ceil(n / 0.88); // Al partir por palabras se pierde un poco de cada línea.
}

const sumar = (valores) => valores.reduce((a, b) => a + b, 0);

// Parte una lista en los mínimos trozos que caben en "capacidad", con alturas parecidas.
export function trocear(platos, alturaDe, capacidad) {
  const llenar = (tope) => {
    const trozos = [];
    let usado = Infinity;
    for (const plato of platos) {
      const alto = alturaDe(plato);
      if (usado + alto > tope) {
        trozos.push([]);
        usado = 0;
      }
      trozos.at(-1).push(plato);
      usado += alto;
    }
    return trozos;
  };
  let mejor = llenar(capacidad);
  for (let tope = capacidad - 10; tope > 0; tope -= 10) {
    const prueba = llenar(tope);
    if (prueba.length > mejor.length) break;
    mejor = prueba;
  }
  return mejor;
}

// La forma más igualada de poner unos trozos en dos columnas, o null si no caben.
// Un trozo es { alto, continua }: "continua" indica que sigue la sección del trozo anterior.
function enColumnas(trozos, capacidad) {
  if (sumar(trozos.map((t) => t.alto)) > capacidad * 2) return null;
  let mejor = null;
  for (let reparto = 0; reparto < 2 ** (trozos.length - 1); reparto += 1) {
    const columnaDe = (i) => ((reparto << 1) >> i) & 1; // El primero, siempre en la columna 0.
    if (trozos.some((t, i) => i > 0 && t.continua && columnaDe(i) === columnaDe(i - 1))) continue;
    const columnas = [0, 1].map((c) => trozos.filter((_, i) => columnaDe(i) === c));
    const alturas = columnas.map((c) => sumar(c.map((t) => t.alto)));
    const coste = alturas[0] ** 2 + alturas[1] ** 2;
    if (Math.max(...alturas) <= capacidad && (!mejor || coste < mejor.coste)) mejor = { coste, columnas };
  }
  if (!mejor) return null;
  // A la izquierda, la columna de la que sigue una sección (de esta hoja o de la anterior); si no hay, la de menos secciones.
  const [a, b] = mejor.columnas;
  const sigue = trozos.findIndex((t, i) => i > 0 && t.continua);
  const cambiar = sigue > 0 ? b.includes(trozos[sigue - 1]) : !trozos[0].continua && b.length > 0 && b.length < a.length;
  return { ...mejor, columnas: cambiar ? [b, a] : [a, b] };
}

// Hojas de dos columnas, con los trozos en orden: las menos posibles y, entre esas, las más igualadas.
// "capacidadDe(n)" es la altura útil de la hoja n (la primera lleva una cabecera más alta).
export function repartirEnHojas(trozos, capacidadDe) {
  const resueltos = new Map();
  const desde = (i) => {
    if (i === trozos.length) return { coste: 0, hojas: [] };
    if (resueltos.has(i)) return resueltos.get(i);
    let mejor = null;
    for (let j = i + 1; j <= trozos.length; j += 1) {
      const hoja = enColumnas(trozos.slice(i, j), capacidadDe(i === 0 ? 0 : 1));
      if (!hoja) break;
      const resto = desde(j);
      const total = { coste: hoja.coste + resto.coste, hojas: [hoja.columnas, ...resto.hojas] };
      const menos = !mejor || total.hojas.length < mejor.hojas.length;
      if (menos || (total.hojas.length === mejor.hojas.length && total.coste < mejor.coste)) mejor = total;
    }
    resueltos.set(i, mejor);
    return mejor;
  };
  return desde(0).hojas;
}
