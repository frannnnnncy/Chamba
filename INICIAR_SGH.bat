@echo off
title Iniciar SGH Sol de Mayo
echo Iniciando MySQL (XAMPP)...
start "MySQL XAMPP" /min cmd /c "C:\xampp\mysql_start.bat"
timeout /t 8 /nobreak >nul
echo Iniciando backend (puerto 3000)...
start "SGH Backend" cmd /k "cd /d D:\proyectos trabajo hotel\hotel-system\backend && npx tsx src/index.ts"
timeout /t 6 /nobreak >nul
echo Iniciando frontend (puerto 5173)...
start "SGH Frontend" cmd /k "cd /d D:\proyectos trabajo hotel\hotel-system\frontend && npm run dev"
echo Listo. Abre http://localhost:5173
timeout /t 5 >nul
