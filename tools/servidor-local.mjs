// Servidor local de la demo: la web, el panel (/panel/) y las reservas. Solo módulos nativos de Node.
//
//   node tools/servidor-local.mjs                  (desde la raíz del repo; http://localhost:8000)
//   node tools/servidor-local.mjs --puerto 8080
//
// La primera vez pide en la terminal el nombre, el usuario y la contraseña del dueño. A los demás los da de alta el dueño en el panel.
// Si se olvida la contraseña: node tools/cambiar-clave.mjs. Al parar el servidor se cierran las sesiones.

import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { htmlHojaMesas } from './generar-mesas.mjs';
import { ponerAgendaAlDia } from './generar-paginas.mjs';
import { ponerSugerenciasAlDia } from './generar-sugerencias.mjs';
import {
  ajustesCambiados, cambiarPrivados, cambiarPublicos, contactoAvisos, enmascararEmail, esPublico, faltaEnLegal, PRIVADOS_INICIALES,
} from './lib/ajustes.mjs';
import { crearAlmacen } from './lib/almacen.mjs';
import { conSitioNuevo, vistaTelegram } from './lib/avisos.mjs';
import {
  anadirPlato, cambiarAlergenos, cartaSinFotos, contarCambios, describirFotoDeSecciones, eliminarPlato, modificarPlato, ponerFoto,
  seccionesDistintas, usaFoto, vistaPanel,
} from './lib/carta.mjs';
import {
  afectadasPor, cierreDe, contarAfectadas, exigirAbiertoParaWeb, nuevoCierre, reabrir, serviciosCerrados, verCierres,
} from './lib/cierres.mjs';
import {
  anotarCliente, clientesEnCsv, conNotas, esCorreoDe, esDe, listarClientes, prepararBorrado, quitarNota, seguirNota, verFicha,
} from './lib/clientes.mjs';
import { componerCalendario } from './lib/calendario.mjs';
import { comprobarClave, protegerClave, validarClave } from './lib/claves.mjs';
import { leerPuerto, salir } from './lib/cli.mjs';
import { buscarPorCodigo, nuevoCodigo } from './lib/codigos.mjs';
import { guardarContacto, leerCumple, quitarContacto } from './lib/contactos.mjs';
import { crearBandeja, crearCorreo } from './lib/correo.mjs';
import {
  cambiarEmail, cambiarFirma, componer, EMAIL_EJEMPLO, firmaActual, restaurarEmail, restaurarFirma, rotulosDe, validarFirma,
  validarMensaje, valoresEjemplo, vistaEmails,
} from './lib/emails.mjs';
import { ErrorDatos } from './lib/errores.mjs';
import { calcularEstadisticas, leerPeriodo, reservasEnCsv } from './lib/estadisticas.mjs';
import { ahoraEnElBar, fechaLarga } from './lib/fechas.mjs';
import {
  comprobarMesFichajes, corregir, fichajesEnCsv, fichar, situacionDe, turnosPorRevisar, verMesDeTodos, verMesFichajes,
} from './lib/fichajes.mjs';
import {
  anadirFoto, buscarFoto, comprobarHueco, contarCambiosGaleria, describirFoto, fotoDeImagen, fotosDeBloques, GRANDE, MAXIMO_FOTOS,
  MINIATURA, ordenarFotos, quitarFoto, revisarFichero, subidasSinPublicar, vistaGaleria,
} from './lib/galeria.mjs';
import { comprobarMes, loPendiente, resumenMes, verEsperas, verServicio } from './lib/hoy.mjs';
import { CASTELLANO, errorWeb, idiomasDeLaWeb, mensajeEn } from './lib/idiomas.mjs';
import { carpetaDe, encendidosEn, nombreIdioma, TRADUCCIONES } from './lib/idiomas/lista.mjs';
import { buscarMensaje, contarSinLeer, marcarMensaje, nuevoMensaje, verMensajes } from './lib/mensajes.mjs';
import { faltaParaQr } from './lib/mesas.mjs';
import {
  cambiarPagina, estaEncendida, loQueFalta, MAXIMO_ENTRADAS, MAXIMO_OFERTAS, PAGINAS, paginasCambiadas, paginasConFoto,
  paginasSinFotos, seVe,
} from './lib/paginas.mjs';
import { marcaRecordatorio } from './lib/pendientes.mjs';
import { botonesDe, decidirAcceso, pestanasDe, puede, ROLES } from './lib/permisos.mjs';
import { cancelarProgramada, momentoDe, programar } from './lib/programacion.mjs';
import {
  cambiosDeAjustes, cambiosDeCarta, cambiosDeEmail, cambiosDePagina, cambiosDeReserva, cambiosDeSugerencia, cambiosDeTrabajador, deMesa, leerFechas, verRegistro,
} from './lib/registro.mjs';
import {
  apuntarReserva, caducarEsperas, cancelarDesdeBar, cancelarReserva, comprobarFecha, comprobarIdReserva, comprobarServicio,
  decidirReserva, editarReserva, enEspera, fijarLimite, haySitio, limiteDe, marcarAsistencia, nuevaReserva, plazasQueFaltan, SERVICIOS,
  serviciosConPendientes, situacion, vaAlCalendario, validarAforo, vistaCliente,
} from './lib/reservas.mjs';
import { crearIntentos, crearSesiones, SESION_MS } from './lib/sesiones.mjs';
import {
  buscarSolicitud, cambiarSolicitud, contarNuevas, convertirSolicitud, exigirSinConvertir, nuevaSolicitud, verSolicitudes,
} from './lib/solicitudes.mjs';
import {
  anadirSugerencia, borrarSugerencia, buscarSugerencia, cambiarSugerencia, repetirSugerencia, retirarSugerencia, verSugerencias,
} from './lib/sugerencias.mjs';
import { pedirClaveNueva, preguntarHasta, abrirTeclado } from './lib/teclado.mjs';
import { API_OFICIAL, crearAvisos } from './lib/telegram.mjs';
import {
  cambiarBloque, cambiarPresentacion, textosCambiados, textosSinFotos, textosUsanFoto,
} from './lib/textos.mjs';
import {
  activar, anadirTrabajador, buscarTrabajador, buscarUsuario, cambiarTrabajador, hayDueno, normalizarUsuario, ponerClave, validarAlta, validarNombre,
  validarUsuario, verTrabajadores,
} from './lib/trabajadores.mjs';
import { enEs, soloEs } from './lib/traducible.mjs';
import { contarRevisados, otraTraduccion, traducir, verTraducciones } from './lib/traducciones.mjs';
import { separarTrampas } from './lib/trampas.mjs';
import { exigirCampos } from './lib/validar.mjs';
import { crearPublicacion } from './publicar.mjs';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const WEB = realpathSync(join(RAIZ, 'web'));
const CUERPO_MAXIMO = 100 * 1024;
const RESERVAS_POR_MINUTO = 20; // Por dirección IP, contando también las solicitudes de grupo y los mensajes.
const ENLACES_POR_MINUTO = 20; // Consultas y pulsaciones de los enlaces de los emails, por dirección IP.
const CADA_HORA = 60 * 60 * 1000;
const DIAS_CERRADOS = 90; // Los que se dicen a la web, contando hoy.
const ULTIMOS_EMAILS = 10;
const COOKIE = 'palante_sesion';

const puerto = leerPuerto(process.argv.slice(2));
const almacen = crearAlmacen(RAIZ);
// La dirección de los enlaces de los emails es fija: tomarla de la petición permitiría colar otra web.
const correo = crearCorreo({ almacen, transporte: crearBandeja(almacen), base: `http://127.0.0.1:${puerto}` });
const avisos = crearAvisos({ almacen, base: baseTelegram() });

// PALANTE_TELEGRAM_URL es solo para las pruebas, con un Telegram falso en este mismo ordenador. Otra dirección no se admite:
// recibiría el token del bot.
function baseTelegram() {
  const url = process.env.PALANTE_TELEGRAM_URL;
  if (!url) return API_OFICIAL;
  if (!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(url)) salir('PALANTE_TELEGRAM_URL solo vale para pruebas, como http://127.0.0.1:9000.');
  return url;
}

// ---------- Sesiones ----------
const sesiones = crearSesiones();
const intentos = crearIntentos();

