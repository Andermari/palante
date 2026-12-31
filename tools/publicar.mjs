// Lo publicado, sus borradores y cómo se publican: con el botón del panel o a la hora programada. Lo usan el servidor y
// enviar-pendientes.mjs. Las reglas están en lib/; aquí se juntan con el almacén.
import { generarPaginas, paginasDe } from './generar-sitio.mjs';
import { ajustesCambiados, idiomasAlDia, resumirAjustes, validarPublicos } from './lib/ajustes.mjs';
import { abrirBorrador, cerrarBorrador } from './lib/borradores.mjs';
import { contarCambios, resumirCarta, serializarCarta, usaFoto } from './lib/carta.mjs';
import { ErrorDatos } from './lib/errores.mjs';
import { ahoraEnElBar } from './lib/fechas.mjs';
import { contarCambiosGaleria, repartirSubidas, subidasSinPublicar, resumirGaleria, serializarGaleria, validarGaleria } from './lib/galeria.mjs';
import { huellaDe, sobrantes, ultimaPublicacion } from './lib/historial.mjs';
import { paginasCambiadas, paginasConFoto, resumirPaginas, validarPaginas } from './lib/paginas.mjs';
import { momentoDe, SIN_PROGRAMAR, terminar, yaToca } from './lib/programacion.mjs';
import { nuevaEntrada } from './lib/registro.mjs';
import { activas } from './lib/sugerencias.mjs';
import { resumirTextos, textosCambiados, textosUsanFoto, validarTextos } from './lib/textos.mjs';
import { alDia } from './lib/traducible.mjs';
import { contarTraducciones, otraTraduccion, resumirTraducciones, validarTraducciones } from './lib/traducciones.mjs';

// Un borrador de ajustes puede no llevar algún bloque: solo se toca el de los idiomas, si está.
const ajustesAlDia = (ajustes) => (ajustes.idiomas ? { ...ajustes, idiomas: idiomasAlDia(ajustes.idiomas) } : ajustes);

const conTraducciones = (parte) => ['carta', 'galeria', 'textos', 'paginas'].includes(parte);

const CON_RETRASO = 5 * 60 * 1000; // A partir de aquí se dice que se publicó tarde.

