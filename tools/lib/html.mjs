// Piezas comunes para escribir las páginas de la web. Solo trabajan con texto: no leen ni escriben ficheros.
export const DOMINIO = 'https://www.elpalante.example';

export const escapar = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// "32,00 €", o "32 €" con "corto" si no hay céntimos.
export const enEuros = (importe, { corto = false } = {}) =>
  `${(corto && Number.isInteger(importe) ? String(importe) : importe.toFixed(2)).replace('.', ',')}\u00a0€`;

// "<" se escribe como \u003c para que ningún dato pueda cerrar la etiqueta script.
export const jsonld = (datos) =>
  `<script type="application/ld+json">\n${JSON.stringify(datos, null, 2).replace(/</g, '\\u003c')}\n</script>`;

// Cambia lo que hay entre las marcas <!-- nombre:inicio --> y <!-- nombre:fin -->.
export function reemplazar(html, nombre, contenido, pagina) {
  const inicio = `<!-- ${nombre}:inicio -->`;
  const fin = `<!-- ${nombre}:fin -->`;
  const a = html.indexOf(inicio);
  const b = html.indexOf(fin);
  if (a === -1 || b < a) throw new Error(`Faltan las marcas ${inicio} y ${fin} en web/${pagina}`);
  const sangria = html.slice(html.lastIndexOf('\n', b) + 1, b);
  return `${html.slice(0, a + inicio.length)}\n${contenido}\n${/^\s*$/.test(sangria) ? sangria : ''}${html.slice(b)}`;
}

// Un bloque que solo existe a veces, como el enlace a una página que se puede apagar. Con contenido, se escribe con sus marcas
// delante de la línea "ancla"; sin él, se quita entero, marcas incluidas: la página queda como si nunca hubiera estado.
export function ponerOQuitar(html, nombre, contenido, ancla, pagina) {
  const limpio = html.replace(new RegExp(`^[ \\t]*<!-- ${nombre}:inicio -->\\n[^]*?<!-- ${nombre}:fin -->\\n`, 'm'), '');
  if (!contenido) return limpio;
  const i = limpio.indexOf(ancla);
  if (i === -1 || limpio.indexOf(ancla, i + 1) !== -1) throw new Error(`No se sabe dónde poner "${nombre}" en web/${pagina}: falta o está repetido ${ancla.trim()}`);
  const linea = limpio.lastIndexOf('\n', i) + 1;
  const sangria = /^[ \t]*/.exec(limpio.slice(linea))[0];
  return `${limpio.slice(0, linea)}${sangria}<!-- ${nombre}:inicio -->\n${contenido}\n${sangria}<!-- ${nombre}:fin -->\n${limpio.slice(linea)}`;
}
