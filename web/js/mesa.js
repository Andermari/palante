// Carta abierta desde el QR de una mesa (carta.html?mesa=7): guarda el sitio de "Mesa 7" antes de pintar la página, para que el
// titular no salte cuando js/comun.js la escriba. Por eso es el único guion que se carga sin "defer".
if (/[?&]mesa=[a-z0-9]{1,4}(&|$)/i.test(window.location.search)) document.documentElement.classList.add('con-mesa');
