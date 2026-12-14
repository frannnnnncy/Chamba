# Mejoras pendientes (lista viva)

Anotadas a pedido del dueño; se van sumando y se implementan cuando él lo indique.

## ⏰ RECORDATORIO PARA EL FINAL (pedido del dueño, 2026-11-10)
**Confirmar con su clienta 5 precios por hora que NO figuran en el PDF "precios hotel 19.08-2026" y quedaron referenciales** (editables en Tarifas → "Por horas"):
- TV cable: entrada 9:00 → salida 3 pm = S/ 25 · entrada 10:00 → salida 11 pm = S/ 30.
- Simple: entrada 8:00 → salidas 9 pm, 10 pm y 11 pm = S/ 25.
Además revisar que las tablas del PDF rotuladas "205, 208" y "206, 305" se cargaron según el número de habitación (205/208 = matrimonial c/baño; 206/305 = doble c/TV cable).
Antes de subir a Plesk: volver a correr `scripts\empaquetar-produccion.ps1`.

## Decisiones del dueño (2026-11-10)
- El tope diario de cobros (S/ 250) bloquea automáticamente solo a recepción; el admin cobra sin límite pero SÍ ve las alertas (al llegar al 90% y al pasarse), y el admin recibe en Notificaciones el aviso de cada recepcionista que se acerca o intenta pasarse. (Hecho.)
- Reponer stock: solo el admin. (Hecho.)
- Los turnos de limpieza que usa el personal son los 5 de siempre (Mañana 1, Mañana 2, Tarde 1, Tarde 2, Nochero). Los horarios del PDF de la universidad eran solo un EJEMPLO: se quitaron los turnos "Mañana 07–15" y "Tarde 15–23" de la base local, de la migración y de los datos de producción; las cuotas de los 5 se ponen en Limpieza → Configuración. (Hecho, 2026-11-16.)
- Lavandería: el registro del día se puede corregir 15 minutos después de guardar; luego se bloquea (los comentarios siguen libres; el admin corrige siempre). Los minutos se cambian en la misma pantalla (solo admin). (Hecho, 2026-11-17.)

## Punto 20 — HECHO (2026-11-10): Limpieza, registrar en pocos toques + configuración
Pantalla del personal "Registrar limpieza" (`/registrar-limpieza`, celular primero: tarjetas rojo/verde/gris, panel con estado final + chips + botón verde, avance de cuota),
"Configuración de limpieza" para el admin (`/configuracion-limpieza`: turnos con cuota normal y de temporada alta, "+ Agregar turno", observaciones rápidas con su área),
panel de asignación de habitaciones por turno (en Limpieza, para admin y recepción) y bandejas de avisos en Mantenimiento, Lavandería y Compras.
Reutiliza `limpieza_registros` + su trigger, `turnos`, `cuota_limpieza`, `personal_asignacion_turno`, `configuracion_hotel` y los sockets de recepción. Nuevo: tablas `limpieza_asignaciones`,
`limpieza_obs_catalogo`, `limpieza_obs_enviadas` y columnas `turnos.activo`, `cuota_limpieza.cantidad_temporada_alta`, `limpieza_registros.turno_id/estado_final`
(migración `database/migrations/2026_limpieza_registro_rapido.sql`, ya incluida en `database/produccion`). Validaciones en frontend y backend; 35 pruebas nuevas.
(Los turnos de ejemplo del PDF ya se quitaron; ver Decisiones.)

## Mejoras posteriores — HECHAS (2026-11-10 al 2026-11-17) · pruebas del servidor: 357 de 357
Cada una con pruebas del servidor y, las visuales, revisadas en el navegador. Migraciones nuevas en `database/migrations` (todas incluidas en `database/produccion`).
- **Tope de S/ 250:** bloquea solo a recepción; el admin ve las alertas y recibe aviso de cada recepcionista que se acerca o intenta pasarse.
- **Clientes:** DNI = exactamente 8 números (en pantalla y servidor); un DNI repetido dice a nombre de quién está y se selecciona ese cliente; cliente nuevo desde la reserva (también "sin documento aún", con teléfono). Frecuentes: UN descuento general que cambia el admin (afecta a todos), mínimo 10 estancias, y el admin marca a mano a quien quiera (clientes de papel).
- **Reservas:** el huésped que ya está en la habitación no se cancela (solo check-out o extender); aviso rojo si la habitación ya está ocupada/reservada en esas fechas + botón "Elegir otra habitación"; insignia "Reservada desde…" en las habitaciones; "Definir hora de salida" para estancias sin salida (ej. "me quedo hasta la 1 am"). Recepción Express: se elige a qué hora se va (el precio sale de la lista de tarifas) y esa hora queda guardada (antes cobraba una franja pero registraba la salida 1 hora después).
- **Tarifas:** períodos especiales (fiestas/feriados) con recargo en soles, un día o rango y horario opcional (6 pm–6 am), con interruptor Activo.
- **Almacén y Compras:** un solo módulo (Stock · Compras y pagos · Entregas). Entregas con varios insumos y nota; la lista de trabajadores y de insumos ya carga (antes salía "Sin coincidencias"). Un insumo bajo se pasa a Compras con un toque; al marcarlo "Comprado hoy" el stock sube solo. Botón "Descargar lista de compras" (PDF con casillas o Excel).
- **Productos:** "Reponer varios de golpe" (marcar una categoría y poner 10 a todos).
- **Limpieza:** pestañas Habitaciones · Actividades y productividad · Configuración (ya no es un módulo aparte); explicación clara de la temporada alta ("Hoy rige…"); lista de actividades del día editable por el admin; aparece en el Checklist con la productividad del día. Actividades de Mantenimiento (aspirado, cortinas, tanque…) le salen solas al personal según la fecha y sus habitaciones del día; el admin agrega/quita actividades y asigna a mano. Catálogo de Mantenimiento sin tareas repetidas.
- **Lavandería:** botones rápidos de avisos (lo anotado le llega al admin) y registro que se bloquea a los 15 minutos.
- **Recepción:** campana de avisos propia (tiendita/cafetería, habitaciones por validar, huéspedes pasados de hora, su checklist; nada de administración); Reportes solo de HOY (y sin top histórico de clientes); checklist solo del turno en curso, lo guardado se bloquea y el inventario de papel/jabón/toalla pide las cantidades.
- **Reportes:** explicación por pestaña, tarjetas con nombres claros, colores por nivel de ocupación, turnos tomados de la base de datos (se arregló el "Ma?ana"); Reportes de Personal cuenta también a quien trabajó sin turno asignado (ej. el admin limpiando).
- **Otros:** pago a trabajadores "por día"; diálogo de confirmación con el diseño del sistema (reemplaza el cuadro gris del navegador); los campos de monto/precio ya no se "atascan" en 0; las tarjetas del dashboard llevan a su módulo (Reservas activas → calendario); paleta con mejor contraste; avisos en tiempo real (sockets) con CORS corregido.

