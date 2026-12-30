# El Palante — resumen del proyecto para continuar

Documento de traspaso. Estado a 30-12-2026. Sustituye al traspaso del 29-12-2026.

## 1. Qué es

Web del gastrobar **El Palante** (Errenteria), de un amigo de Ander; se hace de favor. Sustituye una web estática con la carta en PDF por un sistema con **carta editable, reservas y, más adelante, pedidos desde mesa por QR**. Se diseña como **producto revendible a otros bares**.

- Nombre oficial, igual en todas partes: **El Palante**.
- Contacto real: Pje. Aitzbitarte, 4, 20100 Errenteria, Gipuzkoa · +34 625 735 403 · barflores530@gmail.com.

## 2. Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Carpeta local | `C:\Users\Ander\Documents\Projects\Palante` |
| Repo | `github.com/Andermari/palante`, privado, rama `main` |
| Mockups aprobados | Lienzo de diseño en Claude: https://claude.ai/artifact/AbDDR2jVGqNqwfanRYBy61 |

```
Palante/
├── web/            ← la web (va a git)
│   ├── index.html, carta.html, galeria.html, reservar.html, 404.html
│   ├── css/styles.css         una sola hoja de estilos
│   ├── js/comun.js, carta.js, reservar.js
│   ├── data/carta.json        ÚNICA fuente de datos de la carta
│   ├── panel/                 panel del gestor (index.html, panel.js, panel.css)
│   ├── img/, icons/, docs/    fotos, favicon y PDF antiguos
│   └── sitemap.xml, robots.txt
├── tools/          ← servidor local y generador (va a git)
│   ├── servidor-local.mjs     demo local: web + API + panel
│   ├── generar-carta.mjs      vuelca carta.json dentro de carta.html
│   └── lib/                   reglas de carta y reservas, almacén en ficheros
├── arrancar-demo.bat          doble clic: arranca la demo y abre el navegador
├── LEEME.md
├── datos/          ← borrador de carta y reservas de prueba (FUERA de git)
├── diseño/         ← cartas, carteles y QR originales (FUERA de git)
└── _originales/    ← fotos de WhatsApp y otros (FUERA de git)
```

`.gitignore`: `diseño/`, `_originales/`, `datos/`, `node_modules/`, `.wrangler/`, `.dev.vars`, `.env`.

## 3. Cómo arrancar la demo

- Doble clic en `arrancar-demo.bat`, o `node tools/servidor-local.mjs` desde la raíz.
- Pide una contraseña para el panel (8 caracteres o más). No se guarda en ningún fichero.
- Web: `http://127.0.0.1:8000/` · Panel: `http://127.0.0.1:8000/panel/`.
- Usar `127.0.0.1`, no `localhost`: con otro servidor abierto en el puerto 8000, `localhost` puede ir al equivocado.
- Requiere Node.js (Ander tiene la v26.15.1). Sin dependencias npm.

## 4. Decisiones tomadas

### Producto
| Tema | Decisión |
|---|---|
| Multi-bar | Sí, desde el diseño. Una base de datos; cada tabla con `bar_id`. |
| Orden de construcción | Todo a la vez: nada se publica hasta tener carta, reservas y pedidos. |
| Avisos al bar | Email + panel. WhatsApp queda para más adelante. |
| Idiomas | Castellano y euskera al publicar; catalán, inglés y francés después. |
| Impresión de la carta | Por ahora no se hace. Cuando toque, desde el navegador con hoja de impresión. |
| Fotos en la carta | Una foto por categoría, no por plato. |

### Carta
- Seis categorías fijas, en este orden: **Pintxos, Ensaladas, Vinos, Hamburguesas, Primeros y segundos, Postres**. 50 platos (12, 4, 8, 4, 14, 8).
- Cervezas e infusiones están fuera de la carta. No hay menú del día.
- `web/data/carta.json` es la única fuente. Los platos van **escritos en el HTML** (por SEO): `tools/generar-carta.mjs` reescribe en `carta.html` los bloques entre marcas de comentario (`carta`, `indice`, JSON-LD del menú).
- La carta tiene **pestañas de texto** por categoría, pegadas arriba al bajar. Sin buscador ni chips (se rechazaron: "parece una app").
- Alérgenos: el panel permite marcarlos (los 14 europeos); hoy ningún plato los tiene. Nota fija: "Consulta los alérgenos con el personal."

### Reservas
- El cliente pide: fecha, servicio (comida o cena), comensales, hora aproximada, nombre, teléfono, comentario opcional y consentimiento. No se piden platos. Sin señal ni pago.
- Confirmación manual: entra como pendiente; el gestor acepta o rechaza.
- Aforo: **60 por servicio** (comida y cena por separado), ampliable por el gestor para un día y servicio.
- Peso por comensal: **1** (menú o carta) o **0,5** (bocadillo o ligero). Lo decide solo el gestor al aceptar. Pendiente cuenta 1; rechazada, 0.
- Ejemplo de control: 40 con peso 1 + 30 con peso 0,5 = 55 ocupadas, 5 libres.

