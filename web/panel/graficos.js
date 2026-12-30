// Los gráficos de Estadísticas, en SVG y sin librerías. Cada función recibe el ancho disponible en píxeles y los datos, y devuelve
// un <svg>. Se vuelven a dibujar al cambiar el ancho: así la letra mide siempre lo mismo.
// "resumen" es la conclusión, en una frase: la lee quien no ve el gráfico. Lo que sale al pasar el ratón va en "data-nota".
window.Graficos = (() => {
  // Negro, grises y un solo acento, el amarillo de la marca, para lo que más destaca.
  const COLOR = { comida: '#a3a3a3', cena: '#141414', barra: '#a3a3a3', acento: '#ffd700', eje: '#8a8a8a', guia: '#e4e4e4', texto: '#141414', texto2: '#5e5e5e' };
  const LETRA = 12;

  function trazar(etiqueta, atributos = {}, ...hijos) {
    const nodo = document.createElementNS('http://www.w3.org/2000/svg', etiqueta);
    for (const [nombre, valor] of Object.entries(atributos)) if (valor != null) nodo.setAttribute(nombre, valor);
    nodo.append(...hijos.filter((h) => h != null));
    return nodo;
  }
  const lienzo = (ancho, alto, resumen, ...hijos) =>
    trazar('svg', { width: ancho, height: alto, viewBox: `0 0 ${ancho} ${alto}`, role: 'img', 'aria-label': resumen, 'font-size': LETRA }, ...hijos);
  const rotular = (x, y, texto, atributos = {}) => trazar('text', { x, y, fill: COLOR.texto2, ...atributos }, texto);
  const linea = (x1, y1, x2, y2, stroke) => trazar('line', { x1, y1, x2, y2, stroke, 'stroke-width': 1, 'shape-rendering': 'crispEdges' });

  // Un rectángulo con dos esquinas redondeadas: las de arriba, o las de la derecha.
  function bloque(x, y, w, h, color, redondas) {
    const r = Math.min(3, w / 2, h);
    const d = {
      arriba: `M${x},${y + h}V${y + r}q0,${-r} ${r},${-r}h${w - 2 * r}q${r},0 ${r},${r}V${y + h}z`,
      derecha: `M${x},${y}h${w - r}q${r},0 ${r},${r}v${h - 2 * r}q0,${r} ${-r},${r}H${x}z`,
      ninguna: `M${x},${y}h${w}v${h}h${-w}z`,
    }[redondas];
    return trazar('path', { d, fill: color });
  }

  // Marcas redondas para un eje que empieza en cero, cuatro como mucho.
  function marcas(maximo) {
    let paso = 1;
    for (let n = 0; maximo / paso > 4; n += 1) paso = [1, 2, 5][n % 3] * 10 ** Math.floor(n / 3);
    return Array.from({ length: Math.ceil(maximo / paso) + 1 }, (_, i) => i * paso);
  }

  // "tramos": [{ rotulo, nota, comida, cena }], uno por día o por semana. La cena va encima de la comida.
  function columnas(ancho, { tramos, resumen }) {
    const [alto, arriba, abajo] = [220, 10, 26];
    const eje = marcas(Math.max(1, ...tramos.map((t) => t.comida + t.cena)));
    const izquierda = String(eje.at(-1)).length * 9 + 8;
    const suelo = alto - abajo;
    const altura = (valor) => ((suelo - arriba) * valor) / eje.at(-1);
    const banda = (ancho - izquierda) / tramos.length;
    const grueso = Math.max(1.5, Math.min(24, banda - Math.max(1, banda * 0.3)));
    const cada = Math.max(1, Math.ceil(58 / banda)); // Un rótulo cada tantos: no se pisan.
    const barras = tramos.map((t, i) => {
      const x = izquierda + banda * i + (banda - grueso) / 2;
      const [comida, cena] = [altura(t.comida), altura(t.cena)];
      const hueco = t.comida && t.cena ? Math.min(2, cena / 2) : 0; // Separa los dos trozos.
      const centro = izquierda + banda * (i + 0.5);
      return trazar('g', { 'data-nota': t.nota },
        trazar('rect', { x: izquierda + banda * i, y: arriba, width: banda, height: suelo - arriba, fill: 'transparent' }),
        t.comida ? bloque(x, suelo - comida, grueso, comida, COLOR.comida, t.cena ? 'ninguna' : 'arriba') : null,
        t.cena ? bloque(x, suelo - comida - cena, grueso, cena - hueco, COLOR.cena, 'arriba') : null,
        i % cada === 0 && (i === 0 || centro + 26 <= ancho)
          ? rotular(i === 0 ? izquierda : centro, alto - 6, t.rotulo, { 'text-anchor': i === 0 ? 'start' : 'middle' }) : null);
    });
    return lienzo(ancho, alto, resumen,
      ...eje.flatMap((v) => [linea(izquierda, suelo - altura(v), ancho, suelo - altura(v), v ? COLOR.guia : COLOR.eje),
        rotular(izquierda - 8, suelo - altura(v) + 4, String(v), { 'text-anchor': 'end' })]),
      ...barras);
  }

  // "filas": [{ rotulo, valor, texto, nota }]. La más alta va con el acento; si empatan, todas las que empatan.
  function barras(ancho, { filas, resumen }) {
    const derecha = Math.max(...filas.map((f) => f.texto.length)) * 7.4 + 10;
    const alLado = Math.max(...filas.map((f) => f.rotulo.length)) * 7.4 + 12;
    const encima = ancho - alLado - derecha < 80; // No queda sitio para la barra: el rótulo va encima.
    const [alto, izquierda, baja] = encima ? [48, 0.5, 20] : [32, alLado, 0];
    const maximo = Math.max(1, ...filas.map((f) => f.valor));
    return lienzo(ancho, filas.length * alto, resumen, ...filas.map((f, i) => {
      const largo = ((ancho - izquierda - derecha) * f.valor) / maximo;
      const y = i * alto;
      return trazar('g', { 'data-nota': f.nota },
        trazar('rect', { x: 0, y, width: ancho, height: alto, fill: 'transparent' }),
        rotular(0, y + 20, f.rotulo, { fill: COLOR.texto, 'font-size': 13 }),
        f.valor ? bloque(izquierda, y + baja + 7, Math.max(2, largo), 18, f.valor === maximo ? COLOR.acento : COLOR.barra, 'derecha') : null,
        rotular(izquierda + largo + 8, y + baja + 20, f.texto, { fill: COLOR.texto, 'font-size': 13, 'font-weight': f.valor === maximo ? 600 : 400 }));
    }), encima ? null : linea(izquierda, 0, izquierda, filas.length * alto, COLOR.eje));
  }

  // La intensidad dice cuánto se llena. Cinco tonos y no un degradado: el número tiene que leerse encima de todos.
  const TONOS = [['#f1f1f1', 0], ['#d2d2d2', 20], ['#a8a8a8', 40], ['#5c5c5c', 60], ['#141414', 80]];
  const tonoDe = (valor) => TONOS.findLast(([, desde]) => valor >= desde)[0];

  // "columnas": los rótulos de arriba. "filas": [{ rotulo, celdas: [{ valor, texto, nota }] }]; con valor null, no hay dato.
  function rejilla(ancho, { columnas: rotulos, filas, resumen }) {
    const [izquierda, arriba, alto, hueco] = [58, 24, 48, 2];
    const celda = (ancho - izquierda) / rotulos.length;
    return lienzo(ancho, arriba + filas.length * alto, resumen,
      ...rotulos.map((r, i) => rotular(izquierda + celda * (i + 0.5), 14, r, { 'text-anchor': 'middle' })),
      ...filas.flatMap((f, n) => {
        const y = arriba + n * alto;
        return [rotular(0, y + alto / 2 + 4, f.rotulo, { fill: COLOR.texto, 'font-size': 13 }), ...f.celdas.map(({ valor, texto, nota }, i) => {
          const fondo = valor === null ? '#ffffff' : tonoDe(valor);
          return trazar('g', { 'data-nota': nota },
            trazar('rect', {
              x: izquierda + celda * i + hueco / 2, y: y + hueco / 2, width: celda - hueco, height: alto - hueco, rx: 4, fill: fondo,
              ...(valor === null && { stroke: COLOR.guia, 'stroke-dasharray': '3 3' }),
            }),
            rotular(izquierda + celda * (i + 0.5), y + alto / 2 + 4, celda < 34 ? texto.replace('%', '') : texto, {
              'text-anchor': 'middle', 'font-size': celda < 42 ? 11 : 13, 'font-weight': 500, fill: valor === null ? COLOR.texto2 : valor >= 60 ? '#ffffff' : COLOR.texto,
            }));
        })];
      }));
  }

  return { COLOR, TONOS, columnas, barras, rejilla };
})();
