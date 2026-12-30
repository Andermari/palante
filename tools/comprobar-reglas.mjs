// Comprueba las reglas de los borradores desfasados, el aforo de las reservas a mano, los clientes y la galería. No lee ni escribe datos.
//
//   node tools/comprobar-reglas.mjs
import assert from 'node:assert/strict';
import { formasGaleria } from './generar-sitio.mjs';
import { abrirBorrador, cerrarBorrador } from './lib/borradores.mjs';
import { resumirCarta } from './lib/carta.mjs';
import { clientesEnCsv, listarClientes, normalizarTelefono, prepararBorrado } from './lib/clientes.mjs';
import { apuntarReserva, cancelarDesdeBar, editarReserva, plazasQueFaltan } from './lib/reservas.mjs';

let total = 0;
function caso(nombre, comprobar) {
  comprobar();
  total += 1;
  console.log(`bien: ${nombre}`);
}

const AHORA = new Date('2027-01-05T12:00:00Z'); // 13:00 en Madrid
const DATOS = {
  fecha: '2027-01-09', servicio: 'cena', hora: '21:00', comensales: 2, nombre: 'Maite', telefono: '', email: '', comentario: '', peso: 1,
};
const apuntar = (cambios, id = 'r1') => apuntarReserva({ ...DATOS, ...cambios }, { id, codigo: 'x', instante: AHORA });
const reserva = (cambios, id) => apuntar(cambios, id).reserva;

// ---------- Borradores ----------
caso('borrador: vale mientras no cambie lo publicado', () => {
  const guardado = cerrarBorrador({ a: 2 }, { a: 1 });
  assert.deepEqual(abrirBorrador(guardado, { a: 1 }), { vigente: { a: 2 }, desfasado: null });
  assert.deepEqual(abrirBorrador(guardado, { a: 3 }), { vigente: null, desfasado: { a: 2 } });
});
caso('borrador: uno antiguo, sin base, siempre está desfasado', () => {
  assert.deepEqual(abrirBorrador({ a: 1 }, { a: 1 }), { vigente: null, desfasado: { a: 1 } });
  assert.deepEqual(abrirBorrador(null, { a: 1 }), { vigente: null, desfasado: null });
});
caso('borrador: el resumen dice con nombres qué se perdería', () => {
  const plato = (id) => ({ id, nombre: { es: id }, precio: 1, alergenos: [], disponible: true });
  const categoria = (id, ...platos) => ({ id, nombre: { es: id }, imagen: null, platos: platos.map(plato) });
  const publicada = { categorias: [categoria('Vinos', 'tinto', 'blanco'), categoria('Bokatas', 'uno', 'dos')] };
  const antigua = { categorias: [categoria('Vinos', 'tinto')] };
  assert.deepEqual(resumirCarta(antigua, publicada).filter(Boolean), [
    'Quitaría la categoría Bokatas y sus 2 platos.', 'Quitaría un plato: blanco.',
  ]);
});