### Panel del gestor
- Un solo usuario, con contraseña. Pestañas Carta y Reservas.
- Carta: añadir, modificar y eliminar platos; precio, descripción, formato, categoría, alérgenos y disponible.
- Los cambios se acumulan en un borrador y la web solo cambia al pulsar **Publicar**. También se pueden descartar.

### Diseño
- Tipografía **Montserrat** (400/500/600), la de la web antigua.
- **Solo modo claro**, forzado.
- Fondo blanco, texto `#141414`, secundario `#5E5E5E`, líneas `#E4E4E4`.
- Amarillo `#FFD700` solo en el botón principal y el logo; lo activo va en negro. Nunca amarillo como texto sobre claro.
- Titulares grandes y finos (peso 500), fotos con esquinas de 4 px, mucho aire. Sobrio y elegante.
- Debe parecer una **web de restaurante**, no una aplicación.
- Sin selector de idioma hasta que haya traducciones.

### Técnica
| Tema | Decisión |
|---|---|
| Alojamiento | Cloudflare: web estática + funciones JS + SQLite (D1). Hay que crear la cuenta. |
| Backend | Sin servidor propio. La lógica de `tools/lib/` está separada del almacenamiento para portarla a funciones de Cloudflare. |
| Dominio | A nombre del bar. Aún no existe: la web usa `https://www.elpalante.example` (cambiar con buscar y reemplazar, incluida la carpeta `tools/`). |

### SEO
- Búsquedas objetivo: pintxos en Errenteria, dónde comer o cenar, reservas y grupos, el bacalao premiado.
- Hecho: título y descripción por página, canonical, Open Graph, JSON-LD de `Restaurant` y `Menu`, `sitemap.xml`, `robots.txt` (con `/panel/` excluido), textos alternativos.
- Páginas nuevas decididas, sin hacer: **Grupos y celebraciones**, **El bacalao premiado**, **Ambiente familiar**.
- El bar tiene ficha de Google Business con acceso.
- Reseñas por API de Google Places: posible, pero no da estrellas en resultados; se deja para después de publicar.

## 5. Estado actual

**Hecho y en la carpeta**
- Web pública de cuatro páginas con el diseño aprobado.
- Demo local funcional: panel de carta, reservas con aforo y formulario conectado.
- Pestañas de categorías en la carta.

**Sin comprobar**
- Nada se ha probado en Windows por parte de Claude, ni en Safari, Firefox o móviles reales.
- `arrancar-demo.bat` no se ha probado.
- Que "Publicar" desde el panel conserve las pestañas de la carta.

**Atención**
- Hay un borrador sin publicar en `datos/carta.borrador.json`, de pruebas en el panel. `carta.json` sigue con los datos reales.
- No se sabe si los últimos cambios (pestañas, `.bat`, este resumen) están subidos a GitHub: comprobar con `git status`.

## 6. Pendiente

1. **Portada nueva.** Hay un mockup en el lienzo ("Portada nueva", móvil y escritorio) pendiente de aprobar. Criterio de Ander: más espectacular pero "menos ególatra" (sin el nombre gigante), movimiento elegante y medido, con las fotos actuales, un bloque potente en amarillo, portada fuerte y resto de páginas sobrio. Rechazó la tira horizontal de platos, la historia con foto fija, la banda en movimiento y los números grandes.
2. **Enseñárselo al cliente:** túnel de VS Code sobre el puerto 8000, o publicar en Cloudflare.
3. **Datos que debe dar el bar:** horario, alérgenos, logo en vectorial, una foto real de hamburguesas (la actual enseña rollitos), y contenido para las tres páginas nuevas (grupos, bacalao, ambiente familiar).
4. **Antes de publicar:** dominio real, reducir el peso de las fotos, página de privacidad (se guardan nombre y teléfono), versión en euskera.
5. **Sin empezar:** paso a Cloudflare (funciones y D1), emails de aviso, pedidos por QR, multi-bar real.
6. `DESIGN.md` existe solo como documento de la conversación y está desfasado (dirección "Barra" antes del afinado). Lo vigente es el apartado "Diseño" de este resumen.

## 7. Backend y hoja de ruta (decidido el 30-12-2026)

**Alcance:** de momento el producto es **solo para El Palante**. Se mantiene `bar_id` en el diseño de datos, pero no se construye nada multi-bar (alta de bares, cobros, panel de control de varios bares).

**Backend final:** lo mismo que la demo, cambiando el almacenamiento. Web estática en Cloudflare, API en funciones JS, datos en D1 (SQLite). Las reglas de `tools/lib/` se reutilizan sin tocar; solo se reescribe `almacen.mjs`. En Cloudflare una función no puede reescribir un fichero publicado, así que la carta se generará desde la base de datos y se guardará en caché hasta el siguiente "Publicar". El envío de emails necesita un servicio aparte. Todo lo de Cloudflare está dicho de memoria: confirmar en su documentación antes de construir.

