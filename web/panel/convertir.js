// Prepara una foto en el navegador antes de subirla: la endereza, la reduce y la guarda en WebP, con su miniatura.
// Donde no se puede crear WebP (Safari), sale en JPEG. No envía nada: de eso se ocupa panel.js.
// Uso: const { grande, miniatura } = await convertirFoto(fichero);  (los dos son Blob)
window.convertirFoto = (() => {
  const LADO_GRANDE = 1600;
  const LADO_MINIATURA = 480;
  const PESO_ORIGINAL = 40 * 1024 * 1024;
  const PESO_GRANDE = 2 * 1024 * 1024; // El mismo límite que aplica el servidor.
  const PESO_MINIATURA = 300 * 1024;
  const TIPOS = ['image/jpeg', 'image/png', 'image/webp'];

  // Las fotos de móvil suelen guardarse tumbadas, con una nota (EXIF) que dice cómo girarlas.
  async function abrir(fichero) {
    try {
      return await createImageBitmap(fichero, { imageOrientation: 'from-image' });
    } catch {
      // Navegadores sin esa opción: una etiqueta img ya la endereza.
      const direccion = URL.createObjectURL(fichero);
      try {
        const imagen = new Image();
        imagen.src = direccion;
        await imagen.decode();
        return imagen;
      } catch {
        throw new Error('No se puede abrir: no parece una foto o está dañada.');
      } finally {
        URL.revokeObjectURL(direccion);
      }
    }
  }

  // Dibuja la foto con ese lado mayor como máximo. Nunca la amplía.
  function reducir(origen, lado) {
    const ancho = origen.naturalWidth ?? origen.width;
    const alto = origen.naturalHeight ?? origen.height;
    const escala = Math.min(1, lado / Math.max(ancho, alto));
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(ancho * escala));
    lienzo.height = Math.max(1, Math.round(alto * escala));
    const pincel = lienzo.getContext('2d');
    pincel.fillStyle = '#ffffff'; // Un PNG transparente queda sobre blanco, como en la web.
    pincel.fillRect(0, 0, lienzo.width, lienzo.height);
    pincel.imageSmoothingQuality = 'high';
    pincel.drawImage(origen, 0, 0, lienzo.width, lienzo.height);
    return lienzo;
  }

  const enBlob = (lienzo, tipo, calidad) => new Promise((resolver) => { lienzo.toBlob(resolver, tipo, calidad); });

  // Si no sabe crear WebP, el navegador devuelve otro tipo sin avisar. Una foto con mucho detalle baja de calidad hasta caber.
  async function codificar(lienzo, pesoMaximo) {
    for (const rebaja of [0, 0.15, 0.3, 0.45]) {
      let blob = await enBlob(lienzo, 'image/webp', 0.8 - rebaja);
      if (blob?.type !== 'image/webp') blob = await enBlob(lienzo, 'image/jpeg', 0.82 - rebaja);
      if (!['image/webp', 'image/jpeg'].includes(blob?.type)) throw new Error('Este navegador no puede preparar la foto. Prueba con otro.');
      if (blob.size <= pesoMaximo) return blob;
    }
    throw new Error('Ocupa demasiado incluso reducida. Prueba con otra foto.');
  }

  return async (fichero) => {
    if (!TIPOS.includes(fichero.type)) throw new Error('No es una foto JPG, PNG o WebP.');
    if (fichero.size > PESO_ORIGINAL) throw new Error('Es demasiado grande: el máximo es 40 MB.');
    const origen = await abrir(fichero);
    const lienzo = reducir(origen, LADO_GRANDE);
    origen.close?.();
    return {
      grande: await codificar(lienzo, PESO_GRANDE),
      miniatura: await codificar(reducir(lienzo, LADO_MINIATURA), PESO_MINIATURA),
    };
  };
})();
