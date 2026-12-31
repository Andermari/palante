// Escribe la hoja con los códigos QR de las mesas, para imprimirla en A4 y recortar las tarjetas. No es una página de la web: la
// pide el panel, con la sesión abierta, y no se guarda en ningún fichero.
import { escapar } from './lib/html.mjs';
import { idiomasDeLaWeb } from './lib/idiomas.mjs';
import { tarjetasDeMesas } from './lib/mesas.mjs';
import { htmlFuente } from './lib/piezas.mjs';
import { codificarQr, MARGEN, trazoQr } from './lib/qr.mjs';

// Medidas de web/panel/mesas.css, en milímetros: 3 x 3 tarjetas de 63 x 90.
const COLUMNAS = 3;
const FILAS = 3;
const [ANCHO, ALTO] = [63, 90];
const MARCA = 3; // Media cruz de corte.

export function svgQr(url) {
  const { matriz } = codificarQr(url);
  const lado = matriz.length + 2 * MARGEN;
  return `<svg class="qr" viewBox="${-MARGEN} ${-MARGEN} ${lado} ${lado}" role="img" aria-label="${escapar(url)}" shape-rendering="crispEdges"><path fill="#000" d="${trazoQr(matriz)}"/></svg>`;
}

// Una cruz pequeña en cada esquina de las tarjetas. Donde no hay tarjeta al lado, tampoco hace falta.
function svgCorte(cuantas) {
  const [ancho, alto] = [ANCHO * COLUMNAS, ALTO * FILAS];
  const cruces = new Set(Array.from({ length: cuantas }, (_, n) => [n % COLUMNAS, Math.floor(n / COLUMNAS)])
    .flatMap(([c, f]) => [[c, f], [c + 1, f], [c, f + 1], [c + 1, f + 1]].map(([x, y]) => `${x} ${y}`)));
  const trazo = [...cruces].map((cruz) => {
    const [x, y] = cruz.split(' ').map(Number);
    const entre = (n, minimo, maximo) => Math.min(maximo, Math.max(minimo, n));
    const [cx, cy] = [x * ANCHO, y * ALTO];
    return `M${entre(cx - MARCA, 0, ancho)} ${cy}H${entre(cx + MARCA, 0, ancho)}M${cx} ${entre(cy - MARCA, 0, alto)}V${entre(cy + MARCA, 0, alto)}`;
  }).join('');
  return `      <svg class="corte" viewBox="0 0 ${ancho} ${alto}" aria-hidden="true"><path d="${trazo}"/></svg>`;
}

const htmlTarjeta = ({ numero, nombre, url }, bar, idiomas) => {
  const enCada = (clave, valores) => [...new Set(idiomas.map((i) => i.t(clave, valores)))].map(escapar).join(' <span aria-hidden="true">·</span> ');
  return [
    '        <li class="tarjeta">',
    `          <p class="bar">${escapar(bar.toLocaleUpperCase('es'))}</p>`,
    `          ${svgQr(url)}`,
    `          <p class="rotulo">${enCada('comun.carta')}</p>`,
    `          <p class="mesa">${nombre ? escapar(nombre) : enCada('mesa.mesa', { numero })}</p>`,
    '        </li>',
  ].join('\n');
};

// La tarjeta es pequeña: aunque la web tenga más idiomas, el rótulo va en castellano y, si está encendido, en euskera. Quien prefiera
// otro lo elige en la carta, con el desplegable, que conserva la mesa.
const EN_LA_TARJETA = ['es', 'eu'];

// "ajustes", los publicados: de ahí salen el nombre del bar y los idiomas encendidos. "correcciones", las traducciones que ha cambiado el bar.
export function htmlHojaMesas(mesas, ajustes, correcciones = {}) {
  const tarjetas = tarjetasDeMesas(mesas);
  const idiomas = idiomasDeLaWeb(ajustes, correcciones).filter((i) => EN_LA_TARJETA.includes(i.codigo));
  const porHoja = COLUMNAS * FILAS;
  const hojas = Array.from({ length: Math.ceil(tarjetas.length / porHoja) }, (_, n) => tarjetas.slice(n * porHoja, (n + 1) * porHoja));
  return `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>QR de las mesas | ${escapar(ajustes.bar.nombre)}</title>
  <meta name="robots" content="noindex, nofollow">
  <meta name="theme-color" content="#ffffff">
  <meta name="color-scheme" content="light only">
  <link rel="icon" href="/icons/favicon.ico">
${htmlFuente('/')}
  <link rel="stylesheet" href="/css/styles.css">
  <link rel="stylesheet" href="/panel/mesas.css">
  <script src="/js/imprimir.js" defer></script>
</head>
<body class="hoja-mesas">
  <header class="barra">
    <div>
      <h1>QR de las mesas</h1>
      <p>Llevan a ${escapar(mesas.direccion)}/carta.html. Imprime en A4, a tamaño real (escala 100 %) y sin encabezados. Antes de recortar, prueba uno con el móvil.</p>
    </div>
    <a class="enlace" href="/panel/#ajustes">Volver a Ajustes</a>
    <button class="boton boton-principal" type="button" id="imprimir">Imprimir o guardar como PDF</button>
  </header>
  <main>
${hojas.map((suyas) => ['    <section class="hoja">', svgCorte(suyas.length), '      <ul role="list">', ...suyas.map((t) => htmlTarjeta(t, ajustes.bar.nombre, idiomas)), '      </ul>', '    </section>'].join('\n')).join('\n')}
  </main>
</body>
</html>
`;
}
