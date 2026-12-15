# Pruebas automáticas del sistema

Una sola orden las corre todas (con MySQL/XAMPP encendido):

```bash
cd backend
npm run test:api
```

Para correr solo un archivo: `npm run test:api -- tests/03_reservas.test.mjs`

## Qué hace
1. Crea una base de datos **aparte** (`hotel_test`) desde cero con `database/produccion/01_estructura.sql` y `02_datos_iniciales.sql`, en **modo SQL estricto** (como un hosting).
2. Crea 4 usuarios de prueba (admin, recepción, limpieza, lavandería).
3. Levanta el backend en el puerto 3200 con el reloj del sistema en UTC (el sistema debe seguir usando la hora de Perú).
4. Ejecuta los archivos `*.test.mjs` y deja el informe JUnit en `tests/resultados/`.

Nunca toca tu base real: se niega a correr si el nombre de la base no termina en `_test`.

## Archivos
| Archivo | Cubre |
|---|---|
| `01_autenticacion` | inicio de sesión, refresco, rutas protegidas, permisos por rol, límite de intentos |
| `02_catalogo_y_habitaciones` | instalación limpia, habitaciones, temporadas y tarifas |
| `03_reservas` | disponibilidad, cruces, check-in/out, Recepción Express, tarifas por franja |
| `04_cobros_y_tiempo_extra` | cobros, tope diario de boleta, tiempo extra por horas/días/manual |
| `05_caja_y_reportes` | el dinero se cuenta una sola vez; Caja = Reportes |
| `06_productos_y_stock` | productos, ventas, alertas de stock por urgencia |
| `07_limpieza_personal_comunicados` | ciclo de limpieza (tomar/completar/validar/rechazar), altas y claves del personal, comunicados por rol |
| `08_seguridad_y_robustez` | JSON roto, rutas y ids inválidos, validación de clientes, CORS, cabeceras, hora de Perú |
| `21_importar_productos_y_fijar_stock` | importar productos desde Excel (vista previa, aplicar todo o nada) y dejar el stock de varios productos en un número |

## Variables opcionales
`TEST_DB_HOST`, `TEST_DB_PORT`, `TEST_DB_USER`, `TEST_DB_PASSWORD`, `TEST_DB_NAME` (debe terminar en `_test`), `TEST_PORT`, `MYSQL_BIN`.
