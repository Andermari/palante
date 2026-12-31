// Lo publicado, sus borradores y cómo se publican: con el botón del panel o a la hora programada. Lo usan el servidor y
// enviar-pendientes.mjs. Las reglas están en lib/; aquí se juntan con el almacén.
import { generarPaginas, paginasDe } from './generar-sitio.mjs';
import { ajustesCambiados, resumirAjustes, validarPublicos } from './lib/ajustes.mjs';
import { abrirBorrador, cerrarBorrador } from './lib/borradores.mjs';
import { contarCambios, resumirCarta, serializarCarta, usaFoto } from './lib/carta.mjs';
import { ErrorDatos } from './lib/errores.mjs';
import { ahoraEnElBar } from './lib/fechas.mjs';
import { contarCambiosGaleria, repartirSubidas, resumirGaleria, serializarGaleria, validarGaleria } from './lib/galeria.mjs';
import { paginasCambiadas, paginasConFoto, resumirPaginas, validarPaginas } from './lib/paginas.mjs';
import { momentoDe, SIN_PROGRAMAR, terminar, yaToca } from './lib/programacion.mjs';
import { activas } from './lib/sugerencias.mjs';
import { resumirTextos, textosCambiados, textosUsanFoto, validarTextos } from './lib/textos.mjs';
import { contarTraducciones, resumirEuskera, validarEuskera } from './lib/traducciones.mjs';

const CON_RETRASO = 5 * 60 * 1000; // A partir de aquí se dice que se publicó tarde.

