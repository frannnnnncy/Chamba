# Cómo subir el sistema del hotel a un servidor con Plesk

Esta guía es paso a paso. Tiempo estimado: 30 a 45 minutos la primera vez.

**Qué vas a tener al final:** el sistema funcionando en `https://tu-dominio.com`, usable desde cualquier computadora, celular o tablet con internet, con la base de datos en el servidor.

---

## Antes de empezar: qué necesitas

- Un servidor/hosting con **Plesk** que tenga la extensión **Node.js** (versión 20 o superior; recomendada la 22) y **MySQL o MariaDB**.
- Un dominio o subdominio apuntando a ese hosting (por ejemplo `hotel.tudominio.com`).
- En tu computadora: **Node.js 20+** instalado (solo para preparar el paquete y generar las claves).

> Si tu hosting no muestra "Node.js" dentro del dominio, pídele a tu proveedor que active la extensión Node.js de Plesk.

---

## Parte 1 — En tu computadora (preparar el paquete)

### 1.1 Generar el paquete

En la carpeta del proyecto, abre una terminal y ejecuta:

```
powershell -ExecutionPolicy Bypass -File scripts\empaquetar-produccion.ps1
```

Al terminar se crea `despliegue\hotel-servidor.zip`. Ese es el archivo que subirás.

### 1.2 Generar las dos claves secretas

Ejecuta **dos veces** este comando (cada vez sale un valor distinto) y guarda los dos resultados en un bloc de notas:

```
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

El primero será `JWT_SECRET`; el segundo, `JWT_REFRESH_SECRET`. **Son secretos: no los compartas ni los subas a GitHub.**

### 1.3 Crear el usuario administrador

Elige una contraseña **larga y que solo tú sepas** (mínimo 8 caracteres) y ejecuta, dentro de la carpeta `backend` del proyecto:

```
npm run admin:sql -- "TuContraseñaLarga123"
```

Te imprime una sentencia `INSERT INTO usuarios ...`. **Cópiala**: la usarás en el paso 3.4. La contraseña ya sale cifrada; en ningún archivo queda escrita.

---

## Parte 2 — En Plesk (crear dominio y base de datos)

### 2.1 Dominio y HTTPS

1. **Sitios web y dominios** → agrega el dominio o subdominio (por ejemplo `hotel.tudominio.com`).
2. Entra a **SSL/TLS** → instala un certificado gratuito **Let's Encrypt** (marca "Redirigir de HTTP a HTTPS").

### 2.2 Crear la base de datos

1. **Bases de datos** → **Agregar base de datos**.
2. Nombre, por ejemplo `hotel_sistema`; crea un usuario con contraseña **segura** (anótalos: los necesitas en el paso 4.2).
3. Anota los **cuatro datos**: nombre de la base, usuario, contraseña y host (normalmente `localhost`).

---

## Parte 3 — Cargar la base de datos

Plesk → **Bases de datos** → botón **phpMyAdmin** de tu base.

### 3.1 Importar la estructura
Pestaña **Importar** → elige `base-de-datos/01_estructura.sql` (está dentro del zip; descomprímelo en tu PC) → **Continuar**.

### 3.2 Importar los datos iniciales
Pestaña **Importar** → `base-de-datos/02_datos_iniciales.sql` → **Continuar**.
Esto carga las habitaciones, tarifas, productos, turnos, checklists y la configuración. **No** trae clientes, reservas ni datos de prueba.

### 3.3 Revisar
En el panel izquierdo debes ver unas 66 tablas. Si algún archivo da error, no sigas: revisa el mensaje (lo más común es que el archivo se haya subido incompleto o que el servidor tenga un límite de tamaño; en ese caso pide a tu proveedor subir `upload_max_filesize`).

> **Instalación nueva:** no tienes que ejecutar ninguna migración. Todo lo anterior ya viene incluido en `01_estructura.sql`. Las migraciones solo se usan al **actualizar** (ver más abajo).

### 3.4 Crear el administrador
Pestaña **SQL** → pega la sentencia del paso 1.3 → **Continuar**.

---

## Parte 4 — Subir y activar la aplicación

### 4.1 Subir los archivos
1. Plesk → **Administrador de archivos** (o FTP).
2. Dentro de la carpeta del dominio crea una carpeta, por ejemplo `hotel-app`.
3. Sube `hotel-servidor.zip` a esa carpeta y **extráelo** ahí mismo (clic derecho → Extraer). Debes ver dentro: `dist`, `public`, `package.json`, `package-lock.json`, `base-de-datos`, etc.

### 4.2 Configurar Node.js
Plesk → tu dominio → **Node.js**:

| Campo | Valor |
|---|---|
| Versión de Node.js | **22** (o 20) |
| Modo de aplicación | **production** |
| Raíz de la aplicación | la carpeta donde subiste todo, ej. `/httpdocs/hotel-app` |
| Raíz de documentos | `…/hotel-app/public` (la carpeta `public`) |
| Archivo de inicio de la aplicación | `dist/index.js` |

Más abajo, en **Variables de entorno personalizadas**, agrega **estas** (copiándolas de `ENV-EJEMPLO.txt`, con tus valores reales):

```
NODE_ENV=production
CORS_ORIGIN=https://hotel.tudominio.com
DB_HOST=localhost
DB_PORT=3306
DB_USER=(usuario de tu base)
DB_PASSWORD=(contraseña de tu base)
DB_NAME=(nombre de tu base)
APP_TZ=America/Lima
DB_TIMEZONE=-05:00
DB_SQL_MODE=STRICT_TRANS_TABLES,ERROR_FOR_DIVISION_BY_ZERO,NO_ENGINE_SUBSTITUTION
JWT_SECRET=(el primer valor del paso 1.2)
JWT_REFRESH_SECRET=(el segundo valor del paso 1.2)
JWT_ACCESS_EXPIRES=15m
JWT_REFRESH_EXPIRES=7d
BCRYPT_ROUNDS=10
```

> **No definas `PORT`**: Plesk lo asigna solo.
> Si prefieres, puedes crear un archivo `.env` con esas mismas líneas dentro de la carpeta de la aplicación.

### 4.3 Instalar y arrancar
1. Botón **NPM install** (espera a que termine; instala las librerías).
2. Botón **Reiniciar aplicación** (o **Habilitar Node.js** si aún no estaba activo).

### 4.4 Comprobar
1. Abre `https://hotel.tudominio.com/api/health` → debe mostrar `{"status":"ok","env":"production",...}`.
2. Abre `https://hotel.tudominio.com` → debe aparecer la pantalla de inicio de sesión (**sin** el recuadro de "credenciales de prueba").
3. Entra con el usuario `admin` y la contraseña del paso 1.3.

