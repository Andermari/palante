// Piezas comunes para escribir las páginas de la web. Solo trabajan con texto: no leen ni escriben ficheros.
export const DOMINIO = 'https://www.elpalante.example';

export const escapar = (texto) =>
  String(texto).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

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