export function crearPublicacion(almacen) {
  // Las seis partes de la web que pasan por Publicar. "resumir" cuenta con nombres qué cambiaría un borrador.
  const PARTES = {
    carta: { nombre: 'la carta', leer: almacen.leerPublicada, validar: (carta) => carta, resumir: resumirCarta },
    galeria: { nombre: 'la galería', leer: almacen.leerGaleria, validar: validarGaleria, resumir: resumirGaleria },
    textos: { nombre: 'los textos', leer: almacen.leerTextos, validar: validarTextos, resumir: resumirTextos },
    ajustes: { nombre: 'los ajustes', leer: almacen.leerAjustes, validar: validarPublicos, resumir: resumirAjustes },
    paginas: { nombre: 'las páginas', leer: almacen.leerPropias, validar: validarPaginas, resumir: resumirPaginas },
    // Solo los textos fijos y los emails: el euskera de los platos, las fotos... va en la parte de cada uno.
    euskera: { nombre: 'los textos en euskera', leer: almacen.leerEuskera, validar: validarEuskera, resumir: resumirEuskera },
  };
  const TODAS = Object.keys(PARTES);

  // "borrador" es lo que se ve y se cambia en el panel: con los cambios sin publicar, si los hay. Un borrador desfasado
  // (hecho sobre otra versión de lo publicado; borradores.mjs) no cuenta: va aparte, en "desfasado".
  function leerParte(parte) {
    const original = PARTES[parte].leer();
    const publicado = PARTES[parte].validar(original);
    const { vigente, desfasado } = abrirBorrador(almacen.leerBorrador(parte), original);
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
      const cambios = PARTES[parte].resumir(desfasado, publicado).filter(Boolean);
      return cambios.length ? cambios : ['No cambiaría nada de lo que se ve ahora.'];
    } catch {
      return ['Está guardado con un formato antiguo y no se puede saber qué cambiaría.'];
    }
  }

  // ---------- Euskera ----------
  const borradores = () => Object.fromEntries(TODAS.map((parte) => [parte, leerParte(parte).borrador]));
  // Y además las sugerencias que siguen en pie, que no pasan por ningún borrador.
  const paraTraducir = () => ({ ...borradores(), sugerencias: activas(almacen.leerSugerencias(), ahoraEnElBar().fecha) });
  // Los emails en castellano valen al guardar, así que no están en ningún borrador; su euskera sí.
  const contextoEuskera = () => ({ emails: almacen.leerEmails(), ajustes: leerParte('ajustes').publicado });

  // ---------- Publicar ----------
  // La carta, la galería, los textos, los ajustes públicos, las páginas y el euskera van siempre juntos.
  function verPendientes() {
    const partes = Object.fromEntries(TODAS.map((parte) => [parte, leerParte(parte)]));
    const { carta, galeria, textos, ajustes, paginas } = partes;
    const { total: deCarta, ...platos } = contarCambios(carta.borrador, carta.publicado);
    const { total: deGaleria, ...fotos } = contarCambiosGaleria(galeria.borrador, galeria.publicado);
    const deAjustes = ajustesCambiados(ajustes.borrador, ajustes.publicado).length;
    const deTextos = textosCambiados(textos.borrador, textos.publicado).length;
    const dePaginas = paginasCambiadas(paginas.borrador, paginas.publicado).length;
    const deCada = (cual) => Object.fromEntries(TODAS.map((parte) => [parte, partes[parte][cual]]));
    const deEuskera = contarTraducciones(deCada('borrador'), deCada('publicado'), contextoEuskera());
    return {
      cambios: deCarta + deGaleria + deAjustes + deTextos + dePaginas + deEuskera,
      detalle: { ...platos, ...fotos, ajustes: deAjustes, textos: deTextos, paginas: dePaginas, euskera: deEuskera },
      desfasados: partesDesfasadas().map((parte) => ({ parte, de: deParte(parte), resumen: resumirDesfasado(parte) })),
      programacion: verProgramacion(),
    };
  }

  // Con el instante exacto, para que el panel sepa cuándo volver a mirar.
  function verProgramacion() {
    const { programada, ultima } = almacen.leerProgramacion();
    return { programada: programada && { ...programada, momento: momentoDe(programada).toISOString() }, ultima };
  }

  // Todo lo que haya sin publicar, junto. Devuelve cuántos cambios eran.
  function publicar() {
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
      const euskera = leerParte('euskera').borrador;
      const carta = { ...leerParte('carta').borrador, bar: ajustes.bar.nombre };
      const borrador = leerParte('galeria').borrador;
      // Las páginas se generan antes de escribir nada: si algo falla, la web se queda como estaba.
      const paginas = generarPaginas(
        { carta, ajustes, textos, galeria: borrador, paginas: propias, euskera, sugerencias: almacen.leerSugerencias() },
        almacen.leerPaginas(paginasDe(carta)), ahoraEnElBar().fecha,
      );
      // Los textos y las páginas propias se miran aparte de lo escrito: un bloque oculto o una página apagada conservan su foto.
      const { galeria, sobran } = repartirSubidas(borrador, (ruta) =>
        usaFoto(carta, ruta) || textosUsanFoto(textos, ruta) || paginasConFoto(propias, ruta).length > 0
        || Object.values(paginas).some((html) => html?.includes(ruta)));
      almacen.publicar({ textoCarta: serializarCarta(carta), textoGaleria: serializarGaleria(galeria), ajustes, textos, propias, euskera, paginas });
      TODAS.forEach(almacen.borrarBorrador);
      almacen.borrarFotos(sobran);
      almacen.guardarProgramacion(SIN_PROGRAMAR); // Ya está todo publicado: lo que se cambie después no lo espera nadie.
      console.log(`Web publicada: ${cambios} ${cambios === 1 ? 'cambio' : 'cambios'}.`);
    }
    return cambios;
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
      const cambios = publicar();
      resultado = { estado: cambios ? 'publicada' : 'vacia', cambios, tarde };
    } catch (error) {
      const previsto = error instanceof ErrorDatos;
      if (!previsto) console.error('Error al publicar a la hora programada:', error);
      resultado = { estado: 'fallida', motivo: previsto ? error.message : 'No se ha publicado nada: ha fallado algo al escribir la web. Mira la ventana del servidor.', tarde };
    }
    const nuevo = terminar(estado, resultado, instante);
    almacen.guardarProgramacion(nuevo);
    console.log(`Publicación programada: ${nuevo.ultima.estado}.`);
    return nuevo.ultima;
  }

  return {
    TODAS, leerParte, partesDesfasadas, deParte, exigirVigente, guardarParte, paraTraducir, contextoEuskera, verPendientes, publicar, publicarSiToca,
  };
}