function tokenDe(req) {
  const par = (req.headers.cookie ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return par?.slice(COOKIE.length + 1);
}

// El trabajador que hace la petición, con el rol que tiene ahora mismo, o null.
const quienEs = (req) => sesiones.quien(tokenDe(req), almacen.leerTrabajadores);

function cookie(req, valor, segundos) {
  // Por un túnel la página va con https: ahí la cookie se marca también como Secure.
  const segura = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
  return `${COOKIE}=${valor}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${segundos}${segura}`;
}

// Lo que el panel necesita saber de quien ha entrado. Las pestañas que no salen aquí tampoco las atiende el servidor (permisos.mjs).
const verSesion = (quien) => (quien ? {
  sesion: true,
  trabajador: { id: quien.id, nombre: quien.nombre, usuario: quien.usuario, rol: quien.rol, nombre_rol: ROLES[quien.rol] },
  pestanas: pestanasDe(quien.rol),
  botones: botonesDe(quien.rol),
  fichaje: situacionDe(almacen.leerFichajes().apuntes, quien.id, new Date()),
} : { sesion: false });

// Comprueba una contraseña contando los intentos. "usuario" es el que se ha escrito, exista o no.
async function acierta({ req, res, usuario, clave }) {
  const ip = req.socket.remoteAddress;
  try {
    intentos.empezar(ip, usuario);
  } catch (error) {
    res.setHeader('Retry-After', error.datos.espera);
    throw error;
  }
  const guardada = buscarUsuario(almacen.leerTrabajadores(), usuario)?.clave;
  if (!(await comprobarClave(clave, guardada))) return false;
  const ahora = buscarUsuario(almacen.leerTrabajadores(), usuario); // Mientras se comprobaba, puede haber cambiado.
  if (ahora?.clave.sal !== guardada.sal) return false;
  intentos.acertar(ip, usuario);
  return ahora;
}

async function abrirSesion({ req, res, datos }) {
  exigirCampos(datos, ['usuario', 'clave']);
  const usuario = normalizarUsuario(datos.usuario).slice(0, 60);
  if (!usuario) throw new ErrorDatos('Escribe tu usuario.', { campo: 'usuario' });
  if (typeof datos.clave !== 'string' || !datos.clave) throw new ErrorDatos('Escribe tu contraseña.', { campo: 'clave' });
  const trabajador = await acierta({ req, res, usuario, clave: datos.clave });
  if (!trabajador || !trabajador.activo) {
    // Lo escrito no se apunta: a veces se escribe la contraseña en el campo del usuario.
    anotar(null, 'entrada_fallida', { trabajador: buscarUsuario(almacen.leerTrabajadores(), usuario)?.id ?? null });
    throw new ErrorDatos('Usuario o contraseña incorrectos.', { estado: 401 }); // Siempre lo mismo, también si está desactivado.
  }
  sesiones.cerrar(tokenDe(req));
  res.setHeader('Set-Cookie', cookie(req, sesiones.abrir(trabajador), SESION_MS / 1000));
  anotar(trabajador.id, 'entrada');
  return verSesion(trabajador);
}

function cerrarSesion({ req, res }) {
  const quien = quienEs(req);
  sesiones.cerrar(tokenDe(req));
  res.setHeader('Set-Cookie', cookie(req, '', 0));
  if (quien) anotar(quien.id, 'salida');
  return { sesion: false };
}

// ---------- Trabajadores ----------
const listarTrabajadores = () => ({ roles: ROLES, trabajadores: verTrabajadores(almacen.leerTrabajadores()) });
const nombreDe = (id) => (id === 'terminal' ? 'Desde la terminal' : almacen.leerTrabajadores().find((t) => t.id === id)?.nombre ?? 'Alguien que ya no está');

async function crearTrabajador({ res, datos, quien }) {
  exigirCampos(datos, ['nombre', 'usuario', 'rol', 'clave']);
  validarAlta(almacen.leerTrabajadores(), datos);
  const clave = await protegerClave(datos.clave);
  const id = randomUUID();
  almacen.guardarTrabajadores(anadirTrabajador(almacen.leerTrabajadores(), datos, clave, { id, instante: new Date() }));
  anotar(quien.id, 'trabajador_alta', { trabajador: id, rol: datos.rol });
  res.statusCode = 201;
  return { id, ...listarTrabajadores() };
}

function corregirTrabajador({ id, datos, quien }) {
  const antes = almacen.leerTrabajadores();
  const despues = cambiarTrabajador(antes, id, datos, new Date());
  const cambios = cambiosDeTrabajador(buscarTrabajador(antes, id), buscarTrabajador(despues, id));
  if (cambios.length) {
    almacen.guardarTrabajadores(despues);
    anotar(quien.id, 'trabajador_cambio', { trabajador: id, cambios });
  }
  return listarTrabajadores();
}

async function ponerClaveNueva({ id, datos, quien }) {
  exigirCampos(datos, ['clave']);
  buscarTrabajador(almacen.leerTrabajadores(), id);
  const clave = await protegerClave(datos.clave);
  almacen.guardarTrabajadores(ponerClave(almacen.leerTrabajadores(), id, clave, new Date()));
  sesiones.cerrarDe(id);
  anotar(quien.id, 'clave_puesta', { trabajador: id });
  return listarTrabajadores();
}

const cambiarActivo = (activo) => ({ id, quien }) => {
  const antes = almacen.leerTrabajadores();
  if (buscarTrabajador(antes, id).activo !== activo) {
    almacen.guardarTrabajadores(activar(antes, id, activo, new Date()));
    if (!activo) sesiones.cerrarDe(id);
    anotar(quien.id, activo ? 'trabajador_reactivado' : 'trabajador_desactivado', { trabajador: id });
  }
  return listarTrabajadores();
};

// Cada uno la suya. Las demás sesiones que tuviera abiertas dejan de valer; esta sigue, con una cookie nueva.
async function cambiarMiClave({ req, res, datos, quien }) {
  exigirCampos(datos, ['actual', 'nueva']);
  validarClave(datos.nueva, { campo: 'nueva' });
  if (!(await acierta({ req, res, usuario: quien.usuario, clave: datos.actual }))) {
    throw new ErrorDatos('La contraseña actual no es correcta.', { campo: 'actual' });
  }
  const clave = await protegerClave(datos.nueva);
  if (!quienEs(req)) throw new ErrorDatos('Entra en el panel para continuar.', { estado: 401 }); // Lo han desactivado mientras tanto.
  const nuevos = ponerClave(almacen.leerTrabajadores(), quien.id, clave, new Date());
  almacen.guardarTrabajadores(nuevos);
  sesiones.cerrarDe(quien.id);
  res.setHeader('Set-Cookie', cookie(req, sesiones.abrir(buscarTrabajador(nuevos, quien.id)), SESION_MS / 1000));
  anotar(quien.id, 'clave_propia');
  return { cambiada: true };
}

// ---------- Fichajes ----------
// Solo se añaden apuntes. La hora es siempre la de este ordenador, no la del navegador.
function ficharAhora({ res, datos, quien }) {
  const { apuntes } = almacen.leerFichajes();
  almacen.anadirFichaje(fichar(apuntes, datos, { id: randomUUID(), trabajador: quien.id, instante: new Date() }));
  res.statusCode = 201;
  return { fichaje: situacionDe(almacen.leerFichajes().apuntes, quien.id, new Date()) };
}

const mesDeFichajes = (consulta) => comprobarMesFichajes(consulta.get('mes'), new Date());
const verMisFichajes = ({ consulta, quien }) => verMesFichajes(almacen.leerFichajes().apuntes, quien.id, mesDeFichajes(consulta), new Date(), nombreDe);

function verFichajesDeTodos({ consulta }) {
  const mes = mesDeFichajes(consulta);
  const { apuntes, danadas } = almacen.leerFichajes();
  const trabajadores = almacen.leerTrabajadores();
  return {
    mes, danadas, por_revisar: turnosPorRevisar(apuntes, trabajadores, new Date()),
    trabajadores: verMesDeTodos(apuntes, trabajadores, mes, new Date(), nombreDe),
  };
}

function corregirFichaje({ res, datos, quien }) {
  const { apuntes } = almacen.leerFichajes();
  const correccion = corregir(apuntes, datos, { id: randomUUID(), autor: quien.id, instante: new Date() });
  buscarTrabajador(almacen.leerTrabajadores(), correccion.trabajador);
  const antes = correccion.sobre && horaQueTenia(apuntes, correccion.sobre);
  almacen.anadirFichaje(correccion);
  const { trabajador, que, marca, cuando } = correccion;
  anotar(quien.id, 'fichaje_corregido', { trabajador, que, marca, antes, despues: cuando }); // El motivo queda en el fichaje.
  res.statusCode = 201;
  return { hecho: true };
}
// La de la última corrección que le puso hora o, si no hay, la fichada.
const horaQueTenia = (apuntes, id) => apuntes.findLast((a) => (a.id === id || a.sobre === id) && a.cuando)?.cuando ?? null;

function descargarFichajes({ res, consulta, quien }) {
  const uno = consulta.get('trabajador');
  const { mes, trabajadores } = verFichajesDeTodos({ consulta });
  const elegidos = uno ? [{ ...buscarTrabajador(trabajadores, uno) }] : trabajadores;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="fichajes-${mes}.csv"`);
  anotar(quien.id, 'fichajes_descargados', { mes, trabajador: uno || null });
  res.end(fichajesEnCsv(elegidos));
}

// ---------- Registro ----------
// Los nombres se buscan al enseñarlo: en el registro solo hay identificadores.
function verRegistroDeCambios({ consulta }) {
  const fechas = leerFechas({ desde: consulta.get('desde'), hasta: consulta.get('hasta') }, new Date());
  return verRegistro(almacen.leerRegistro(), {
    trabajadores: almacen.leerTrabajadores(), reservas: almacen.leerReservas(), solicitudes: almacen.leerSolicitudes(), mensajes: almacen.leerMensajes(),
  }, fechas);
}

// ---------- Lo publicado y su borrador ----------
// Las seis partes de la web que pasan por Publicar, cada una con su borrador: publicar.mjs.
const {
  TODAS, leerParte, partesDesfasadas, deParte, exigirVigente, guardarParte, paraTraducir, contextoTraducciones, verPendientes, publicar, publicarSiToca,
  deshacer, anotar,
} = crearPublicacion(almacen);

// ---------- Ajustes ----------
const leerAjustes = () => leerParte('ajustes');
const leerPrivados = () => ({ ...PRIVADOS_INICIALES, ...almacen.leerPrivados() });

const verAjustes = () => {
  const { borrador, publicado } = leerAjustes();
  return {
    ...verPendientes(), cambiados: ajustesCambiados(borrador, publicado), ...borrador, ...verPrivados(),
    traducciones: contarTraducidos(), // De cada idioma, lo que falta por revisar: para avisar al encenderlo.
    falta_legal: faltaEnLegal(borrador.legal), // Sin eso no hay página de aviso legal.
    falta_qr: faltaParaQr(leerPrivados().mesas),
  };
};
// Al panel, los ajustes privados van siempre por aquí: el token de Telegram no sale del servidor.
function verPrivados() {
  const privados = leerPrivados();
  return { ...privados, telegram: vistaTelegram(privados.telegram, almacen.leerFalloTelegram()) };
}

function cambiarAjustes({ id: bloque, datos, quien }) {
  const apuntarCambio = (antes, despues) => {
    const cambio = cambiosDeAjustes(bloque, antes[bloque], despues[bloque]);
    if (cambio) anotar(quien.id, 'ajuste', cambio);
  };
  if (!esPublico(bloque)) {
    const antes = leerPrivados();
    const despues = cambiarPrivados(antes, bloque, datos);
    almacen.guardarPrivados(despues);
    apuntarCambio(antes, despues);
    return verAjustes();
  }
  const { borrador, publicado } = leerAjustes();
  const nuevos = cambiarPublicos(borrador, bloque, datos);
  guardarParte('ajustes', ajustesCambiados(nuevos, publicado).length ? nuevos : null);
  apuntarCambio(borrador, nuevos);
  return verAjustes();
}

async function probarTelegram({ quien }) {
  try {
    await avisos.prueba(leerAjustes().publicado.bar.nombre);
  } catch (error) {
    throw new ErrorDatos(error.message, { estado: 502 }); // Los mensajes de telegram.mjs son propios y no llevan el token.
  }
  anotar(quien.id, 'telegram_prueba');
  return { enviada: true };
}

// ---------- Textos de "Sobre nosotros" ----------
const leerTextos = () => leerParte('textos');

const verTextos = () => {
  const { borrador, publicado } = leerTextos();
  const fotos = fotosDeBloques(leerGaleria().borrador, borrador);
  return {
    ...verPendientes(),
    cambiados: textosCambiados(borrador, publicado),
    // El panel escribe en castellano; las traducciones van aparte, en su pestaña. "foto" es el id en la galería.
    ...soloEs({ presentacion: borrador.presentacion, bloques: borrador.bloques.map((b, i) => ({ ...b, ...fotos[i] })) }),
  };
};

const ponerTextos = (nuevos, publicado) =>
  guardarParte('textos', textosCambiados(nuevos, publicado).length || otraTraduccion('textos', nuevos, publicado) ? nuevos : null);

function guardarTextos(cambiar) {
  const { borrador, publicado } = leerTextos();
  const nuevos = cambiar(borrador);
  ponerTextos(nuevos, publicado);
  asentarGaleria(); // La foto que deja de usarse puede ser una subida que ya se quitó de la galería.
  return verTextos();
}

function guardarPresentacion({ datos, quien }) {
  const antes = enEs(leerTextos().borrador.presentacion);
  const vista = guardarTextos((textos) => cambiarPresentacion(textos, datos));
  if (vista.presentacion !== antes) anotar(quien.id, 'presentacion');
  return vista;
}
const guardarBloque = ({ id, datos, quien }) => {
  exigirCampos(datos, ['foto', 'imagen_alt', 'antetitulo', 'titulo', 'texto', 'visible']);
  const foto = datos.foto === undefined ? null : buscarFoto(leerGaleria().borrador, datos.foto);
  const antes = leerTextos().borrador.bloques[Number(id) - 1];
  const vista = guardarTextos((textos) => cambiarBloque(textos, Number(id), datos, foto));
  const despues = leerTextos().borrador.bloques[Number(id) - 1];
  if (JSON.stringify(soloEs(antes)) !== JSON.stringify(soloEs(despues))) {
    anotar(quien.id, 'bloque', { numero: Number(id), titulo: enEs(despues.titulo), ...(antes.visible !== despues.visible && { visible: despues.visible }) });
  }
  return vista;
};

// ---------- Páginas que se encienden y se apagan ----------
const leerPropias = () => leerParte('paginas');

const verPaginas = () => {
  const { borrador, publicado } = leerPropias();
  const galeria = leerGaleria().borrador;
  const hoy = ahoraEnElBar().fecha;
  const conFoto = (elemento) => ({ ...elemento, ...fotoDeImagen(galeria, elemento.imagen) }); // "foto" es el id en la galería.
  return {
    ...verPendientes(),
    cambiadas: paginasCambiadas(borrador, publicado),
    maximos: { menus: MAXIMO_OFERTAS, bonos: MAXIMO_OFERTAS, entradas: MAXIMO_ENTRADAS },
    paginas: Object.fromEntries(Object.entries(PAGINAS).map(([clave, { nombre, fichero }]) => {
      const { entradas, ...pagina } = soloEs(borrador[clave]);
      return [clave, {
        ...('imagen' in pagina ? conFoto(pagina) : pagina),
        ...(entradas && { entradas: entradas.map((e) => ({ ...conFoto(e), se_ve: seVe(e, hoy) })) }),
        nombre, fichero, en_web: estaEncendida(publicado, clave), falta: loQueFalta(clave, borrador[clave]),
      }];
    })),
  };
};

const ponerPaginas = (nuevas, publicado) =>
  guardarParte('paginas', paginasCambiadas(nuevas, publicado).length || otraTraduccion('paginas', nuevas, publicado) ? nuevas : null);

// La página entera, con su lista en orden. Encenderla sin lo mínimo da un error que dice qué falta.
function guardarPagina({ id: clave, datos, quien }) {
  const { borrador, publicado } = leerPropias();
  const nuevas = cambiarPagina(borrador, clave, datos, {
    buscarFoto: (id) => buscarFoto(leerGaleria().borrador, id), nuevoId: () => randomBytes(6).toString('hex'), instante: new Date(),
  });
  ponerPaginas(nuevas, publicado);
  const cambios = cambiosDePagina(soloEs(borrador[clave]), soloEs(nuevas[clave]));
  if (cambios.length) anotar(quien.id, 'pagina', { nombre: PAGINAS[clave].nombre, cambios });
  asentarGaleria(); // Como en los textos: la foto que deja de usarse puede ser una subida que ya no está en la galería.
  return verPaginas();
}

// ---------- Galería ----------
const leerGaleria = () => leerParte('galeria');

const verGaleria = () => {
  const { borrador, publicado } = leerGaleria();
  return {
    ...verPendientes(),
    maximo: MAXIMO_FOTOS,
    ...vistaGaleria(borrador, publicado, leerCarta().borrador, leerTextos().borrador),
    // Qué páginas usan cada foto, para decirlo al borrarla.
    paginas: Object.fromEntries(borrador.fotos.map((f) => [f.id, paginasConFoto(leerPropias().borrador, f.imagen).map((c) => PAGINAS[c].nombre)])),
  };
};

// Si los borradores usan esa foto en una sección de la carta, en "Sobre nosotros" o en una de las páginas.
const fotoEnUso = (ruta) => usaFoto(leerCarta().borrador, ruta) || textosUsanFoto(leerTextos().borrador, ruta)
  || paginasConFoto(leerPropias().borrador, ruta).length > 0;

function guardarGaleria(galeria) {
  const { publicado } = leerGaleria();
  const nuevas = subidasSinPublicar(galeria, publicado);
  if (contarCambiosGaleria(galeria, publicado).total || nuevas.some(fotoEnUso) || otraTraduccion('galeria', galeria, publicado)) {
    guardarParte('galeria', galeria);
  } else {
    guardarParte('galeria', null);
    almacen.borrarFotos(nuevas); // Se subieron y se quitaron sin publicar.
  }
  return verGaleria();
}

// Tras cambiar qué fotos usan la carta, los textos o las páginas. Un borrador desfasado de la galería no se toca.
function asentarGaleria() {
  const { borrador, desfasado } = leerGaleria();
  if (!desfasado) guardarGaleria(borrador);
}

// El cuerpo son los bytes de la miniatura seguidos de los de la foto; "?miniatura=" dice cuántos son de la miniatura.
// El nombre del fichero original no se envía: el que se guarda lo pone el servidor.
function tamanoMiniatura(consulta) {
  const bytes = consulta.get('miniatura') ?? '';
  if (!/^[1-9]\d{0,8}$/.test(bytes)) throw new ErrorDatos('Falta la miniatura de la foto.');
  if (Number(bytes) > MINIATURA.peso) throw new ErrorDatos('La miniatura ocupa demasiado.', { estado: 413 });
  return Number(bytes);
}

function comprobarSubida({ consulta }) {
  tamanoMiniatura(consulta);
  exigirVigente('galeria');
  comprobarHueco(leerGaleria().borrador);
}

function subirFoto({ res, consulta, datos: bytes, quien }) {
  const corte = tamanoMiniatura(consulta);
  const mini = revisarFichero(bytes.subarray(0, corte), MINIATURA);
  const grande = revisarFichero(bytes.subarray(corte), GRANDE);
  exigirVigente('galeria');
  const { borrador, publicado } = leerGaleria();
  const { foto, galeria } = anadirFoto(borrador, publicado, randomBytes(8).toString('hex'), grande, mini);
  try {
    almacen.guardarFoto(foto.miniatura, bytes.subarray(0, corte));
    almacen.guardarFoto(foto.imagen, bytes.subarray(corte));
    const vista = guardarGaleria(galeria);
    anotar(quien.id, 'foto_alta', { foto: foto.id });
    res.statusCode = 201;
    return { id: foto.id, ...vista };
  } catch (error) {
    almacen.borrarFotos([foto.miniatura, foto.imagen]);
    throw error;
  }
}

function cambiarFoto({ id, datos, quien }) {
  exigirVigente('galeria');
  const { borrador } = leerGaleria();
  const antes = buscarFoto(borrador, id);
  const galeria = describirFoto(borrador, id, datos);
  if (usaFoto(leerCarta().borrador, antes.imagen)) {
    guardarCarta(describirFotoDeSecciones(leerCarta().borrador, antes, buscarFoto(galeria, id).descripcion));
  }
  const vista = guardarGaleria(galeria);
  const [previa, nueva] = [enEs(antes.descripcion), enEs(buscarFoto(galeria, id).descripcion)];
  if (previa !== nueva) anotar(quien.id, 'foto_descripcion', { foto: id, antes: previa, despues: nueva });
  return vista;
}

function cambiarOrden({ datos, quien }) {
  const { borrador } = leerGaleria();
  const ordenada = ordenarFotos(borrador, datos);
  const vista = guardarGaleria(ordenada);
  if (ordenada.fotos.some((f, i) => f.id !== borrador.fotos[i].id)) anotar(quien.id, 'foto_orden');
  return vista;
}

function borrarFoto({ id, quien }) {
  const { borrador } = leerGaleria();
  const foto = buscarFoto(borrador, id);
  const vista = guardarGaleria(quitarFoto(borrador, id, fotoEnUso(foto.imagen)));
  anotar(quien.id, 'foto_baja', { foto: id, descripcion: enEs(foto.descripcion) });
  return vista;
}

function elegirFoto({ id, datos, quien }) {
  exigirCampos(datos, ['foto']);
  const foto = datos.foto === null ? null : buscarFoto(leerGaleria().borrador, datos.foto);
  cambiarCarta(quien, (carta) => ponerFoto(carta, id, foto));
  asentarGaleria();
  return verGaleria();
}

// ---------- Publicar y descartar ----------
function publicarAhora({ quien }) {
  const publicados = publicar(quien.id);
  if (publicados) anotar(quien.id, 'publicada', { cambios: publicados });
  armarReloj();
  return { publicados, ...verCarta() };
}

// Vuelve a lo que había antes de la última publicación (publicar.mjs). Los borradores que siguen valiendo y usan una foto que deja de
// estar vuelven a la publicada, igual que al descartar una galería.
function deshacerUltima({ datos, quien }) {
  exigirCampos(datos, ['version']);
  const { perdidas, ...hecho } = deshacer({ version: datos.version, quien: quien.id });
  anotar(quien.id, 'deshecha', hecho);
  soltarFotos(perdidas);
  asentarGaleria();
  armarReloj();
  return { deshechos: hecho.cambios, programacion_quitada: hecho.programada, ...verCarta() };
}

// Los cambios de ahora. Los desfasados no los ha visto quien pulsa este botón: tienen el suyo.
function descartar({ quien }) {
  const { cambios } = verPendientes();
  for (const parte of TODAS) {
    const { borrador, publicado, desfasado } = leerParte(parte);
    if (desfasado) continue;
    almacen.borrarBorrador(parte);
    if (parte === 'galeria') almacen.borrarFotos(subidasSinPublicar(borrador, publicado));
  }
  const estado = almacen.leerProgramacion();
  if (estado.programada) almacen.guardarProgramacion(cancelarProgramada(estado)); // Ya no queda nada que publicar a esa hora.
  armarReloj();
  if (cambios) anotar(quien.id, 'descartados', { cambios });
  return verCarta();
}

// ---------- Publicación programada ----------
// La tarea de cada hora publica lo que toque. Con el servidor encendido se afina: si falta menos, un temporizador lo hace a su hora.
let reloj;
function armarReloj() {
  clearTimeout(reloj);
  const { programada } = almacen.leerProgramacion();
  const falta = programada && momentoDe(programada) - Date.now();
  if (programada && falta <= CADA_HORA) reloj = setTimeout(publicarProgramada, Math.max(0, falta));
}

function publicarProgramada() {
  try {
    publicarSiToca();
  } catch (error) {
    console.error(`No se ha podido mirar la publicación programada: ${error.message}`);
  }
  armarReloj();
}

function programarPublicacion({ res, datos, quien }) {
  almacen.guardarProgramacion(programar(almacen.leerProgramacion(), datos, { instante: new Date(), cambios: verPendientes().cambios, quien: quien.id }));
  anotar(quien.id, 'programada', { fecha: datos.fecha, hora: datos.hora });
  armarReloj();
  res.statusCode = 201;
  return verPendientes();
}

function cancelarPublicacion({ quien }) {
  const estado = almacen.leerProgramacion();
  almacen.guardarProgramacion(cancelarProgramada(estado));
  anotar(quien.id, 'programacion_cancelada', { fecha: estado.programada.fecha, hora: estado.programada.hora });
  armarReloj();
  return verPendientes();
}

// El panel ya ha enseñado cómo acabó la última.
function olvidarUltima() {
  almacen.guardarProgramacion({ ...almacen.leerProgramacion(), ultima: null });
  return verPendientes();
}

// Antes de borrar del disco unas fotos subidas: los borradores que las usen vuelven a la foto publicada.
function soltarFotos(perdidas) {
  const [carta, textos, propias] = [leerCarta(), leerTextos(), leerPropias()];
  if (!carta.desfasado) guardarCarta(cartaSinFotos(carta.borrador, carta.publicado, perdidas));
  if (!textos.desfasado) ponerTextos(textosSinFotos(textos.borrador, textos.publicado, perdidas), textos.publicado);
  if (!propias.desfasado) ponerPaginas(paginasSinFotos(propias.borrador, propias.publicado, perdidas), propias.publicado);
}

function descartarDesfasado({ id: parte, quien }) {
  const { publicado, desfasado } = leerParte(parte);
  if (!desfasado) throw new ErrorDatos('Esos cambios ya no están.', { estado: 404 });
  if (parte === 'galeria') {
    const perdidas = subidasSinPublicar({ subidas: desfasado.subidas ?? [] }, publicado);
    soltarFotos(perdidas);
    almacen.borrarBorrador(parte);
    almacen.borrarFotos(perdidas);
  } else {
    almacen.borrarBorrador(parte);
    asentarGaleria();
  }
  anotar(quien.id, 'antiguos_descartados', { de: deParte(parte) });
  return verPendientes();
}

// ---------- Carta ----------
const leerCarta = () => leerParte('carta');

function guardarCarta(carta) {
  const { publicado } = leerCarta();
  const hayCambios = contarCambios(carta, publicado).total || seccionesDistintas(carta, publicado) || otraTraduccion('carta', carta, publicado);
  guardarParte('carta', hayCambios ? carta : null);
  return verCarta();
}

const verCarta = () => {
  const { borrador, publicado } = leerCarta();
  return { ...verPendientes(), ...vistaPanel(borrador, publicado) };
};

// Un cambio de la carta hecho por alguien: lo guarda y apunta qué ha cambiado, plato a plato.
function cambiarCarta(quien, cambiar) {
  const { borrador, publicado } = leerCarta();
  const nueva = cambiar(borrador, publicado);
  const vista = guardarCarta(nueva);
  for (const { accion, datos } of cambiosDeCarta(borrador, nueva)) anotar(quien.id, accion, datos);
  return vista;
}

function crearPlato({ res, datos, quien }) {
  let id;
  const vista = cambiarCarta(quien, (borrador, publicado) => {
    const nuevo = anadirPlato(borrador, publicado, datos);
    id = nuevo.id;
    return nuevo.carta;
  });
  res.statusCode = 201;
  return { id, ...vista };
}

const cambiarPlato = ({ id, datos, quien }) =>
  ({ id, ...cambiarCarta(quien, (borrador, publicado) => modificarPlato(borrador, publicado, id, datos)) });

const guardarAlergenos = ({ datos, quien }) => cambiarCarta(quien, (borrador) => cambiarAlergenos(borrador, datos));

const quitarPlato = ({ id, quien }) => cambiarCarta(quien, (borrador) => eliminarPlato(borrador, id));

// ---------- Fuera de carta ----------
// Valen al guardar, no pasan por Publicar: un borrador desfasado no las para, ni ellas cambian ninguno.
const listarSugerencias = () => verSugerencias(almacen.leerSugerencias(), new Date());

function guardarSugerencias(nuevas) {
  const antes = almacen.leerSugerencias();
  almacen.guardarSugerencias(nuevas);
  try {
    ponerSugerenciasAlDia(almacen);
  } catch (error) {
    almacen.guardarSugerencias(antes); // Que el panel no diga una cosa y la web otra.
    throw error;
  }
  return listarSugerencias();
}

const sugerenciaDe = (id) => buscarSugerencia(almacen.leerSugerencias(), id);
const anotarSugerencia = (quien, accion, { id, nombre, precio }) => anotar(quien.id, accion, { sugerencia: id, nombre: enEs(nombre), precio });

function crearSugerencia({ res, datos, quien }) {
  const id = randomUUID();
  const vista = guardarSugerencias(anadirSugerencia(almacen.leerSugerencias(), datos, { id, instante: new Date() }));
  anotarSugerencia(quien, 'fuera_alta', sugerenciaDe(id));
  res.statusCode = 201;
  return { id, ...vista };
}
function corregirSugerencia({ id, datos, quien }) {
  const antes = sugerenciaDe(id);
  const vista = guardarSugerencias(cambiarSugerencia(almacen.leerSugerencias(), id, datos, new Date()));
  const cambios = cambiosDeSugerencia(antes, sugerenciaDe(id));
  if (cambios.length) anotar(quien.id, 'fuera_cambio', { sugerencia: id, nombre: enEs(antes.nombre), cambios });
  return { id, ...vista };
}
function volverAOfrecer({ id, quien }) {
  const vista = guardarSugerencias(repetirSugerencia(almacen.leerSugerencias(), id, new Date()));
  anotarSugerencia(quien, 'fuera_repetida', sugerenciaDe(id));
  return { id, ...vista };
}
function dejarDeOfrecer({ id, quien }) {
  const antes = sugerenciaDe(id);
  const nuevas = retirarSugerencia(almacen.leerSugerencias(), id, new Date());
  const vista = guardarSugerencias(nuevas);
  if (!antes.retirada && nuevas.find((s) => s.id === id)?.retirada) anotarSugerencia(quien, 'fuera_retirada', antes);
  return vista;
}
function olvidarSugerencia({ id, quien }) {
  const antes = sugerenciaDe(id);
  const vista = guardarSugerencias(borrarSugerencia(almacen.leerSugerencias(), id));
  anotarSugerencia(quien, 'fuera_borrada', antes);
  return vista;
}

// ---------- Traducciones ----------
// Una lista, para pintar los idiomas en su orden: [{ codigo, nombre, encendido, total, revisados }].
function contarTraducidos() {
  const cuentas = contarRevisados(paraTraducir(), contextoTraducciones());
  const { idiomas } = ajustesPublicados();
  return TRADUCCIONES.map((codigo) => ({ codigo, nombre: nombreIdioma(codigo), encendido: idiomas[codigo], ...cuentas[codigo] }));
}
// El panel trabaja un idioma cada vez: lo dice con "?idioma=fr".
function idiomaPedido(consulta) {
  const codigo = consulta.get('idioma') ?? TRADUCCIONES[0];
  if (!TRADUCCIONES.includes(codigo)) throw new ErrorDatos('La web no se traduce a ese idioma.', { estado: 404 });
  return codigo;
}
const enTraduccion = (codigo) => ({
  ...verPendientes(), idioma: codigo, idiomas: contarTraducidos(), textos: verTraducciones(codigo, paraTraducir(), contextoTraducciones()),
});
const verIdioma = ({ consulta }) => enTraduccion(idiomaPedido(consulta));

const ordenadas = ({ textos }) => Object.entries(textos).sort(([a], [b]) => (a < b ? -1 : 1));
const PONER = {
  carta: guardarCarta,
  galeria: guardarGaleria,
  textos: (nuevos) => ponerTextos(nuevos, leerTextos().publicado),
  paginas: (nuevas) => ponerPaginas(nuevas, leerPropias().publicado),
  traducciones(nuevas) {
    const igual = JSON.stringify(ordenadas(nuevas)) === JSON.stringify(ordenadas(leerParte('traducciones').publicado));
    guardarParte('traducciones', igual ? null : nuevas);
  },
};
// Un texto de foto puede estar en varias partes: antes de escribir ninguna se mira que todas se puedan cambiar. Contesta solo con
// los textos cambiados: el panel tiene los demás.
function guardarTraducciones({ consulta, datos, quien }) {
  const codigo = idiomaPedido(consulta);
  exigirCampos(datos, ['textos']);
  const nuevas = traducir(codigo, paraTraducir(), contextoTraducciones(), datos.textos);
  const { sugerencias, ...deBorrador } = nuevas;
  const antes = new Map(verTraducciones(codigo, paraTraducir(), contextoTraducciones()).map((t) => [t.id, t]));
  Object.keys(deBorrador).forEach(exigirVigente);
  for (const [parte, contenido] of Object.entries(deBorrador)) PONER[parte](contenido);
  if (sugerencias) guardarSugerencias(almacen.leerSugerencias().map((s) => sugerencias.find((x) => x.id === s.id) ?? s));
  const { textos, ...vista } = enTraduccion(codigo);
  const tocados = textos.filter((t) => Object.hasOwn(datos.textos, t.id));
  const cuantos = (distinto) => tocados.filter((t) => distinto(antes.get(t.id) ?? {}, t)).length;
  const cambio = {
    escritos: cuantos((a, b) => a.texto !== b.texto), revisados: cuantos((a, b) => !a.revisado && b.revisado), por_revisar: cuantos((a, b) => a.revisado && !b.revisado),
  };
  if (Object.values(cambio).some(Boolean)) anotar(quien.id, 'traduccion', { idioma: nombreIdioma(codigo), ...cambio });
  return { ...vista, textos: tocados };
}

// Un idioma apagado es como si no existiera: todo va en castellano. El de quien usa la web lo dicen las páginas de cada carpeta con
// "?idioma=eu".
const idiomaPublicado = (codigo) =>
  idiomasDeLaWeb(ajustesPublicados(), leerParte('traducciones').publicado.textos).find((i) => i.codigo === codigo) ?? CASTELLANO;
const idiomaDeLaWeb = (consulta) => idiomaPublicado(consulta.get('idioma'));

// ---------- Reservas ----------
// Cada límite lleva su propia cuenta por dirección IP y minuto.
function crearLimite(maximo) {
  const peticiones = new Map(); // ip -> momentos de sus peticiones del último minuto
  return ({ req, res }) => {
    const ahora = Date.now();
    for (const [ip, momentos] of peticiones) {
      const recientes = momentos.filter((t) => t > ahora - 60_000);
      if (recientes.length) peticiones.set(ip, recientes);
      else peticiones.delete(ip);
    }
    const ip = req.socket.remoteAddress;
    const mias = peticiones.get(ip) ?? [];
    if (mias.length >= maximo) {
      res.setHeader('Retry-After', 60);
      throw errorWeb('muchas_peticiones', { estado: 429 });
    }
    peticiones.set(ip, [...mias, ahora]);
  };
}
const limitarPeticiones = crearLimite(RESERVAS_POR_MINUTO);
const limitarEnlaces = crearLimite(ENLACES_POR_MINUTO);

// Siempre por aquí: quien seguía en la lista de espera al pasar el servicio sale ya como caducado.
const leerReservas = () => caducarEsperas(almacen.leerReservas(), new Date());
const leerLimites = () => ({ aforo: almacen.leerAforo(), normal: leerPrivados().reservas.aforo });
const leerContexto = () => ({
  limites: leerLimites(), cierres: almacen.leerCierres(), horario: leerAjustes().publicado.horario,
});

// Un servicio con sus reservas, y en cada una la nota que tiene el bar de ese cliente.
function servicioConNotas(reservas, contexto, fecha, servicio) {
  const visto = verServicio(reservas, contexto, fecha, servicio);
  return { ...visto, reservas: conNotas(visto.reservas, almacen.leerNotas()) };
}

const responderServicio = (fecha, servicio) => {
  const reservas = leerReservas();
  return {
    ...servicioConNotas(reservas, leerContexto(), fecha, servicio),
    idiomas: encendidosEn(ajustesPublicados()), // En qué idiomas se puede escribir a cada cliente.
    // Para decirle al gerente si el cliente recibirá un email con su respuesta.
    emails: {
      aceptada: correo.estaActivo('reserva_confirmada'),
      rechazada: correo.estaActivo('reserva_rechazada'),
      cancelada: correo.estaActivo('reserva_cancelada'),
      en_espera: correo.estaActivo('lista_espera'),
    },
    pendientes: serviciosConPendientes(reservas, ahoraEnElBar().fecha),
  };
};

const admiteReservas = () => leerPrivados().reservas.admitir;
// Pública: lo justo para que el formulario avise antes de enviar.
const verEstado = () => ({
  admite: admiteReservas(),
  cerrados: serviciosCerrados(leerContexto(), ahoraEnElBar().fecha, DIAS_CERRADOS),
});

// Lo que atrapan las trampas (trampas.mjs) recibe la misma respuesta que lo bueno. En la ventana queda dicho, por si alguna vez
// cayera una persona, pero sin sus datos.
function fingirRecibido(res, que, datos) {
  console.log(`Descartado: ${que} que parece de un robot.`);
  res.statusCode = 201;
  return { recibida: true, ...datos };
}

function pedirReserva({ res, consulta, datos }) {
  const { publicado } = leerAjustes();
  if (!admiteReservas()) {
    throw errorWeb('sin_reservas', { estado: 503 }, () => ({ telefono: publicado.contacto.telefono }));
  }
  const { datos: sinTrampas, atrapado } = separarTrampas(datos);
  if (atrapado) return fingirRecibido(res, 'una reserva', { en_espera: false });
  const instante = new Date();
  const { lista_espera: quiereEsperar = false, ...pedida } = sinTrampas ?? {};
  if (typeof quiereEsperar !== 'boolean') throw new ErrorDatos('Lista de espera: tiene que ser sí o no.');
  const idioma = idiomaDeLaWeb(consulta).codigo;
  const peticion = nuevaReserva(pedida, { id: randomUUID(), codigo: nuevoCodigo(), instante, idioma });
  exigirAbiertoParaWeb(leerContexto(), peticion, publicado.contacto.telefono);
  // Sin sitio no se rechaza: se le ofrece esperar. Si mientras tanto ha quedado un hueco, entra como una petición normal.
  const cabe = haySitio(leerReservas(), leerLimites(), peticion);
  const cumple = leerCumple(pedida, peticion.email);
  if (!cabe && !quiereEsperar) {
    throw errorWeb('completo', { estado: 409, datos: { completo: true } }, (i) => ({
      servicio: i.t(`formularios.la_${peticion.servicio}`),
      dia: i.fecha(peticion.fecha, { en: true }),
      personas: i.t(peticion.comensales === 1 ? 'formularios.una_persona' : 'formularios.personas', { n: peticion.comensales }),
    }));
  }
  const reserva = cabe ? peticion : enEspera(peticion);
  almacen.guardarReservas([...leerReservas(), reserva]);
  anotar('web', 'reserva_web', deMesa(reserva));
  if (cumple) {
    const contacto = { email: reserva.email, nombre: reserva.nombre, idioma, ...cumple };
    almacen.guardarContactos(guardarContacto(almacen.leerContactos(), contacto, { id: randomUUID(), codigo: nuevoCodigo(), instante }));
  }
  const { fecha, servicio, hora, comensales, nombre, telefono } = reserva;
  console.log(
    `${cabe ? 'Nueva petición de reserva' : 'Nueva petición en lista de espera'} de ${nombre}, ${fecha}, ${servicio}, ${hora}, ` +
    `${comensales} ${comensales === 1 ? 'comensal' : 'comensales'}, teléfono acabado en ${telefono.replace(/\D/g, '').slice(-3)}.`,
  );
  // No se espera a los emails ni a Telegram: si tardan o fallan, la petición ya está guardada.
  correo.alBar('reserva_nueva', reserva);
  avisos.reservaNueva(reserva);
  correo.alCliente(cabe ? 'peticion_recibida' : 'lista_espera', reserva);
  res.statusCode = 201;
  return { recibida: true, en_espera: !cabe };
}

const verReservas = ({ consulta }) =>
  responderServicio(comprobarFecha(consulta.get('fecha')), comprobarServicio(consulta.get('servicio')));

function buscarReserva(id) {
  comprobarIdReserva(id);
  const reserva = leerReservas().find((r) => r.id === id);
  if (!reserva) throw new ErrorDatos('Esa reserva no existe.', { estado: 404 });
  return reserva;
}

const reemplazarReserva = (nueva) =>
  almacen.guardarReservas(leerReservas().map((r) => (r.id === nueva.id ? nueva : r)));

function cambiarReserva({ id, datos, quien }) {
  const reserva = buscarReserva(id);
  const cambiada = decidirReserva(reserva, datos, new Date());
  reemplazarReserva(cambiada);
  if (cambiada.estado !== reserva.estado) anotar(quien.id, `reserva_${cambiada.estado}`, deMesa(cambiada));
  else anotarCambioReserva(quien, reserva, cambiada);
  // Solo se escribe cuando cambia la respuesta, no al corregir cuántas plazas ocupa.
  const plantilla = { aceptada: 'reserva_confirmada', rechazada: 'reserva_rechazada' }[cambiada.estado];
  if (plantilla && cambiada.estado !== reserva.estado) correo.alCliente(plantilla, cambiada);
  return responderServicio(cambiada.fecha, cambiada.servicio);
}

function anotarCambioReserva(quien, antes, despues) {
  const cambios = cambiosDeReserva(antes, despues);
  if (cambios.length) anotar(quien.id, 'reserva_cambio', { ...deMesa(antes), cambios });
}

// El gerente manda: si no cabe, se le dice cuántas plazas faltan y puede repetir la petición con "aunque_supere".
function exigirSitio(reserva) {
  const { faltan, total, limite } = plazasQueFaltan(leerReservas(), leerLimites(), reserva);
  if (!faltan) return;
  const plazas = faltan === 1 ? 'Falta 1 plaza' : `Faltan ${faltan.toLocaleString('es-ES')} plazas`;
  throw new ErrorDatos(
    `${plazas}: el servicio quedaría en ${total.toLocaleString('es-ES')} de ${limite}.`,
    { estado: 409, campo: 'comensales', datos: { faltan, total, limite } },
  );
}

// Igual con un servicio cerrado, que puede ser para un evento privado: se avisa y se repite con "aunque_cerrado".
function exigirAbierto({ fecha, servicio }) {
  const cierre = cierreDe(leerContexto(), fecha, servicio);
  if (!cierre) return;
  const porque = cierre.tipo === 'semanal' ? 'según el horario de Ajustes' : cierre.motivo || 'desde el calendario de Hoy';
  throw new ErrorDatos(
    `La ${servicio} del ${fechaLarga(fecha)} está cerrada (${porque}).`,
    { estado: 409, campo: 'fecha', datos: { cerrado: true } },
  );
}

// Con "solicitud", el id de la solicitud de grupo que se convierte en esta reserva.
function apuntar({ res, datos, quien }) {
  const { solicitud: idSolicitud, ...pedida } = datos ?? {};
  const solicitud = idSolicitud === undefined ? null : exigirSinConvertir(buscarSolicitud(almacen.leerSolicitudes(), idSolicitud));
  const { reserva, avisar, aunqueSupere, aunqueCerrado } = apuntarReserva(pedida, { id: randomUUID(), codigo: nuevoCodigo(), instante: new Date() });
  if (!aunqueCerrado) exigirAbierto(reserva);
  if (!aunqueSupere) exigirSitio(reserva);
  almacen.guardarReservas([...leerReservas(), reserva]);
  anotar(quien.id, 'reserva_alta', deMesa(reserva));
  if (solicitud) {
    reemplazarSolicitud(convertirSolicitud(solicitud, reserva.id));
    anotar(quien.id, 'solicitud_convertida', { solicitud: solicitud.id, reserva: reserva.id });
  }
  if (avisar) correo.alCliente(reserva.estado === 'en_espera' ? 'lista_espera' : 'reserva_confirmada', reserva);
  res.statusCode = 201;
  return { id: reserva.id, ...responderServicio(reserva.fecha, reserva.servicio) };
}

function corregirReserva({ id, datos, quien }) {
  const previa = buscarReserva(id);
  const { reserva, avisar, aunqueSupere, aunqueCerrado, otroServicio, otroDia } = editarReserva(previa, datos, new Date());
  if (otroServicio && !aunqueCerrado) exigirAbierto(reserva);
  if (!aunqueSupere) exigirSitio(reserva);
  reemplazarReserva(reserva);
  anotarCambioReserva(quien, previa, reserva);
  almacen.guardarNotas(seguirNota(almacen.leerNotas(), previa, reserva, leerReservas()));
  if (otroDia) almacen.soltarEnvio(marcaRecordatorio(id)); // Si ya se le recordó el día de antes, toca recordarle el nuevo.
  if (avisar) correo.alCliente('reserva_confirmada', reserva);
  return { id, ...responderServicio(reserva.fecha, reserva.servicio) };
}

function cancelarDesdePanel({ id, datos, quien }) {
  const { reserva, avisar } = cancelarDesdeBar(buscarReserva(id), datos, new Date());
  reemplazarReserva(reserva);
  anotar(quien.id, 'reserva_cancelada', deMesa(reserva));
  if (avisar) correo.alCliente('reserva_cancelada', reserva);
  return responderServicio(reserva.fecha, reserva.servicio);
}

function cambiarAsistencia({ id, datos, quien }) {
  const antes = buscarReserva(id);
  const reserva = marcarAsistencia(antes, datos, new Date());
  reemplazarReserva(reserva);
  if (antes.asistencia !== reserva.asistencia) anotar(quien.id, 'asistencia', { ...deMesa(reserva), asistencia: reserva.asistencia ?? null });
  return responderServicio(reserva.fecha, reserva.servicio);
}

function cambiarAforo({ datos, quien }) {
  const cambio = validarAforo(datos);
  const antes = limiteDe(leerLimites(), cambio.fecha, cambio.servicio);
  almacen.guardarAforo(fijarLimite(almacen.leerAforo(), leerPrivados().reservas.aforo, cambio));
  if (antes !== cambio.limite) anotar(quien.id, 'aforo', { fecha: cambio.fecha, servicio: cambio.servicio, antes, despues: cambio.limite });
  return responderServicio(cambio.fecha, cambio.servicio);
}

// ---------- Solicitudes de presupuesto para grupos ----------
// Van aparte de las reservas: no ocupan plazas.
const reemplazarSolicitud = (nueva) =>
  almacen.guardarSolicitudes(almacen.leerSolicitudes().map((s) => (s.id === nueva.id ? nueva : s)));

const listarSolicitudes = () => verSolicitudes(almacen.leerSolicitudes(), leerContexto(), new Date());

function pedirPresupuesto({ res, consulta, datos }) {
  const { publicado } = leerPropias();
  if (!estaEncendida(publicado, 'grupos')) {
    throw errorWeb('sin_grupos', { estado: 503 });
  }
  const { datos: sinTrampas, atrapado } = separarTrampas(datos);
  if (atrapado) return fingirRecibido(res, 'una solicitud de grupo', { cerrado: false });
  const solicitud = nuevaSolicitud(sinTrampas, {
    id: randomUUID(), instante: new Date(), grupos: publicado.grupos, idioma: idiomaDeLaWeb(consulta).codigo,
  });
  almacen.guardarSolicitudes([...almacen.leerSolicitudes(), solicitud]);
  const { fecha, servicio, comensales, nombre } = solicitud;
  anotar('web', 'solicitud_web', { solicitud: solicitud.id, fecha, servicio, comensales });
  console.log(`Nueva solicitud de grupo de ${nombre}, ${fecha}, ${servicio}, ${comensales} personas.`);
  correo.solicitudDeGrupo(solicitud);
  avisos.solicitudGrupo(solicitud);
  res.statusCode = 201;
  return { recibida: true, cerrado: Boolean(cierreDe(leerContexto(), fecha, servicio)) }; // Cerrado no lo impide: se avisa.
}

function cambiarEstadoSolicitud({ id, datos, quien }) {
  const antes = buscarSolicitud(almacen.leerSolicitudes(), id);
  const nueva = cambiarSolicitud(antes, datos);
  reemplazarSolicitud(nueva);
  if (antes.estado !== nueva.estado) anotar(quien.id, 'solicitud_estado', { solicitud: id, antes: antes.estado, despues: nueva.estado });
  return listarSolicitudes();
}

// Con sus emails: quien pide un presupuesto y no llega a reservar no sale en Clientes, y también puede pedir que se borre.
function borrarSolicitudes(ids) {
  almacen.borrarCorreos(({ referencia }) => ids.includes(referencia));
  almacen.guardarSolicitudes(almacen.leerSolicitudes().filter((s) => !ids.includes(s.id)));
}
function borrarSolicitud({ id, quien }) {
  borrarSolicitudes([buscarSolicitud(almacen.leerSolicitudes(), id).id]);
  anotar(quien.id, 'solicitud_borrada', { solicitud: id });
  return listarSolicitudes();
}

// ---------- Mensajes de la página Contacto ----------
// El bar contesta por su cuenta, por email o por teléfono: desde aquí no se responde.
const listarMensajes = () => ({ mensajes: verMensajes(almacen.leerMensajes()) });

function escribirMensaje({ res, consulta, datos }) {
  const { datos: sinTrampas, atrapado } = separarTrampas(datos);
  if (atrapado) return fingirRecibido(res, 'un mensaje', {});
  const mensaje = nuevoMensaje(sinTrampas, { id: randomUUID(), instante: new Date(), idioma: idiomaDeLaWeb(consulta).codigo });
  almacen.guardarMensajes([...almacen.leerMensajes(), mensaje]);
  anotar('web', 'mensaje_web', { mensaje: mensaje.id });
  console.log(`Nuevo mensaje de ${mensaje.nombre} desde la página Contacto.`);
  correo.mensajeDeContacto(mensaje);
  res.statusCode = 201;
  return { recibida: true };
}

function cambiarMensaje({ id, datos, quien }) {
  const antes = buscarMensaje(almacen.leerMensajes(), id);
  const nuevo = marcarMensaje(antes, datos);
  almacen.guardarMensajes(almacen.leerMensajes().map((m) => (m.id === id ? nuevo : m)));
  if (antes.leido !== nuevo.leido) anotar(quien.id, 'mensaje_leido', { mensaje: id, leido: nuevo.leido });
  return listarMensajes();
}

// Con sus emails guardados, como las solicitudes.
function borrarMensajes(ids) {
  almacen.borrarCorreos(({ referencia }) => ids.includes(referencia));
  almacen.guardarMensajes(almacen.leerMensajes().filter((m) => !ids.includes(m.id)));
}
function borrarMensaje({ id, quien }) {
  borrarMensajes([buscarMensaje(almacen.leerMensajes(), id).id]);
  anotar(quien.id, 'mensaje_borrado', { mensaje: id });
  return listarMensajes();
}

// ---------- QR de las mesas ----------
// Con la sesión abierta y sin guardarla en web/: no es una página pública.
function verHojaMesas({ res }) {
  const html = htmlHojaMesas(leerPrivados().mesas, ajustesPublicados(), leerParte('traducciones').publicado.textos);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Content-Security-Policy', POLITICA_PANEL);
  res.end(html);
}

// ---------- Aviso de que hay sitio para quien espera ----------
// El sitio puede salir de muchas acciones (cancelar, rechazar, ampliar el aforo, reabrir un día...). En vez de avisar en cada
// una, se mira la lista de espera antes y después de cualquiera de ellas: ver atenderApi.
const verEsperasAhora = () => (avisos.quiere('hay_sitio') ? verEsperas(leerReservas(), leerContexto()) : null);

function avisarDeSitio(antes) {
  if (!antes?.length) return;
  try {
    const ahora = verEsperasAhora() ?? [];
    const sitio = (lista) => Object.fromEntries(lista.map((r) => [r.id, r.hay_sitio]));
    const nuevas = conSitioNuevo(sitio(antes), sitio(ahora));
    if (nuevas.length) avisos.haySitio(ahora.filter((r) => nuevas.includes(r.id)));
  } catch (error) {
    console.error(`No se ha podido mirar la lista de espera: ${error.message}`);
  }
}

// ---------- Hoy, calendario y cierres ----------
function verHoy({ quien }) {
  const instante = new Date();
  const { fecha } = ahoraEnElBar(instante);
  const reservas = leerReservas();
  const contexto = leerContexto();
  // Lo que está por publicar y los turnos por revisar solo se le dicen a quien puede hacer algo con ellos.
  const { cambios, desfasados, programacion } = puede(quien.rol, 'publicar') ? verPendientes() : { cambios: 0, desfasados: [], programacion: { programada: null, ultima: null } };
  const turnos = puede(quien.rol, 'fichajes_todos') ? turnosPorRevisar(almacen.leerFichajes().apuntes, almacen.leerTrabajadores(), instante) : { total: 0, mes: null };
  return {
    fecha,
    servicios: SERVICIOS.map((s) => servicioConNotas(reservas, contexto, fecha, s)),
    pendiente: {
      ...loPendiente(reservas, contexto, instante),
      solicitudes: contarNuevas(almacen.leerSolicitudes(), instante),
      mensajes: contarSinLeer(almacen.leerMensajes()),
      turnos,
      programacion,
      cambios,
      desfasados: desfasados.length,
      // A qué pestaña ir en cada caso.
      parte: (cambios && TODAS.find((p) => almacen.leerBorrador(p) && !desfasados.some((d) => d.parte === p))) || null,
      parte_desfasada: desfasados[0]?.parte ?? null,
    },
  };
}

const verMes = ({ consulta }) => resumenMes(leerReservas(), leerContexto(), comprobarMes(consulta.get('mes')));

const listarCierres = () => ({ cierres: verCierres(almacen.leerCierres(), leerReservas(), new Date()) });

// Valen al guardar, no pasan por Publicar. Si hay reservas en lo que se cierra, primero se dice cuáles son.
function cerrarDias({ res, datos, quien }) {
  const instante = new Date();
  const cierres = almacen.leerCierres();
  const { cierre, aunqueHaya } = nuevoCierre(datos, cierres, { id: randomUUID(), instante });
  const afectadas = afectadasPor(leerReservas(), cierre, instante);
  if (afectadas.length && !aunqueHaya) {
    throw new ErrorDatos(`Hay ${contarAfectadas(afectadas)} en lo que vas a cerrar.`, { estado: 409, datos: { afectadas } });
  }
  almacen.guardarCierres([...cierres, cierre]);
  anotarCierre(quien, 'cierre', cierre);
  res.statusCode = 201;
  return listarCierres();
}

// Sin el motivo: puede llevar el nombre de un cliente.
const anotarCierre = (quien, accion, { id, desde, hasta, que }) => anotar(quien.id, accion, { cierre: id, desde, hasta, que });

function quitarCierre({ id, quien }) {
  const cierres = almacen.leerCierres();
  almacen.guardarCierres(reabrir(cierres, id));
  anotarCierre(quien, 'reapertura', cierres.find((c) => c.id === id));
  return listarCierres();
}

// ---------- Clientes ----------
// Salen de las reservas cada vez que se piden. Solo con sesión: ninguna ruta pública los enseña.
const verClientes = () => ({ clientes: listarClientes(leerReservas(), almacen.leerContactos(), almacen.leerNotas(), new Date()) });
const verCliente = ({ id }) => verFicha(leerReservas(), almacen.leerContactos(), almacen.leerNotas(), id, new Date());

function guardarNota({ id, datos, quien }) {
  const antes = verCliente({ id });
  almacen.guardarNotas(anotarCliente(almacen.leerNotas(), leerReservas(), id, datos));
  const ficha = verCliente({ id });
  // Al cliente se le reconoce por una reserva suya. Su identificador no vale: sale del teléfono, y del número se podría volver a él.
  const cambio = { nota: antes.nota !== ficha.nota, ...(antes.habitual !== ficha.habitual && { habitual: ficha.habitual }) };
  if (cambio.nota || 'habitual' in cambio) anotar(quien.id, 'nota', { reserva: ficha.historial[0].id, ...cambio });
  return ficha;
}

function borrarCliente({ id, quien }) {
  const reservas = leerReservas();
  const contactos = almacen.leerContactos();
  const borrado = prepararBorrado(reservas, contactos, id, new Date());
  const suyos = [...borrado.reservas, ...borrado.contactos];
  almacen.borrarCorreos((email) => esCorreoDe(email, borrado));
  for (const marca of almacen.leerEnviados()) if (suyos.some((suyo) => marca.includes(suyo))) almacen.soltarEnvio(marca);
  const deGrupo = almacen.leerSolicitudes().filter((s) => esDe(s, borrado)).map((s) => s.id);
  if (deGrupo.length) borrarSolicitudes(deGrupo);
  const mensajes = almacen.leerMensajes().filter((m) => esDe(m, borrado)).map((m) => m.id);
  if (mensajes.length) borrarMensajes(mensajes);
  almacen.guardarNotas(quitarNota(almacen.leerNotas(), borrado.clave));
  almacen.guardarContactos(contactos.filter((c) => !borrado.contactos.includes(c.id)));
  almacen.guardarReservas(reservas.filter((r) => !borrado.reservas.includes(r.id))); // Lo último: si algo falla, se puede repetir.
  anotar(quien.id, 'cliente_borrado', { reservas: borrado.reservas.length });
  return verClientes();
}

function descargarClientes({ res, quien }) {
  anotar(quien.id, 'clientes_descargados');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="clientes-${ahoraEnElBar().fecha}.csv"`);
  res.end(clientesEnCsv(verClientes().clientes));
}