## Pendiente
- Confirmar con la clienta los 5 precios de referencia y cambiar las claves de prueba antes de subir (ver el recordatorio de arriba).
- Subir a git ("git push") y re-empaquetar para Plesk cuando el dueño avise.
- Revisar en pantalla (celular y modo claro) lo que solo se probó por el servidor: bloqueo de Lavandería a los 15 min, pago por día, hora de salida (Express y panel de habitación ocupada), períodos de fiestas, panel de frecuentes, actividades de Mantenimiento para limpieza.

## Estado de avance (2026-11-07): TODOS los puntos 1 al 19 están hechos y verificados en el navegador
1 mapa de habitaciones · 2 colores sólidos · 3 y 4 cuenta, modo claro/oscuro y cerrar sesión fijos · 5 botón del historial en Limpieza ·
6 Clientes (todos, historial a un clic, descuento editable) · 7 calendario de Reservas (por mes y por habitación) ·
8 y 8b Productos y Ventas · 9 "Reponer stock" (también desde Tiendita y Cafetería) · 10 hallazgos de la Tiendita corregidos (incl. cobro del consumo en el check-out) ·
11 Lavandería · 12 Almacén · 13 Mantenimiento · 14 Reportes de Personal · 15 y 16 Tarifas (matriz por hora con los precios del PDF y horas adicionales editables) ·
17 Compras e Insumos con calendario de pagos + nuevo módulo Notificaciones · 18 Presupuesto (rubros editables) · 19 Checklist de actividades (todo el personal, tareas editables).
Pruebas automáticas: 239 de 239 pasan (`npm run test:api` en backend).
Pendiente de confirmar con el dueño: precios que no figuran en el PDF y quedaron referenciales (ver `database/migrations/2026_tarifas_horas_precios_pdf_19_08.sql`);
¿recepción también repone stock? (hoy sí, admin y recepción); ¿el admin queda exento del tope diario de S/ 250 en cobros?

## 1. Mapa de habitaciones — distribución y presentación
Pantallas: `frontend/src/components/dashboard/AdminDashboard.tsx` y `RecepcionDashboard.tsx` (sección "Mapa de habitaciones").

Lo que se ve mal en la captura del 2026-11-03:
- Las tarjetas son muy altas y estrechas: el contenido (nombre del huésped, entrada, salida) se parte en 3-4 líneas y queda mucho vacío abajo en las libres (el círculo con el check ocupa media tarjeta).
- Las tarjetas disponibles / por limpiar tienen el mismo alto que las ocupadas, aunque tengan poca información.
- El tipo de habitación se corta ("MATRIMONI…").
- Los nombres largos del huésped ocupan 2-3 líneas y empujan todo lo demás.
- Fecha y hora de entrada/salida en dos líneas y en bloques grandes; podría ser una sola línea compacta.
- "+101 días pasado" en naranja es llamativo y repetido en muchas tarjetas; revisar jerarquía visual (lo importante debería ser el número de habitación y el estado).
- Poco aprovechamiento del ancho: 8 tarjetas por fila con mucho espacio sin usar; el piso 3 se desborda a una tercera fila.

Idea de dirección (por confirmar con el dueño): tarjetas más bajas y compactas, estado como etiqueta de color en una esquina, nombre en una línea con recorte, fechas en una línea, tipo de habitación completo, y una distribución que quepa cada piso en una sola fila en pantallas anchas.

## 2. Colores sólidos también en modo oscuro
Pedido del dueño (2026-11-03): en modo oscuro los colores de estado (mapa de habitaciones, etiquetas, alertas) deben verse **sólidos**, no translúcidos/apagados, para que el personal distinga el estado de un vistazo. Revisar los estados del mapa (Disponible, Ocupada, Pasada de hora, Reservada, Por limpiar, En limpieza, Validar, Fuera) y las etiquetas/avisos del resto de pantallas; mantener buen contraste del texto sobre cada color.

## 3. Botón de cambiar modo claro/oscuro demasiado abajo
Pedido del dueño (2026-11-03): el botón "Modo claro / Modo oscuro" está al final de la barra lateral (`frontend/src/components/layout/Sidebar.tsx`, ~línea 153) y hay que desplazarse mucho para llegar. Debe quedar siempre a la vista (por ejemplo fijo arriba junto al logo/usuario o en la cabecera), sin depender del scroll de la página/barra.

## 4. Cerrar sesión y cuenta del usuario: más visibles
Pedido del dueño (2026-11-03), junto con el punto 3 (mismo bloque inferior de `Sidebar.tsx`):
- **Cerrar sesión:** botón más visible y con un diseño propio (icono claro, color/borde que lo distinga), que se entienda de qué es sin leerlo.
- **Cuenta del usuario (ej. "Administrador @admin"):** hoy está abajo, pequeña y apagada, y no se nota quién tiene la sesión abierta. Mostrarla de forma destacada y siempre a la vista (nombre, usuario y rol, con avatar/etiqueta de rol), por ejemplo arriba en la barra lateral o en la cabecera.
- Resolver los puntos 3 y 4 juntos: un bloque de usuario fijo (cuenta + modo claro/oscuro + cerrar sesión) que no dependa del scroll.

