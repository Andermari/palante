document.addEventListener("DOMContentLoaded", function () {
    // 🎯 Manejo del Menú Móvil con Animación de Hamburguesa → X
    const menuToggle = document.getElementById("menu-toggle");
    const navMenu = document.getElementById("nav-menu");
    const bar1 = document.getElementById("bar1");
    const bar2 = document.getElementById("bar2");
    const bar3 = document.getElementById("bar3");

    if (menuToggle) {
        menuToggle.addEventListener("click", function () {
            // Alternar visibilidad del menú
            navMenu.classList.toggle("hidden");
            navMenu.classList.toggle("flex"); // Asegurar que aparece en móvil

            // Animación de la hamburguesa a "X"
            bar1.classList.toggle("rotate-45");
            bar1.classList.toggle("translate-y-2");

            bar2.classList.toggle("opacity-0");

            bar3.classList.toggle("-rotate-45");
            bar3.classList.toggle("-translate-y-2");
        });
    }
});
