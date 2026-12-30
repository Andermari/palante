// Error previsto: su mensaje se puede enseñar a quien usa la web.
// "estado" es el código HTTP, "campo", si lo hay, el campo del formulario que lo provoca, y "datos", algo más que contar.
// "enIdioma(i)" da el mensaje en otro idioma, en los que ve quien reserva por la web (errorWeb, en idiomas.mjs).
export class ErrorDatos extends Error {
  constructor(mensaje, { estado = 400, campo, datos, enIdioma } = {}) {
    super(mensaje);
    this.estado = estado;
    this.campo = campo;
    this.datos = datos;
    this.enIdioma = enIdioma;
  }
}