## 5. Pantalla Limpieza: enlace "Ver historial en Reportes de Personal" poco visible
Pedido del dueño (2026-11-03): en la cabecera de Limpieza, arriba a la derecha, el enlace "Ver historial en Reportes de Personal" es texto pequeño y apagado junto a la campana; no se nota que existe. Convertirlo en un botón claro (borde/relleno, icono de historial, texto más grande), bien visible, para que sea fácil encontrarlo y enseñárselo al personal en la capacitación. Revisar que el texto explique a dónde lleva.

## 6. Clientes: historial de estancias a la vista y descuento editable
Pantalla: `frontend/src/pages/Clientes.tsx`. Pedido del dueño (2026-11-03).

Hoy: la lista solo muestra nombre, documento, procedencia y "N estancias / total S/"; el historial de estancias vive dentro del perfil (`ClienteDetailModal` + `ClienteHistorialEstanciasPanel`); el descuento (S/ 5 por defecto, `descuento_monto`) solo se cambia dentro del formulario de edición del cliente (`ClienteFormModal`, solo admin).

Lo pedido:
- **Historial de estancias visible para TODOS los clientes**, también los que vienen por primera vez (no solo los frecuentes; hoy el filtro "Solo frecuentes" deja afuera a los demás). Debe verse claro desde la lista, sin tener que abrir cada perfil (por ejemplo, un resumen/desplegable de las últimas estancias en cada fila, o un apartado general de historial). Mantener también el historial dentro del perfil, que el dueño dice que está bien.
- **Descuento de los clientes frecuentes editable de forma clara**: una parte visible donde el admin cambie el descuento (hoy S/ 5 menos, que se aplica solo al reservar), sin tener que entrar a editar todo el cliente. Mostrar en la lista el monto de descuento de cada frecuente. Solo el admin puede cambiarlo (la API ya lo exige).
- Revisar la lista: al abrir la pantalla solo aparecen los frecuentes; considerar mostrar a todos, con el filtro "Solo frecuentes" como opción.

## 7. Reservas: calendario por fecha con detalle al hacer clic
Pantalla: `frontend/src/pages/Reservas.tsx` (la lista "está genial", según el dueño). Pedido (2026-11-03): que las reservas se puedan ver en un calendario por fecha y que al hacer clic en una se abra el detalle (ficha de la reserva: cliente, documento, habitación, tipo, check-in/out, noches, total/pagado, artículos entregados, y botones Cancelar reserva / Hacer check-out).

Estado actual: YA existe un calendario básico (botón "Calendario" junto a "Lista", `frontend/src/components/reservas/ReservasCalendario.tsx`): cuadrícula mensual, abre `ReservaDetailModal` al hacer clic. Limitaciones a mejorar:
- Solo coloca la reserva en el día del check-in; una estancia de varios días o una reserva a futuro no se ve en los días siguientes (debería ocupar desde el check-in hasta el check-out).
- Los elementos son diminutos (texto de 10 px) y con un puntito de color; difícil de leer. Usar etiquetas más grandes y con color sólido por estado (ver punto 2).
- Máximo 4 reservas por día y luego "+N más" sin poder abrirlas; al hacer clic en el día debería listar todas.
- Falta una vista por habitación (filas = habitaciones, columnas = días) para ver disponibilidad de un vistazo, y poder crear una reserva haciendo clic en un día libre.
- Probablemente el dueño no lo encontró o no le parece suficiente: confirmar con él qué espera ver (mes, semana, por habitación).

## 8. Productos & Ventas: no se entiende de qué trata el módulo
Pantalla: `frontend/src/pages/Productos.tsx` (pestañas Ventas (productos) / Cobros directos / Catálogo de productos). Pedido del dueño (2026-11-03): "no se entiende muy bien de qué se trata lo de ventas y todo ese módulo; ¿es un historial de ventas? Mejora el diseño y la usabilidad".

Lo que confunde hoy:
- La pestaña "Ventas (productos)" es en realidad un **historial** de ventas agrupado por día, pero se llama "Ventas" y el botón de arriba dice "Nueva venta": no queda claro si es para registrar o para consultar.
- En la barra lateral conviven "Productos & Ventas", "Tiendita" y "Cafetería": parecen lo mismo; no se sabe cuál usar para vender, cuál para ver historial y cuál para administrar el catálogo.
- Los nombres "Cobros directos" y "Catálogo de productos" no explican qué contienen; el título dice "Productos, Ventas & Cobros" y el subtítulo "Gestión de productos, ventas con stock y cobros directos" (jerga).
- La tabla muestra todo con el mismo peso: método "efectivo/pendiente" en texto plano, "pendiente" (cargado a la habitación) no resalta, no hay totales por método ni filtros (fecha, vendedor, método, habitación).

Direcciones a considerar:
- Renombrar con lenguaje claro (ej. "Historial de ventas", "Cobros sueltos", "Catálogo y stock") y poner una frase corta bajo cada pestaña explicando para qué sirve.
- Un resumen arriba (ventas de hoy, total, por método, pendientes de cobrar a habitaciones) y filtros por fecha/método/vendedor/habitación.
- Etiquetas de color sólidas para el método y el estado ("Pendiente — cargado a hab. 203").
- Definir con el dueño qué hace cada módulo (Productos & Ventas vs Tiendita vs Cafetería) y unificar o rotular mejor para no repetir.

### 8b. Catálogo de productos: reestructurar el diseño (OK del dueño, 2026-11-03)
El dueño aprobó la propuesta del punto 8 y pidió además una **buena reestructura del diseño del catálogo** para que el personal lo entienda, dividido en **categorías** (la organización concreta la decido yo, él confía en mi criterio).

