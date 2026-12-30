// Envía una vez los emails programados que toquen: recordatorios de reserva y felicitaciones de cumpleaños.
//
//   node tools/enviar-pendientes.mjs                  (desde la raíz del repo)
//   node tools/enviar-pendientes.mjs --puerto 8080    (si la demo no está en el 8000, para que los enlaces funcionen)
//
// Se puede repetir sin miedo: lo ya enviado no se vuelve a enviar. En la demo los emails se guardan en datos/correo/.
// El servidor local hace lo mismo al arrancar y cada hora.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crearAlmacen } from './lib/almacen.mjs';
import { leerPuerto } from './lib/cli.mjs';
import { crearBandeja, crearCorreo } from './lib/correo.mjs';

const almacen = crearAlmacen(join(dirname(fileURLToPath(import.meta.url)), '..'));
const base = `http://127.0.0.1:${leerPuerto(process.argv.slice(2))}`;
const enviados = await crearCorreo({ almacen, transporte: crearBandeja(almacen), base }).enviarPendientes();
console.log(enviados ? `Emails programados: ${enviados}.` : 'No hay emails programados que enviar ahora.');
