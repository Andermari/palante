// Preguntas en la terminal: a la vista o sin que se vea lo que se escribe, para las contraseñas.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { CLAVE_MINIMA } from './claves.mjs';

export function abrirTeclado() {
  let mudo = false;
  const salida = new Writable({
    write(trozo, _codificacion, listo) {
      if (!mudo) process.stdout.write(trozo);
      listo();
    },
  });
  const conTerminal = Boolean(process.stdin.isTTY);
  const lector = createInterface({ input: process.stdin, output: salida, terminal: conTerminal, historySize: 0 });
  const lineas = []; // Lo que llega antes de que se pregunte, si no hay nadie al teclado.
  let esperando = null;
  let cerrado = false;
  const entregar = (linea) => {
    const resolver = esperando;
    esperando = null;
    resolver(linea);
  };
  lector.on('line', (linea) => (esperando ? entregar(linea) : lineas.push(linea)));
  lector.on('close', () => {
    cerrado = true;
    if (esperando) entregar(null);
  });

  // Devuelve null si se cancela con Ctrl+C.
  function leer(pregunta, oculto) {
    if (oculto || !conTerminal) {
      process.stdout.write(pregunta);
      lector.setPrompt('');
    } else {
      lector.setPrompt(pregunta);
      lector.prompt();
    }
    mudo = oculto;
    return new Promise((resolver) => {
      esperando = resolver;
      if (lineas.length) entregar(lineas.shift());
      else if (cerrado) entregar(null);
    }).then((linea) => {
      mudo = false;
      if (oculto || linea === null) process.stdout.write('\n');
      return linea;
    });
  }
  return { preguntar: (pregunta) => leer(pregunta, false), preguntarOculto: (pregunta) => leer(pregunta, true), cerrar: () => lector.close() };
}

// Pregunta hasta que "validar" lo dé por bueno, y dice por qué no vale. Devuelve null si se cancela.
export async function preguntarHasta(teclado, pregunta, validar) {
  for (;;) {
    const respuesta = await teclado.preguntar(pregunta);
    if (respuesta === null) return null;
    try {
      return validar(respuesta);
    } catch (error) {
      console.log(error.message);
    }
  }
}

// Una contraseña nueva, dos veces: como no se ve, una letra de más dejaría fuera a quien la escribe.
export async function pedirClaveNueva(teclado, validar) {
  for (;;) {
    const clave = await teclado.preguntarOculto(`Contraseña (mínimo ${CLAVE_MINIMA} caracteres; no se ve al escribir): `);
    if (clave === null) return null;
    try {
      validar(clave);
    } catch (error) {
      console.log(error.message);
      continue;
    }
    const otra = await teclado.preguntarOculto('Otra vez la misma, para comprobarla: ');
    if (otra === null) return null;
    if (otra === clave) return clave;
    console.log('No coinciden. Vuelve a escribirla.');
  }
}