// ---------- Estadísticas ----------
// Todo en una petición, sacado de las reservas cada vez. Solo con sesión, como Clientes.
const periodoPedido = (consulta) => leerPeriodo(Object.fromEntries(['periodo', 'desde', 'hasta'].map((c) => [c, consulta.get(c)])), new Date());

const verEstadisticas = ({ consulta }) => calcularEstadisticas({
  reservas: leerReservas(), solicitudes: almacen.leerSolicitudes(), contexto: leerContexto(), periodo: periodoPedido(consulta), instante: new Date(),
});

function descargarReservas({ res, consulta, quien }) {
  const periodo = periodoPedido(consulta);
  anotar(quien.id, 'reservas_descargadas', { desde: periodo.desde, hasta: periodo.hasta });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="reservas-${periodo.desde}-a-${periodo.hasta}.csv"`);
  res.end(reservasEnCsv(leerReservas(), periodo));
}

// ---------- Enlaces de los emails ----------
// Consultar (GET) nunca cambia nada: muchos programas de correo abren los enlaces solos. Solo actúa el botón (POST).
const errorEnlace = (clave, estado) => new ErrorDatos(CASTELLANO.t(clave), { estado, enIdioma: (i) => i.t(clave) });
const noValido = () => errorEnlace('enlaces_avisos.no_valido', 404);

function reservaDelEnlace(codigo) {
  const reserva = buscarPorCodigo(leerReservas(), codigo);
  if (!reserva) throw noValido();
  return reserva;
}

const verEnlaceReserva = (reserva, i) => {
  const actual = situacion(reserva, new Date());
  return {
    situacion: actual,
    espera: ['en_espera', 'caducada'].includes(reserva.estado) || Boolean(reserva.de_espera), // Está, o estaba, en la lista de espera.
    calendario: reserva.estado === 'aceptada' && actual === 'cancelable', // La página ofrece guardarla en el calendario.
    reserva: { ...vistaCliente(reserva), dia: i.fecha(reserva.fecha) },
  };
};
const consultarCancelacion = ({ id: codigo, consulta }) => verEnlaceReserva(reservaDelEnlace(codigo), idiomaDeLaWeb(consulta));

function cancelarDesdeEnlace({ id: codigo, consulta, datos }) {
  exigirCampos(datos, []);
  const reserva = reservaDelEnlace(codigo);
  const ahora = new Date();
  const actual = situacion(reserva, ahora);
  if (actual === 'cancelada') return verEnlaceReserva(reserva, idiomaDeLaWeb(consulta)); // Dos pulsaciones seguidas: ya está hecho y avisado.
  if (actual !== 'cancelable') throw errorEnlace('enlaces_avisos.no_cancelable', 409);
  const cancelada = cancelarReserva(reserva, ahora, 'cliente');
  reemplazarReserva(cancelada);
  anotar('web', 'reserva_cancelada_web', deMesa(cancelada));
  correo.cancelacionAlBar(cancelada);
  avisos.cancelacion(cancelada);
  return verEnlaceReserva(cancelada, idiomaDeLaWeb(consulta));
}

// GET /calendario.ics?r=<código>. El enlace se abre directamente desde el email: si no vale, contesta con un texto, y siempre
// el mismo, para no decir si la reserva existe.
function servirCalendario(req, res, codigo) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const responder = (estado, tipo, contenido) => {
    res.writeHead(estado, { 'Content-Type': `${tipo}; charset=utf-8`, 'Content-Length': Buffer.byteLength(contenido) });
    res.end(req.method === 'HEAD' ? undefined : contenido);
  };
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD');
    responder(405, 'text/plain', 'Método no admitido.');
    return;
  }
  try {
    limitarEnlaces({ req, res });
  } catch (error) {
    responder(error.estado, 'text/plain', error.message);
    return;
  }
  const reserva = buscarPorCodigo(leerReservas(), codigo);
  const ahora = new Date();
  const { publicado: ajustes } = leerAjustes();
  if (!reserva || !vaAlCalendario(reserva, ahora)) {
    // En castellano siempre: decirlo en el idioma de la reserva sería decir que existe.
    responder(404, 'text/plain', CASTELLANO.t('enlaces_avisos.calendario_mal', { telefono: ajustes.contacto.telefono }));
    return;
  }
  res.setHeader('Content-Disposition', 'attachment; filename="reserva-el-palante.ics"');
  responder(200, 'text/calendar', componerCalendario(reserva, ajustes, ahora, idiomaPublicado(reserva.idioma)));
}

function contactoDelEnlace(codigo) {
  const contacto = buscarPorCodigo(almacen.leerContactos(), codigo);
  if (!contacto) throw noValido();
  return contacto;
}

function consultarBaja({ id: codigo }) {
  contactoDelEnlace(codigo);
  return { apuntado: true };
}

function darDeBaja({ id: codigo, datos }) {
  exigirCampos(datos, []);
  almacen.guardarContactos(quitarContacto(almacen.leerContactos(), contactoDelEnlace(codigo).id));
  anotar('web', 'baja_cumple');
  return { apuntado: false };
}

// ---------- Emails: textos y bandeja de salida ----------
const ajustesPublicados = () => leerAjustes().publicado;

const verEmails = () => ({ ...vistaEmails(almacen.leerEmails(), ajustesPublicados()), envia: correo.envia, ultimos: verCorreos() });

function guardarEmails(cambiar) {
  almacen.guardarEmails(cambiar(almacen.leerEmails()));
  return verEmails();
}

// Uno por uno, con lo que tiene ahora: { clave, nombre, activo, asunto, texto }.
const emailDe = (vista, clave) => vista.emails.find((e) => e.clave === clave);
function guardarEmail({ id, datos, quien }) {
  const antes = emailDe(verEmails(), id);
  const vista = guardarEmails((cambios) => cambiarEmail(cambios, id, datos, ajustesPublicados()));
  const cambios = cambiosDeEmail(antes, emailDe(vista, id));
  if (cambios.length) anotar(quien.id, 'email', { email: id, nombre: antes.nombre, cambios });
  return vista;
}
function volverAlEmailOriginal({ id, quien }) {
  const antes = emailDe(verEmails(), id);
  const vista = guardarEmails((cambios) => restaurarEmail(cambios, id));
  if (cambiosDeEmail(antes, emailDe(vista, id)).length) anotar(quien.id, 'email_original', { email: id, nombre: antes.nombre });
  return vista;
}
function guardarFirma({ datos, quien }) {
  const antes = firmaActual(almacen.leerEmails(), ajustesPublicados());
  const vista = guardarEmails((cambios) => cambiarFirma(cambios, datos, ajustesPublicados()));
  if (antes !== firmaActual(almacen.leerEmails(), ajustesPublicados())) anotar(quien.id, 'firma');
  return vista;
}
function volverALaFirmaOriginal({ quien }) {
  const antes = firmaActual(almacen.leerEmails(), ajustesPublicados());
  const vista = guardarEmails(restaurarFirma);
  if (antes !== firmaActual(almacen.leerEmails(), ajustesPublicados())) anotar(quien.id, 'firma_original');
  return vista;
}

// Lo que se está escribiendo, comprobado y todavía sin guardar. Sin "firma", vale la guardada.
function leerEscrito(clave, datos) {
  exigirCampos(datos, ['asunto', 'texto', 'firma']);
  const firma = datos.firma === undefined ? firmaActual(almacen.leerEmails(), ajustesPublicados()) : validarFirma(datos.firma);
  return { ...validarMensaje(clave, datos), rotulos: rotulosDe(clave), firma };
}

function previsualizar({ id, datos }) {
  const { base } = correo;
  const { asunto, bloques, firma } = componer(leerEscrito(id, datos), valoresEjemplo(base, id), { base, ajustes: ajustesPublicados() });
  const { destino } = verEmails().emails.find((e) => e.clave === id);
  const delBar = () => enmascararEmail(contactoAvisos(leerPrivados(), ajustesPublicados()).email);
  return {
    de: ajustesPublicados().bar.nombre, para: destino === 'bar' ? delBar() : EMAIL_EJEMPLO,
    asunto, firma, bloques: bloques.map(({ url, ...bloque }) => bloque),
  };
}

async function enviarPrueba({ id, datos, quien }) {
  const escrito = leerEscrito(id, datos);
  try {
    await correo.prueba(escrito, valoresEjemplo(correo.base, id));
  } catch (error) {
    console.error(`No se ha podido enviar la prueba: ${error.message}`);
    throw new ErrorDatos('No se ha podido enviar la prueba. Vuelve a intentarlo.', { estado: 502 });
  }
  anotar(quien.id, 'email_prueba', { email: id, nombre: emailDe(verEmails(), id).nombre });
  return { ultimos: verCorreos() };
}

const resumenCorreo = ({ id, para, asunto, fecha }) => ({ id, para: enmascararEmail(para), asunto, fecha });
function verCorreos() {
  return almacen.ultimosCorreos(ULTIMOS_EMAILS).map(resumenCorreo);
}

function leerCorreo(id) {
  const email = almacen.leerCorreo(id);
  if (!email) throw new ErrorDatos('Ese email ya no está guardado.', { estado: 404 });
  return email;
}
const verCorreo = ({ id }) => ({ ...resumenCorreo(leerCorreo(id)), texto: leerCorreo(id).texto });

// El email tal como se enviaría, para verlo en un marco del panel. Aislado: no puede ejecutar nada ni cargar nada de fuera.
function verCorreoHtml({ id, res }) {
  const { html } = leerCorreo(id);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', [
    "default-src 'none'", `img-src 'self' ${correo.base}`, "style-src 'unsafe-inline'", "base-uri 'none'", "form-action 'none'",
    "frame-ancestors 'self'", 'sandbox allow-popups allow-popups-to-escape-sandbox',
  ].join('; '));
  res.end(html);
}

// Al arrancar y cada hora: la publicación programada, los emails, lo que ha caducado de la agenda y lo que hoy va fuera de carta.
function tareaHoraria() {
  publicarProgramada();
  try {
    if (ponerAgendaAlDia(almacen)) console.log('Agenda puesta al día: lo que ha caducado ya no se ve.');
  } catch (error) {
    console.error(`No se ha podido poner al día la agenda: ${error.message}`);
  }
  try {
    if (ponerSugerenciasAlDia(almacen)) console.log('Fuera de carta: puesto al día.');
  } catch (error) {
    console.error(`No se ha podido poner al día lo de fuera de carta: ${error.message}`);
  }
  correo.enviarPendientes()
    .catch((error) => console.error(`No se han podido enviar los emails programados: ${error.message}`));
}

// ---------- Rutas de la API ----------
// Cada una dice quién puede usarla: "publica", cualquiera, sin sesión; o "permiso", los roles que lo tengan en permisos.mjs. Sin
// ninguna de las dos cosas, nadie: una dirección nueva está cerrada hasta que se decide.
// "antes": se ejecuta sin haber leído todavía el cuerpo.
// "binario": el cuerpo no es JSON sino los bytes de un fichero, con ese máximo.
const RUTAS = [
  ['GET', /^\/api\/sesion$/, ({ req }) => verSesion(quienEs(req)), { publica: true }],
  ['POST', /^\/api\/sesion$/, abrirSesion, { publica: true }],
  ['DELETE', /^\/api\/sesion$/, cerrarSesion, { publica: true }],
  ['GET', /^\/api\/carta$/, verCarta, { permiso: 'carta' }],
  ['POST', /^\/api\/carta\/publicar$/, publicarAhora, { permiso: 'publicar', sinCuerpo: true }],
  ['POST', /^\/api\/publicacion\/deshacer$/, deshacerUltima, { permiso: 'publicar' }],
  ['POST', /^\/api\/publicacion$/, programarPublicacion, { permiso: 'publicar' }],
  ['DELETE', /^\/api\/publicacion$/, cancelarPublicacion, { permiso: 'publicar' }],
  ['DELETE', /^\/api\/publicacion\/ultima$/, olvidarUltima, { permiso: 'publicar' }],
  ['POST', /^\/api\/carta\/descartar$/, descartar, { permiso: 'publicar', sinCuerpo: true }],
  ['POST', /^\/api\/borradores\/(carta|galeria|textos|ajustes|paginas|traducciones)\/descartar$/, descartarDesfasado, { permiso: 'publicar', sinCuerpo: true }],
  ['POST', /^\/api\/platos$/, crearPlato, { permiso: 'carta' }],
  ['PUT', /^\/api\/platos\/(.+)$/, cambiarPlato, { permiso: 'carta' }],
  ['DELETE', /^\/api\/platos\/(.+)$/, quitarPlato, { permiso: 'carta' }],
  ['PUT', /^\/api\/carta\/alergenos$/, guardarAlergenos, { permiso: 'carta' }],
  ['PUT', /^\/api\/carta\/categorias\/([^/]+)\/foto$/, elegirFoto, { permiso: 'carta' }],
  ['GET', /^\/api\/sugerencias$/, listarSugerencias, { permiso: 'carta' }],
  ['POST', /^\/api\/sugerencias$/, crearSugerencia, { permiso: 'carta' }],
  ['PUT', /^\/api\/sugerencias\/([0-9a-f-]{36})$/, corregirSugerencia, { permiso: 'carta' }],
  ['POST', /^\/api\/sugerencias\/([0-9a-f-]{36})\/repetir$/, volverAOfrecer, { permiso: 'carta', sinCuerpo: true }],
  ['POST', /^\/api\/sugerencias\/([0-9a-f-]{36})\/retirar$/, dejarDeOfrecer, { permiso: 'carta', sinCuerpo: true }],
  ['DELETE', /^\/api\/sugerencias\/([0-9a-f-]{36})$/, olvidarSugerencia, { permiso: 'carta' }],
  ['GET', /^\/api\/galeria$/, verGaleria, { permiso: 'galeria' }],
  ['POST', /^\/api\/galeria\/fotos$/, subirFoto, { permiso: 'galeria', antes: comprobarSubida, binario: GRANDE.peso + MINIATURA.peso }],
  ['PUT', /^\/api\/galeria\/fotos\/(.+)$/, cambiarFoto, { permiso: 'galeria' }],
  ['DELETE', /^\/api\/galeria\/fotos\/(.+)$/, borrarFoto, { permiso: 'galeria' }],
  ['PUT', /^\/api\/galeria\/orden$/, cambiarOrden, { permiso: 'galeria' }],
  ['GET', /^\/api\/ajustes$/, verAjustes, { permiso: 'ajustes' }],
  ['GET', /^\/api\/traducciones$/, verIdioma, { permiso: 'idiomas' }],
  ['PUT', /^\/api\/traducciones$/, guardarTraducciones, { permiso: 'idiomas' }],
  ['PUT', /^\/api\/ajustes\/(contacto|bar|horario|idiomas|legal|avisos|reservas|telegram|mesas)$/, cambiarAjustes, { permiso: 'ajustes' }],
  ['GET', /^\/api\/mesas\/hoja$/, verHojaMesas, { permiso: 'ajustes' }],
  ['POST', /^\/api\/telegram\/prueba$/, probarTelegram, { permiso: 'ajustes', sinCuerpo: true }],
  ['GET', /^\/api\/textos$/, verTextos, { permiso: 'textos' }],
  ['PUT', /^\/api\/textos\/presentacion$/, guardarPresentacion, { permiso: 'textos' }],
  ['PUT', /^\/api\/textos\/bloques\/(\d+)$/, guardarBloque, { permiso: 'textos' }],
  ['GET', /^\/api\/paginas$/, verPaginas, { permiso: 'paginas' }],
  ['PUT', /^\/api\/paginas\/(grupos|agenda|bonos)$/, guardarPagina, { permiso: 'paginas' }],
  ['GET', /^\/api\/emails$/, verEmails, { permiso: 'emails' }],
  ['PUT', /^\/api\/emails\/([^/]+)$/, guardarEmail, { permiso: 'emails' }],
  ['DELETE', /^\/api\/emails\/([^/]+)\/texto$/, volverAlEmailOriginal, { permiso: 'emails' }],
  ['POST', /^\/api\/emails\/([^/]+)\/vista$/, previsualizar, { permiso: 'emails' }],
  ['POST', /^\/api\/emails\/([^/]+)\/prueba$/, enviarPrueba, { permiso: 'emails' }],
  ['PUT', /^\/api\/firma$/, guardarFirma, { permiso: 'emails' }],
  ['DELETE', /^\/api\/firma$/, volverALaFirmaOriginal, { permiso: 'emails' }],
  ['GET', /^\/api\/correo\/([^/]+)$/, verCorreo, { permiso: 'emails' }],
  ['GET', /^\/api\/correo\/([^/]+)\/html$/, verCorreoHtml, { permiso: 'emails' }],
  ['GET', /^\/api\/cancelacion\/([^/]+)$/, consultarCancelacion, { publica: true, antes: limitarEnlaces }],
  ['POST', /^\/api\/cancelacion\/([^/]+)$/, cancelarDesdeEnlace, { publica: true, antes: limitarEnlaces }],
  ['GET', /^\/api\/baja\/([^/]+)$/, consultarBaja, { publica: true, antes: limitarEnlaces }],
  ['POST', /^\/api\/baja\/([^/]+)$/, darDeBaja, { publica: true, antes: limitarEnlaces }],
  ['GET', /^\/api\/reservas$/, verReservas, { permiso: 'reservas' }],
  ['GET', /^\/api\/reservas\/estado$/, verEstado, { publica: true }],
  ['POST', /^\/api\/reservas$/, pedirReserva, { publica: true, antes: limitarPeticiones }],
  ['POST', /^\/api\/reservas\/apuntar$/, apuntar, { permiso: 'reservas' }],
  ['PUT', /^\/api\/reservas\/([^/]+)$/, cambiarReserva, { permiso: 'reservas' }],
  ['PUT', /^\/api\/reservas\/([^/]+)\/datos$/, corregirReserva, { permiso: 'reservas' }],
  ['PUT', /^\/api\/reservas\/([^/]+)\/asistencia$/, cambiarAsistencia, { permiso: 'reservas' }],
  ['POST', /^\/api\/reservas\/([^/]+)\/cancelar$/, cancelarDesdePanel, { permiso: 'reservas' }],
  // El mismo límite por dirección IP que las reservas: cuentan juntas, también los mensajes.
  ['POST', /^\/api\/solicitudes$/, pedirPresupuesto, { publica: true, antes: limitarPeticiones }],
  ['GET', /^\/api\/solicitudes$/, listarSolicitudes, { permiso: 'reservas' }],
  ['PUT', /^\/api\/solicitudes\/([0-9a-f-]{36})$/, cambiarEstadoSolicitud, { permiso: 'reservas' }],
  ['DELETE', /^\/api\/solicitudes\/([0-9a-f-]{36})$/, borrarSolicitud, { permiso: 'reservas' }],
  ['POST', /^\/api\/mensajes$/, escribirMensaje, { publica: true, antes: limitarPeticiones }],
  ['GET', /^\/api\/mensajes$/, listarMensajes, { permiso: 'clientes' }],
  ['PUT', /^\/api\/mensajes\/([0-9a-f-]{36})$/, cambiarMensaje, { permiso: 'clientes' }],
  ['DELETE', /^\/api\/mensajes\/([0-9a-f-]{36})$/, borrarMensaje, { permiso: 'clientes' }],
  ['GET', /^\/api\/hoy$/, verHoy, { permiso: 'hoy' }],
  ['GET', /^\/api\/mes$/, verMes, { permiso: 'hoy' }],
  ['GET', /^\/api\/cierres$/, listarCierres, { permiso: 'cierres' }],
  ['POST', /^\/api\/cierres$/, cerrarDias, { permiso: 'cierres' }],
  ['DELETE', /^\/api\/cierres\/([0-9a-f-]{36})$/, quitarCierre, { permiso: 'cierres' }],
  ['GET', /^\/api\/clientes$/, verClientes, { permiso: 'clientes' }],
  ['GET', /^\/api\/clientes\.csv$/, descargarClientes, { permiso: 'clientes_descargar' }],
  ['GET', /^\/api\/clientes\/([0-9a-f]{24})$/, verCliente, { permiso: 'clientes' }],
  ['PUT', /^\/api\/clientes\/([0-9a-f]{24})\/nota$/, guardarNota, { permiso: 'clientes' }],
  ['DELETE', /^\/api\/clientes\/([0-9a-f]{24})$/, borrarCliente, { permiso: 'clientes_borrar' }],
  ['GET', /^\/api\/estadisticas$/, verEstadisticas, { permiso: 'estadisticas' }],
  ['GET', /^\/api\/estadisticas\.csv$/, descargarReservas, { permiso: 'estadisticas' }],
  ['PUT', /^\/api\/aforo$/, cambiarAforo, { permiso: 'reservas' }],
  ['PUT', /^\/api\/mi-clave$/, cambiarMiClave, { permiso: 'propio' }],
  ['GET', /^\/api\/fichajes$/, verMisFichajes, { permiso: 'propio' }],
  ['POST', /^\/api\/fichajes$/, ficharAhora, { permiso: 'propio' }],
  ['GET', /^\/api\/fichajes\/todos$/, verFichajesDeTodos, { permiso: 'fichajes_todos' }],
  ['GET', /^\/api\/fichajes\.csv$/, descargarFichajes, { permiso: 'fichajes_todos' }],
  ['POST', /^\/api\/fichajes\/correcciones$/, corregirFichaje, { permiso: 'fichajes_todos' }],
  ['GET', /^\/api\/trabajadores$/, listarTrabajadores, { permiso: 'trabajadores' }],
  ['POST', /^\/api\/trabajadores$/, crearTrabajador, { permiso: 'trabajadores' }],
  ['PUT', /^\/api\/trabajadores\/([0-9a-f-]{36})$/, corregirTrabajador, { permiso: 'trabajadores' }],
  ['PUT', /^\/api\/trabajadores\/([0-9a-f-]{36})\/clave$/, ponerClaveNueva, { permiso: 'trabajadores' }],
  ['POST', /^\/api\/trabajadores\/([0-9a-f-]{36})\/desactivar$/, cambiarActivo(false), { permiso: 'trabajadores', sinCuerpo: true }],
  ['POST', /^\/api\/trabajadores\/([0-9a-f-]{36})\/reactivar$/, cambiarActivo(true), { permiso: 'trabajadores', sinCuerpo: true }],
  ['GET', /^\/api\/registro$/, verRegistroDeCambios, { permiso: 'registro' }],
];

function decodificar(valor) {
  try {
    return decodeURIComponent(valor);
  } catch {
    throw new ErrorDatos('La dirección no es válida.');
  }
}

async function leerCuerpo(req, res, maximo) {
  const demasiado = () => {
    res.setHeader('Connection', 'close');
    return new ErrorDatos(`Los datos enviados ocupan demasiado (máximo ${Math.floor(maximo / 1024)} KB).`, { estado: 413 });
  };
  if (Number(req.headers['content-length']) > maximo) throw demasiado();
  const trozos = [];
  let total = 0;
  // Sin destroyOnReturn, dejar de leer cerraría la conexión antes de poder responder.
  for await (const trozo of req.iterator({ destroyOnReturn: false })) {
    total += trozo.length;
    if (total > maximo) throw demasiado();
    trozos.push(trozo);
  }
  return Buffer.concat(trozos);
}

async function leerDatos(req, res) {
  // Exigir JSON impide además que un formulario de otra web escriba aquí.
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) {
    throw new ErrorDatos('Los datos tienen que enviarse como JSON.', { estado: 415 });
  }
  const cuerpo = (await leerCuerpo(req, res, CUERPO_MAXIMO)).toString('utf8');
  try {
    return JSON.parse(cuerpo);
  } catch {
    throw new ErrorDatos('Los datos enviados no son un JSON válido.');
  }
}

async function leerBinario(req, res, maximo) {
  // Como con el JSON, este tipo impide que lo envíe un formulario de otra web.
  if (!/^application\/octet-stream\b/i.test(req.headers['content-type'] ?? '')) {
    throw new ErrorDatos('La foto tiene que enviarse como application/octet-stream.', { estado: 415 });
  }
  return leerCuerpo(req, res, maximo);
}

function responderJson(res, datos) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(datos));
}

// Una escritura tiene que venir de la propia web. Lo dice el navegador en Sec-Fetch-Site; los que no lo mandan, y por http fuera de este
// ordenador no lo manda ninguno, ponen de dónde vienen en Origin. La cookie, además, no viaja desde otras webs (SameSite=Strict).
function vieneDeOtraWeb({ headers }, publica) {
  const origen = headers['sec-fetch-site'];
  if (origen) return !['same-origin', 'none'].includes(origen);
  if (publica || !headers.origin) return false;
  const suyos = [headers.host, headers['x-forwarded-host']].filter(Boolean).map((h) => h.toLowerCase());
  return !URL.canParse(headers.origin) || !suyos.includes(new URL(headers.origin).host);
}

// Devuelve quién es, o corta la petición.
function exigirAcceso(req, opciones) {
  const quien = opciones.publica ? null : quienEs(req);
  const estado = decidirAcceso(opciones, quien);
  if (estado === 401) throw new ErrorDatos('Entra en el panel para continuar.', { estado });
  if (estado !== 200) throw new ErrorDatos('Tu rol no permite hacer esto. Si lo necesitas, pídeselo al dueño.', { estado: 403 });
  return quien;
}

async function atenderApi(req, res, ruta, consulta) {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const coinciden = RUTAS.filter(([, patron]) => patron.test(ruta));
    if (!coinciden.length) throw new ErrorDatos('Esa dirección no existe.', { estado: 404 });
    const elegida = coinciden.find(([metodo]) => metodo === req.method);
    if (!elegida) {
      res.setHeader('Allow', coinciden.map(([metodo]) => metodo).join(', '));
      throw new ErrorDatos('Método no admitido en esta dirección.', { estado: 405 });
    }
    const [metodo, patron, accion, opciones = {}] = elegida;
    const { publica, antes, sinCuerpo, binario } = opciones;
    if (metodo !== 'GET' && vieneDeOtraWeb(req, publica)) throw new ErrorDatos('Petición rechazada: viene de otra web.', { estado: 403 });
    exigirAcceso(req, opciones);
    antes?.({ req, res, consulta });
    const id = patron.exec(ruta)[1];
    const conDatos = ['POST', 'PUT'].includes(metodo) && !sinCuerpo;
    const leer = () => (binario ? leerBinario(req, res, binario) : leerDatos(req, res));
    const datos = conDatos ? await leer() : undefined;
    const quien = exigirAcceso(req, opciones); // Otra vez: mientras llegaban los datos han podido desactivarlo.
    const esperando = metodo === 'GET' ? null : verEsperasAhora();
    const tarea = accion({ req, res, consulta, datos, quien, id: id && decodificar(id) });
    avisarDeSitio(esperando); // Las acciones que guardan reservas acaban antes de llegar aquí: no esperan a nada.
    const resultado = await tarea;
    if (!res.writableEnded) responderJson(res, resultado); // Alguna acción responde ella misma, sin JSON.
  } catch (error) {
    if (!(error instanceof ErrorDatos)) console.error('Error interno:', error);
    const previsto = error instanceof ErrorDatos;
    res.statusCode = previsto ? error.estado : 500;
    responderJson(res, {
      error: previsto ? mensajeEn(idiomaDeLaWeb(consulta), error) : 'Algo ha fallado en el servidor. Mira la ventana donde está arrancado.',
      ...(previsto && error.campo && { campo: error.campo }),
      ...(previsto && error.datos),
    });
  }
}

// ---------- Ficheros de web/ ----------
const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
};

const POLITICA_PANEL = [
  "default-src 'self'",
  "img-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

// Páginas que se abren con un código secreto en la dirección: no cargan nada de fuera ni dicen a nadie de dónde vienen.
const CON_CODIGO = ['cancelar.html', 'baja.html'];
const POLITICA_CON_CODIGO = [
  "default-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');

// Ruta real dentro de web/, o null si no existe, está oculta o se sale de la carpeta.
function localizar(ruta) {
  let partes;
  try {
    partes = decodeURIComponent(ruta).split('/').filter(Boolean);
  } catch {
    return null;
  }
  // Sin nombres ocultos ni "..", barras invertidas, unidades de Windows o caracteres de control.
  if (partes.some((p) => p.startsWith('.') || /[\\:\p{Cc}]/u.test(p))) return null;
  try {
    const real = realpathSync(join(WEB, ...partes));
    if (real !== WEB && !real.startsWith(WEB + sep)) return null;
    return { real, partes, carpeta: statSync(real).isDirectory() };
  } catch {
    return null;
  }
}

function servirFichero(req, res, ruta, busqueda) {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8' }).end('Método no admitido.');
    return;
  }
  let destino = localizar(ruta);
  if (destino?.carpeta) {
    if (!ruta.endsWith('/')) {
      const direccion = `/${destino.partes.map(encodeURIComponent).join('/')}/${busqueda}`;
      res.writeHead(301, { Location: direccion }).end();
      return;
    }
    destino = localizar(`${ruta}index.html`);
  } else if (destino && ruta.endsWith('/')) {
    destino = null;
  }
  if (!destino || destino.carpeta) {
    // Con un idioma apagado, los enlaces de los emails que ya se enviaron en él siguen valiendo en castellano.
    const enlace = /^\/([a-z]{2})\/((?:cancelar|baja)\.html)$/.exec(ruta);
    if (enlace && TRADUCCIONES.includes(enlace[1])) {
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.writeHead(302, { Location: `/${enlace[2]}${busqueda}` }).end();
      return;
    }
    res.statusCode = 404;
    const suya = TRADUCCIONES.map((codigo) => `/${carpetaDe(codigo)}`).find((carpeta) => ruta.startsWith(carpeta));
    destino = { real: (suya && localizar(`${suya}404.html`)?.real) ?? join(WEB, '404.html'), partes: [] };
  }
  const contenido = readFileSync(destino.real);
  res.setHeader('Content-Type', TIPOS[extname(destino.real).toLowerCase()] ?? 'application/octet-stream');
  res.setHeader('Content-Length', contenido.length);
  res.setHeader('Cache-Control', 'no-cache'); // Siempre la última versión: se está enseñando y cambiando.
  const [primera, segunda] = destino.partes.map((p) => p.toLowerCase());
  if (primera === 'panel') res.setHeader('Content-Security-Policy', POLITICA_PANEL);
  if (CON_CODIGO.includes(TRADUCCIONES.includes(primera) ? segunda : primera)) {
    res.setHeader('Content-Security-Policy', POLITICA_CON_CODIGO);
    res.setHeader('Referrer-Policy', 'no-referrer');
  }
  res.end(req.method === 'HEAD' ? undefined : contenido);
}

// ---------- Arranque ----------
// La primera vez no hay nadie: se crea aquí al dueño, en la terminal. Desde el navegador no se puede: en un servidor abierto a internet,
// cualquiera podría adelantarse.
async function crearDueno() {
  const cancelar = () => salir('\nArranque cancelado: hace falta un dueño para entrar en el panel.');
  console.log('Es la primera vez: vamos a crear la cuenta del dueño, la que da de alta a los demás.');
  const teclado = abrirTeclado();
  const nombre = await preguntarHasta(teclado, 'Tu nombre: ', validarNombre) ?? cancelar();
  const usuario = await preguntarHasta(teclado, 'Usuario para entrar (sin espacios ni acentos): ', validarUsuario) ?? cancelar();
  const clave = await pedirClaveNueva(teclado, validarClave) ?? cancelar();
  teclado.cerrar();
  const id = randomUUID();
  almacen.guardarTrabajadores(anadirTrabajador([], { nombre, usuario, rol: 'dueno' }, await protegerClave(clave), { id, instante: new Date() }));
  anotar('terminal', 'trabajador_alta', { trabajador: id, rol: 'dueno' });
  console.log(`Cuenta creada. Entra en el panel con el usuario "${usuario}" y tu contraseña. No se volverá a pedir al arrancar.\n`);
}

if (!almacen.leerTrabajadores().length) await crearDueno();
else if (!hayDueno(almacen.leerTrabajadores())) console.log('Aviso: no hay ningún dueño activo. Para recuperar uno: node tools/cambiar-clave.mjs');

const servidor = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  const corte = req.url.indexOf('?');
  const ruta = corte === -1 ? req.url : req.url.slice(0, corte);
  const busqueda = corte === -1 ? '' : req.url.slice(corte);
  if (ruta === '/api' || ruta.startsWith('/api/')) {
    atenderApi(req, res, ruta, new URLSearchParams(busqueda));
    return;
  }
  try {
    if (ruta === '/calendario.ics') servirCalendario(req, res, new URLSearchParams(busqueda).get('r') ?? '');
    else servirFichero(req, res, ruta, busqueda);
  } catch (error) {
    console.error('Error interno:', error);
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Algo ha fallado en el servidor.');
  }
});

servidor.on('error', (error) => {
  if (error.code === 'EADDRINUSE') salir(`El puerto ${puerto} ya está en uso. Prueba con: node tools/servidor-local.mjs --puerto ${puerto + 1}`);
  salir(`No se ha podido arrancar: ${error.message}`);
});

servidor.listen(puerto, '127.0.0.1', () => {
  console.log(`Web:    http://127.0.0.1:${puerto}/`);
  console.log(`Panel:  http://127.0.0.1:${puerto}/panel/`);
  console.log('Emails: no se envían, se guardan en datos/correo/ y se ven en el panel.');
  console.log('Para parar: Ctrl+C');
  tareaHoraria();
  setInterval(tareaHoraria, CADA_HORA);
});