Hoy: el catálogo trae ~193 productos activos en una sola lista (`ProductosTab` en `Productos.tsx`), con un campo `categoria` poco útil (surtido/consumible/alquiler/servicio/otro) y un `categoria_pos` más detallado (ej. 'otros'; ver también la tabla `categorias_tienda`).

Propuesta a validar al implementar:
- Agrupar por categoría de venta (las de `categoria_pos`/`categorias_tienda`, ej. bebidas, snacks, licores, servicios del hotel, alquileres…) con pestañas o filtros de categoría arriba, buscador y conteo por categoría.
- Tarjetas o filas compactas por producto: nombre, precio, stock con indicador de color sólido (sin stock / bajo / ok), y acciones claras (editar precio/stock, activar/desactivar).
- Avisar visualmente los productos con stock bajo o en cero (conecta con las alertas de stock) y mostrar el stock mínimo.
- Corregir los 8 productos que estaban sin categoría (ya corregido en la semilla) y revisar que las categorías del formulario tengan nombres entendibles para el personal.

## 9. Reponer stock en Tiendita y Cafetería: hoy no es claro (pedido del dueño, 2026-11-03)
El dueño preguntó "¿dónde se puede reponer stock en la cafetería y la tiendita? Eso también tiene que estar más claro".

Cómo es hoy (revisado en el código):
- No hay una acción "Reponer stock". Solo el admin puede cambiar el stock: Productos & Ventas → Catálogo de productos → lápiz del producto → `ProductoFormModal`, campo llamado **"Stock inicial"**. Al guardar **reemplaza** el número (no suma lo que llegó) y no deja registro de quién repuso, cuánto ni cuándo.
- `TiendaPOS.tsx` y `CafeteriaPOS.tsx` solo venden y muestran el stock; no permiten reponer. La recepcionista no puede reponer en ningún lado.
- "Almacén" es otro inventario (insumos de limpieza/lavandería), no el de los productos de venta; se presta a confusión.

A hacer:
- Botón claro **"Reponer stock" / "+ Entrada de mercadería"** en cada producto del catálogo y también accesible desde Tiendita y Cafetería (admin, y recepción si el dueño lo autoriza): se indica cuántas unidades llegaron y se **suman** al stock.
- Registrar cada reposición (producto, cantidad, quién, cuándo, proveedor/costo opcional) en un historial de movimientos de stock; mostrar "última reposición" en cada producto.
- Renombrar "Stock inicial" a "Stock actual" en la edición, o quitarlo de ahí para evitar pisar el número por error.
- Desde las alertas de stock bajo, un acceso directo a "Reponer".
- Conectar con "Compras e Insumos" si el dueño quiere registrar el gasto de la compra.

## 10. Tiendita: hallazgos de las pruebas de ventas por tipo de cliente (2026-11-03)
Se escribió `backend/tests/09_tiendita_ventas_por_cliente.test.mjs` (30 pruebas: cliente libre, frecuente y hospedado). Pasan 25; las 5 que fallaron son problemas reales:
1. **Limpieza y lavandería pueden registrar ventas** por la API (`POST /api/productos/ventas` no exige rol; la pantalla solo la ven admin/recepción). Debe ser solo admin y recepción.
2. **Cargar a una habitación sin huésped se acepta**: la venta queda "pendiente" sin reserva, no aparece en ninguna cuenta ni se cobra nunca (dinero perdido). Debe rechazarse.
3. **Cargar a una reserva ya cerrada (check-out) se acepta**: mismo problema. Solo reservas activas / fecha abierta.
4. **Liquidar la cuenta con Yape/Plin/Transferencia no exige el número de operación**, a diferencia de la venta normal.
5. **Check-out con consumo sin cobrar**: la deuda de la tiendita desaparece de pantalla y no se cobra. Hay que decidir con el dueño: avisar/bloquear el check-out hasta cobrar, o incluir el consumo en el cobro de salida.
Además, para el módulo de ventas (punto 8): el historial no muestra a qué cliente se vendió ni si ya se pagó; las ventas a clientes frecuentes no tienen descuento (solo la estancia), confirmar con el dueño si debe haberlo.

## 11. Lavandería: módulo más amigable, entendible y usable (pedido del dueño, 2026-11-03)
Pantalla: `frontend/src/pages/Lavanderia.tsx` (pestañas Registro diario / Inventario de lencería / Entregas semanales). El dueño dice que no se entiende bien y pide mejor distribución, iconos y facilidad de uso, "ya ve tu mejora".

Lo que confunde hoy (captura del 2026-11-03):
- El **Registro diario** es un formulario con tarjetas sueltas sin explicación: "Sábanas recibidas del nochero" es un campo vacío sin unidad ni ejemplo; "Tendido de almohadas completado (antes de las 11:00 am)" y "Agua verificada" son casillas pequeñas con iconos que no dicen nada (gota para "agua", luna para las almohadas).
- Tarjetas de distinto alto y mucho espacio vacío; "Notas / requerimientos" no dice para qué sirve ni a quién le llega.
- El subtítulo ("Registro diario, inventario de lencería y entrega de insumos") es técnico; no se sabe qué debe hacer la persona de lavandería al empezar el turno, ni si ya cumplió su registro de hoy.
- No hay estado visible ("Registro de hoy: pendiente / guardado a las 10:35"), ni historial de días anteriores.
- Las otras pestañas ("Inventario de lencería", "Entregas semanales") no explican qué contienen ni cómo se usan.

Direcciones:
- Convertir el registro diario en una **lista guiada de tareas del día** (checklist con iconos claros, textos cortos y la hora límite bien visible), con el campo de sábanas con unidad ("N.° de juegos de sábanas") y un ejemplo.
- Estado del día arriba: pendiente / guardado, quién y a qué hora; barra de avance de las tareas.
- Casillas grandes y táctiles (se usa en celular), botón de guardar fijo abajo, y mensaje de confirmación claro.
- Una frase de ayuda bajo el título de cada pestaña ("Aquí cuentas las sábanas que llegan…"), iconos coherentes (lencería, entrega, camión), y en Inventario/Entregas tarjetas por ítem con cantidad, mínimo y botones +/− claros.
- Alertas visibles (color sólido) cuando falte lencería o no se haya hecho el registro; resumen para el admin de lo registrado por lavandería.
- Revisar con la persona de lavandería (capacitación) qué hace realmente cada día para que el flujo coincida con su trabajo.