**Pestaña Ajustes del panel** (mockup en el lienzo, "Panel · Ajustes", pendiente de aprobar):

| Bloque | Qué se cambia | Se aplica |
|---|---|---|
| Contacto en la web | Teléfono y email públicos | Al pulsar Publicar |
| Avisos de reservas | Móvil y email del gestor, con casilla "usar los mismos" | Al guardar |
| Reservas | Interruptor para admitir reservas y aforo por servicio (hoy 60 fijo en código) | Al guardar |
| Datos del bar | Nombre y dirección | Al pulsar Publicar |
| Horario de apertura | Comida y cena por día, y cerrado | Al pulsar Publicar |

El teléfono, el email, la dirección y el horario dejan de estar escritos a mano en las páginas y salen de los ajustes (también en el JSON-LD).

**Mejoras elegidas por Ander, por fases**

Fase 1, en la demo local (no depende de nada externo):
- Ajustes y portada nueva (cuando apruebe los mockups).
- Front: fotos optimizadas en varios tamaños, botón fijo de Llamar y Reservar en móvil, galería ampliable, filtro de alérgenos (cuando el bar los rellene).
- Carta: sugerencias fuera de carta que caducan solas, cambios programados por fecha.
- Panel: registro de actividad y deshacer la última publicación, estadísticas para el bar, QR por mesa.
- Páginas legales (aviso legal, privacidad, cookies) como plantilla a validar por la gestoría, y formulario de contacto.
- Reserva: añadir al calendario.

Fase 2, al pasar a Cloudflare y tener dominio:
- Antispam en el formulario, acceso más seguro (recuperar contraseña, segundo paso), varios usuarios con permisos.
- Emails desde el dominio del bar: confirmación y recordatorio al cliente con enlace para cancelar, lista de espera, historial de clientes.
- Copias diarias y avisos de caída. Analítica de visitas (si es sin cookies, puede sobrar el aviso de cookies).

Fase 3, después de publicar:
- Sincronizar horario y datos con la ficha de Google, pedir opinión tras la visita, noticias y eventos.
- Páginas SEO (grupos, bacalao, ambiente familiar) y versión en euskera.

**SEO, prioridad transversal** (Ander pide "especial fijación"). Toda pantalla o función nueva se revisa también por su efecto en el SEO:
- Fase 1: fotos optimizadas y medidas de velocidad (LCP, CLS) en cada página; horario, dirección y contacto de Ajustes volcados en el JSON-LD; enlaces internos entre portada, carta y páginas nuevas; migas de pan y títulos revisados; página 404 útil.
- Fase 2 (con dominio): dominio definitivo en canonical, sitemap y JSON-LD; alta en Google Search Console y envío del sitemap; redirecciones; `hreflang` al añadir euskera.
- Fase 3: páginas por búsqueda (grupos, bacalao, ambiente familiar, noticias y eventos); ficha de Google con el mismo nombre, dirección y teléfono que la web; reseñas; revisión mensual de qué búsquedas traen visitas.
- Regla: el contenido sale siempre escrito en el HTML, nunca pintado solo con JavaScript.

**Campañas de cumpleaños** (idea de Ander): pedir el cumpleaños para felicitar y captar. Condiciones propuestas: campo opcional, solo día y mes (sin año), con una casilla de consentimiento para publicidad separada de la de la reserva y enlace de baja en cada email. Es tratamiento de datos con fines comerciales: lo debe validar la gestoría del bar. Va en la fase 2 porque necesita emails e historial.

**Descartado o aplazado:** asistente de alta de bares, importar carta, plantillas por bar, subdominios, cobro automático, marca blanca, confirmación automática de reservas y "agotado en un toque". El "panel de control" de Ander no tiene sentido con un solo bar; queda aplazado.

**Sin decidir:** el borrado automático de reservas antiguas no se eligió, pero con historial de clientes y cumpleaños hará falta fijar un plazo de conservación.

## 8. Reglas de trabajo con Ander

- Pasos pequeños, con el objetivo de cada paso claro, y todo explicado: quiere aprender y no perder el control.
- Respuestas cortas.
- **Mockups antes de programar.** No ejecutar nada sin enseñar antes cómo queda.
- Preguntas siempre en formato interactivo, con recomendación.
- Los commits los hace Ander. No cambiar de rama ni proponer ramas. Claude deja los cambios en la carpeta y da el comando.
- Enseñar algo de git cada vez que se use git.
- Los comandos, ya rellenos con sus datos y a ser posible en una sola línea: copia y pega tal cual, así que nada de textos de ejemplo tipo `TU-USUARIO`.
- Nunca escribir en ficheros `.env`.
- La programación se encarga a un agente con Opus.
- No inventar datos del bar: si falta algo (horario, alérgenos, reseñas), no aparece.
