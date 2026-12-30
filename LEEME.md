# El Palante

Web del gastrobar El Palante (Errenteria): portada, carta, galería, sobre nosotros y reservas, con un panel para que el gerente cambie la carta, los textos y los datos del bar y responda a las reservas. Esta versión es una demo que funciona en tu ordenador.

## Arrancar la demo

Hace falta [Node.js](https://nodejs.org) 20 o posterior (se ve con `node -v`). No hay que instalar nada más.

Desde la raíz del repo:

    node tools/servidor-local.mjs

Pide una contraseña para el panel (mínimo 8 caracteres; no se ve al escribirla). La eliges tú en cada arranque y no se guarda en ningún fichero. Para parar: Ctrl+C.

- Web: http://localhost:8000/
- Panel: http://localhost:8000/panel/

Si el puerto está ocupado: `node tools/servidor-local.mjs --puerto 8080`.

También se puede dar la contraseña en la variable de entorno `PALANTE_CLAVE`.

## Textos de "Sobre nosotros"

En la pestaña Textos se cambian la presentación y los tres bloques con foto, y se puede ocultar cualquier bloque. Se ven en la web al pulsar "Publicar". Las fotos no se cambian desde el panel: están en `web/img/equipo/`.

## Carta para imprimir o guardar como PDF

- Carta completa: http://localhost:8000/imprimir/carta.html (en la web, enlace "Carta en PDF" de la página Carta).
- Una sección por hoja: `imprimir/pintxos.html`, `imprimir/bokatas.html`... En el panel, pestaña Carta: "Imprimir carta" e "Imprimir esta sección".
- El botón amarillo abre el diálogo de imprimir. Para el PDF, elige "Guardar como PDF" como destino. Papel A4, escala 100 %, márgenes predeterminados y sin "Encabezados y pies de página".
- Muestran lo publicado, sin los cambios pendientes. Si hay más platos, pasan solos a más hojas.

## Qué se cambia en Ajustes y cuándo se aplica

| Tarjeta | Se aplica |
|---|---|
| Contacto en la web, Datos del bar, Horario de apertura | al pulsar "Publicar" |
| Avisos de reservas, Reservas (admitirlas o no, aforo por servicio) | al guardar |

- Hay un solo borrador para todo lo público: "Publicar" y "Descartar" actúan a la vez sobre la carta, los textos y los ajustes pendientes.
- Horario: un día sin horas sale como cerrado. Si no se rellena ninguno, la web no enseña horario. Una cena puede cerrar pasada la medianoche (hasta las 06:00).
- El aforo por servicio vale para todos los días, salvo los que tengan un límite puesto a mano en Reservas.
- Con las reservas apagadas, la página de reservar enseña el teléfono en lugar del formulario.

## Dónde se guardan los datos

- `web/data/`: `carta.json`, `ajustes.json` y `textos.json`, lo publicado. Al pulsar "Publicar" se actualizan junto con las páginas de `web/` y `web/imprimir/`; todo va en git.
- `datos/`: se crea sola y NO va en git, porque contiene nombres y teléfonos.
  - `carta.borrador.json`: cambios sin publicar (solo existe si los hay).
  - `ajustes.borrador.json`: ajustes sin publicar (solo existe si los hay).
  - `textos.borrador.json`: textos sin publicar (solo existe si los hay).
  - `ajustes-privados.json`: contacto para los avisos, si se admiten reservas y aforo por servicio.
  - `reservas.json`: peticiones de reserva.
  - `aforo.json`: servicios con un límite puesto a mano, distinto del aforo de Ajustes.

Para empezar de cero, para el servidor y borra la carpeta `datos/`. Para recuperar lo publicado antes de una prueba, recupera con git la carpeta `web/data/`, las páginas `web/*.html` y la carpeta `web/imprimir/`.

Si editas a mano alguno de los ficheros de `web/data/`, ejecuta después `node tools/generar-sitio.mjs`.

En las páginas, lo que hay entre `<!-- nombre:inicio -->` y `<!-- nombre:fin -->` lo escribe ese programa: no lo cambies a mano. Las de `web/imprimir/` las escribe enteras. Los títulos y descripciones para buscadores están en `tools/generar-sitio.mjs`.

## Cómo está organizado el código

- `web/`: la web y el panel (`web/panel/`).
- `tools/servidor-local.mjs`: servidor, contraseña y direcciones de la API.
- `tools/lib/carta.mjs`, `ajustes.mjs`, `textos.mjs` y `reservas.mjs`: las reglas del negocio, sin ficheros ni red.
- `tools/lib/hojas.mjs`: reparte los platos de la carta impresa en hojas A4.
- `tools/lib/almacen.mjs`: leer y guardar ficheros.
- `tools/generar-sitio.mjs`: escribe en las páginas la carta, los ajustes y los textos publicados. La parte de la carta está en `tools/generar-carta.mjs` y la de imprimir, en `tools/generar-impresion.mjs`.

## Qué no hace todavía

- No envía emails ni mensajes: el aviso de cada petición sale en la ventana del servidor, con el email de avisos medio tapado, y al cliente se le confirma por teléfono.
- No hay otros idiomas, solo castellano.
- No hay pedidos por QR ni pagos.
- No está alojada en internet: funciona mientras el servidor esté arrancado en tu ordenador.