---

## Parte 5 — Dejarlo listo para el personal

1. **Personal** → crea los usuarios de recepción, limpieza y lavandería, cada uno con **su propia contraseña**.
2. **Configuración** → revisa los datos del hotel (nombre, RUC, dirección, teléfono, **numeración de boletas y facturas**: quedan en 0, pon el número real desde el que continúan).
3. **Tarifas**, **Productos**, **Habitaciones**: revisa que todo esté como lo quieres (vienen cargados desde el sistema de pruebas).
4. Comprueba la **hora**: abre un cobro de prueba y revisa que la hora mostrada sea la de Perú.

---

## Resumen diario por correo (pagos y fechas del calendario)

Cada mañana el administrador puede recibir **un solo correo** con los pagos por vencer o atrasados y las fechas que programó en *Administración General → Calendario → Nueva fecha*. Solo se envía si hay algo que avisar y nunca más de una vez al día.

Necesita tres cosas, una sola vez:
1. **Correo configurado** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`), como Secrets en Plesk.
2. **Un administrador con correo** (Cuentas de Usuario). Si ninguno lo tiene se usa `ADMIN_RECOVERY_EMAIL`.
3. **La tarea programada.** La app en Plesk "duerme" cuando nadie entra, por eso Plesk debe despertarla:
   - Variable secreta `CRON_TOKEN` = una clave inventada por ti (mínimo 8 caracteres; mejor si mezcla letras y números). Reinicia la app.
   - Plesk → *Tareas programadas (Scheduled Tasks)* → Agregar → tipo **Ejecutar un comando**, todos los días a las 07:00:
     `curl -s -H "X-Cron-Token: TU_CLAVE" https://hotel.lapreperu.com/api/cron/avisos`
   - La clave va en el comando, **nunca en la dirección** (si fuera en la dirección quedaría en los registros).

