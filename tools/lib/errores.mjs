// Error previsto: su mensaje se puede enseñar a quien usa la web.
// "estado" es el código HTTP, "campo", si lo hay, el campo del formulario que lo provoca, y "datos", algo más que contar.
export class ErrorDatos extends Error {
  constructor(mensaje, { estado = 400, campo, datos } = {}) {
    super(mensaje);
    this.estado = estado;
    this.campo = campo;
    this.datos = datos;
  }
}
