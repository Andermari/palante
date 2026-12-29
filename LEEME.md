# El Palante

Web del gastrobar El Palante (Errenteria): portada, carta, galería y reservas, con un panel para que el gerente cambie la carta y responda a las reservas. Esta versión es una demo que funciona en tu ordenador.

## Arrancar la demo

Hace falta [Node.js](https://nodejs.org) 20 o posterior (se ve con `node -v`). No hay que instalar nada más.

Desde la raíz del repo:

    node tools/servidor-local.mjs

Pide una contraseña para el panel (mínimo 8 caracteres; no se ve al escribirla). La eliges tú en cada arranque y no se guarda en ningún fichero. Para parar: Ctrl+C.

- Web: http://localhost:8000/
- Panel: http://localhost:8000/panel/

Si el puerto está ocupado: `node tools/servidor-local.mjs --puerto 8080`.

También se puede dar la contraseña en la variable de entorno `PALANTE_CLAVE`.

## Dónde se guardan los datos

- `web/data/carta.json`: la carta publicada. Al pulsar "Publicar" se reescriben este fichero y `web/carta.html`; los dos van en git.
- `datos/`: se crea sola y NO va en git, porque contiene nombres y teléfonos.
  - `carta.borrador.json`: cambios sin publicar (solo existe si los hay).
  - `reservas.json`: peticiones de reserva.
  - `aforo.json`: servicios con un límite distinto de 60.

Para empezar de cero, para el servidor y borra la carpeta `datos/`. Para recuperar la carta anterior a una prueba, recupera `web/data/carta.json` y `web/carta.html` con git.

Si editas `web/data/carta.json` a mano, ejecuta después `node tools/generar-carta.mjs`.

## Cómo está organizado el código

- `web/`: la web y el panel (`web/panel/`).
- `tools/servidor-local.mjs`: servidor, contraseña y direcciones de la API.
- `tools/lib/carta.mjs` y `tools/lib/reservas.mjs`: las reglas del negocio, sin ficheros ni red.
- `tools/lib/almacen.mjs`: leer y guardar ficheros.
- `tools/generar-carta.mjs`: convierte los datos de la carta en la página.

## Qué no hace todavía

- No envía emails ni mensajes: el aviso de cada petición sale en la ventana del servidor, y al cliente se le confirma por teléfono.
- No hay otros idiomas, solo castellano.
- No hay pedidos por QR ni pagos.
- No está alojada en internet: funciona mientras el servidor esté arrancado en tu ordenador.
