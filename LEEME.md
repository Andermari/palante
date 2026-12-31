# El Palante

Web del gastrobar El Palante (Errenteria): portada, carta, galería, sobre nosotros, contacto y reservas, con un panel para que el gerente vea el día y el calendario, lleve las reservas, consulte los clientes y las estadísticas, ponga sugerencias fuera de carta y cambie la carta, las fotos, los textos, los emails y los datos del bar. También puede encender tres páginas más (Grupos, Agenda y Bonos regalo) y la web entera en euskera, en inglés y en francés. Esta versión es una demo que funciona en tu ordenador.

## Arrancar la demo

Hace falta [Node.js](https://nodejs.org) 20 o posterior (se ve con `node -v`). No hay que instalar nada más.

Desde la raíz del repo:

    node tools/servidor-local.mjs

La **primera vez** pide en la terminal el nombre, el usuario y la contraseña del dueño (mínimo 8 caracteres, dos veces; no se ve al escribirla). Con eso se entra en el panel. Los siguientes arranques no piden nada. Para parar: Ctrl+C.

- Web: http://localhost:8000/
- Panel: http://localhost:8000/panel/

Si el puerto está ocupado: `node tools/servidor-local.mjs --puerto 8080`.

La variable de entorno `PALANTE_CLAVE`, de versiones anteriores, ya no se usa.

## Trabajadores y permisos

Cada persona entra con su usuario y su contraseña. Arriba se ve quién ha entrado y su rol. El dueño da de alta a los demás en la pestaña Trabajadores.

| Rol | Qué puede hacer |
|---|---|
| Dueño | Todo |
| Encargado | Todo, menos Trabajadores y Ajustes. De los fichajes, solo ve los suyos |
| Sala | Hoy, Reservas y Clientes (sin borrar clientes ni descargar la lista), y sus propios fichajes |

- Los permisos los aplica el servidor en cada dirección de la API, no solo escondiendo pestañas. Están en una tabla, `tools/lib/permisos.mjs`: para quitar algo a un rol se cambia su línea. Una dirección sin permiso escrito está cerrada para todos.
- Sala tiene las tres pestañas enteras: también puede cerrar días, borrar un cliente y descargar la lista de clientes. Si no se quiere, son las líneas `cierres`, `clientes_borrar` y `clientes_descargar`; los botones seguirían a la vista, pero contestarían que ese rol no puede.
- Publicar y Descartar valen para todo lo pendiente, también para lo que otra persona tenga a medias: los borradores son compartidos. Si el dueño deja ajustes sin publicar, el encargado los publica con lo demás.
- No se borra a nadie: se desactiva, y se puede reactivar. Siempre queda al menos un dueño activo.
- Al desactivar a alguien o ponerle otra contraseña, sale del panel al momento. Un cambio de rol también vale al momento.
- Cada uno cambia su contraseña pulsando su nombre, arriba.
- La sesión dura 8 horas y se cierra con "Salir" o al parar el servidor.
- Con 5 fallos seguidos de un usuario, o 20 desde la misma dirección IP, hay que esperar un minuto. Por un túnel, todos los visitantes parecen la misma IP.
- De las contraseñas solo se guarda un resultado del que no se puede volver a ellas (scrypt, con una sal distinta para cada una).

**Si el dueño olvida su contraseña**, en el ordenador donde está el servidor (puede seguir en marcha):

    node tools/cambiar-clave.mjs

Pide su usuario y la contraseña nueva, sin mostrarla. No hay forma de recuperarla desde el navegador. No borres `datos/trabajadores.json` para salir del paso: los fichajes y el registro se quedarían sin nombres.

## Registro de cambios

La pestaña Registro (dueño y encargado) dice quién hizo cada cambio y cuándo: "Marta cambió el precio de Pikillos de 9,50 € a 10 €". Se filtra por persona, tipo y fechas; de entrada enseña los últimos 30 días.

- Cubre lo que se cambia en el panel, las entradas (también las fallidas), las descargas de datos y las correcciones de fichajes. Lo que llega de la web sale como "Cliente (web)".
- De los clientes solo se guarda una referencia. Tras "Borrar cliente" se lee "cliente borrado". Tampoco se apuntan contraseñas, el token de Telegram, los datos legales ni el motivo de un cierre.
- Solo se puede añadir. Falta decidir cuánto tiempo se guarda.

## Deshacer la última publicación

En la barra de publicar, "Deshacer esa publicación" deja la web como estaba antes. Se puede repetir hacia atrás: se guardan las 10 últimas, desde esta versión.

- Los cambios sin publicar hechos sobre lo que se deshace quedan como "guardados sobre una versión antigua": se ven, pero solo se pueden descartar. Los de partes que esa publicación no tocó siguen valiendo.
- Si había una publicación programada, se cancela.
- Si `web/data/` ha cambiado por otro lado (git o a mano), el botón no sale.
- No deshace lo que vale al guardar: fuera de carta, cierres, emails en castellano y ajustes privados.
- Lo deshecho no se pierde del todo: las tres últimas veces quedan en `datos/historial/`, en las carpetas con `"clase": "deshecha"` en su `info.json`. El panel no las ofrece.
- Una foto subida y quitada de la galería sale de la web, pero sigue en `datos/historial/` hasta que pasan 10 publicaciones. Si hay que borrarla del todo, borra la carpeta de esa versión.

## Fichajes

**Es un borrador: la gestoría tiene que validarlo antes de usarlo como registro de jornada.** Qué guarda y qué hay que preguntar está en `FICHAJES-PARA-LA-GESTORIA.md`.

- El botón de arriba ficha la entrada y la salida, con la hora del ordenador donde está el servidor: tiene que ir en hora. Caben varias al día.
- Un turno cuenta entero en el día en que se entró, aunque acabe pasada la medianoche. Si a las 6:00 del día siguiente no hay salida, se da por olvidada: no suma horas, sale en rojo y en "Pendiente" del dueño, y se puede fichar otra entrada.
- Lo fichado no se cambia ni se borra. El dueño corrige con un apunte nuevo y un motivo; la hora original sigue a la vista, también para el trabajador.
- El dueño ve a todos, con el total del mes, y descarga el CSV, de todos o de uno.

## Hoy y calendario

El panel se abre en "Hoy": la comida y la cena del día, lo que espera una decisión ("Pendiente") y el calendario. Se actualiza solo cada minuto.

- "Pendiente" cuenta las peticiones sin responder de hoy en adelante, quien está en lista de espera y ahora tiene sitio, las solicitudes de grupo sin contestar, los mensajes sin leer, una publicación programada que no se hizo, las reservas de ayer sin marcar si vinieron y los cambios sin publicar. Cada línea lleva a su sitio.
- En las tarjetas no salen las reservas canceladas, rechazadas ni caducadas: están en la pestaña Reservas.
- El calendario se ve por mes o por semana (en el móvil, empieza por semana). La barra pasa a rojo con el 95 % del aforo ocupado. Con las flechas del teclado se va de un día a otro; Intro lo abre en Reservas.

## Cerrar días y turnos

"Cerrar días", en el calendario, cierra un día o un rango: todo el día, solo la comida o solo la cena. Vale al guardar, sin pasar por Publicar.

- La web deja de admitir peticiones ahí y lo dice al elegir la fecha. El motivo solo se ve en el panel.
- Cerrar no cancela nada. Si hay reservas, el panel las enseña antes y se quedan en la lista del cierre como "por gestionar".
- El bar sí puede apuntar o aceptar una reserva en un servicio cerrado, por ejemplo la de un evento privado: el panel pregunta antes.
- El horario de Ajustes cierra igual, una vez publicado: un día sin horas de comida o de cena cuenta como "Cierre semanal". Se cambia en Ajustes. Si el horario está sin rellenar, no cierra nada.
- "Reabrir" quita el cierre entero. Para abrir un solo día de un rango, reabre y vuelve a cerrar el resto.

## Lista de espera

Si al pedir mesa por la web no quedan plazas para todos, el formulario ofrece apuntarse a la lista de espera. Quien espera no ocupa plazas.

- Nadie entra solo. Cuando hay sitio (alguien cancela, se amplía el aforo o son menos), sale en "Pendiente" y la reserva dice "Ahora hay sitio". Se acepta o se quita de la lista a mano, con los emails de confirmar o rechazar.
- Para saber si cabe se cuenta una plaza por comensal, como en las peticiones. Si hay varias personas esperando, cada una se mira por separado.
- El cliente sale de la lista con el enlace del email, sin el plazo de 24 horas.
- Al pasar el servicio, quien seguía esperando queda como "Caducada", sin email: la comida a las 17:00 y la cena al acabar el día.
- El bar también puede apuntar a alguien: "Añadir reserva", estado "En espera".

## Si vinieron o no

En las reservas aceptadas de hoy y de días anteriores hay dos botones, "Vino" y "No se presentó". Se puede corregir; pulsar otra vez el marcado lo quita. Las faltas se cuentan en la ficha del cliente, en la lista y en el CSV. Al cliente no se le envía nada.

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

## Páginas: Grupos, Agenda y Bonos regalo

En la pestaña Páginas se escriben tres páginas que nacen apagadas y vacías. Se ven en la web al encender "Mostrar esta página en la web", pulsar Guardar y después "Publicar".

- Apagada, la página no existe: ni `web/grupos.html`, `web/agenda.html` o `web/bonos.html`, ni enlaces, ni línea en `web/sitemap.xml`. Lo escrito se conserva en `web/data/paginas.json`, un fichero que se puede abrir desde fuera: no guardes ahí nada reservado.
- Para encenderla hace falta un mínimo; si falta algo, el panel lo dice. Grupos: titular, presentación, foto y un menú. Agenda: titular y presentación. Bonos: titular, presentación, foto, un bono y "Cómo conseguirlo".
- "Grupos" sale en la cabecera, en la portada y en Reservar. Las otras dos, en el pie y en el menú del móvil.
- **Agenda**: un evento se ve hasta su día, incluido; una noticia, hasta su "Visible hasta", si lo tiene. Lo caducado se quita al publicar, al arrancar el servidor y en la tarea de cada hora, así que puede tardar hasta una hora tras la medianoche. En el panel sigue, marcado como "ya no se ve en la web", hasta que se quite.
- **Bonos**: solo informa. Por la web no se compran ni se pagan.

### Solicitudes de grupo

El formulario "Pide presupuesto" de Grupos no hace una reserva ni ocupa plazas. Las solicitudes llegan a Reservas, en "Solicitudes de grupo", y a "Pendiente".

- "Convertir en reserva" abre el formulario de reserva relleno: falta la hora. Al guardarla ocupa plazas y la solicitud queda como convertida.
- "Marcar como contestada" y "Descartar" no envían nada al cliente: contéstale por teléfono o por email.
- Se admiten aunque el día esté cerrado o las reservas por la web estén apagadas; si está cerrado, se avisa al cliente y al bar.
- "Borrar" quita la solicitud y sus emails guardados. "Borrar cliente" también quita las suyas. Quien solo ha pedido presupuesto no sale en Clientes.

## Idiomas

La web está en castellano y tiene tres traducciones enteras, al euskera, al inglés y al francés: páginas, carta, cartas para imprimir y emails al cliente. Las tres están **encendidas** en esta demo y son **borradores sin revisar**, escritos por una IA: tiene que repasarlas alguien que domine cada idioma antes de abrir la web al público.

- Cada una se enciende y se apaga por separado en Ajustes, "Idiomas", y vale al pulsar "Publicar". Si quedan textos pendientes, el panel dice cuántos y pregunta; no lo impide.
- Encendida, está en su carpeta, `/eu/`, `/en/` o `/fr/`, con los mismos nombres de página, y sale en el desplegable de la cabecera. Nadie salta de idioma solo. Apagada, no existe ni su carpeta, ni su línea en el desplegable, ni nada en `web/sitemap.xml`. Sin ninguna encendida no hay desplegable.
- El desplegable lleva a la misma página en el otro idioma y conserva la mesa del QR, la categoría de la carta y el código de los emails. Funciona sin JavaScript.
- En la pestaña Idiomas está todo, texto a texto. Arriba se elige qué idioma se revisa. Se guarda al salir del campo; Control + Intro lo marca como "Revisado" y pasa al siguiente. Pasa por "Publicar", como lo demás.
- Si el castellano de un texto cambia, sus tres traducciones vuelven a "Pendiente de revisar" y sale "El castellano ha cambiado". Mientras tanto la web sigue enseñando las que había.
- Lo que no tiene traducción sale en castellano: por ejemplo, un plato nuevo hasta que se traduce. Vaciar un texto del bar lo deja así; vaciar un texto fijo o un email recupera el borrador original.
- La misma descripción de foto se traduce una sola vez, aunque salga en varios sitios.
- Lo que va entre llaves, como `{telefono}`, tiene que seguir en el texto. `(a|b)` es un trozo que cambia: a en el móvil, b en pantallas grandes.
- Los nombres propios de la carta no se traducen ("Burger APM", "Palante clásico"). En inglés y en francés, lo que un turista no conoce se deja y se explica ("txuleta", "txistorra").
- Los 14 alérgenos llevan su nombre oficial en inglés y en francés, el del Reglamento (UE) 1169/2011. No los cambies por otro parecido.
- Los precios van como en cada idioma: "7,90 €" y, en inglés, "€7.90". En francés, el espacio que no parte la línea delante de `:`, `!` o `?` lo pone la web: en el panel se escribe uno normal.
- Cada reserva guarda el idioma de la página desde la que se pidió: sus emails, su página de cancelar y su fichero de calendario van en ese idioma. En las reservas a mano se elige, si hay email. Los avisos al bar van siempre en castellano. Con un idioma apagado, a quien reservó en él se le escribe en castellano, y los enlaces de los emails ya enviados siguen valiendo.
- En la pestaña Emails, el castellano vale al guardar; sus traducciones, al publicar. Apagar un email vale para todos los idiomas.
- `EUSKERA-PARA-REVISAR.md`, `ENGLISH-PARA-REVISAR.md` y `FRANCAIS-PARA-REVISAR.md` llevan todo en una tabla, con las dudas, para repasarlo en papel. Se actualizan con `node tools/escribir-revision.mjs`. Las correcciones hay que pasarlas al panel.
- El panel solo está en castellano.

Para comprobar que en `/eu/`, `/en/` y `/fr/` no se cuela castellano ni hay enlaces rotos, estén encendidas o no: `node tools/comprobar-idiomas.mjs`.

**Si vienes de la versión con solo euskera**: `web/data/` ya está pasado a la forma nueva. Los cambios que tuvieras sin publicar en la carta, la galería, los textos o los ajustes salen como "guardados sobre una versión antigua" y solo se pueden descartar; los de textos fijos y emails en euskera se conservan.

## Reservas a mano

En la pestaña Reservas, "Añadir reserva" apunta una mesa que no ha llegado por la web. Queda como "Apuntada por el bar" y ocupa plazas igual que las demás.

- El teléfono y el email son opcionales. No se admiten fechas pasadas; hoy sí, aunque la hora ya haya pasado.
- Si no cabe, el panel dice cuántas plazas faltan y deja guardarla igualmente.
- "Editar" sirve para las pendientes y las aceptadas, también las de la web. "Cancelar reserva", para las aceptadas de hoy en adelante; no se puede deshacer.
- Los emails al cliente salen solo si se marca la casilla. Si se cambia el día, el recordatorio vuelve a enviarse para el nuevo.

## Contacto y mensajes

`contacto.html` enseña dónde está el bar, con los datos de Ajustes, y un formulario breve. Está enlazada en el pie y en el menú del móvil.

- Basta con dejar el email o el teléfono. Hay que marcar la casilla.
- El mensaje llega al bar por email ("Mensaje de contacto", en la pestaña Emails) y a "Mensajes", en la pestaña Clientes. Cuenta en "Pendiente" hasta que se marca como leído.
- Desde el panel no se contesta: se hace por correo o por teléfono. "Borrar" quita también su email guardado, y "Borrar cliente", los mensajes de esa persona.

## Robots en los formularios

Los formularios de reserva, de grupos y de contacto llevan dos trampas (`tools/lib/trampas.mjs`), sin servicios de otras empresas:

- Un campo que no se ve ni se alcanza con el teclado. Si llega relleno, es un robot.
- El tiempo desde que se abrió la página. Si son menos de 3 segundos, es un robot.

Lo atrapado recibe la misma respuesta que lo bueno y no se guarda: en la ventana del servidor sale "Descartado". Al probar un formulario a mano, espera esos 3 segundos. Sigue habiendo un límite de 20 envíos por minuto y dirección IP, sumando los tres.

## Clientes

La pestaña Clientes agrupa las reservas por teléfono (da igual cómo esté escrito) y, si no hay, por email. Sin ninguno de los dos, cada reserva es un cliente. No hay una lista aparte que mantener.

- "Reservas" las cuenta todas. "Comensales" y las fechas no cuentan las canceladas ni las rechazadas.
- En la ficha hay una nota (500 caracteres) y la casilla "Habitual". Se ven junto a sus reservas en Hoy y en Reservas. El cliente puede pedir ver lo que se guarda sobre él: nada de datos de salud ni opiniones.
- La nota va con el teléfono o el email. Si se corrige el de su única reserva, la nota pasa al nuevo.
- Salir de la lista de espera no cuenta como cancelación.
- "Borrar cliente" quita sus reservas, su nota, su aviso de cumpleaños y sus emails guardados. Si tiene una reserva aceptada que no ha pasado, hay que cancelarla antes. Las peticiones sin responder también se borran.
- Quien reservó unas veces con teléfono y otras solo con email sale dos veces: para borrarlo, búscalo también por el email.
- "Descargar clientes (CSV)" se abre con Excel. Un apóstrofo delante de un `+` o un `=` es a propósito: evita que Excel lo trate como fórmula. El fichero lleva datos personales: bórralo cuando no haga falta.

## Estadísticas

Salen de las reservas, las solicitudes de grupo y los clientes que ya se guardan. No miden las visitas a la web ni usan cookies.

- Por defecto, los últimos 30 días, con hoy incluido. Cada reserva cuenta en el día de la mesa, no en el que se pidió. Hay periodos de hasta dos años; lo futuro no entra.
- Cada cifra dice cómo se calcula y sobre cuántos casos. Se compara con los mismos días de antes solo si el bar ya apuntaba aquí las reservas durante todos ellos; con menos de 10 casos dice cuánto era antes, sin porcentaje.
- Con menos de 10 reservas no hay gráficos: solo las cifras, con el aviso, y las tablas. Con más de 100 días, los comensales van por semanas.
- **Comensales servidos**: solo los de las reservas. Quien entra sin reserva no está en ninguna parte.
- **Ocupación**: plazas aceptadas entre el aforo de cada servicio ya terminado, vacíos incluidos. No cuentan los cerrados sin reservas ni los de antes de la primera reserva. Con el aforo o el horario cambiados en Ajustes, los días pasados se calculan con los de ahora.
- **Tiempo de respuesta** y **lista de espera** (en "De dónde vienen") se apuntan desde esta versión: en las reservas anteriores no se sabe. El tiempo es hasta la primera respuesta.
- **Clientes nuevos**: quien viene por primera vez. Se reconocen como en Clientes; sin teléfono ni email no se pueden contar.
- Al borrar un cliente, sus reservas desaparecen también de aquí.
- "Descargar (CSV)" lleva las reservas del periodo con nombre, teléfono y email, sin el comentario, porque a menudo dice alergias. Bórralo cuando no haga falta.

## Fuera de carta

En la pestaña Carta, "Fuera de carta" pone sugerencias que caducan solas. **Valen al guardar, sin pulsar Publicar**, y no cuentan como cambios.

- Salen en "Hoy, fuera de carta", al principio de la carta y en la portada (las tres primeras). Sin ninguna para hoy, el bloque no existe. No salen en la carta impresa ni en los datos para Google.
- Se ofrecen solo hoy, hasta un día (incluido) o algunos días de la semana, con fecha de fin si se quiere. Caben 12 a la vez.
- "Retirar" la quita de la web y la pasa a "Anteriores", donde "Volver a ofrecer hoy" la recupera con su precio y sus alérgenos. Repasa los alérgenos si ha cambiado la receta. Se guardan las 40 últimas.
- Los alérgenos siguen la regla de los platos: sin marcar "Alérgenos revisados", la web no dice nada.
- Las del día anterior se quitan, y las de los días de la semana aparecen, en la tarea de cada hora: puede tardar hasta una hora tras la medianoche. Hace falta que el servidor esté arrancado.
- Sus traducciones se escriben en la pestaña Idiomas y también valen al guardar. Sin ellas, en los demás idiomas salen en castellano.
- Se guardan en `datos/`, fuera de git, pero `web/carta.html` y `web/index.html` cambian mientras haya alguna: mejor no hacer commit de esas dos páginas con sugerencias puestas.

## Alérgenos

En la pestaña Carta, el botón "Alérgenos" abre una tabla con los platos y los 14 alérgenos de la normativa europea. Se guarda sola en el borrador y sale en la web al pulsar "Publicar".

- Cada plato está "Sin revisar" hasta que se marca "Revisado". **La web solo dice algo de los revisados**: "Contiene: ..." o, si no hay ninguno marcado, "Sin ninguno de los 14 alérgenos declarables". Márcalo solo tras comprobar todos los ingredientes, también salsas, aceite y pan.
- De un plato sin revisar la web no dice nada, aunque tenga alérgenos marcados. El panel avisa de cuántos están así.
- Si cambia la receta o el proveedor, repasa ese plato: la marca "Revisado" no se quita sola.
- "Marcar categoría como revisada" avisa antes de cuántos platos quedarían como "no contiene ninguno".
- Con el teclado: flechas para moverse, Inicio y Fin para ir a los extremos, espacio para marcar.
- Con algún plato revisado, la carta web añade "Alérgenos", un filtro plegado bajo las pestañas. Atenúa los platos que contienen lo elegido y etiqueta los que están sin revisar; no esconde ninguno. Se recuerda mientras la pestaña del navegador siga abierta.
- La nota "Consulta los alérgenos con el personal." sale siempre.
- Los datos para Google no llevan alérgenos: schema.org no tiene una propiedad para ellos.

## Avisos al móvil del bar por Telegram

En Ajustes, "Avisos al móvil (Telegram)" manda un mensaje al bar cuando entra una reserva por la web, cuando un cliente cancela, cuando queda sitio para alguien de la lista de espera y cuando piden presupuesto para un grupo. La tarjeta explica cómo crear el bot. Vale al guardar.

- El servidor necesita salida a internet hacia `api.telegram.org`.
- El mensaje lleva el tipo de aviso, el día, el servicio, la hora, cuántos son y el nombre de pila. Nunca el teléfono, el email, los apellidos ni el comentario. Aun así, ese nombre sale hacia Telegram: hay que contarlo en la política de privacidad.
- El token es la contraseña del bot. Se guarda en `datos/ajustes-privados.json` y no vuelve al navegador: el panel solo enseña sus cuatro últimos caracteres. Si se filtra, anúlalo en BotFather (`/revoke`) y pon el nuevo con "Cambiar".
- Solo se admite un identificador numérico, no un canal público `@nombre`.
- Cada aviso se intenta una vez, con 5 segundos de límite. Si falla, la reserva sigue adelante y la tarjeta enseña el último fallo. Los emails al bar son independientes.
- Si una misma acción deja sitio para varias personas en espera, llega un solo mensaje.
- `PALANTE_TELEGRAM_URL` cambia la dirección solo para pruebas y solo admite `http://127.0.0.1:<puerto>`.

## Cambios guardados sobre una versión antigua

Cada borrador apunta sobre qué versión publicada se hizo. Si lo publicado cambia por otro lado (al traer cambios con git o editar `web/data/` a mano), ese borrador ya no se puede publicar, porque desharía lo nuevo. El panel enseña lo publicado, dice qué cambiaría el borrador y solo deja descartarlo. Mientras exista no se publica nada, tampoco de las otras pestañas. Los borradores anteriores a esta regla, sin versión apuntada, cuentan como antiguos.

## Programar la publicación

"Programar…", junto a "Publicar", publica los cambios a la fecha y la hora que se elijan, en hora de Madrid.

- Se publica todo lo que haya sin publicar en ese momento, también lo que se cambie después de programarlo. Solo cabe una programación. "Cancelar la programación" la quita y deja los cambios.
- Con el servidor encendido se publica a su hora; como tarde, en la tarea de cada hora. Si estaba apagado, al arrancar, y el panel lo dice.
- Si a esa hora hay cambios guardados sobre una versión antigua, o algo falla, no se publica nada: queda apuntado, sale en "Pendiente" y no se vuelve a intentar solo.
- Publicar o descartar a mano quita la programación.

## QR de las mesas

En Ajustes, "QR de las mesas" hace un código para cada mesa. Lleva a `carta.html?mesa=<número>`, que enseña "Mesa 7" sobre la carta. Vale al guardar.

- Hace falta la "Dirección pública de la web", la de internet: con la de este ordenador no funcionarían. Si cambia, hay que volver a imprimirlos.
- "Ver hoja para imprimir" abre las tarjetas en A4, nueve por hoja, con marcas para recortar. Papel A4, escala 100 % y sin "Encabezados y pies de página". Solo se abre con la sesión iniciada.
- Una mesa puede tener nombre propio, como "Barra". Sale en la tarjeta; en la web se lee su número.
- La tarjeta va en castellano y, si está encendido, en euskera. No lleva inglés ni francés, para no llenarla: el código abre la carta en castellano y desde ahí el desplegable conserva la mesa.
- El codificador es propio, sin dependencias (`tools/lib/qr.mjs`).

## Carta para imprimir o guardar como PDF

- Carta completa: http://localhost:8000/imprimir/carta.html (en la web, enlace "Carta en PDF" de la página Carta).
- Una sección por hoja: `imprimir/pintxos.html`, `imprimir/bokatas.html`... En el panel, pestaña Carta: "Imprimir carta" e "Imprimir esta sección".
- El botón amarillo abre el diálogo de imprimir. Para el PDF, elige "Guardar como PDF" como destino. Papel A4, escala 100 %, márgenes predeterminados y sin "Encabezados y pies de página".
- Muestran lo publicado, sin los cambios pendientes. Si hay más platos, pasan solos a más hojas.

## Qué se cambia en Ajustes y cuándo se aplica

| Tarjeta | Se aplica |
|---|---|
| Contacto en la web, Datos del bar, Horario de apertura, Idiomas, Datos legales | al pulsar "Publicar" |
| Avisos de reservas, Reservas (admitirlas o no, aforo por servicio), Avisos al móvil (Telegram), QR de las mesas | al guardar |

- Hay un solo borrador para todo lo público: "Publicar" y "Descartar" actúan a la vez sobre la carta, la galería, las páginas, los textos, las traducciones y los ajustes pendientes.
- Horario: un día sin horas sale como cerrado. Si no se rellena ninguno, la web no enseña horario. Una cena puede cerrar pasada la medianoche (hasta las 06:00).
- El aforo por servicio vale para todos los días, salvo los que tengan un límite puesto a mano en Reservas.
- Con las reservas apagadas, la página de reservar enseña el teléfono en lugar del formulario.

## Cabecera y barra fijas en el móvil

En pantallas de menos de 768 px, la cabecera se queda arriba al bajar por la página, y en la carta las pestañas se pegan justo debajo. Si se cambia su alto en `web/css/styles.css`, hay que cambiar también `--cabecera`. Las cartas para imprimir no la llevan.

Con ese mismo ancho, la portada, la carta, la galería, Sobre nosotros, Contacto, Grupos, Agenda y Bonos llevan al pie una barra con "Llamar" (el teléfono de Ajustes) y "Reservar". Se aparta mientras se ve "¿Mesa para hoy?", el formulario de grupos o el de contacto y, con las reservas apagadas, solo deja "Llamar" (`web/js/barra.js`).

## Emails

En la pestaña Emails se cambian el asunto, el texto y la firma, y se apaga o enciende cada email. Vale al pulsar Guardar; no pasa por Publicar.

**En esta demo los emails no se envían**: se guardan en `datos/correo/` (los 200 últimos) y se ven en "Últimos emails".

| Email | A quién | Cuándo |
|---|---|---|
| Reserva nueva | Al bar (email de avisos de Ajustes) | Al entrar una petición |
| Petición recibida | Al cliente | Al enviar el formulario |
| Lista de espera | Al cliente | Al apuntarse a la lista de espera |
| Reserva confirmada / rechazada | Al cliente | Al aceptar o rechazar |
| Reserva cancelada | Al cliente | Al cancelarla desde el panel, si se marca la casilla |
| Solicitud de grupo | Al bar | Al pedir presupuesto en la página Grupos |
| Solicitud de grupo recibida | Al cliente | Al pedir presupuesto en la página Grupos |
| Mensaje de contacto | Al bar | Al escribir desde la página Contacto |
| Recordatorio | Al cliente | El día anterior, desde las 9:00 |
| Cumpleaños (apagado de inicio) | A quien marcó la casilla | 10 días antes, desde las 9:00 |

- Al cliente solo se le escribe si dejó su email. Si no, el panel recuerda avisarle por teléfono.
- Hay un aviso más al bar, cuando un cliente cancela o sale de la lista de espera. Tiene un texto fijo y no se apaga.
- Si la petición es para la lista de espera, el de reserva nueva lo dice en el asunto y en la primera línea.
- El de reserva confirmada lleva `{enlace_calendario}`, con el que el cliente guarda la reserva en su calendario. Se puede quitar del texto.
- Los datos como `{nombre}` se rellenan solos. Cada email admite los suyos; con otro, no deja guardar. El de cumpleaños tiene que llevar `{enlace_baja}`.
- No reciben recordatorio las reservas sin confirmar ni las pedidas el mismo día anterior.
- Cumpleaños: el 29 de febrero cuenta como 28 si el año no es bisiesto. Quien se apunta con menos de 10 días de margen recibe el primero al año siguiente.

Los recordatorios y los cumpleaños los envía el servidor local al arrancar y cada hora. La misma tarea publica lo programado, quita de la Agenda lo caducado y pone al día lo que va fuera de carta. A mano:

    node tools/enviar-pendientes.mjs

Se puede repetir: nunca envía dos veces lo mismo. En Cloudflare será una tarea programada (Cron Trigger) cada hora que ejecute esa misma función. Todo se calcula en hora de Madrid.

Para comprobar las reglas con fechas fijas, también el fichero del calendario: `node tools/comprobar-emails.mjs`. Las de borradores, alérgenos, reservas a mano, lista de espera, cierres, calendario del panel, clientes, estadísticas, fuera de carta, galería, páginas, solicitudes de grupo, códigos QR, publicación programada, mensajes, trampas para robots, datos legales, idiomas, avisos de Telegram, permisos, contraseñas, registro, historial y fichajes: `node tools/comprobar-reglas.mjs`.

Con un servidor de verdad, en una carpeta temporal y sin tocar tus datos, `node tools/comprobar-panel.mjs` prueba cada rol contra cada dirección de la API, las sesiones, deshacer y los fichajes. Tarda unos 20 segundos.

## Cancelar una reserva y darse de baja

- `cancelar.html` se abre desde el enlace del email. Abrirla no cancela nada: solo el botón. Se puede cancelar hasta 24 horas antes; después, la página da el teléfono.
- Al cancelar se liberan las plazas y el panel enseña "Cancelada por el cliente". Esa reserva ya no se puede volver a aceptar.
- `calendario.ics?r=<código>` descarga la reserva para el calendario, dos horas en hora de Madrid. Solo vale para reservas aceptadas que no han pasado; con lo demás responde 404, siempre con el mismo texto. `cancelar.html` lo ofrece mientras se pueda cancelar.
- `baja.html` quita el aviso de cumpleaños y borra ese contacto entero.
- Los tres enlaces llevan un código secreto. Por eso sus páginas llevan reglas más estrictas. En Cloudflare hay que repetir sus cabeceras (`Referrer-Policy` y `Content-Security-Policy`, en `tools/servidor-local.mjs`).

## Tipografía

Montserrat se sirve desde `web/fonts/`: la web no pide nada a Google ni a nadie. Es el fichero variable de `@fontsource-variable/montserrat` 6.0.2, con licencia SIL OFL (`web/fonts/LICENCIA-OFL.txt`, que tiene que ir siempre con las fuentes). Las páginas solo descargan `montserrat-latin.woff2` (40 KB); el otro, si aparece alguna letra que no esté en él. Cancelar y darse de baja usan la letra del dispositivo.

## Privacidad, cookies y aviso legal: pendientes de revisar

`privacidad.html`, `cookies.html` y `aviso-legal.html` son **borradores**, y las propias páginas lo avisan, con lo que falta por decidir entre corchetes. Antes de abrir la web al público tiene que revisarlos un profesional, junto con los textos de las casillas de los formularios y el email de cumpleaños. Las reservas, las solicitudes y los mensajes no se borran solos: falta decidir cuánto tiempo se guardan.

- **Aviso legal**: sale de "Datos legales", en Ajustes. Mientras falten el titular, el NIF o el domicilio, la página no existe ni se enlaza. Los datos legales publicados están en `web/data/ajustes.json`, que se puede abrir desde fuera.
- **Cookies**: la web no pone ninguna a quien la visita, y por eso no hay aviso de cookies. El filtro de alérgenos guarda lo elegido en el navegador (`palante-evitar`, en `sessionStorage`) hasta que se cierra la pestaña. El panel usa una cookie de sesión, `palante_sesion`.
- Si se añade algo de otra web (un mapa, estadísticas, vídeos) o que guarde datos en el dispositivo, hay que cambiar `cookies.html` y `privacidad.html`, y quizá pedir permiso.

## Dónde se guardan los datos

- `web/data/`: `carta.json`, `galeria.json`, `ajustes.json`, `textos.json`, `paginas.json` y `traducciones.json`, lo publicado. Un texto traducido se guarda como `{ "es", "eu": { "texto", "de", "revisado" }, "en": …, "fr": … }` (ver `tools/lib/traducible.mjs`; la forma anterior, con solo euskera, se sigue leyendo); `traducciones.json` lleva solo lo que el bar ha cambiado o revisado de los textos fijos y los emails. Al pulsar "Publicar" se actualizan junto con las páginas de `web/` y `web/imprimir/`; todo va en git.
- `datos/`: se crea sola y NO va en git, porque contiene nombres, teléfonos y emails.
  - `carta.borrador.json`: cambios sin publicar (solo existe si los hay).
  - `galeria.borrador.json`: cambios de la galería sin publicar (solo existe si los hay).
  - `ajustes.borrador.json`: ajustes sin publicar (solo existe si los hay).
  - `textos.borrador.json`: textos sin publicar (solo existe si los hay).
  - `paginas.borrador.json`: Grupos, Agenda y Bonos sin publicar (solo existe si los hay).
  - `traducciones.borrador.json`: traducciones de los textos fijos y los emails sin publicar (solo existe si las hay).
  - `ajustes-privados.json`: contacto para los avisos, si se admiten reservas, aforo por servicio y el bot de Telegram, con su token, y la dirección y los nombres de los QR de las mesas.
  - `telegram-estado.json`: el último fallo al avisar por Telegram (solo existe si lo hay).
  - `reservas.json`: peticiones de reserva.
  - `solicitudes.json`: solicitudes de presupuesto para grupos.
  - `mensajes.json`: lo que escriben desde la página Contacto.
  - `programacion.json`: la publicación programada, o cómo acabó la última (solo existe si hay algo que decir).
  - `aforo.json`: servicios con un límite puesto a mano, distinto del aforo de Ajustes.
  - `cierres.json`: días y servicios cerrados, con su motivo.
  - `sugerencias.json`: lo que va fuera de carta, también las anteriores.
  - `notas.json`: la nota y la marca de habitual de cada cliente.
  - `emails.json`: lo que se ha cambiado de los emails (los textos originales están en `tools/lib/emails.mjs`).
  - `contactos.json`: quien aceptó el email de cumpleaños, con el día y el mes y cuándo lo aceptó.
  - `correo/`: los emails guardados por la demo.
  - `trabajadores.json`: quién puede entrar en el panel, con su rol y su contraseña derivada.
  - `registro.jsonl`: el registro de cambios, una línea por cambio.
  - `fichajes.jsonl`: los fichajes y sus correcciones, una línea cada uno. **No lo borres ni lo edites.**
  - `historial/`: las versiones anteriores de lo publicado, para deshacer.
  - `enviados/`: marcas de los recordatorios y cumpleaños ya enviados, para no repetirlos.

**Haz copias de `datos/`**: no está en git y ahora lleva también los fichajes. Para empezar de cero (se pierden las cuentas, el registro y los fichajes), pulsa antes "Descartar" en el panel (borra las fotos subidas sin publicar), para el servidor y borra la carpeta `datos/`. Para recuperar lo publicado antes de una prueba, recupera con git la carpeta `web/data/` y ejecuta `node tools/generar-sitio.mjs`.

Si editas a mano alguno de los ficheros de `web/data/`, ejecuta después `node tools/generar-sitio.mjs`.

**Las páginas de `web/` las escribe todas ese programa: no las cambies a mano.** Lo que no sale del panel se cambia en su plantilla, en `tools/plantillas/`, y los textos fijos en castellano, en `tools/lib/idiomas/es.mjs`; después, `node tools/generar-sitio.mjs`. La cabecera y el pie están una sola vez, en `tools/lib/piezas.mjs`.

## Cómo está organizado el código

- `web/`: la web y el panel (`web/panel/`).
- `tools/servidor-local.mjs`: servidor, sesiones y direcciones de la API, cada una con su permiso.
- `tools/lib/permisos.mjs`: qué puede hacer cada rol. `trabajadores.mjs`: altas, cambios y bajas. `claves.mjs`: proteger y comprobar contraseñas. `sesiones.mjs`: quién está dentro y el límite de intentos. `teclado.mjs`: preguntas en la terminal.
- `tools/lib/registro.mjs`: qué se apunta y cómo se lee. `historial.mjs`: qué versiones se guardan. `fichajes.mjs`: fichar, corregir y sumar.
- `web/panel/equipo.js`: en el panel, quién ha entrado y las pestañas Trabajadores, Registro y Fichajes. Lo demás, en `panel.js`.
- `tools/lib/carta.mjs`, `galeria.mjs`, `ajustes.mjs`, `textos.mjs` y `reservas.mjs`: las reglas del negocio, sin ficheros ni red.
- `tools/lib/paginas.mjs`: reglas de Grupos, Agenda y Bonos, y qué se ve hoy en la agenda. `solicitudes.mjs`: las solicitudes de grupo.
- `tools/publicar.mjs`: lo publicado, sus borradores y cómo se publican, con el botón o a la hora programada. Las reglas de la hora, en `tools/lib/programacion.mjs`.
- `tools/lib/qr.mjs`: del texto a la matriz del código. `mesas.mjs`: qué mesas hay y adónde lleva cada código. `tools/generar-mesas.mjs`: la hoja para imprimir, con `web/panel/mesas.css`.
- `tools/lib/mensajes.mjs`: los mensajes de Contacto. `trampas.mjs`: el freno a los robots.
- `tools/lib/borradores.mjs`: de qué versión publicada partió cada borrador. `clientes.mjs`: la lista de clientes, su borrado y el CSV.
- `tools/lib/cierres.mjs`: qué está cerrado, por el bar o por el horario. `hoy.mjs`: la pantalla Hoy y el resumen del mes, que viaja en una sola petición.
- `tools/lib/estadisticas.mjs`: el periodo, todas las cuentas y su CSV. Los gráficos los dibuja `web/panel/graficos.js`, en SVG. `csv.mjs`: lo común de los CSV.
- `tools/lib/sugerencias.mjs`: qué va fuera de carta cada día. `tools/generar-sugerencias.mjs` lo escribe en la carta y la portada.
- `tools/lib/emails.mjs`: textos originales, validación y composición de los emails. `pendientes.mjs`: qué recordatorios y cumpleaños tocan. `contactos.mjs`: quién aceptó el de cumpleaños. `fechas.mjs`: hora de Madrid. `codigos.mjs`: códigos secretos de los enlaces.
- `tools/lib/avisos.mjs`: ajustes y textos de los avisos de Telegram. `telegram.mjs`: los envía.
- `tools/lib/idiomas.mjs`: los textos fijos y las direcciones de cada idioma. Qué idiomas hay está en un solo sitio, `idiomas/lista.mjs`; cómo escribe cada uno las fechas, los números y los precios, en `idiomas/formas.mjs`. Los diccionarios (`idiomas/es.mjs`, `eu.mjs`, `en.mjs` y `fr.mjs`) tienen las mismas claves; los emails traducidos están en `idiomas/emails-eu.mjs`, `emails-en.mjs` y `emails-fr.mjs`, y las dudas de traducción, en `idiomas/dudas.mjs`.
- `tools/lib/traducible.mjs`: un texto con sus traducciones y su estado. `traducciones.mjs`: la lista de la pestaña Idiomas y sus cambios.
- `web/js/comun.js` lleva los textos castellanos que pinta el JavaScript; los escribe el generador. Los demás van en `web/eu/js/textos.js`, `web/en/js/textos.js` y `web/fr/js/textos.js`.
- `tools/lib/calendario.mjs`: compone el fichero `.ics` de una reserva.
- `tools/lib/correo.mjs`: une esas reglas con el almacén y con el transporte. Para enviar de verdad se cambia el transporte, un objeto con `enviar({ para, asunto, texto, html, referencia })`.
- `tools/lib/hojas.mjs`: reparte los platos de la carta impresa en hojas A4.
- `tools/lib/imagen.mjs`: comprueba que un fichero es una foto WebP o JPEG y lee sus medidas.
- `tools/lib/almacen.mjs`: leer y guardar ficheros.
- `tools/generar-sitio.mjs`: escribe, a partir de `tools/plantillas/`, las páginas con la carta, la galería, los ajustes y los textos publicados. La parte de la carta está en `tools/generar-carta.mjs`, la de imprimir, en `tools/generar-impresion.mjs`, y la de Grupos, Agenda y Bonos, en `tools/generar-paginas.mjs`. Lo que comparten está en `tools/lib/piezas.mjs`.

## Qué no hace todavía

- No envía emails de verdad: los guarda (ver Emails). Tampoco envía SMS ni WhatsApp.
- No avisa sola a quien está en la lista de espera: lo decide el bar.
- No hay más idiomas que castellano, euskera, inglés y francés, y el panel está solo en castellano.
- No hay pedidos ni pagos por QR: el de la mesa solo abre la carta.
- No está alojada en internet: funciona mientras el servidor esté arrancado en tu ordenador.
