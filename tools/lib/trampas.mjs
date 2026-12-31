// Freno a los robots en los formularios de la web, sin servicios de fuera. Solo recibe y devuelve datos.
//
// Con cada envío viajan dos datos que no son de la persona:
//   web       un campo que no se ve y que nadie tiene motivo para rellenar. Los robots rellenan todo lo que encuentran
//   tardanza  milisegundos desde que se abrió la página. Nadie rellena un formulario en menos de tres segundos
// Lo atrapado se contesta como si hubiera ido bien y no se guarda: así el robot no aprende. Si falta alguno de los dos no se
// atrapa: perder en silencio la reserva de una persona es peor que dejar pasar un mensaje de más.
export const TARDANZA_MINIMA = 3000;

// Devuelve { datos, atrapado }: "datos" sin las trampas, para comprobarlos como siempre.
export function separarTrampas(enviado) {
  if (enviado === null || typeof enviado !== 'object' || Array.isArray(enviado)) return { datos: enviado, atrapado: false };
  const { web, tardanza, ...datos } = enviado;
  const relleno = web !== undefined && web !== '';
  const deprisa = typeof tardanza === 'number' && tardanza < TARDANZA_MINIMA;
  return { datos, atrapado: relleno || deprisa };
}
