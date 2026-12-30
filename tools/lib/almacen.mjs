// Guarda y lee los datos de la demo en ficheros. No sabe nada de reglas de negocio.
// Las operaciones son síncronas a propósito: entre leer y escribir no se cuela otra petición.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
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

const leerSiExiste = (ruta) => (existsSync(ruta) ? readFileSync(ruta, 'utf8') : null);

export function crearAlmacen(raiz) {
  const rutas = {
    carta: join(raiz, 'web', 'data', 'carta.json'),
    ajustes: join(raiz, 'web', 'data', 'ajustes.json'),
    textos: join(raiz, 'web', 'data', 'textos.json'),
    borrador: join(raiz, 'datos', 'carta.borrador.json'),
    borradorAjustes: join(raiz, 'datos', 'ajustes.borrador.json'),
    borradorTextos: join(raiz, 'datos', 'textos.borrador.json'),
    privados: join(raiz, 'datos', 'ajustes-privados.json'),
    reservas: join(raiz, 'datos', 'reservas.json'),
    aforo: join(raiz, 'datos', 'aforo.json'),
  };
  const rutaPagina = (pagina) => join(raiz, 'web', pagina);
  const enTexto = (datos) => `${JSON.stringify(datos, null, 2)}\n`;
  const guardar = (ruta, datos) => escribirAtomico(ruta, enTexto(datos));
  mkdirSync(join(raiz, 'datos'), { recursive: true });

  return {
    leerPublicada: () => leerJson(rutas.carta),
    leerAjustes: () => leerJson(rutas.ajustes),
    leerTextos: () => leerJson(rutas.textos),
    leerPaginas: (paginas) => Object.fromEntries(paginas.map((p) => [p, leerSiExiste(rutaPagina(p))])),
    // Publica todo o nada: si falla algún fichero, se recuperan los que ya se habían escrito.
    // Los datos van al final: mientras no cambien, el borrador sigue contando como pendiente.
    publicar({ textoCarta, ajustes, textos, paginas }) {
      const escritos = [];
      const escribir = (ruta, contenido, anterior = leerSiExiste(ruta)) => {
        if (contenido === anterior) return;
        escribirAtomico(ruta, contenido);
        escritos.push([ruta, anterior]);
      };
      const escribirDatos = (ruta, contenido) => {
        const anterior = readFileSync(ruta, 'utf8');
        escribir(ruta, anterior.includes('\r\n') ? contenido.replaceAll('\n', '\r\n') : contenido, anterior);
      };
      try {
        for (const [pagina, html] of Object.entries(paginas)) escribir(rutaPagina(pagina), html);
        escribirDatos(rutas.carta, textoCarta);
        escribirDatos(rutas.ajustes, enTexto(ajustes));
        escribirDatos(rutas.textos, enTexto(textos));
      } catch (error) {
        for (const [ruta, anterior] of escritos.reverse()) {
          if (anterior === null) rmSync(ruta, { force: true });
          else escribirAtomico(ruta, anterior);
        }
        throw error;
      }
    },
    // Los borradores solo existen mientras hay cambios sin publicar.
    leerBorrador: () => leerJson(rutas.borrador, null),
    guardarBorrador: (carta) => guardar(rutas.borrador, carta),
    borrarBorrador: () => rmSync(rutas.borrador, { force: true }),
    leerBorradorAjustes: () => leerJson(rutas.borradorAjustes, null),
    guardarBorradorAjustes: (ajustes) => guardar(rutas.borradorAjustes, ajustes),
    borrarBorradorAjustes: () => rmSync(rutas.borradorAjustes, { force: true }),
    leerBorradorTextos: () => leerJson(rutas.borradorTextos, null),
    guardarBorradorTextos: (textos) => guardar(rutas.borradorTextos, textos),
    borrarBorradorTextos: () => rmSync(rutas.borradorTextos, { force: true }),
    leerPrivados: () => leerJson(rutas.privados, {}),
    guardarPrivados: (privados) => guardar(rutas.privados, privados),
    leerReservas: () => leerJson(rutas.reservas, []),
    guardarReservas: (reservas) => guardar(rutas.reservas, reservas),
    leerAforo: () => leerJson(rutas.aforo, {}),
    guardarAforo: (aforo) => guardar(rutas.aforo, aforo),
  };
}
