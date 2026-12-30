// Carta para imprimir: el botón abre el diálogo del navegador, donde también se guarda como PDF.
// Se espera a la tipografía para que el papel salga igual que la pantalla.
document.getElementById('imprimir').addEventListener('click', async () => {
  await document.fonts.ready;
  window.print();
});
