@echo off
taskkill /PID 9832 /F /T >nul 2>&1
timeout /t 2 /nobreak >nul
cd /d "D:\proyectos trabajo hotel\hotel-system\frontend"
set VITE_API_URL=/api
set VITE_SOCKET_URL=http://localhost:5173
start "SGH Frontend (proxy)" cmd /k "npm run dev"
