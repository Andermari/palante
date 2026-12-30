# El Palante

Web del gastrobar El Palante (Errenteria): portada, carta, galería, sobre nosotros y reservas, con un panel para que el gerente cambie la carta, las fotos, los textos, los emails y los datos del bar, lleve las reservas y consulte los clientes. Esta versión es una demo que funciona en tu ordenador.

## Arrancar la demo

Hace falta [Node.js](https://nodejs.org) 20 o posterior (se ve con `node -v`). No hay que instalar nada más.

Desde la raíz del repo:

    node tools/servidor-local.mjs

Pide una contraseña para el panel (mínimo 8 caracteres; no se ve al escribirla). La eliges tú en cada arranque y no se guarda en ningún fichero. Para parar: Ctrl+C.

- Web: http://localhost:8000/
- Panel: http://localhost:8000/panel/

Si el puerto está ocupado: `node tools/servidor-local.mjs --puerto 8080`.

También se puede dar la contraseña en la variable de entorno `PALANTE_CLAVE`.

## Galería de fotos

En la pestaña Galería se suben, describen, ordenan y borran las fotos, y se elige la de cada sección de la carta (web e impresa). Se ven en la web al pulsar "Publicar".

- Se pueden subir JPG, PNG o WebP de hasta 40 MB. El navegador las endereza, las reduce a 1600 px y las guarda en WebP, con una miniatura de 480 px (`web/panel/convertir.js`). Donde no se puede crear WebP, como en Safari, se guardan en JPG reducido.
- Las nuevas salen las primeras. Caben 80.
- Salen en la web en el orden del panel. Destacan a mayor tamaño la 1, la 8, la 15, la 22 y así, de siete en siete, si quedan al menos cuatro detrás; las últimas se ensanchan lo justo para completar la fila. Para que una foto destaque, ponla en una de esas posiciones.
- Al pulsar una foto en la web se abre grande: se pasa con las flechas o deslizando el dedo, y se cierra con Escape o pulsando fuera (`web/js/galeria.js`). Con el movimiento reducido activado en el dispositivo no hay animaciones.
- La descripción la leen los buscadores y quien no puede ver la foto. Sin ella se puede publicar, pero el panel avisa.
- Los ficheros subidos van a `web/img/galeria/` con un nombre que empieza por `g-`. Tras publicar, súbelos a git junto con `web/data/` y las páginas; si no, la web se quedaría sin esas fotos en otro ordenador.
- El panel solo borra del disco ficheros que subió él y ya no se usan. Las fotos originales del repo dejan de salir en la galería, pero no se borran.
- Las de "Sobre nosotros" se cambian en la pestaña Textos. Las de la portada y la cabecera de Carta no se cambian desde el panel.

En `web/img/`, `nombre.webp` es la foto grande y `nombre-min.webp` la miniatura. Los JPG originales se conservan; algunos se usan para compartir en redes sociales y para Google.

## Textos de "Sobre nosotros"

En la pestaña Textos se cambian la presentación y los tres bloques con foto, y se puede ocultar cualquier bloque. Se ven en la web al pulsar "Publicar".

"Cambiar foto" ofrece las mismas fotos que "Foto de cada sección": las de la galería y las que ya se usan. Para poner una nueva, súbela antes en Galería. La descripción es propia de cada bloque: cambiarla no toca la de la galería. No pongas en ella el nombre de las personas que salen.

## Reservas a mano

En la pestaña Reservas, "Añadir reserva" apunta una mesa que no ha llegado por la web. Queda como "Apuntada por el bar" y ocupa plazas igual que las demás.

- El teléfono y el email son opcionales. No se admiten fechas pasadas; hoy sí, aunque la hora ya haya pasado.
- Si no cabe, el panel dice cuántas plazas faltan y deja guardarla igualmente.
- "Editar" sirve para las pendientes y las aceptadas, también las de la web. "Cancelar reserva", para las aceptadas de hoy en adelante; no se puede deshacer.
- Los emails al cliente salen solo si se marca la casilla. Si se cambia el día, el recordatorio vuelve a enviarse para el nuevo.

## Clientes

La pestaña Clientes agrupa las reservas por teléfono (da igual cómo esté escrito) y, si no hay, por email. Sin ninguno de los dos, cada reserva es un cliente. No hay una lista aparte que mantener.

- "Reservas" las cuenta todas. "Comensales" y las fechas no cuentan las canceladas ni las rechazadas.
- "Borrar cliente" quita sus reservas, su aviso de cumpleaños y sus emails guardados. Si tiene una reserva aceptada que no ha pasado, hay que cancelarla antes. Las peticiones sin responder también se borran.
- Quien reservó unas veces con teléfono y otras solo con email sale dos veces: para borrarlo, búscalo también por el email.
- "Descargar clientes (CSV)" se abre con Excel. Un apóstrofo delante de un `+` o un `=` es a propósito: evita que Excel lo trate como fórmula. El fichero lleva datos personales: bórralo cuando no haga falta.

## Cambios guardados sobre una versión antigua

Cada borrador apunta sobre qué versión publicada se hizo. Si lo publicado cambia por otro lado (al traer cambios con git o editar `web/data/` a mano), ese borrador ya no se puede publicar, porque desharía lo nuevo. El panel enseña lo publicado, dice qué cambiaría el borrador y solo deja descartarlo. Mientras exista no se publica nada, tampoco de las otras pestañas. Los borradores anteriores a esta regla, sin versión apuntada, cuentan como antiguos.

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

- Hay un solo borrador para todo lo público: "Publicar" y "Descartar" actúan a la vez sobre la carta, la galería, los textos y los ajustes pendientes.
- Horario: un día sin horas sale como cerrado. Si no se rellena ninguno, la web no enseña horario. Una cena puede cerrar pasada la medianoche (hasta las 06:00).
- El aforo por servicio vale para todos los días, salvo los que tengan un límite puesto a mano en Reservas.
- Con las reservas apagadas, la página de reservar enseña el teléfono en lugar del formulario.

## Barra fija en el móvil

En pantallas de menos de 768 px, la portada, la carta, la galería y Sobre nosotros llevan al pie una barra con "Llamar" (el teléfono de Ajustes) y "Reservar". Se aparta mientras se ve "¿Mesa para hoy?" y, con las reservas apagadas, solo deja "Llamar" (`web/js/barra.js`).

## Emails

En la pestaña Emails se cambian el asunto, el texto y la firma, y se apaga o enciende cada email. Vale al pulsar Guardar; no pasa por Publicar.

**En esta demo los emails no se envían**: se guardan en `datos/correo/` (los 200 últimos) y se ven en "Últimos emails".

| Email | A quién | Cuándo |
|---|---|---|
| Reserva nueva | Al bar (email de avisos de Ajustes) | Al entrar una petición |
| Petición recibida | Al cliente | Al enviar el formulario |
| Reserva confirmada / rechazada | Al cliente | Al aceptar o rechazar |
| Reserva cancelada | Al cliente | Al cancelarla desde el panel, si se marca la casilla |
| Recordatorio | Al cliente | El día anterior, desde las 9:00 |
| Cumpleaños (apagado de inicio) | A quien marcó la casilla | 10 días antes, desde las 9:00 |

- Al cliente solo se le escribe si dejó su email. Si no, el panel recuerda avisarle por teléfono.
- Hay un aviso más al bar, cuando un cliente cancela. Tiene un texto fijo y no se apaga.
- El de reserva confirmada lleva `{enlace_calendario}`, con el que el cliente guarda la reserva en su calendario. Se puede quitar del texto.
- Los datos como `{nombre}` se rellenan solos. Cada email admite los suyos; con otro, no deja guardar. El de cumpleaños tiene que llevar `{enlace_baja}`.
- No reciben recordatorio las reservas sin confirmar ni las pedidas el mismo día anterior.
- Cumpleaños: el 29 de febrero cuenta como 28 si el año no es bisiesto. Quien se apunta con menos de 10 días de margen recibe el primero al año siguiente.

Los recordatorios y los cumpleaños los envía el servidor local al arrancar y cada hora. A mano:

    node tools/enviar-pendientes.mjs

Se puede repetir: nunca envía dos veces lo mismo. En Cloudflare será una tarea programada (Cron Trigger) cada hora que ejecute esa misma función. Todo se calcula en hora de Madrid.

Para comprobar las reglas con fechas fijas, también el fichero del calendario: `node tools/comprobar-emails.mjs`. Las de borradores, reservas a mano, clientes y galería: `node tools/comprobar-reglas.mjs`.

## Cancelar una reserva y darse de baja

- `cancelar.html` se abre desde el enlace del email. Abrirla no cancela nada: solo el botón. Se puede cancelar hasta 24 horas antes; después, la página da el teléfono.
- Al cancelar se liberan las plazas y el panel enseña "Cancelada por el cliente". Esa reserva ya no se puede volver a aceptar.
- `calendario.ics?r=<código>` descarga la reserva para el calendario, dos horas en hora de Madrid. Solo vale para reservas aceptadas que no han pasado; con lo demás responde 404, siempre con el mismo texto. `cancelar.html` lo ofrece mientras se pueda cancelar.
- `baja.html` quita el aviso de cumpleaños y borra ese contacto entero.
- Los tres enlaces llevan un código secreto. Por eso las páginas no cargan nada de otras webs, ni la fuente de Google. En Cloudflare hay que repetir sus cabeceras (`Referrer-Policy` y `Content-Security-Policy`, en `tools/servidor-local.mjs`).

## Privacidad: pendiente de revisar

`web/privacidad.html` es un **borrador**, y la propia página lo avisa. Antes de abrir la web al público tiene que revisarlo quien lleve la protección de datos del bar, junto con los textos de las casillas del formulario y el email de cumpleaños. Las reservas no se borran solas: falta decidir cuánto tiempo se guardan.

## Dónde se guardan los datos

- `web/data/`: `carta.json`, `galeria.json`, `ajustes.json` y `textos.json`, lo publicado. Al pulsar "Publicar" se actualizan junto con las páginas de `web/` y `web/imprimir/`; todo va en git.
- `datos/`: se crea sola y NO va en git, porque contiene nombres, teléfonos y emails.
  - `carta.borrador.json`: cambios sin publicar (solo existe si los hay).
  - `galeria.borrador.json`: cambios de la galería sin publicar (solo existe si los hay).
  - `ajustes.borrador.json`: ajustes sin publicar (solo existe si los hay).
  - `textos.borrador.json`: textos sin publicar (solo existe si los hay).
  - `ajustes-privados.json`: contacto para los avisos, si se admiten reservas y aforo por servicio.
  - `reservas.json`: peticiones de reserva.
  - `aforo.json`: servicios con un límite puesto a mano, distinto del aforo de Ajustes.
  - `emails.json`: lo que se ha cambiado de los emails (los textos originales están en `tools/lib/emails.mjs`).
  - `contactos.json`: quien aceptó el email de cumpleaños, con el día y el mes y cuándo lo aceptó.
  - `correo/`: los emails guardados por la demo.
  - `enviados/`: marcas de los recordatorios y cumpleaños ya enviados, para no repetirlos.

Para empezar de cero, pulsa antes "Descartar" en el panel (borra las fotos subidas sin publicar), para el servidor y borra la carpeta `datos/`. Para recuperar lo publicado antes de una prueba, recupera con git la carpeta `web/data/`, las páginas `web/*.html` y la carpeta `web/imprimir/`.

Si editas a mano alguno de los ficheros de `web/data/`, ejecuta después `node tools/generar-sitio.mjs`.

En las páginas, lo que hay entre `<!-- nombre:inicio -->` y `<!-- nombre:fin -->` lo escribe ese programa: no lo cambies a mano. Las de `web/imprimir/` las escribe enteras. Los títulos y descripciones para buscadores están en `tools/generar-sitio.mjs`.

## Cómo está organizado el código

- `web/`: la web y el panel (`web/panel/`).
- `tools/servidor-local.mjs`: servidor, contraseña y direcciones de la API.
- `tools/lib/carta.mjs`, `galeria.mjs`, `ajustes.mjs`, `textos.mjs` y `reservas.mjs`: las reglas del negocio, sin ficheros ni red.
- `tools/lib/borradores.mjs`: de qué versión publicada partió cada borrador. `clientes.mjs`: la lista de clientes, su borrado y el CSV.
- `tools/lib/emails.mjs`: textos originales, validación y composición de los emails. `pendientes.mjs`: qué recordatorios y cumpleaños tocan. `contactos.mjs`: quién aceptó el de cumpleaños. `fechas.mjs`: hora de Madrid. `codigos.mjs`: códigos secretos de los enlaces.
- `tools/lib/calendario.mjs`: compone el fichero `.ics` de una reserva.
- `tools/lib/correo.mjs`: une esas reglas con el almacén y con el transporte. Para enviar de verdad se cambia el transporte, un objeto con `enviar({ para, asunto, texto, html, referencia })`.
- `tools/lib/hojas.mjs`: reparte los platos de la carta impresa en hojas A4.
- `tools/lib/imagen.mjs`: comprueba que un fichero es una foto WebP o JPEG y lee sus medidas.
- `tools/lib/almacen.mjs`: leer y guardar ficheros.
- `tools/generar-sitio.mjs`: escribe en las páginas la carta, la galería, los ajustes y los textos publicados. La parte de la carta está en `tools/generar-carta.mjs` y la de imprimir, en `tools/generar-impresion.mjs`.

## Qué no hace todavía

- No envía emails de verdad: los guarda (ver Emails). Tampoco envía SMS ni WhatsApp.
- No hay otros idiomas, solo castellano.
- No hay pedidos por QR ni pagos.
- No está alojada en internet: funciona mientras el servidor esté arrancado en tu ordenador.
