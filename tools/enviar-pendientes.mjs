// Envía una vez los emails programados que toquen: recordatorios de reserva y felicitaciones de cumpleaños.
//
//   node tools/enviar-pendientes.mjs                  (desde la raíz del repo)
//   node tools/enviar-pendientes.mjs --puerto 8080    (si la demo no está en el 8000, para que los enlaces funcionen)
//
// Se puede repetir sin miedo: lo ya enviado no se vuelve a enviar. En la demo los emails se guardan en datos/correo/.
// Antes publica lo que estuviera programado para una hora que ya ha llegado (tools/publicar.mjs).
// También quita de la página Agenda, si está publicada, lo que ha caducado, y pone al día "Hoy, fuera de carta".
// El servidor local hace lo mismo al arrancar y cada hora.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ponerAgendaAlDia } from './generar-paginas.mjs';
import { ponerSugerenciasAlDia } from './generar-sugerencias.mjs';
import { crearAlmacen } from './lib/almacen.mjs';
import { leerPuerto } from './lib/cli.mjs';
import { crearBandeja, crearCorreo } from './lib/correo.mjs';
import { crearPublicacion } from './publicar.mjs';

const almacen = crearAlmacen(join(dirname(fileURLToPath(import.meta.url)), '..'));
crearPublicacion(almacen).publicarSiToca(); // Dice por la ventana cómo ha acabado.
if (ponerAgendaAlDia(almacen)) console.log('Agenda puesta al día: lo que ha caducado ya no se ve.');
if (ponerSugerenciasAlDia(almacen)) console.log('Fuera de carta: puesto al día.');
const base = `http://127.0.0.1:${leerPuerto(process.argv.slice(2))}`;
const enviados = await crearCorreo({ almacen, transporte: crearBandeja(almacen), base }).enviarPendientes();
console.log(enviados ? `Emails programados: ${enviados}.` : 'No hay emails programados que enviar ahora.');
