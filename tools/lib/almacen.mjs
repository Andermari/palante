// Guarda y lee los datos de la demo en ficheros. No sabe nada de reglas de negocio.
// Las operaciones son síncronas a propósito: entre leer y escribir no se cuela otra petición.
import { randomBytes } from 'node:crypto';
import {
  closeSync, copyFileSync, existsSync, fstatSync, fsyncSync, mkdirSync, openSync, readdirSync, readFileSync, readSync, renameSync, rmdirSync, rmSync,
  writeFileSync, writeSync,
} from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { carpetaDe, TRADUCCIONES } from './idiomas/lista.mjs';

const esperar = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

// Se escribe en un temporal y se renombra: si algo falla a medias, el fichero bueno sigue entero.
export function escribirAtomico(ruta, contenido, opciones) {
  mkdirSync(dirname(ruta), { recursive: true });
  const temporal = `${ruta}.${process.pid}.tmp`;
  try {
    writeFileSync(temporal, contenido, opciones);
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

// Ficheros en los que solo se añade: una línea con un JSON por apunte. Lo ya escrito no se toca nunca.
function anadirLinea(ruta, apunte) {
  mkdirSync(dirname(ruta), { recursive: true });
  const fichero = openSync(ruta, 'a+', 0o600);
  try {
    // Si se fue la luz a media línea, la nueva empieza en otra: solo se pierde la que quedó a medias.
    const { size } = fstatSync(fichero);
    const ultimo = Buffer.alloc(1);
    if (size) readSync(fichero, ultimo, 0, 1, size - 1);
    const linea = Buffer.from(`${size && ultimo[0] !== 10 ? '\n' : ''}${JSON.stringify(apunte)}\n`);
    for (let escrito = 0; escrito < linea.length;) escrito += writeSync(fichero, linea, escrito);
    fsyncSync(fichero); // En el disco antes de decir que está hecho.
  } finally {
    closeSync(fichero);
  }
}

// Devuelve { apuntes, danadas }: cuántas líneas no se entienden, para poder decirlo en vez de callarlo.
function leerLineas(ruta) {
  if (!existsSync(ruta)) return { apuntes: [], danadas: 0 };
  const apuntes = [];
  let danadas = 0;
  for (const linea of readFileSync(ruta, 'utf8').split('\n')) {
    if (!linea.trim()) continue;
    try {
      apuntes.push(JSON.parse(linea));
    } catch {
      danadas += 1;
    }
  }
  return { apuntes, danadas };
}

const CORREOS_GUARDADOS = 200; // En la bandeja de salida; los más antiguos se borran.

// Al apagar un idioma, sus páginas se borran una a una: web/eu/ no puede quedarse como una carpeta vacía.
export function quitarCarpetasVacias(web) {
  for (const carpeta of TRADUCCIONES.map(carpetaDe).flatMap((suya) => [`${suya}imprimir`, `${suya}js`, suya])) {
    const ruta = join(web, carpeta);
    if (existsSync(ruta) && !readdirSync(ruta).length) rmdirSync(ruta);
  }
}

// Los textos fijos y los emails que el bar ha revisado o corregido. Cuando solo había euskera, el fichero era euskera.json: se lee
// mientras no exista el de ahora.
export const leerTraducciones = (web) => {
  const leer = (nombre) => leerJson(join(web, 'data', nombre), null);
  return leer('traducciones.json') ?? leer('euskera.json') ?? { textos: {} };
};

const leerSiExiste = (ruta) => (existsSync(ruta) ? readFileSync(ruta, 'utf8') : null);

export function crearAlmacen(raiz) {
  const rutas = {
    carta: join(raiz, 'web', 'data', 'carta.json'),
    ajustes: join(raiz, 'web', 'data', 'ajustes.json'),
    textos: join(raiz, 'web', 'data', 'textos.json'),
    galeria: join(raiz, 'web', 'data', 'galeria.json'),
    paginas: join(raiz, 'web', 'data', 'paginas.json'),
    traducciones: join(raiz, 'web', 'data', 'traducciones.json'),
    traduccionesAntiguas: join(raiz, 'web', 'data', 'euskera.json'),
    privados: join(raiz, 'datos', 'ajustes-privados.json'),
    reservas: join(raiz, 'datos', 'reservas.json'),
    solicitudes: join(raiz, 'datos', 'solicitudes.json'),
    mensajes: join(raiz, 'datos', 'mensajes.json'),
    programacion: join(raiz, 'datos', 'programacion.json'),
    aforo: join(raiz, 'datos', 'aforo.json'),
    cierres: join(raiz, 'datos', 'cierres.json'),
    sugerencias: join(raiz, 'datos', 'sugerencias.json'),
    notas: join(raiz, 'datos', 'notas.json'),
    emails: join(raiz, 'datos', 'emails.json'),
    contactos: join(raiz, 'datos', 'contactos.json'),
    correo: join(raiz, 'datos', 'correo'),
    enviados: join(raiz, 'datos', 'enviados'),
    telegram: join(raiz, 'datos', 'telegram-estado.json'),
    trabajadores: join(raiz, 'datos', 'trabajadores.json'),
    registro: join(raiz, 'datos', 'registro.jsonl'),
    fichajes: join(raiz, 'datos', 'fichajes.jsonl'),
    historial: join(raiz, 'datos', 'historial'),
  };
  const rutaBorrador = (parte) => join(raiz, 'datos', `${parte}.borrador.json`); // carta, galeria, ajustes, textos, paginas o traducciones
  const NOMBRES_ANTIGUOS = { traducciones: 'euskera' }; // Un borrador guardado con el nombre que tenía esa parte. Al cambiarlo, pasa al de ahora.
  const borrarAntiguo = (parte) => { if (NOMBRES_ANTIGUOS[parte]) rmSync(rutaBorrador(NOMBRES_ANTIGUOS[parte]), { force: true }); };
  const rutaPagina = (pagina) => join(raiz, 'web', pagina);
  // Los únicos ficheros de fotos que se escriben o se borran son los que crea el panel, con su nombre propio.
  const rutaSubida = (ruta) => {
    if (!/^img\/galeria\/g-[0-9a-f]{16}(-min)?\.(webp|jpg)$/.test(ruta)) throw new Error(`No es una foto subida por el panel: ${ruta}`);
    return join(raiz, 'web', ruta);
  };
  const enTexto = (datos) => `${JSON.stringify(datos, null, 2)}\n`;
  const guardar = (ruta, datos) => escribirAtomico(ruta, enTexto(datos));
  const listar = (carpeta) => (existsSync(carpeta) ? readdirSync(carpeta) : []);
  const rutaMarca = (marca) => {
    if (!/^[a-z0-9-]+$/.test(marca)) throw new Error(`Marca de envío no válida: ${marca}`);
    return join(rutas.enviados, marca);
  };
  // Los nombres empiezan por la fecha: en orden alfabético, el último es el más reciente.
  const correos = () => listar(rutas.correo).filter((f) => /^\d+-[0-9a-f]{8}\.json$/.test(f)).sort().reverse();
  const leerCorreo = (id) => ({ id, ...leerJson(join(rutas.correo, `${id}.json`)) });
  // Los seis ficheros de web/data, tal cual: { carta: '{...}', ... }.
  const PUBLICADOS = ['carta', 'galeria', 'ajustes', 'textos', 'paginas', 'traducciones'];
  const leerPublicado = () => Object.fromEntries(PUBLICADOS.map((parte) => [
    parte, leerSiExiste(rutas[parte]) ?? enTexto(leerTraducciones(join(raiz, 'web'))), // Solo puede faltar el de las traducciones.
  ]));
  const rutaVersion = (id) => {
    if (!/^\d+-[0-9a-f]{8}$/.test(id)) throw new Error(`Versión no válida: ${id}`);
    return join(rutas.historial, id);
  };
  mkdirSync(join(raiz, 'datos'), { recursive: true });

  // Escribe todo o nada: si falla algún fichero, se recuperan los que ya se habían escrito.
  // Los datos van al final: mientras no cambien, el borrador sigue contando como pendiente.
  // Una página con null en lugar de su contenido se borra: se ha apagado.
  function escribirWeb(paginas, datos) {
    const escritos = [];
    const escribir = (ruta, contenido, anterior = leerSiExiste(ruta)) => {
      if (contenido === anterior) return;
      if (contenido === null) rmSync(ruta, { force: true, maxRetries: 5, retryDelay: 40 });
      else escribirAtomico(ruta, contenido);
      escritos.push([ruta, anterior]);
    };
    try {
      for (const [pagina, html] of Object.entries(paginas)) escribir(rutaPagina(pagina), html);
      for (const parte of PUBLICADOS) escribir(rutas[parte], datos[parte]);
      escribir(rutas.traduccionesAntiguas, null);
      quitarCarpetasVacias(join(raiz, 'web'));
    } catch (error) {
      for (const [ruta, anterior] of escritos.reverse()) {
        if (anterior === null) rmSync(ruta, { force: true });
        else escribirAtomico(ruta, anterior);
      }
      throw error;
    }
  }

  return {
    leerPublicada: () => leerJson(rutas.carta),
    leerAjustes: () => leerJson(rutas.ajustes),
    leerTextos: () => leerJson(rutas.textos),
    leerGaleria: () => leerJson(rutas.galeria),
    leerPropias: () => leerJson(rutas.paginas), // Lo que el bar escribe en la pestaña Páginas; leerPaginas lee los .html.
    leerPaginas: (paginas) => Object.fromEntries(paginas.map((p) => [p, leerSiExiste(rutaPagina(p))])),
    leerTraducciones: () => leerTraducciones(join(raiz, 'web')),
    publicar({ textoCarta, textoGaleria, ajustes, textos, propias, traducciones, paginas }) {
      const nuevos = {
        carta: textoCarta, galeria: textoGaleria, ajustes: enTexto(ajustes), textos: enTexto(textos), paginas: enTexto(propias), traducciones: enTexto(traducciones),
      };
      // Cada fichero conserva sus saltos de línea: en Windows, git puede haberlos puesto como \r\n.
      const conSaltos = (parte, texto) => (leerSiExiste(rutas[parte])?.includes('\r\n') ? texto.replaceAll('\n', '\r\n') : texto);
      escribirWeb(paginas, Object.fromEntries(PUBLICADOS.map((parte) => [parte, conSaltos(parte, nuevos[parte])])));
    },
    leerPublicado,
    // Vuelve a dejar los seis ficheros exactamente como estaban en una versión del historial.
    restaurar: ({ paginas, publicado }) => escribirWeb(paginas, publicado),
    guardarPagina: (pagina, html) => escribirAtomico(rutaPagina(pagina), html),
    // Los borradores solo existen mientras hay cambios sin publicar.
    leerBorrador: (parte) => leerJson(rutaBorrador(parte), null) ?? (NOMBRES_ANTIGUOS[parte] ? leerJson(rutaBorrador(NOMBRES_ANTIGUOS[parte]), null) : null),
    guardarBorrador(parte, borrador) {
      guardar(rutaBorrador(parte), borrador);
      borrarAntiguo(parte);
    },
    borrarBorrador(parte) {
      rmSync(rutaBorrador(parte), { force: true });
      borrarAntiguo(parte);
    },
    // ---- Historial de publicaciones (historial.mjs). Una carpeta por versión: info.json, los seis ficheros de web/data y, en fotos/, las
    // fotos subidas que salieron de la web con ella. El nombre empieza por la fecha: en orden alfabético, la última es la más reciente.
    leerHistorial: () => listar(rutas.historial).filter((v) => /^\d+-[0-9a-f]{8}$/.test(v)).sort().reverse()
      .map((id) => ({ id, ...leerJson(join(rutas.historial, id, 'info.json'), {}) })),
    guardarVersion(info, publicado) {
      const id = `${Date.now()}-${randomBytes(4).toString('hex')}`;
      for (const parte of PUBLICADOS) escribirAtomico(join(rutaVersion(id), `${parte}.json`), publicado[parte]);
      guardar(join(rutaVersion(id), 'info.json'), info); // Lo último: sin él, la versión no cuenta.
      return id;
    },
    leerVersion: (id) => Object.fromEntries(PUBLICADOS.map((parte) => [parte, readFileSync(join(rutaVersion(id), `${parte}.json`), 'utf8')])),
    borrarVersion: (id) => rmSync(rutaVersion(id), { recursive: true, force: true, maxRetries: 5, retryDelay: 40 }),
    // Saca de la web unas fotos subidas y las guarda con esa versión. Devuelve las que no ha podido guardar.
    apartarFotos(id, lista) {
      return lista.filter((ruta) => {
        if (!existsSync(rutaSubida(ruta))) return false;
        try {
          mkdirSync(join(rutaVersion(id), 'fotos'), { recursive: true });
          copyFileSync(rutaSubida(ruta), join(rutaVersion(id), 'fotos', basename(ruta)));
          return false;
        } catch (error) {
          console.error(`No se ha podido guardar web/${ruta} en el historial, así que no se borra: ${error.message}`);
          return true;
        }
      });
    },
    // Las devuelve a la web. Dice cuáles ha puesto, por si hay que echarse atrás.
    recuperarFotos: (id) => listar(join(rutaVersion(id), 'fotos')).map((f) => `img/galeria/${f}`).filter((ruta) => {
      if (existsSync(rutaSubida(ruta))) return false;
      escribirAtomico(rutaSubida(ruta), readFileSync(join(rutaVersion(id), 'fotos', basename(ruta))));
      return true;
    }),
    guardarFoto: (ruta, bytes) => escribirAtomico(rutaSubida(ruta), bytes),
    // Un fichero que no se pueda borrar no estropea nada: solo ocupa sitio.
    borrarFotos(lista) {
      for (const ruta of lista) {
        try {
          rmSync(rutaSubida(ruta), { force: true, maxRetries: 5, retryDelay: 40 });
        } catch (error) {
          console.error(`No se ha podido borrar web/${ruta}: ${error.message}`);
        }
      }
    },
    leerPrivados: () => leerJson(rutas.privados, {}),
    // Lleva el token de Telegram: que solo lo pueda leer quien arranca el servidor (en Windows no tiene efecto).
    guardarPrivados: (privados) => escribirAtomico(rutas.privados, enTexto(privados), { mode: 0o600 }),
    // El último fallo al avisar por Telegram: { fecha, mensaje }, o null si el último aviso salió bien.
    leerFalloTelegram: () => leerJson(rutas.telegram, null),
    guardarFalloTelegram: (fallo) => (fallo ? guardar(rutas.telegram, fallo) : rmSync(rutas.telegram, { force: true })),
    // Las cuentas de quien entra en el panel, con la contraseña derivada: que solo las lea quien arranca el servidor.
    leerTrabajadores: () => leerJson(rutas.trabajadores, []),
    guardarTrabajadores: (trabajadores) => escribirAtomico(rutas.trabajadores, enTexto(trabajadores), { mode: 0o600 }),
    // El registro y los fichajes solo se pueden leer y añadir: a propósito, aquí no hay nada que los cambie ni los borre.
    leerRegistro: () => leerLineas(rutas.registro).apuntes,
    anadirRegistro: (entrada) => anadirLinea(rutas.registro, entrada),
    leerFichajes: () => leerLineas(rutas.fichajes),
    anadirFichaje: (apunte) => anadirLinea(rutas.fichajes, apunte),
    leerReservas: () => leerJson(rutas.reservas, []),
    guardarReservas: (reservas) => guardar(rutas.reservas, reservas),
    leerSolicitudes: () => leerJson(rutas.solicitudes, []),
    guardarSolicitudes: (solicitudes) => guardar(rutas.solicitudes, solicitudes),
    leerMensajes: () => leerJson(rutas.mensajes, []),
    guardarMensajes: (mensajes) => guardar(rutas.mensajes, mensajes),
    // Solo existe mientras hay una publicación programada o queda por decir cómo acabó la última.
    leerProgramacion: () => leerJson(rutas.programacion, { programada: null, ultima: null }),
    guardarProgramacion: (estado) => (estado.programada || estado.ultima ? guardar(rutas.programacion, estado) : rmSync(rutas.programacion, { force: true })),
    leerAforo: () => leerJson(rutas.aforo, {}),
    guardarAforo: (aforo) => guardar(rutas.aforo, aforo),
    leerCierres: () => leerJson(rutas.cierres, []),
    guardarCierres: (cierres) => guardar(rutas.cierres, cierres),
    leerSugerencias: () => leerJson(rutas.sugerencias, []),
    guardarSugerencias: (sugerencias) => guardar(rutas.sugerencias, sugerencias),
    leerNotas: () => leerJson(rutas.notas, {}),
    guardarNotas: (notas) => guardar(rutas.notas, notas),
    leerEmails: () => leerJson(rutas.emails, {}),
    guardarEmails: (cambios) => guardar(rutas.emails, cambios),
    leerContactos: () => leerJson(rutas.contactos, []),
    guardarContactos: (contactos) => guardar(rutas.contactos, contactos),
    // Bandeja de salida: un fichero por email.
    guardarCorreo(email) {
      guardar(join(rutas.correo, `${Date.now()}-${randomBytes(4).toString('hex')}.json`), email);
      for (const viejo of correos().slice(CORREOS_GUARDADOS)) rmSync(join(rutas.correo, viejo), { force: true });
    },
    ultimosCorreos: (cuantos) => correos().slice(0, cuantos).map((f) => leerCorreo(f.replace('.json', ''))),
    borrarCorreos(sobra) {
      for (const f of correos()) if (sobra(leerCorreo(f.replace('.json', '')))) rmSync(join(rutas.correo, f), { force: true });
    },
    leerCorreo: (id) => (correos().includes(`${id}.json`) ? leerCorreo(id) : null),
    // Marcas de los emails programados ya enviados: un fichero vacío por marca. Crearlo falla si ya existe, así que
    // dos programas a la vez no pueden reservar la misma. En una base de datos sería una clave única.
    leerEnviados: () => listar(rutas.enviados),
    reservarEnvio(marca) {
      mkdirSync(rutas.enviados, { recursive: true });
      try {
        writeFileSync(rutaMarca(marca), '', { flag: 'wx' });
        return true;
      } catch (error) {
        if (error.code === 'EEXIST') return false;
        throw error;
      }
    },
    soltarEnvio: (marca) => rmSync(rutaMarca(marca), { force: true }),
  };
}
