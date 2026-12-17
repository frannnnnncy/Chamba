@echo off
cd /d "D:\proyectos trabajo hotel\hotel-system"
"C:\xampp\mysql\bin\mysql.exe" -u root --table hotel_system -e "SELECT lr.id, h.numero AS habitacion, lr.estado, lr.estado_final, lr.turno_id, lr.fecha_fin_limpieza FROM limpieza_registros lr JOIN habitaciones h ON h.id = lr.habitacion_id WHERE DATE(lr.fecha_fin_limpieza) = CURDATE() ORDER BY lr.fecha_fin_limpieza; SELECT numero, estado_ocupacion, estado_limpieza FROM habitaciones WHERE numero IN ('303','304','305','306'); SELECT * FROM limpieza_obs_catalogo ORDER BY id;" > consulta_bd.txt 2>&1