// ---------- Reservas a mano ----------
caso('aforo: 40 enteras y 30 a medias son 55; con 10 más faltan 5', () => {
  const limites = { aforo: {}, normal: 60 };
  const lista = [reserva({ comensales: 40 }, 'a'), reserva({ comensales: 30, peso: 0.5 }, 'b')];
  assert.deepEqual(plazasQueFaltan(lista, limites, reserva({ comensales: 5 }, 'c')), { faltan: 0, total: 60, limite: 60 });
  const grande = reserva({ comensales: 10 }, 'c');
  assert.deepEqual(plazasQueFaltan(lista, limites, grande), { faltan: 5, total: 65, limite: 60 });
  // Ya guardada: corregir otra cosa no vuelve a avisar, y crecer sí.
  assert.equal(plazasQueFaltan([...lista, grande], limites, { ...grande, telefono: '600123123' }).faltan, 0);
  assert.equal(plazasQueFaltan([...lista, grande], limites, { ...grande, comensales: 11 }).faltan, 6);
});
caso('a mano: hoy sí, aunque la hora haya pasado; ayer no', () => {
  assert.equal(reserva({ fecha: '2027-01-05', hora: '12:00' }).origen, 'bar');
  assert.throws(() => reserva({ fecha: '2027-01-04' }), { campo: 'fecha' });
});
caso('a mano: solo se avisa a quien tiene email y a las aceptadas', () => {
  assert.equal(apuntar({ avisar: true }).avisar, false);
  assert.equal(apuntar({ avisar: true, email: 'a@b.es' }).avisar, true);
  assert.equal(apuntar({ avisar: true, email: 'a@b.es', estado: 'pendiente' }).avisar, false);
});
caso('editar: avisa solo si cambia el día o la hora; ni canceladas ni rechazadas', () => {
  const previa = reserva({ email: 'a@b.es' });
  const editar = (cambios) => editarReserva(previa, { ...DATOS, email: 'a@b.es', avisar: true, ...cambios }, AHORA);
  assert.equal(editar({ comensales: 5 }).avisar, false);
  assert.equal(editar({ hora: '22:00' }).avisar, true);
  for (const estado of ['cancelada', 'rechazada']) assert.throws(() => editarReserva({ ...previa, estado }, DATOS, AHORA), { estado: 409 });
});
caso('cancelar desde el panel: queda dicho quién y libera las plazas', () => {
  const { reserva: cancelada } = cancelarDesdeBar(reserva(), {}, AHORA);
  assert.deepEqual([cancelada.estado, cancelada.cancelada_por, cancelada.peso], ['cancelada', 'bar', null]);
  assert.throws(() => cancelarDesdeBar(cancelada, {}, AHORA), { estado: 409 });
});

// ---------- Clientes ----------
caso('clientes: el mismo teléfono escrito de varias formas es una persona', () => {
  for (const t of ['600 123 123', '+34600123123', '600123123', '0034 600-123-123']) assert.equal(normalizarTelefono(t), '600123123');
  assert.equal(normalizarTelefono('+33 6 12 34 56 78'), '33612345678');
  const lista = [
    reserva({ telefono: '600 123 123' }, 'a'), reserva({ telefono: '+34600123123', comensales: 3 }, 'b'),
    reserva({ email: 'A@b.es' }, 'c'), reserva({ email: 'a@B.es' }, 'd'), reserva({}, 'e'), reserva({}, 'f'),
  ];
  const clientes = listarClientes(lista, [], AHORA);
  assert.deepEqual(clientes.map((c) => c.reservas).sort(), [1, 1, 2, 2]);
});
caso('clientes: una mesa aceptada que no ha pasado impide borrar', () => {
  const lista = [reserva({ telefono: '600123123' })];
  const [{ id }] = listarClientes(lista, [], AHORA);
  assert.throws(() => prepararBorrado(lista, [], id, AHORA), { estado: 409 });
  assert.deepEqual(prepararBorrado(lista, [], id, new Date('2027-01-10T12:00:00Z')).reservas, ['r1']);
});
caso('CSV: BOM, punto y coma, comillas y sin fórmulas', () => {
  const lista = [reserva({ nombre: '=1+1;"x"', telefono: '+34600123123' })];
  const csv = clientesEnCsv(listarClientes(lista, [], AHORA));
  assert.ok(csv.startsWith('\uFEFFNombre;'));
  assert.ok(csv.includes('"\'=1+1;""x""";\'+34600123123;'));
});

// ---------- Galería ----------
caso('galería: destacan la 1, la 8, la 15... y las filas acaban completas con cualquier número de fotos', () => {
  const grandes = formasGaleria(29).flatMap((forma, i) => (forma === 'grande' ? [i + 1] : []));
  assert.deepEqual(grandes, [1, 8, 15, 22]);
  const celdas = (formas, medidas) => formas.reduce((suma, forma) => suma + (medidas[forma] ?? 1), 0);
  for (let n = 1; n <= 80; n += 1) {
    const formas = formasGaleria(n);
    assert.equal(formas.length, n);
    assert.equal(celdas(formas, { grande: 4, panoramica: 4, doble: 2, remate: 2 }) % 4, 0, `${n} fotos, cuatro columnas`);
    assert.equal(celdas(formas, { grande: 2, panoramica: 2, remate: 2 }) % 2, 0, `${n} fotos, móvil`);
  }
});

console.log(`\n${total} comprobaciones, todas bien.`);
