// Une las reglas de los emails con el almacén y con el transporte. Lo usan el servidor y enviar-pendientes.mjs.
//
// Un transporte es cualquier objeto con enviar({ para, asunto, texto, html, referencia }), que falla si no se ha podido enviar.
// "referencia" es el id de la reserva o del contacto, para poder borrar lo guardado de un cliente. En internet será un servicio de correo; en la demo es la bandeja de salida de más abajo.
import { contactoAvisos, enmascararEmail, PRIVADOS_INICIALES, validarPublicos } from './ajustes.mjs';
import {
  avisoCancelacion, componer, emailActual, emailTraducido, firmaActual, firmaTraducida, paraEspera, rotulosDe, valoresContacto, valoresMensaje, valoresReserva,
  valoresSolicitud,
} from './emails.mjs';
import { CASTELLANO, idiomasDeLaWeb } from './idiomas.mjs';
import { emailsPendientes } from './pendientes.mjs';

// Bandeja de salida: guarda cada email en datos/correo/ y no envía nada.
export const crearBandeja = (almacen) => ({
  envia: false,
  async enviar({ para, asunto, texto, html, referencia }) {
    almacen.guardarCorreo({ para, asunto, texto, html, referencia, fecha: new Date().toISOString() });
    console.log(`Email guardado, no enviado: para ${enmascararEmail(para)}, "${asunto}".`);
  },
});

// "base" es la dirección de la web en los enlaces. Es fija: nunca se toma de lo que diga la petición.
export function crearCorreo({ almacen, transporte, base }) {
  const contexto = () => ({ ajustes: validarPublicos(almacen.leerAjustes()), cambios: almacen.leerEmails() });
  const emailDelBar = (ajustes) => contactoAvisos({ ...PRIVADOS_INICIALES, ...almacen.leerPrivados() }, ajustes).email;

  // En qué idioma se escribe a un cliente: el de la página en la que lo pidió. Si ese idioma está apagado, en castellano: sus
  // enlaces llevarían a páginas que ya no existen.
  const traducciones = () => almacen.leerTraducciones().textos;
  const idiomaDe = ({ idioma }, ajustes) => idiomasDeLaWeb(ajustes, traducciones()).find((i) => i.codigo === idioma) ?? CASTELLANO;

  async function enviar(plantilla, para, valores, ajustes, referencia, i) {
    const { asunto, texto, html } = componer(plantilla, valores, { base, ajustes, i });
    await transporte.enviar({ para, asunto, texto, html, referencia });
  }

  // Un fallo aquí no puede estropear la reserva ni la acción del gerente: se apunta y se sigue. Devuelve si ha salido.
  async function sinRomper(tarea) {
    try {
      await tarea();
      return true;
    } catch (error) {
      console.error(`No se ha podido enviar un email: ${error.message}`);
      return false;
    }
  }

  const estaActivo = (clave, { cambios, ajustes } = contexto()) => emailActual(cambios, clave, ajustes).activo;

  // "valores(i)" rellena los datos en ese idioma. "cliente" es la reserva, la solicitud o el contacto de quien lo recibe; sin él es un
  // aviso al bar, que va siempre en castellano. Apagar un email vale para todos los idiomas.
  const enviarPlantilla = (clave, elegirPara, valores, referencia, { cliente, adaptar = (mensaje) => mensaje } = {}) => sinRomper(async () => {
    const { ajustes, cambios } = contexto();
    const { activo, ...enCastellano } = emailActual(cambios, clave, ajustes);
    const para = elegirPara(ajustes);
    if (!activo || !para) return;
    const i = cliente ? idiomaDe(cliente, ajustes) : CASTELLANO;
    const [mensaje, firma] = i.codigo === CASTELLANO.codigo ? [enCastellano, firmaActual(cambios, ajustes)]
      : [emailTraducido(i.codigo, traducciones(), clave, ajustes), firmaTraducida(i.codigo, traducciones(), ajustes)];
    await enviar({ ...adaptar(mensaje), rotulos: rotulosDe(clave), firma }, para, valores(i), ajustes, referencia, i);
  });
  const alCliente = (clave, cliente, valores) => enviarPlantilla(clave, () => cliente.email, valores, cliente.id, { cliente });
  const deReserva = (reserva) => (i) => valoresReserva(reserva, base, i);

  return {
    base,
    envia: transporte.envia !== false,
    estaActivo,
    alCliente: (clave, reserva) => alCliente(clave, reserva, deReserva(reserva)),
    alBar: (clave, reserva) => enviarPlantilla(clave, emailDelBar, deReserva(reserva), reserva.id,
      reserva.estado === 'en_espera' ? { adaptar: paraEspera } : undefined),
    // Quien pide presupuesto para un grupo: el aviso al bar y el acuse al cliente.
    solicitudDeGrupo(solicitud) {
      const valores = (i) => valoresSolicitud(solicitud, base, i);
      enviarPlantilla('solicitud_grupo', emailDelBar, valores, solicitud.id);
      alCliente('grupo_recibida', solicitud, valores);
    },
    mensajeDeContacto: (mensaje) => enviarPlantilla('mensaje_contacto', emailDelBar, () => valoresMensaje(mensaje, base), mensaje.id),
    cancelacionAlBar: (reserva) => sinRomper(async () => {
      const { ajustes, cambios } = contexto();
      await enviar(avisoCancelacion(cambios, ajustes, reserva), emailDelBar(ajustes), valoresReserva(reserva, base), ajustes, reserva.id);
    }),
    // La única que avisa del fallo: quien pide la prueba quiere saber si ha salido.
    async prueba(mensaje, valores) {
      const { ajustes } = contexto();
      await enviar({ ...mensaje, asunto: `Prueba: ${mensaje.asunto}` }, emailDelBar(ajustes), valores, ajustes);
    },
    // Recordatorios y felicitaciones. Se puede ejecutar las veces que haga falta, incluso a la vez desde dos sitios: antes
    // de enviar se reserva la marca, y solo uno puede reservarla. Si el envío falla, se suelta para el próximo intento.
    async enviarPendientes(ahora = new Date()) {
      const pendientes = emailsPendientes(ahora, almacen.leerReservas(), almacen.leerContactos(), almacen.leerEnviados());
      let enviados = 0;
      for (const { clave, marca, reserva, contacto } of pendientes) {
        if (!estaActivo(clave) || !almacen.reservarEnvio(marca)) continue;
        const enviado = reserva ? alCliente(clave, reserva, deReserva(reserva)) : alCliente(clave, contacto, (i) => valoresContacto(contacto, base, i));
        if (await enviado) enviados += 1;
        else almacen.soltarEnvio(marca);
      }
      return enviados;
    },
  };
}
