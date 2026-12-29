@echo off
rem Arranca la demo local de El Palante y abre la web, la carta y el panel.
title El Palante - demo local
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo No encuentro Node.js. Instalalo desde https://nodejs.org y vuelve a probar.
  pause
  exit /b 1
)

echo.
echo  Demo de El Palante
echo  ------------------
echo  1. Escribe una contrasena para el panel (8 caracteres o mas; no se ve al escribir).
echo  2. Al aceptarla se abriran solas tres pestanas: web, carta y panel.
echo  3. Para parar la demo: Ctrl+C en esta ventana, o cierrala.
echo.

rem En segundo plano: espera a que el servidor responda y abre el navegador.
start "" /min powershell -NoProfile -Command "for($i=0;$i -lt 400;$i++){try{(New-Object Net.Sockets.TcpClient('127.0.0.1',8000)).Close();break}catch{Start-Sleep -Milliseconds 700}}; Start-Process 'http://127.0.0.1:8000/'; Start-Sleep -Milliseconds 400; Start-Process 'http://127.0.0.1:8000/carta.html'; Start-Sleep -Milliseconds 400; Start-Process 'http://127.0.0.1:8000/panel/'"

node tools\servidor-local.mjs

echo.
echo La demo se ha parado.
pause