## 12. Almacén: colores de stock bajo claros y módulo entendible (pedido del dueño, 2026-11-03)
Pantalla: `frontend/src/pages/Almacen.tsx` (pestañas Stock / Distribución). El dueño pide que **se note claramente cuándo algo está bajo en stock**, evaluar toda la distribución y que sea fácil de usar y de enseñar en la capacitación.

Lo que se ve mal en la captura:
- Todos los insumos se ven igual: la cantidad en naranja/ámbar en todos (10.00, 500.00, 1200.00…) y el borde apenas cambia; **no hay diferencia visible entre "bien", "bajo" y "agotado"**. El mínimo está en letra gris diminuta ("unidades · mín. 2.00").
- Los números con dos decimales (10.00, 5.00) para cosas que se cuentan por unidad; confunde.
- El lápiz pequeño es la única forma de actualizar el stock: no queda claro cómo se registra que se usó o que llegó mercadería.
- Los mismos insumos se repiten por grupo ("Limpieza", "Recepción"…) y obliga a bajar mucho; hay una franja/aviso cortado arriba de la lista.
- El subtítulo "Stock de insumos y distribución a trabajadores" no explica qué hace cada pestaña.

Direcciones:
- **Semáforo con color sólido**: rojo = agotado/bajo el mínimo, ámbar = cerca del mínimo, verde = bien; en el borde, la cantidad y una etiqueta de texto ("BAJO", "AGOTADO") y una barra de nivel respecto al mínimo.
- Resumen arriba: "N insumos bajos · N agotados" con filtro "Solo los que hay que reponer" y ordenar primero lo más urgente.
- Botones claros **"+ Entrada"** y **"− Uso/Entrega"** por insumo (no solo el lápiz), con historial de movimientos; cantidades sin decimales cuando la unidad es entera.
- Agrupar por área en pestañas o filtros (Limpieza, Recepción, Lavandería…) en vez de una lista larguísima; buscador.
- Frase de ayuda bajo cada pestaña (Stock: "lo que hay en el almacén"; Distribución: "lo entregado a cada trabajador") y revisar el módulo completo para que sirva como guía en la capacitación.

## 13. Mantenimiento: presentación y scroll (pedido del dueño, 2026-11-03)
Pantalla: `frontend/src/pages/Mantenimiento.tsx` ("Mantenimiento mensual y anual por habitación"). El dueño dice que las habitaciones no se ven bonitas, que hay que hacer mucho scroll para llegar al final y pide mejorar toda la distribución de las actividades por habitación.

Lo que se ve mal en la captura:
- Banner "**400 tareas de mantenimiento pendientes o nunca registradas**": un número enorme que asusta y no ayuda a decidir qué hacer primero.
- El mapa de habitaciones son cuadros grandes y todos iguales (ámbar) con solo el número de habitación y un "16" sin explicar; no se entiende qué significa ni cuál habitación está peor. "Rojo = pendientes" pero todos aparecen del mismo color.
- Al elegir una habitación, sus ~16 tareas salen en tarjetas gigantes de tres por fila, cada una con "Pendiente / Mensual / Nunca registrada" y un botón grande "Marcar realizada" → hay que desplazarse muchísimo para ver todas.
- Los filtros (periodicidad, "Solo pendientes/vencidas") están debajo del mapa, lejos de la lista.

Direcciones:
- Mapa de habitaciones más compacto (por piso), con color sólido por estado (al día / por vencer / vencido) y el conteo con sentido ("16 pendientes"); o una **tabla/matriz habitaciones × tareas** que permita ver todo de un vistazo.
- Tareas por habitación en **lista compacta** (una fila por tarea: nombre, periodicidad, última vez, estado con color, botón "Hecha" pequeño) con casillas para marcar varias a la vez; agrupar por periodicidad (mensual / anual) y plegable.
- Filtros fijos arriba; resumen por prioridad ("Vencidas: X · Por vencer esta semana: Y") en vez del número total confuso; permitir marcar una tarea para todas las habitaciones de un piso de una vez.
- Reducir el scroll: panel lateral con el detalle de la habitación elegida, o rejilla de 2 columnas con scroll interno.

## 14. Reportes de Personal: hacerlo más entendible (pedido del dueño, 2026-11-03)
Pantalla: `frontend/src/pages/ReportesPersonal.tsx` (pestañas "Sesiones del día" / "Historial de limpieza"). El dueño dice que se pueden confundir los usuarios y pide mejor visualización.

Lo que confunde hoy: tres tarjetas gigantes casi vacías ("Monto generado — Recepción", "Habitaciones limpiadas — Limpieza", "Checklist completado — Lavandería") con un texto gris "Sin sesiones de … hoy"; una tabla "Sesiones registradas" cuyas columnas (Área, Turno, Ingresó, Última actividad, Rendimiento) no se explican, y el mensaje "Nadie inició sesión dentro de su horario de turno este día" no dice qué significa ni qué hacer. No se entiende qué mide cada reporte ni cómo se calcula el "rendimiento".

Direcciones: frase de ayuda bajo el título ("Aquí ves quién trabajó cada día, cuánto hizo y en qué horario"); tarjetas más compactas con el dato grande (S/, N.° de habitaciones, % de checklist) y comparación con el día anterior; estados vacíos amigables; tabla con un chip de color por turno/estado (a tiempo, tarde, sin registro), tooltip que explique "Rendimiento"; accesos rápidos (hoy, ayer, esta semana) además de las flechas de fecha; y enlazar con "Ver historial" desde Limpieza (punto 5).

