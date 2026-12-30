# El Palante — checklist de pruebas

Para comprobar en tu Windows y en tu móvil lo que Claude solo ha probado en Linux con Chrome. Marca cada línea; lo que falle, cópialo tal cual en el chat.

Tiempo aproximado: 30 minutos.

## 0. Antes de empezar

- [ ] La carpeta tiene los ficheros nuevos: existen `web\data\galeria.json`, `web\cancelar.html` y `tools\lib\emails.mjs`.
- [ ] Hay ficheros `.webp` en `web\img\galeria\`.
- [ ] Cierra cualquier demo abierta y lanza `arrancar-demo.bat`. Pide contraseña y abre el navegador.
- [ ] **Lo primero en el panel: pulsa Descartar.** Tienes un borrador antiguo de la carta, anterior a Bokatas. Si publicas sin descartar, se pierden Bokatas y dos platos.

Direcciones: web `http://127.0.0.1:8000/` · panel `http://127.0.0.1:8000/panel/`

## 1. Web pública (ordenador)

- [ ] **Portada:** se ven las tres fotos de arriba, la lista de siete categorías con "desde X €" y el bloque amarillo. Al bajar, los bloques entran suaves, sin saltos.
- [ ] **Carta:** siete pestañas, Bokatas incluida. Al pulsar una pestaña, baja a su sección. Hay un enlace "Carta en PDF".
- [ ] **Galería:** todas las fotos cargan. Al pulsar una, se abre grande.
- [ ] **Sobre nosotros:** tres bloques con foto y el bloque amarillo al final.
- [ ] **Menú:** "Nosotros" aparece en la cabecera y en el pie de todas las páginas.
- [ ] **Página que no existe** (`http://127.0.0.1:8000/nada`): sale la página de error del sitio, no una en blanco.

## 2. Web pública (móvil)

Con el móvil en la misma wifi no funciona tal cual (la demo solo escucha en tu ordenador). Opciones: estrechar la ventana del navegador, o F12 y el icono de móvil.

- [ ] Portada, carta, galería, Sobre nosotros y reservar: nada se sale por la derecha.
- [ ] El menú de tres rayas abre y cierra.
- [ ] Las pestañas de la carta se pueden deslizar con el dedo o el ratón.

## 3. Carta en PDF

- [ ] `http://127.0.0.1:8000/imprimir/carta.html`: se ven hojas A4 sobre fondo gris y pone **EL PALANTE** en mayúsculas.
- [ ] Botón "Imprimir o guardar como PDF": abre el diálogo. Elige "Guardar como PDF", papel A4, márgenes predeterminados y sin encabezados ni pies.
- [ ] El PDF tiene 3 hojas, ningún plato queda cortado entre dos hojas y la barra de botones no sale.
- [ ] `http://127.0.0.1:8000/imprimir/bokatas.html`: una hoja, con la foto y los 13 bokatas.
- [ ] Si tienes impresora, imprime una hoja: las líneas finas y el gris se leen bien.

## 4. Reserva de principio a fin

- [ ] En **Reservar**, pide mesa para dentro de 5 días, cena, 4 personas, con tu nombre, un teléfono y **tu email**. Marca la casilla de aceptar. Sale "Hemos recibido tu petición".
- [ ] Intenta enviar sin la casilla de aceptar: no deja y dice por qué.
- [ ] Marca la casilla de cumpleaños sin poner fecha: no deja y dice por qué.
- [ ] En el panel, **Reservas**: aparece la petición arriba. Ábrela y pulsa **Aceptar**. El contador pasa a "4 de 60".
- [ ] Panel, **Emails**, "Últimos emails": hay tres (aviso al bar, petición recibida y confirmada). Ninguno se ha enviado de verdad: es lo esperado en la demo.
- [ ] Abre el email de confirmación y copia el enlace de cancelar en el navegador. **Solo con abrirlo no se cancela**: enseña la reserva y un botón.
- [ ] Pulsa "Cancelar la reserva". En el panel pasa a "Cancelada por el cliente" y el contador vuelve a "0 de 60".
- [ ] Cambia una letra del enlace y ábrelo: dice que no es válido.

## 5. Panel: Carta

- [ ] Cambia el precio de un bokata y pulsa Guardar. El aviso dice "1 cambio sin publicar" y la web **aún no cambia**.
- [ ] Pulsa **Publicar**. Cambia en la carta web, en la portada si era el más barato, y en `imprimir/bokatas.html`.
- [ ] Añade un plato de prueba, publícalo, bórralo y vuelve a publicar.
- [ ] Marca un plato como no disponible y publica: desaparece de la web y de la carta impresa.
- [ ] Haz un cambio y pulsa **Descartar**: vuelve a como estaba.

## 6. Panel: Galería

- [ ] "Elegir fotos": sube una foto grande del móvil (varios MB). Enseña el ahorro, del tipo "de 3,8 MB a 164 KB".
- [ ] Una foto hecha en vertical sale derecha, no tumbada.
- [ ] Escribe su descripción, súbela un puesto con la flecha y publica. Aparece en la galería pública.
- [ ] Intenta subir un fichero que no sea una imagen (un PDF): lo rechaza con un mensaje claro.
- [ ] "Foto de cada sección": elige una foto para Vinos y publica. Sale en la carta web y en `imprimir/vinos.html`.
- [ ] Borra la foto de prueba y publica.

## 7. Panel: Textos, Emails y Ajustes

- [ ] **Textos:** cambia el título de un bloque, publica y míralo en Sobre nosotros. Oculta un bloque, publica y comprueba que desaparece. Vuelve a dejarlo.
- [ ] **Emails:** cambia el asunto del recordatorio; la vista previa cambia mientras escribes. Pulsa "Nombre": se inserta donde estaba el cursor.
- [ ] **Emails:** escribe `{inventado}` en el texto y guarda: lo rechaza y dice por qué.
- [ ] **Emails:** "Enviarme una prueba" la deja en "Últimos emails". "Volver al texto original" restaura el texto.
- [ ] **Ajustes:** cambia el teléfono público y publica. Cambia en la cabecera, el pie y el bloque amarillo de todas las páginas. Vuelve a poner el bueno.
- [ ] **Ajustes:** apaga "Admitir reservas". La página de reservar enseña el teléfono en vez del formulario. Vuelve a encenderlo.
- [ ] **Ajustes:** rellena el horario de un día y publica. Aparece en la portada y en "Dónde estamos".

## 8. Otros navegadores

- [ ] Abre la portada y la carta en Firefox o Edge: se ven igual.
- [ ] Si tienes iPhone o Mac a mano: Safari. Ahí las fotos que subas quedarán en JPG reducido en vez de WebP; es lo esperado.

## 9. Git

- [ ] `git status --short`: salen los ficheros cambiados (`M`) y los nuevos (`??`). No debe salir nada de `datos/`.
- [ ] Si todo está bien: `git add .; git commit -m "Galeria con WebP, emails, cancelacion y cumpleanos"; git push`

## Lo que este checklist no puede probar

- Que los emails lleguen de verdad y cómo se ven en Gmail u Outlook: hará falta Cloudflare y un servicio de correo.
- El recordatorio del día anterior y el aviso de cumpleaños a su hora: en la demo solo salen con el servidor encendido.
- La velocidad real en un móvil con datos.
