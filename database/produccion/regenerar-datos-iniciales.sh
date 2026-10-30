#!/bin/bash
# ============================================================================
# regenerar-datos-iniciales.sh — vuelve a generar 02_datos_iniciales.sql
# a partir de TU base de datos local (hotel_system), llevando SOLO el catálogo
# (habitaciones, tarifas, productos, turnos, checklists, configuración...) y nada
# de reservas, clientes, cobros ni usuarios.
#
# Úsalo cuando cambies catálogos locales (precios, productos, tarifas...) y quieras
# que el servidor nuevo los lleve. Ejecutar desde Git Bash:
#     bash database/produccion/regenerar-datos-iniciales.sh
# Necesita MySQL encendido. Usa una base temporal "hotel_prod_build" que borra al final.
# ============================================================================
set -e
cd "$(dirname "$0")"
BIN="${MYSQL_DIR:-/c/xampp/mysql/bin}"
M="$BIN/mysql.exe -uroot --default-character-set=utf8mb4"
ORIGEN="${ORIGEN_DB:-hotel_system}"
TEMP="hotel_prod_build"

TABLAS="admin_checklist_items almacen_stock bloqueos_sistema camas_habitacion categorias_tienda compras_frecuencia configuracion_hotel cuota_limpieza habitaciones lavanderia_checklist_items lavanderia_lenceria mantenimiento_tareas mobiliario_habitacion pagos_recurrentes periodos_especiales presupuesto_categorias productos recepcion_checklist_items tarifas_franjas tarifas_horas tarifas_horas_extra tarifas_horas_salida tarifas_matriz tarifas_noche_temporada temporadas turnos"

echo "Creando base temporal $TEMP desde 01_estructura.sql..."
$M -e "DROP DATABASE IF EXISTS $TEMP; CREATE DATABASE $TEMP CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
$M $TEMP < 01_estructura.sql

echo "Copiando el catálogo desde $ORIGEN..."
{
  echo "SET FOREIGN_KEY_CHECKS=0;"
  for t in $TABLAS; do echo "INSERT INTO $TEMP.\`$t\` SELECT * FROM $ORIGEN.\`$t\`;"; done
  echo "SET FOREIGN_KEY_CHECKS=1;"
} | $M

echo "Dejando el catálogo como 'recién instalado'..."
$M $TEMP <<'SQL'
UPDATE habitaciones SET estado_ocupacion = 'disponible', estado_limpieza = 'limpia';
UPDATE configuracion_hotel SET valor = '0' WHERE clave IN ('factura_correlativo_boleta', 'factura_correlativo_factura');
UPDATE compras_frecuencia SET ultima_compra = NULL, proxima_alerta = NULL;
UPDATE productos SET categoria = 'otro' WHERE categoria = '';
SQL

echo "Generando 02_datos_iniciales.sql..."
{
cat <<'CAB'
-- ============================================================================
-- 02_datos_iniciales.sql — datos de configuración para empezar
-- Importar DESPUÉS de 01_estructura.sql, en la misma base de datos.
-- Incluye: habitaciones, camas y mobiliario, tarifas (noche, horas, temporadas y la
-- matriz de gerencia), productos, categorías, turnos, checklists, pagos recurrentes,
-- compras por frecuencia y configuración del hotel.
-- NO incluye: usuarios, clientes, reservas, cobros, ventas ni ningún dato de prueba.
-- El administrador se crea aparte (ver DESPLIEGUE-PLESK.md, paso del administrador).
-- Generado con regenerar-datos-iniciales.sh
-- ============================================================================

SET NAMES utf8mb4;

CAB
"$BIN/mysqldump.exe" -uroot --no-create-info --skip-triggers --complete-insert --skip-comments --default-character-set=utf8mb4 $TEMP $TABLAS
} > 02_datos_iniciales.sql

$M -e "DROP DATABASE $TEMP;"
echo "Listo: $(wc -c < 02_datos_iniciales.sql) bytes, $(grep -c '^INSERT INTO' 02_datos_iniciales.sql) sentencias INSERT."