## 15. Tarifas: entendible y claramente editable (pedido del dueño, 2026-11-03)
Pantalla: `frontend/src/pages/Tarifas.tsx` (pestañas "Por franja horaria" / "Por noche y temporada" / "Períodos especiales (por hora)").
- Hoy hay una sola línea gris ("Click en cualquier precio para editarlo · Enter para guardar · Esc para cancelar") y los precios parecen texto: **no se nota que son editables**. Las columnas Semana / Fiestas / Agosto aparecen vacías ("—") sin explicar qué son. Las franjas ("Hasta 12 pm", "Hasta 7 pm"…) no están desglosadas por horas.
- Hacer visible que se edita: celdas con aspecto de campo (borde, icono de lápiz al pasar el mouse, fondo distinto), botón claro "Editar precios", confirmación al guardar, y marcar las celdas vacías con "Agregar precio".
- El dueño pide **desglosar bien las horas** (le parece que va de "5 a 12" o similar) para que **la clienta pueda agregar y editar los precios** ella misma. Para lo que falta cargar: que lo agregue la clienta, o poner **precio referencial** marcado como "referencial (por confirmar)".

## 16. Tarifas por hora + lista de precios del hotel (PDF "precios hotel 19.08-2026.pdf") y horas adicionales
Pantalla actual: `frontend/src/components/tarifas/TarifasPorHora.tsx` / página "Tarifas por hora" (`/tarifas-horas-salida`): se elige tipo de habitación + hora de entrada y se agregan filas "hora de salida → precio" (tabla `tarifas_horas_salida`, hoy solo con la matriz de 22:00 a 05:00/11:00 para algunos tipos). El dueño preguntó "¿para qué es esto?" → **es la lista de precios por hora de entrada y salida**, la misma que viene en el PDF, pero está pensada para cargar fila por fila y no se entiende.

Contenido del PDF (leídas las páginas 1-5; **leer el resto cuando se implemente**): listas de precio por tipo de habitación y número de habitación:
- Matrimonial privada con ducha (201, 204, 303, 304, 306, 401, 403, 404, 405, 406): entradas 7:00, 8:00, 9:00, 10:00 y 11:00 AM; para cada una, precio según hora de salida (ej. 7:00→9:00 S/30; 7:00→12:00 S/35; 7:00→8:00 PM S/50; 7:00→11:00 AM del día siguiente S/60 "hasta mañana"; 9:00→11:00 AM S/30 … 9:00→11 AM mañana S/50; 10:00→12:00 S/30 … mañana S/50; 11:00→1:00 PM S/30 … mañana S/50). Algunas filas están resaltadas en amarillo (por confirmar con el dueño qué significa).
- Matrimonial privada con ducha 205 y 208 (más barata: ej. 7:00→9:00 S/25, mañana S/50; 9:00→11:00 S/20, mañana S/40).
- TV cable (202, 207, 301, 302, 307, 402, 407, 408): ej. 7:00→9:00 S/20, 7:00→1:00 PM S/30, mañana S/40; 9:00→11:00 S/20.
- Faltan por ver/cargar los demás tipos (simple, doble, matrimonial c/baño…): "los demás que los agregue la clienta, o poner un precio referencial".
- El PDF agrupa **por número de habitación**, no solo por tipo (hay dos tarifas distintas para "matrimonial privada con ducha"): decidir con el dueño si se maneja por grupo de habitaciones o por tipo.

Propuesta de diseño: **matriz editable** por grupo de habitaciones: filas = hora de entrada (7:00 a 11:00 y las nocturnas existentes), columnas = hora de salida, celdas con precio editable (vacía = "Agregar precio"), columna final "Hasta mañana 11:00"; precargar los precios del PDF, los demás tipos con precio referencial marcado; ver de un vistazo qué falta; importar/duplicar de un tipo a otro; y mostrar en cada reserva por horas el precio que sale de aquí.

**Horas adicionales** (hoja manuscrita del dueño, "cobro por horas adicionales" a 1, 2 y 3 horas): los precios ya están en la base (`tarifas_horas_extra`) y **coinciden exactamente con la hoja** (privada con ducha 10/15/25; solo baño 10/15/20; TV cable 5/10/15; simple 5/10/10; doble privada con baño y ducha 15/20/30; doble con TV cable 10/15/20) y se usan al cobrar horas extra en recepción, **pero no existe ninguna pantalla para verlos ni editarlos**. Hay que **agregar una sección "Horas adicionales" dentro del módulo de Tarifas** (tabla tipo × 1h/2h/3h, editable, con su API de edición) para que la clienta pueda cambiarlos.

## 17. Compras e Insumos: cronograma de pagos y un centro de notificaciones (pedido del dueño, 2026-11-03)
Pantalla: `frontend/src/pages/ComprasInsumos.tsx` (pestañas "Alertas de pago" / "Compras por frecuencia"). Hoy es una lista de servicios (Internet, DIRCETUR, Netflix, SUNAT, Agua, Luz, TV Cable…) con "Vence el día N · S/ —", una etiqueta de color ("Vence en 2 d.") y el botón "Marcar pagado"; el monto está vacío ("S/ —") y no se ve el panorama del mes.

Lo pedido:
- **Cronograma de fechas de pago en forma de calendario** (mes con los vencimientos marcados; clic en un día muestra qué hay que pagar), además de la lista ordenada por urgencia (vencido / esta semana / este mes), con el monto y el estado (pendiente, pagado) bien visibles.
- **Las notificaciones deben salir ahí**, y crear un **módulo propio "Mensajería / Notificaciones"** (hoy solo hay una campanita con un número): una bandeja con las notificaciones del sistema, **priorizando las urgentes** (pagos por vencer, stock agotado, limpieza sin hacer, tope de caja…) y un **filtro por tipo** (pagos, stock, limpieza, caja, comunicados, tareas…) y por estado (nuevas / leídas / resueltas), con buscador y botón "marcar como resuelta/leída".
- Mostrar el monto del servicio (editable) y el historial de pagos; recordatorios con anticipación configurable.