Para probar sin esperar: *Administración General → Calendario → "Enviarme un correo ahora"* (manda uno aunque no haya nada pendiente).

## Respaldos (muy importante)

El sistema guarda todo en la base de datos del servidor. Configura al menos una de estas opciones:

- **Plesk → Copia de seguridad (Backup Manager)**: programa copias diarias del dominio **incluyendo las bases de datos**.
- **Tarea programada** (Plesk → Tareas programadas): ejecuta cada noche
  `mysqldump -u USUARIO -p'CONTRASEÑA' NOMBRE_BASE > /ruta/respaldos/hotel_$(date +%F).sql`
  y descarga esos archivos de vez en cuando a tu computadora.

---

## Cómo actualizar el sistema más adelante

1. En tu computadora, genera el paquete nuevo (paso 1.1).
2. En Plesk, sube el `hotel-servidor.zip` nuevo y **extráelo sobre la carpeta anterior** (reemplazando archivos; **no borres** tu `.env` si lo usas).
3. Si el paquete trae archivos nuevos en `base-de-datos/migraciones/`, ejecuta **solo los que aún no hayas ejecutado** en phpMyAdmin (pestaña SQL), en orden de fecha.
4. **NPM install** → **Reiniciar aplicación**.

---

## Si algo falla

| Síntoma | Qué revisar |
|---|---|
| Página "502" o "Application error" | Plesk → Node.js → **Ver registros / Logs**. Casi siempre es una variable de entorno faltante o la base mal configurada. |
| El registro dice "Variables de entorno inválidas" | Falta alguna variable del paso 4.2 o `JWT_SECRET` es muy corto o igual al de ejemplo. |
| "No se pudo conectar a MySQL" | Revisa `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`. |
| Entra a la pantalla pero no hay datos / error al iniciar sesión | La base no se importó completa (Parte 3) o falta el administrador (3.4). |
| "Demasiados intentos fallidos" | Se bloquea 15 minutos tras 10 contraseñas incorrectas seguidas. Espera y reintenta. |
| Las horas salen corridas | Revisa `APP_TZ=America/Lima` y `DB_TIMEZONE=-05:00`. |
| Errores SQL como "Data truncated" o "ONLY_FULL_GROUP_BY" | Revisa que exista `DB_SQL_MODE` con el valor del paso 4.2 (iguala el modo SQL con el que se probó el sistema). |
| Los avisos en tiempo real no llegan | El sistema sigue funcionando; si el hosting no permite WebSockets, el sistema usa automáticamente otro método (algo más lento). Si quieres WebSockets, pide a tu proveedor activarlos para Node.js. |
| Olvidé la contraseña del administrador | Genera otra sentencia con `npm run admin:sql` y actualiza el campo `password_hash` del usuario `admin` en phpMyAdmin (tabla `usuarios`). |

---

## Seguridad: lo mínimo

- Usa **HTTPS** siempre (paso 2.1).
- Contraseñas **largas y distintas** para cada persona; cámbialas si alguien deja de trabajar en el hotel (Personal → desactivar usuario).
- No compartas `JWT_SECRET`, `JWT_REFRESH_SECRET` ni la contraseña de la base.
- Mantén tu panel de Plesk con contraseña segura y verificación en dos pasos.

---

## Que no se cuelgue con el uso diario (ya viene incluido)

El sistema ya trae estas protecciones; no hay que activar nada, solo conocerlas:

- **Se corta lo que tarda demasiado:** una petición que pasa de 30 segundos responde "el servidor tardó demasiado" en vez de dejar la pantalla congelada.
- **Aviso de sistema ocupado:** si la base de datos se satura, el personal ve "el sistema está ocupado, inténtalo en unos segundos" y no un error raro.
- **Las pantallas no sobrecargan al servidor:** se actualizan por tiempo real y solo consultan de respaldo si la pestaña está visible. Una pestaña olvidada en segundo plano no gasta nada.
- **Datos siempre al día:** la API nunca guarda copias en caché (ni el navegador ni el hosting), y las respuestas viajan comprimidas.
- **Freno a robots:** 1200 peticiones por minuto por IP (el personal del hotel comparte una IP, por eso es amplio) y 10 intentos fallidos de contraseña por usuario cada 15 minutos.
- **Registro de lentitud:** cualquier consulta que pase de 2 segundos queda escrita en el registro de la aplicación con su dirección. Si algo se siente lento, ahí se ve cuál es.
- **Cierre ordenado:** al reiniciar o actualizar, termina lo que está en curso antes de apagarse.

