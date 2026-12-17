@echo off
cd /d "D:\proyectos trabajo hotel\hotel-system"
(echo === MYSQL ===) > diag_log.txt
"C:\xampp\mysql\bin\mysqladmin.exe" -u root status >> diag_log.txt 2>&1
(echo === NETSTAT ===) >> diag_log.txt
netstat -ano | findstr ":3000 :3306 :5173" >> diag_log.txt 2>&1
(echo === NODE ===) >> diag_log.txt
node -v >> diag_log.txt 2>&1
(echo === BACKEND ===) >> diag_log.txt
cd backend
start "SGH Backend (log)" cmd /c "npx tsx src/index.ts > ..\backend_log.txt 2>&1"