export function crearPublicacion(almacen) {
  // Las seis partes de la web que pasan por Publicar. "resumir" cuenta con nombres qué cambiaría un borrador.
  // "actualizar" pasa a la forma de ahora un borrador de cuando la web solo tenía castellano y euskera.
  const PARTES = {
    carta: { nombre: 'la carta', leer: almacen.leerPublicada, validar: alDia, resumir: resumirCarta },
    galeria: { nombre: 'la galería', leer: almacen.leerGaleria, validar: validarGaleria, resumir: resumirGaleria },
    textos: { nombre: 'los textos', leer: almacen.leerTextos, validar: validarTextos, resumir: resumirTextos },
    ajustes: { nombre: 'los ajustes', leer: almacen.leerAjustes, validar: validarPublicos, resumir: resumirAjustes, actualizar: ajustesAlDia },
    paginas: { nombre: 'las páginas', leer: almacen.leerPropias, validar: validarPaginas, resumir: resumirPaginas },
    // Solo los textos fijos y los emails: las traducciones de los platos, las fotos... van en la parte de cada uno.
    traducciones: { nombre: 'las traducciones', leer: almacen.leerTraducciones, validar: validarTraducciones, resumir: resumirTraducciones, actualizar: validarTraducciones },
  };
  const TODAS = Object.keys(PARTES);

  // Un fallo al apuntar en el registro no puede deshacer lo que ya está hecho: se dice en la ventana y se sigue.
  function anotar(quien, accion, datos, instante = new Date()) {
    try {
      almacen.anadirRegistro(nuevaEntrada({ quien, accion, datos }, instante));
    } catch (error) {
      console.error(`No se ha podido apuntar "${accion}" en el registro: ${error.message}`);
    }
  }

  // "borrador" es lo que se ve y se cambia en el panel: con los cambios sin publicar, si los hay. Un borrador desfasado
  // (hecho sobre otra versión de lo publicado; borradores.mjs) no cuenta: va aparte, en "desfasado".
  function leerParte(parte) {
    const original = PARTES[parte].leer();
    const publicado = PARTES[parte].validar(original);
    const { vigente: guardado, desfasado } = abrirBorrador(almacen.leerBorrador(parte), original);
    const vigente = guardado && (PARTES[parte].actualizar ?? alDia)(guardado);
    // Un borrador de antes de que existiera un bloque de ajustes no lo lleva: vale el publicado.
    const completo = vigente && parte === 'ajustes' ? { ...publicado, ...vigente } : vigente;
    return { publicado, borrador: completo ?? publicado, desfasado };
  }

  const partesDesfasadas = () => TODAS.filter((parte) => leerParte(parte).desfasado);

  const deParte = (parte) => `de ${PARTES[parte].nombre}`;

  function exigirVigente(parte) {
    if (!leerParte(parte).desfasado) return;
    throw new ErrorDatos(
      `Hay cambios guardados sobre una versión antigua ${deParte(parte)}. Descártalos antes de cambiar nada más.`,
      { estado: 409 },
    );
  }

  // El único sitio que escribe o quita un borrador al cambiar algo. "contenido" null: ya no hay diferencias.
  function guardarParte(parte, contenido) {
    exigirVigente(parte);
    if (contenido) almacen.guardarBorrador(parte, cerrarBorrador(contenido, PARTES[parte].leer()));
    else almacen.borrarBorrador(parte);
  }

  function resumirDesfasado(parte) {
    const { publicado, desfasado } = leerParte(parte);
    try {
      const cambios = PARTES[parte].resumir((PARTES[parte].actualizar ?? alDia)(desfasado), publicado).filter(Boolean);
      if (cambios.length) return cambios;
      return [conTraducciones(parte) && otraTraduccion(parte, desfasado, publicado)
        ? 'No cambiaría nada del castellano, pero sus traducciones no son las publicadas.' : 'No cambiaría nada de lo que se ve ahora.'];
    } catch {
      return ['Está guardado con un formato antiguo y no se puede saber qué cambiaría.'];
    }
  }

  // ---------- Traducciones ----------
  const borradores = () => Object.fromEntries(TODAS.map((parte) => [parte, leerParte(parte).borrador]));
  // Y además las sugerencias que siguen en pie, que no pasan por ningún borrador.
  const paraTraducir = () => ({ ...borradores(), sugerencias: activas(almacen.leerSugerencias(), ahoraEnElBar().fecha) });
  // Los emails en castellano valen al guardar, así que no están en ningún borrador; sus traducciones sí.
  const contextoTraducciones = () => ({ emails: almacen.leerEmails(), ajustes: leerParte('ajustes').publicado });

  // ---------- Publicar ----------
  // La carta, la galería, los textos, los ajustes públicos, las páginas y las traducciones van siempre juntos.
  function verPendientes() {
    const partes = Object.fromEntries(TODAS.map((parte) => [parte, leerParte(parte)]));
    const { carta, galeria, textos, ajustes, paginas } = partes;
    const { total: deCarta, ...platos } = contarCambios(carta.borrador, carta.publicado);
    const { total: deGaleria, ...fotos } = contarCambiosGaleria(galeria.borrador, galeria.publicado);
    const deAjustes = ajustesCambiados(ajustes.borrador, ajustes.publicado).length;
    const deTextos = textosCambiados(textos.borrador, textos.publicado).length;
    const dePaginas = paginasCambiadas(paginas.borrador, paginas.publicado).length;
    const deCada = (cual) => Object.fromEntries(TODAS.map((parte) => [parte, partes[parte][cual]]));
    const deTraducciones = contarTraducciones(deCada('borrador'), deCada('publicado'), contextoTraducciones());
    return {
      cambios: deCarta + deGaleria + deAjustes + deTextos + dePaginas + Object.values(deTraducciones).reduce((suma, n) => suma + n, 0),
      detalle: { ...platos, ...fotos, ajustes: deAjustes, textos: deTextos, paginas: dePaginas, traducciones: deTraducciones },
      desfasados: partesDesfasadas().map((parte) => ({ parte, de: deParte(parte), resumen: resumirDesfasado(parte) })),
      programacion: verProgramacion(),
      deshacer: verDeshacer(),
    };
  }

  // La última publicación, si se puede deshacer: { cuando, quien, cambios }. "quien" es su nombre.
  function verDeshacer() {
    const version = ultimaPublicacion(almacen.leerHistorial());
    if (!version || huellaDe(almacen.leerPublicado()) !== version.dejo) return null;
    const nombre = almacen.leerTrabajadores().find((t) => t.id === version.quien)?.nombre ?? null;
    return { version: version.id, cuando: version.cuando, quien: nombre, cambios: version.cambios };
  }

  // Con el instante exacto, para que el panel sepa cuándo volver a mirar.
  function verProgramacion() {
    const { programada, ultima } = almacen.leerProgramacion();
    return { programada: programada && { ...programada, momento: momentoDe(programada).toISOString() }, ultima };
  }

  // Todo lo que haya sin publicar, junto. "quien" es quien lo publica, como en el registro. Devuelve cuántos cambios eran.
  function publicar(quien) {
    const desfasadas = partesDesfasadas();
    if (desfasadas.length) {
      throw new ErrorDatos(
        `No se ha publicado nada: hay cambios guardados sobre una versión antigua ${desfasadas.map(deParte).join(' y ')}. Descártalos antes de publicar.`,
        { estado: 409 },
      );
    }
    const { cambios } = verPendientes();
    if (cambios) {
      const ajustes = leerParte('ajustes').borrador;
      const textos = leerParte('textos').borrador;
      const propias = leerParte('paginas').borrador;
      const traducciones = leerParte('traducciones').borrador;
      const carta = { ...leerParte('carta').borrador, bar: ajustes.bar.nombre };
      const borrador = leerParte('galeria').borrador;
      // Las páginas se generan antes de escribir nada: si algo falla, la web se queda como estaba.
      const paginas = generarPaginas(
        { carta, ajustes, textos, galeria: borrador, paginas: propias, traducciones, sugerencias: almacen.leerSugerencias() },
        almacen.leerPaginas(paginasDe(carta)), ahoraEnElBar().fecha,
      );
      // Los textos y las páginas propias se miran aparte de lo escrito: un bloque oculto o una página apagada conservan su foto.
      const { galeria, sobran } = repartirSubidas(borrador, (ruta) =>
        usaFoto(carta, ruta) || textosUsanFoto(textos, ruta) || paginasConFoto(propias, ruta).length > 0
        || Object.values(paginas).some((html) => html?.includes(ruta)));
      const antes = almacen.leerPublicado();
      almacen.publicar({ textoCarta: serializarCarta(carta), textoGaleria: serializarGaleria(galeria), ajustes, textos, propias, traducciones, paginas });
      TODAS.forEach(almacen.borrarBorrador);
      guardarEnHistorial({ clase: 'publicacion', quien, cambios, antes, sobran });
      almacen.guardarProgramacion(SIN_PROGRAMAR); // Ya está todo publicado: lo que se cambie después no lo espera nadie.
      console.log(`Web publicada: ${cambios} ${cambios === 1 ? 'cambio' : 'cambios'}.`);
    }
    return cambios;
  }

  // Lo que había y las fotos que ya no se usan, que salen de la web. Si no se puede guardar, lo publicado vale igual, pero no se podrá deshacer.
  function guardarEnHistorial({ clase, quien, cambios, antes, sobran }) {
    let sinGuardar = [];
    try {
      const id = almacen.guardarVersion({ clase, cuando: new Date().toISOString(), quien: quien ?? null, cambios, dejo: huellaDe(almacen.leerPublicado()) }, antes);
      const { subidas = [] } = JSON.parse(antes.galeria);
      sinGuardar = almacen.apartarFotos(id, sobran.filter((ruta) => subidas.includes(ruta))); // Las que no llegaron a publicarse no hacen falta.
      sobrantes(almacen.leerHistorial()).forEach(almacen.borrarVersion);
    } catch (error) {
      console.error(`No se ha podido guardar la versión anterior: ${error.message}. No se podrá volver a ella.`);
    }
    almacen.borrarFotos(sobran.filter((ruta) => !sinGuardar.includes(ruta)));
  }

  // ---------- Deshacer la última publicación ----------
  // Vuelve a poner lo que había antes y regenera las páginas. Lo que se quita se guarda aparte, en el historial.
  // Los borradores no se tocan aquí. Los hechos sobre lo que se deshace pasan solos a "versión antigua", porque su huella ya no es la de lo
  // publicado (borradores.mjs): no se pueden publicar, solo descartar. Los de partes que esa publicación no cambió siguen valiendo.
  // "version" es la que tenía delante quien pulsa: si entretanto se ha publicado otra cosa, no se deshace a ciegas.
  // Devuelve { cambios, publicada, autor, programada, perdidas }: "programada", si había una publicación programada, que se quita; "perdidas" son las fotos subidas que dejan de estar en la web.
  function deshacer({ version: pedida, quien }) {
    const version = ultimaPublicacion(almacen.leerHistorial());
    if (!version) throw new ErrorDatos('No hay ninguna publicación que deshacer.', { estado: 409 });
    if (version.id !== pedida) throw new ErrorDatos('Mientras tanto se ha publicado o deshecho otra cosa. Recarga el panel y mira cómo está.', { estado: 409 });
    const ahora = almacen.leerPublicado();
    if (huellaDe(ahora) !== version.dejo) {
      throw new ErrorDatos('No se puede deshacer: lo publicado ha cambiado por otro lado desde entonces, con git o a mano.', { estado: 409 });
    }
    const publicado = almacen.leerVersion(version.id);
    const datos = Object.fromEntries(TODAS.map((parte) => [parte, PARTES[parte].validar(JSON.parse(publicado[parte].replace(/^\uFEFF/, '')))]));
    const actual = Object.fromEntries(['carta', 'galeria'].map((parte) => [parte, PARTES[parte].validar(PARTES[parte].leer())]));
    // Las páginas de las dos cartas: una categoría que solo esté en la de ahora tiene su hoja de imprimir, y hay que quitarla.
    const originales = almacen.leerPaginas([...new Set([...paginasDe(actual.carta), ...paginasDe(datos.carta)])]);
    const generadas = generarPaginas({ ...datos, sugerencias: almacen.leerSugerencias() }, originales, ahoraEnElBar().fecha);
    const paginas = { ...Object.fromEntries(Object.keys(originales).map((p) => [p, null])), ...generadas };
    const repuestas = almacen.recuperarFotos(version.id);
    try {
      almacen.restaurar({ paginas, publicado });
    } catch (error) {
      almacen.borrarFotos(repuestas);
      throw error;
    }
    const perdidas = subidasSinPublicar(actual.galeria, datos.galeria);
    guardarEnHistorial({ clase: 'deshecha', quien, cambios: version.cambios, antes: ahora, sobran: perdidas });
    almacen.borrarVersion(version.id); // Ya es lo publicado: el siguiente "Deshacer" iría a la anterior.
    const programada = Boolean(almacen.leerProgramacion().programada);
    almacen.guardarProgramacion(SIN_PROGRAMAR); // Lo programado se decidió viendo otra web: que alguien lo vuelva a mirar.
    console.log('Web: deshecha la última publicación.');
    return { cambios: version.cambios, publicada: version.cuando, autor: version.quien, programada, perdidas };
  }

  // ---------- A la hora programada ----------
  // La llaman el temporizador del servidor y la tarea de cada hora. Se puede repetir: si no toca, no hace nada. Si hay cambios
  // desfasados o algo falla, no publica y lo deja apuntado para el panel. Devuelve lo apuntado, o null si no tocaba.
  function publicarSiToca(instante = new Date()) {
    const estado = almacen.leerProgramacion();
    if (!yaToca(estado.programada, instante)) return null;
    const tarde = instante - momentoDe(estado.programada) > CON_RETRASO;
    let resultado;
    try {
      const cambios = publicar(estado.programada.quien ?? 'sistema');
      resultado = { estado: cambios ? 'publicada' : 'vacia', cambios, tarde };
      if (cambios) anotar('sistema', 'publicada_a_su_hora', { cambios, programo: estado.programada.quien ?? null }, instante);
    } catch (error) {
      const previsto = error instanceof ErrorDatos;
      if (!previsto) console.error('Error al publicar a la hora programada:', error);
      resultado = { estado: 'fallida', motivo: previsto ? error.message : 'No se ha publicado nada: ha fallado algo al escribir la web. Mira la ventana del servidor.', tarde };
    }
    if (resultado.estado === 'fallida') anotar('sistema', 'publicacion_fallida', {}, instante);
    const nuevo = terminar(estado, resultado, instante);
    almacen.guardarProgramacion(nuevo);
    console.log(`Publicación programada: ${nuevo.ultima.estado}.`);
    return nuevo.ultima;
  }

  return {
    TODAS, leerParte, partesDesfasadas, deParte, exigirVigente, guardarParte, paraTraducir, contextoTraducciones, verPendientes, publicar, publicarSiToca,
    deshacer, anotar,
  };
}