### Comprobación de salud (para vigilar el sistema)
`https://hotel.tudominio.com/api/health/ready` responde `{"status":"ok","db":"ok"}` si todo está bien y la base de datos responde; si no, devuelve error 503. Conviene registrarla en un monitor gratuito (por ejemplo UptimeRobot, cada 5 minutos) para que avise al celular si el sistema se cae.

### Variables opcionales (en Plesk → Node.js → Variables de entorno)
Solo si hace falta ajustar. Los valores por defecto sirven para un hotel de este tamaño.

| Variable | Por defecto | Para qué |
|---|---|---|
| `DB_POOL_SIZE` | 15 | Conexiones a la base. **Bájala a 8 si el hosting limita las conexiones por usuario** (error "Too many connections"). |
| `DB_QUEUE_LIMIT` | 200 | Peticiones que esperan una conexión libre antes de avisar "ocupado". |
| `REQUEST_TIMEOUT_SECONDS` | 30 | Tiempo máximo de una petición. |
| `API_RATE_LIMIT_PER_MINUTE` | 1200 | Peticiones por minuto por IP. Súbela si muchos equipos comparten IP y aparece "demasiadas peticiones". |

### Si de todos modos se pone lento
1. Abre `/api/health/ready`: si falla, el problema es la base de datos o el servicio; reinicia la aplicación desde Plesk.
2. Revisa el registro de la aplicación y busca líneas con 🐢 (consulta lenta) o ⏱️ (petición cortada): dicen exactamente qué pantalla.
3. Si el hosting es compartido y se queda corto, la solución real es un plan con más memoria o un VPS pequeño; el código ya no es el cuello de botella (probado: 1000 consultas simultáneas en menos de 3 segundos en un equipo normal).

---

## Contraseñas olvidadas

- **El personal:** en la pantalla de ingreso toca *¿Olvidaste tu contraseña?*, escribe su usuario y su DNI y el administrador recibe el aviso (campana y panel en **Cuentas**). El administrador genera una **clave temporal** que se muestra una sola vez y se la entrega en persona; al ingresar, el sistema le obliga a crear la suya (mínimo 8 caracteres, con letras y un número). No necesita correo ni ningún servicio externo.
- **Importante:** para que esto funcione, cada persona debe tener su **DNI registrado** en Cuentas.
- **Si el administrador olvida la suya** hay tres salidas, de la más cómoda a la más básica:
  1. **Código al correo de respaldo (recomendado).** En la pantalla de ingreso, *¿Olvidaste tu contraseña?* → usuario y DNI del administrador → le llega un **código de 6 dígitos** al correo de respaldo (vence en 15 minutos, sirve una vez, se bloquea a los 5 intentos fallidos). Con el código crea una contraseña nueva. La contraseña actual **no cambia** hasta usar el código, así que nadie puede bloquear al administrador solo por conocer su usuario y DNI. Para activarlo hay que configurar en Plesk (Node.js → variables de entorno) `ADMIN_RECOVERY_EMAIL` (tu correo) y los datos del servidor de correo `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (ver `.env.production.example`; en Plesk se crea un buzón tipo `no-responder@tudominio.com`). Sin esos datos el sistema avisa que el correo no está configurado.
  2. **Otro administrador.** Si hay dos cuentas de administrador, una restablece a la otra desde **Cuentas** (clave temporal). Conviene tener siempre un segundo administrador de confianza.
  3. **Desde tu computadora, sin correo.** En la carpeta `backend`: `npm run admin:restablecer -- "NuevaContraseña123"`. Imprime una sentencia `UPDATE`; se pega en phpMyAdmin (pestaña SQL, con la base del hotel seleccionada) y debe decir "1 fila afectada". También reactiva la cuenta si estaba deshabilitada.
- Hay un freno: 5 solicitudes por IP cada 15 minutos, y la respuesta es siempre la misma exista o no el usuario (no revela quién tiene cuenta).
