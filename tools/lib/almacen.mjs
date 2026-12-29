// Guarda y lee los datos de la demo en ficheros. No sabe nada de reglas de negocio.
// Las operaciones son síncronas a propósito: entre leer y escribir no se cuela otra petición.
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const esperar = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// Se escribe en un temporal y se renombra: si algo falla a medias, el fichero bueno sigue entero.
export function escribirAtomico(ruta, contenido) {
  mkdirSync(dirname(ruta), { recursive: true });
  const temporal = `${ruta}.${process.pid}.tmp`;
  try {
    writeFileSync(temporal, contenido);
    for (let intento = 1; ; intento += 1) {
      try {
        renameSync(temporal, ruta);
        return;
      } catch (error) {
        // En Windows, el antivirus o el editor pueden tener el fichero abierto un instante.
        if (intento === 6 || !['EPERM', 'EACCES', 'EBUSY'].includes(error.code)) throw error;
        esperar(40 * intento);
      }
    }
  } catch (error) {
    rmSync(temporal, { force: true });
    throw error;
  }
}

function leerJson(ruta, siNoExiste) {
  let contenido;
  try {
    contenido = readFileSync(ruta, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT' && siNoExiste !== undefined) return siNoExiste;
    throw error;
  }
  try {
    return JSON.parse(contenido.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error(`El fichero ${ruta} está dañado: no es un JSON válido.`);
  }
}

export function crearAlmacen(raiz) {
  const rutas = {
    carta: join(raiz, 'web', 'data', 'carta.json'),
    html: join(raiz, 'web', 'carta.html'),
    borrador: join(raiz, 'datos', 'carta.borrador.json'),
    reservas: join(raiz, 'datos', 'reservas.json'),
    aforo: join(raiz, 'datos', 'aforo.json'),
  };
  const guardar = (ruta, datos) => escribirAtomico(ruta, `${JSON.stringify(datos, null, 2)}\n`);
  mkdirSync(join(raiz, 'datos'), { recursive: true });

  return {
    leerPublicada: () => leerJson(rutas.carta),
    leerHtml: () => readFileSync(rutas.html, 'utf8'),
    // Publica las dos cosas o ninguna: si falla la página, se recuperan los datos anteriores.
    publicar(textoCarta, html) {
      const anterior = readFileSync(rutas.carta, 'utf8');
      escribirAtomico(rutas.carta, anterior.includes('\r\n') ? textoCarta.replaceAll('\n', '\r\n') : textoCarta);
      try {
        escribirAtomico(rutas.html, html);
      } catch (error) {
        escribirAtomico(rutas.carta, anterior);
        throw error;
      }
    },
    // El borrador solo existe mientras hay cambios sin publicar.
    leerBorrador: () => leerJson(rutas.borrador, null),
    guardarBorrador: (carta) => guardar(rutas.borrador, carta),
    borrarBorrador: () => rmSync(rutas.borrador, { force: true }),
    leerReservas: () => leerJson(rutas.reservas, []),
    guardarReservas: (reservas) => guardar(rutas.reservas, reservas),
    leerAforo: () => leerJson(rutas.aforo, {}),
    guardarAforo: (aforo) => guardar(rutas.aforo, aforo),
  };
}