## 18. Presupuesto: sin tanto scroll, editable y claro a primera vista (pedido del dueño, 2026-11-03)
Pantalla: `frontend/src/pages/Presupuesto.tsx` (pestañas "Resumen" / "Gastos registrados", selector de mes). Hoy: una tarjeta "S/ 0.00 de S/ 0.00 presupuestado / Disponible total S/ 0.00" y una fila enorme por categoría (Pago del Personal, Servicios Básicos, Compras Hostal del Mes, Pago Bancos, Insumos Limpieza/Lavandería, Compras Sábanas, Focos y Otros…) que dice "Sin meta este mes" con un botón "Meta"; hay que desplazarse mucho y **a primera impresión no se entiende de qué trata**.

Lo pedido:
- Una **explicación breve arriba** ("Define cuánto planeas gastar este mes en cada rubro y compáralo con lo gastado") y ver todo **sin hacer scroll**: tabla/tarjetas compactas en cuadrícula de 2-3 columnas con meta, gastado, disponible y barra de progreso con color sólido (verde / ámbar / rojo según el consumo).
- **Poder agregar nuevas categorías de gasto** ("¿en qué más voy a gastar?") y **editar/renombrar/eliminar** las existentes, todo por el dueño; edición directa en la fila (sin abrir modales).
- Copiar la meta del mes anterior, totales por mes, comparación meta vs. gasto real, y que "Gastos registrados" permita agregar un gasto rápidamente.

## 19. Checklist: "Checklist de actividades" para TODO el personal, entendible y bonito (pedido del dueño, 2026-11-03)
Pantalla: `frontend/src/pages/RecepcionChecklist.tsx` ("Recepción — Checklist diario por turno y reportes semanales"). Hoy muestra cuatro tarjetas (Mañana, Tarde, Noche, Nochero), cada una con las mismas 5 tareas de recepción en recuadros grises sin casilla visible y un contador "0 / 5"; no se entiende cómo usarlo, no queda claro quién lo hace ni cuándo, y se ve poco cuidado.

Lo pedido:
- Renombrar el módulo a **"Checklist de actividades"** y abarcar a **todo el personal** (recepción, limpieza, lavandería, mantenimiento, administración), no solo recepción: una sección o pestaña por área/rol, y cada persona ve sus tareas del turno.
- **Integrar el cotejo/revisión que hace administración** (hoy está en Administración General → "checklist del administrador" y los ítems `admin_checklist_items`; también hay checklist de lavandería `lavanderia_checklist_items`): todo debe vivir en el Checklist, con el admin viendo el estado de cumplimiento de todos.
- **Mejorar interfaz y usabilidad**: casillas grandes y claras, tarea completada con color sólido y hora/quién la marcó, barra de avance por turno, solo el turno actual abierto por defecto (los demás plegados), una frase de ayuda arriba, y diseño más atractivo; que el admin pueda agregar/editar las tareas de cada área.
- Pestaña de reportes semanales con explicación y resumen de cumplimiento por persona/turno.

## 20. Limpieza: registrar la limpieza de una habitación en pocos toques + cuota y observaciones configurables (propuesta del curso Sistemas de Información, 2026-11-05)
Pantallas: `frontend/src/pages/Limpieza.tsx` (y `MiTurno.tsx` para la vista del personal) y `frontend/src/pages/Configuracion.tsx` (o una sección "Configuración de limpieza"). Sale de la práctica de laboratorio "Facilidad de uso y flexibilidad" (prototipos inicial → mejorado). **Revisar primero qué ya existe** en Limpieza / cuota de limpieza / turnos y adaptar, no duplicar.

Prototipo mejorado para el **personal de limpieza** (pantalla "Registrar limpieza de habitación"):
- Mostrar **solo las habitaciones asignadas a la trabajadora en su turno activo**, como tarjetas grandes con color sólido por estado (rojo = por limpiar, verde = limpia con la hora, gris = ocupada/no disponible) y leyenda arriba. Cada tarjeta: número grande, tipo y piso.
- **No pedir datos que el sistema ya sabe**: trabajadora, fecha, hora y turno se toman del usuario conectado y del servidor (mostrar "Turno mañana · 07:00–15:00 · fecha (registrado automáticamente)").
- Flujo de **dos acciones**: tocar la tarjeta → panel lateral "Habitación 305 · Matrimonial · Piso 3 · Check-out 08:30" con **estado final** en opciones grandes (Limpia / Limpia con observación / Requiere mantenimiento) → botón verde **"Marcar como limpia"** (nada de "Guardar").
- **Observaciones rápidas** como chips ("¿Encontró algún problema? (opcional)": Foco quemado, Falta toalla, Caño gotea, Control remoto, Otro…) en lugar de texto libre; "Otro…" abre un campo corto.
- **Validaciones**: bloquear habitaciones ocupadas (huésped sin check-out) con el motivo visible, impedir registrar dos veces la misma habitación en el turno, no permitir habitaciones no asignadas ni fuera de turno, y pedir confirmación antes de guardar "Requiere mantenimiento". Validar también en el backend.
- **Mensajes específicos**: "✓ Habitación 302 registrada como limpia – 10:42. Recepción fue notificada." y errores con la causa ("La habitación 305 no está asignada a tu turno").
- **Barra de avance de cuota** del turno arriba a la derecha ("Avance de cuota del turno 2 de 6").
- Al registrar: actualizar el mapa de habitaciones de recepción y enviar notificación a recepción (calendario/centro de notificaciones, ver punto 17). Las observaciones de mantenimiento van a Mantenimiento; las de reposición a Lavandería o Compras según el catálogo.
- Pensada para celular primero (el personal registra recorriendo los pisos).

