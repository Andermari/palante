// Tipo y medidas de una foto, leídos de sus propios bytes. Admite WebP y JPEG. No lee ficheros ni sabe de HTTP.

function medidasWebp(b) {
  // El tamaño que declara la cabecera tiene que caber en lo recibido: si no, el fichero está cortado.
  if (b.length < 30 || b.readUInt32LE(4) + 8 > b.length) return null;
  const bloque = b.toString('latin1', 12, 16);
  if (bloque === 'VP8 ') {
    if (b.readUIntBE(23, 3) !== 0x9d012a) return null;
    return { ancho: b.readUInt16LE(26) & 0x3fff, alto: b.readUInt16LE(28) & 0x3fff };
  }
  if (bloque === 'VP8L') {
    if (b[20] !== 0x2f) return null;
    const bits = b.readUInt32LE(21);
    return { ancho: (bits & 0x3fff) + 1, alto: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (bloque === 'VP8X') return { ancho: b.readUIntLE(24, 3) + 1, alto: b.readUIntLE(27, 3) + 1 };
  return null;
}

// En un JPEG las medidas están en el bloque SOF; se llega a él saltando de bloque en bloque.
function medidasJpeg(b) {
  let i = 2;
  while (i + 9 <= b.length && b[i] === 0xff) {
    const marca = b[i + 1];
    if (marca === 0xff) { i += 1; continue; }
    const esSof = marca >= 0xc0 && marca <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marca);
    if (esSof) return { alto: b.readUInt16BE(i + 5), ancho: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  return null;
}

// Devuelve { tipo: 'webp' | 'jpg', ancho, alto }, o null si no es una de esas fotos o no se pueden leer sus medidas.
export function leerImagen(b) {
  const esWebp = b.length >= 12 && b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP';
  const esJpeg = b.length >= 3 && b.readUIntBE(0, 3) === 0xffd8ff;
  const medidas = esWebp ? medidasWebp(b) : esJpeg ? medidasJpeg(b) : null;
  return medidas?.ancho && medidas.alto ? { tipo: esWebp ? 'webp' : 'jpg', ...medidas } : null;
}
