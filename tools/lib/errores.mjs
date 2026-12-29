// Error previsto: su mensaje se puede enseñar a quien usa la web.
// "estado" es el código HTTP y "campo", si lo hay, el campo del formulario que lo provoca.
export class ErrorDatos extends Error {
  constructor(mensaje, { estado = 400, campo } = {}) {
    super(mensaje);
    this.estado = estado;
    this.campo = campo;
  }
}