Flexibilidad (pantalla **"Configuración de limpieza"**, solo admin):
- **Cuota de habitaciones por turno configurable**: tabla Turno / Horario / Cuota normal / Temporada alta (ej. Mañana 07:00–15:00: 6 y 7; Tarde 15:00–23:00: 5 y 6), "+ Agregar turno", e interruptor "Aplicar cuota de temporada alta" con rango de fechas. Guardado en BD (nada fijo en el código); el avance y los reportes se recalculan solos.
- **Catálogo de observaciones rápidas administrable**: Observación / Se envía a (Mantenimiento, Lavandería, Compras) / Activa (interruptor), "+ Agregar observación"; editar, desactivar o crear sin tocar el código.
- Aviso: "Los cambios se aplicarán desde el siguiente turno. El avance de cuota y los reportes se recalculan automáticamente." Botones Cancelar / Guardar cambios.

Estilo de referencia de los prototipos: barra superior azul oscuro (#1E3A5F) con logo "SM" en amarillo (#F2B134), barra lateral blanca con el ítem activo en azul, tarjetas blancas con borde suave; verde #22A06B, rojo #DC3545, gris #94A3B8 (colores sólidos también en modo oscuro, punto 2). Capturas: prototipo inicial / mejorado / configuración en el informe de la práctica (Practica_Laboratorio_SGH_Sol_de_Mayo_APA7.docx; versión final en PDF del 5 de noviembre). Prototipo en Figma: https://www.figma.com/design/xtkyzTZAnJZCdr2Z8T9iIn/Sin-t%C3%ADtulo?node-id=0-1&t=MIDE0oOsAWSzFYpz-1

## (siguientes mejoras que el dueño vaya indicando)

## Estabilidad y seguridad para la nube (2026-12-11) — HECHO
- Compresión de respuestas, API sin caché, límite de 1 MB por envío (413), freno general por IP (1200/min) además del freno de ingreso.
- Tiempo máximo por petición (30 s → aviso 503), cola limitada de la base y mensaje "sistema ocupado" si se satura; conexiones a MySQL con keep-alive y reciclaje.
- `/api/health/ready` (revisa la base) para monitor externo; registro de consultas lentas (>2 s); cierre ordenado con límite de 10 s.
- Socket.IO con tamaño máximo de mensaje y detección de equipos desconectados.
- Pantallas: `usePolling` (no consulta con la pestaña oculta, consulta al volver, variación aleatoria); Limpieza pasó de 5 s a 20 s con tiempo real de respaldo.
- Dependencias actualizadas con `npm audit fix` (Socket.IO y body-parser tenían fallos de denegación de servicio). Queda 1 aviso de Zod (requiere pasar a Zod 4, cambio grande); mitigado por el límite de 1 MB.
- Tema: **modo claro por defecto** (clave `hotel_theme_v2`; cada persona puede pasar a oscuro desde el menú).
- Pruebas nuevas `18_estabilidad_y_proteccion` (368/368). Guía de Plesk ampliada.

## Login nuevo y recuperar contraseña (2026-12-11) — HECHO
- Login rediseñado (referencia: tarjeta de cristal sobre fondo claro) con el logo del hotel (`frontend/public/logo-sol-de-mayo.webp`, fondo transparente), colores azul marino y dorado del logo, siempre en modo claro. Sin "Recordarme" ni ingreso con Google/Apple (no aplican a un sistema interno).
- "¿Olvidaste tu contraseña?": usuario + DNI → aviso al administrador → clave temporal (una sola vez) → la persona debe crear la suya al entrar. Sin correo.
- Cuentas: panel de solicitudes pendientes, botón "Generar clave temporal" también dentro de "Cambiar contraseña".
- Nuevo `POST /auth/cambiar-password` (cada quien cambia la suya). Migración `2026_recuperacion_password` (columna `debe_cambiar_password` + tabla `solicitudes_password`).
- Pruebas `19_recuperar_password` (377/377).
- Pendiente a futuro: recuperación por correo (requiere un servicio de envío, p. ej. SMTP del hosting) y usar el logo también en el menú lateral y los reportes PDF.

## Si el administrador olvida su contraseña (2026-12-11) — HECHO
- Código de 6 dígitos al correo de respaldo (`ADMIN_RECOVERY_EMAIL`, solo en el `.env`/variables del servidor, nunca en el repositorio): vence en 15 min, un solo uso, 5 intentos, se guarda cifrado. La clave actual no cambia hasta usar el código.
- Requiere configurar el SMTP del hosting (`SMTP_*`); sin eso el login avisa que el correo no está configurado y se usa otra salida.
- Otras salidas: otro administrador desde Cuentas, o `npm run admin:restablecer -- "clave"` (genera el UPDATE para phpMyAdmin).
- Migración `2026_codigos_recuperacion_admin`; pruebas `20_recuperar_admin_por_correo` (383/383).
- **Pendiente del dueño:** crear el buzón de correo en Plesk y poner los datos SMTP; sugerido tener un 2.º administrador.

## ✅ Checklist para el día que se suba a Plesk (se hace todo junto, al subir)
1. Crear un buzón de correo en Plesk y poner en las variables de entorno `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` y `ADMIN_RECOVERY_EMAIL` (sin esto, el código de recuperación del administrador no se envía).
2. Confirmar con la clienta los 5 precios por hora referenciales (TV cable 9:00→15:00 = 25 y 10:00→23:00 = 30; Simple 8:00→21/22/23 = 25).
3. Cambiar las claves de prueba (`admin123`, `recep123`, `limp123`) y registrar el DNI de cada persona en Cuentas.
4. Volver a generar el paquete con `scripts\empaquetar-produccion.ps1` y probarlo.
5. Crear un segundo administrador de confianza y registrar `/api/health/ready` en un monitor (por ejemplo UptimeRobot).

## Checklist: colores y caritas por avance (2026-12-11) — HECHO (sin commit)
- Resumen de hoy, productividad y turnos de recepción usan un semáforo con carita: rojo (sin empezar) · naranja (en proceso, menos de la mitad) · amarillo (casi listo, desde la mitad) · verde (completo). Estilo pastel de tarjetas con círculo de color, mancha en la esquina y leyenda arriba. Código: `estadoAvance()` en `RecepcionChecklist.tsx` (reutilizable para otras pantallas).
