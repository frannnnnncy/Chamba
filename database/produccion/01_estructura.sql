-- ============================================================================
-- 01_estructura.sql — estructura de la base de datos del hotel (sin datos)
-- Importar PRIMERO, en una base de datos vacía (phpMyAdmin > Importar).
-- Incluye tablas, vistas y los disparadores (triggers) que usa el sistema.
-- ============================================================================


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `admin_checklist_diario` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `item_id` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `completado` tinyint(1) NOT NULL DEFAULT 0,
  `notas` varchar(255) DEFAULT NULL,
  `completado_por` int(11) DEFAULT NULL,
  `completado_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_item_fecha` (`item_id`,`fecha`),
  KEY `fk_acd_usuario` (`completado_por`),
  CONSTRAINT `fk_acd_item` FOREIGN KEY (`item_id`) REFERENCES `admin_checklist_items` (`id`),
  CONSTRAINT `fk_acd_usuario` FOREIGN KEY (`completado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `admin_checklist_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `clave` varchar(60) NOT NULL,
  `etiqueta` varchar(200) NOT NULL,
  `orden` int(11) NOT NULL DEFAULT 0,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `clave` (`clave`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `agenda_eventos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `titulo` varchar(120) NOT NULL,
  `fecha` date NOT NULL,
  `hora` time DEFAULT NULL,
  `nota` varchar(500) DEFAULT NULL,
  `avisar_dias` tinyint(4) DEFAULT NULL,
  `hecho` tinyint(1) NOT NULL DEFAULT 0,
  `creado_por` int(11) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_agenda_fecha` (`fecha`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `avisos_correo_log` (
  `fecha` date NOT NULL,
  `enviado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `pagos` smallint(6) NOT NULL DEFAULT 0,
  `eventos` smallint(6) NOT NULL DEFAULT 0,
  PRIMARY KEY (`fecha`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `almacen_distribucion` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `fecha` date NOT NULL,
  `usuario_id` int(11) NOT NULL,
  `stock_id` int(11) NOT NULL,
  `cantidad` decimal(10,2) NOT NULL,
  `nota` varchar(255) DEFAULT NULL,
  `lote` varchar(24) DEFAULT NULL,
  `entregado_por` int(11) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_dist_lote` (`lote`),
  KEY `fk_dist_stock` (`stock_id`),
  KEY `fk_dist_usuario` (`usuario_id`),
  KEY `fk_dist_entregado_por` (`entregado_por`),
  CONSTRAINT `fk_dist_entregado_por` FOREIGN KEY (`entregado_por`) REFERENCES `usuarios` (`id`),
  CONSTRAINT `fk_dist_stock` FOREIGN KEY (`stock_id`) REFERENCES `almacen_stock` (`id`),
  CONSTRAINT `fk_dist_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `almacen_stock` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `area` enum('limpieza','recepcion','lavanderia') NOT NULL,
  `nombre` varchar(100) NOT NULL,
  `unidad` varchar(20) NOT NULL,
  `cantidad_actual` decimal(10,2) NOT NULL DEFAULT 0.00,
  `umbral_minimo` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_almacen_stock` (`area`,`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `auditoria` (
  `id` bigint(20) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) DEFAULT NULL,
  `usuario_nombre` varchar(150) DEFAULT NULL,
  `accion` varchar(80) NOT NULL,
  `entidad` varchar(50) DEFAULT NULL,
  `entidad_id` int(11) DEFAULT NULL,
  `datos_antes` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`datos_antes`)),
  `datos_despues` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`datos_despues`)),
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `timestamp` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_auditoria_usuario` (`usuario_id`),
  KEY `idx_auditoria_accion` (`accion`),
  KEY `idx_auditoria_timestamp` (`timestamp`),
  CONSTRAINT `auditoria_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `bloqueos_sistema` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `turno_id` int(11) NOT NULL,
  `hora_bloqueo` time NOT NULL,
  `descripcion` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_bloqueo_turno` (`turno_id`),
  CONSTRAINT `fk_bloqueo_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `caja_apertura` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `turno_id` int(11) NOT NULL,
  `usuario_id` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `monto_esperado` decimal(10,2) NOT NULL,
  `monto_contado` decimal(10,2) NOT NULL,
  `conforme` tinyint(1) NOT NULL,
  `observaciones` varchar(500) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_apertura_turno_dia` (`turno_id`,`fecha`),
  KEY `fk_apertura_usuario` (`usuario_id`),
  CONSTRAINT `fk_apertura_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`),
  CONSTRAINT `fk_apertura_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `camas_habitacion` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `habitacion_id` int(11) NOT NULL,
  `tipo_cama` enum('individual','matrimonial','queen','king','litera_individual','litera_matrimonial','sofa_cama') NOT NULL,
  `cantidad` int(11) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  KEY `idx_camas_hab` (`habitacion_id`),
  CONSTRAINT `camas_habitacion_ibfk_1` FOREIGN KEY (`habitacion_id`) REFERENCES `habitaciones` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `categorias_tienda` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `value` varchar(30) NOT NULL,
  `label` varchar(50) NOT NULL,
  `orden` int(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `value` (`value`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cliente_incidentes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `cliente_id` int(11) NOT NULL,
  `tipo` enum('nota','incidente') NOT NULL DEFAULT 'nota',
  `descripcion` text NOT NULL,
  `creado_por` int(11) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `creado_por` (`creado_por`),
  KEY `idx_cliente_incidentes_cliente` (`cliente_id`),
  CONSTRAINT `cliente_incidentes_ibfk_1` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`) ON DELETE CASCADE,
  CONSTRAINT `cliente_incidentes_ibfk_2` FOREIGN KEY (`creado_por`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `clientes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tipo_documento` enum('DNI','CI','Pasaporte','Otros') NOT NULL DEFAULT 'DNI',
  `numero_documento` varchar(20) NOT NULL,
  `nombres` varchar(100) NOT NULL,
  `apellidos` varchar(100) NOT NULL,
  `fecha_nacimiento` date DEFAULT NULL,
  `nacionalidad` varchar(80) DEFAULT 'Peruana',
  `procedencia` varchar(150) DEFAULT NULL,
  `motivo_viaje` enum('turismo','negocios','salud','familia','transito','otro') DEFAULT 'turismo',
  `telefono` varchar(30) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  `direccion` varchar(255) DEFAULT NULL,
  `tipo_cliente` enum('frecuente','temporal') NOT NULL DEFAULT 'temporal',
  `descuento_monto` decimal(10,2) NOT NULL DEFAULT 5.00,
  `total_estancias` int(11) NOT NULL DEFAULT 0,
  `monto_total_gastado` decimal(12,2) NOT NULL DEFAULT 0.00,
  `fecha_ultima_estancia` date DEFAULT NULL,
  `notas` text DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_documento` (`tipo_documento`,`numero_documento`),
  KEY `idx_clientes_doc` (`numero_documento`),
  KEY `idx_clientes_nombre` (`apellidos`,`nombres`),
  KEY `idx_clientes_tipo` (`tipo_cliente`),
  FULLTEXT KEY `idx_clientes_busqueda` (`nombres`,`apellidos`,`numero_documento`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cobros` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `codigo` varchar(20) DEFAULT NULL,
  `cliente_id` int(11) DEFAULT NULL,
  `nombre_cliente` varchar(200) DEFAULT NULL,
  `reserva_id` int(11) DEFAULT NULL,
  `habitacion_id` int(11) DEFAULT NULL,
  `concepto` varchar(255) NOT NULL,
  `tipo_cobro` enum('venta_directa','servicio_extra','anticipo_reserva','devolucion') DEFAULT NULL,
  `monto` decimal(10,2) NOT NULL,
  `metodo_pago` enum('efectivo','tarjeta','yape','plin','transferencia','online') NOT NULL DEFAULT 'efectivo',
  `numero_operacion` varchar(50) DEFAULT NULL,
  `telefono_pago` varchar(20) DEFAULT NULL,
  `recepcionista_id` int(11) DEFAULT NULL,
  `notas` text DEFAULT NULL,
  `anulado` tinyint(1) DEFAULT 0,
  `motivo_anulacion` varchar(255) DEFAULT NULL,
  `fecha_anulacion` timestamp NULL DEFAULT NULL,
  `fecha` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `codigo` (`codigo`),
  KEY `habitacion_id` (`habitacion_id`),
  KEY `recepcionista_id` (`recepcionista_id`),
  KEY `idx_codigo` (`codigo`),
  KEY `idx_fecha` (`fecha`),
  KEY `idx_cliente` (`cliente_id`),
  KEY `idx_reserva` (`reserva_id`),
  KEY `idx_metodo` (`metodo_pago`),
  KEY `idx_anulado` (`anulado`),
  CONSTRAINT `cobros_ibfk_1` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`) ON DELETE SET NULL,
  CONSTRAINT `cobros_ibfk_2` FOREIGN KEY (`reserva_id`) REFERENCES `reservas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `cobros_ibfk_3` FOREIGN KEY (`habitacion_id`) REFERENCES `habitaciones` (`id`) ON DELETE SET NULL,
  CONSTRAINT `cobros_ibfk_4` FOREIGN KEY (`recepcionista_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'NO_ZERO_IN_DATE,NO_ZERO_DATE,NO_ENGINE_SUBSTITUTION' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50003 TRIGGER cobros_before_insert

BEFORE INSERT ON cobros

FOR EACH ROW

BEGIN

  IF NEW.codigo IS NULL OR NEW.codigo = '' THEN

    SET NEW.codigo = CONCAT(

      'COB-',

      YEAR(NOW()),

      '-',

      LPAD(

        (SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(codigo, '-', -1) AS UNSIGNED)), 0) + 1

         FROM cobros

         WHERE codigo LIKE CONCAT('COB-', YEAR(NOW()), '-%')),

        5,

        '0'

      )

    );

  END IF;

END */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cobros_hora_extra` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `reserva_id` int(11) NOT NULL,
  `modalidad` enum('horas','dia_entero','manual') NOT NULL DEFAULT 'horas',
  `horas_extra` tinyint(4) NOT NULL,
  `dias` smallint(6) DEFAULT NULL,
  `monto` decimal(10,2) NOT NULL,
  `cobrado` tinyint(1) NOT NULL,
  `cobro_id` int(11) DEFAULT NULL,
  `justificacion` text NOT NULL,
  `registrado_por` int(11) NOT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_che_reserva` (`reserva_id`),
  KEY `fk_che_usuario` (`registrado_por`),
  CONSTRAINT `fk_che_reserva` FOREIGN KEY (`reserva_id`) REFERENCES `reservas` (`id`),
  CONSTRAINT `fk_che_usuario` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `compras_frecuencia` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `descripcion` varchar(150) NOT NULL,
  `cantidad` decimal(10,2) NOT NULL,
  `unidad` varchar(30) NOT NULL,
  `precio` decimal(10,2) DEFAULT NULL,
  `frecuencia` enum('dias_5','2x_semana','mensual','semestral','anual') NOT NULL,
  `categoria` enum('insumos_limpieza','papeleria','gas','recepcion','otros') NOT NULL DEFAULT 'otros',
  `stock_id` int(11) DEFAULT NULL,
  `ultima_compra` date DEFAULT NULL,
  `proxima_alerta` date DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `comunicados` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `titulo` varchar(150) NOT NULL,
  `mensaje` text NOT NULL,
  `fecha_desde` datetime NOT NULL,
  `fecha_hasta` datetime DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `creado_por` int(11) NOT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_comunicados_usuario` (`creado_por`),
  CONSTRAINT `fk_comunicados_usuario` FOREIGN KEY (`creado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `comunicados_destinatarios` (
  `comunicado_id` int(11) NOT NULL,
  `rol` enum('admin','recepcionista','limpieza','lavanderia','todos') NOT NULL,
  PRIMARY KEY (`comunicado_id`,`rol`),
  CONSTRAINT `fk_comunicados_destinatarios_comunicado` FOREIGN KEY (`comunicado_id`) REFERENCES `comunicados` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `configuracion_hotel` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `clave` varchar(100) NOT NULL,
  `valor` text DEFAULT NULL,
  `tipo` enum('string','number','boolean','json') NOT NULL DEFAULT 'string',
  `descripcion` varchar(255) DEFAULT NULL,
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `clave` (`clave`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cuadro1_checklist` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `habitacion_id` int(11) NOT NULL,
  `turno_id` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `toallas_ok` tinyint(1) NOT NULL DEFAULT 0,
  `netflix_ok` tinyint(1) NOT NULL DEFAULT 0,
  `controles_tv_ok` tinyint(1) NOT NULL DEFAULT 0,
  `desempolvado_tv_ok` tinyint(1) NOT NULL DEFAULT 0,
  `observaciones` varchar(500) DEFAULT NULL,
  `realizado_por` int(11) NOT NULL,
  `realizado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `validado_por` int(11) DEFAULT NULL,
  `validado_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_c1` (`habitacion_id`,`turno_id`,`fecha`),
  KEY `fk_c1_turno` (`turno_id`),
  KEY `fk_c1_realizado_por` (`realizado_por`),
  KEY `fk_c1_validado_por` (`validado_por`),
  CONSTRAINT `fk_c1_habitacion` FOREIGN KEY (`habitacion_id`) REFERENCES `habitaciones` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_c1_realizado_por` FOREIGN KEY (`realizado_por`) REFERENCES `usuarios` (`id`),
  CONSTRAINT `fk_c1_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_c1_validado_por` FOREIGN KEY (`validado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cuadro1_reporte_lenceria` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `turno_id` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `cantidad_sabanas` int(11) NOT NULL DEFAULT 0,
  `cantidad_toallas` int(11) NOT NULL DEFAULT 0,
  `cantidad_frazadas` int(11) NOT NULL DEFAULT 0,
  `cantidad_colchas` int(11) NOT NULL DEFAULT 0,
  `observaciones` varchar(500) DEFAULT NULL,
  `registrado_por` int(11) NOT NULL,
  `registrado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_reporte_lenceria` (`turno_id`,`fecha`),
  KEY `fk_rl_registrado_por` (`registrado_por`),
  CONSTRAINT `fk_rl_registrado_por` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id`),
  CONSTRAINT `fk_rl_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cuadro2_activaciones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `turno_id` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `cantidad_limpiadas` int(11) NOT NULL,
  `cantidad_objetivo` int(11) NOT NULL,
  `observaciones` varchar(500) DEFAULT NULL,
  `resuelto` tinyint(1) NOT NULL DEFAULT 0,
  `resuelto_en` datetime DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cuadro2_turno_dia` (`turno_id`,`fecha`),
  CONSTRAINT `fk_cuadro2_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `cuota_limpieza` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `turno_id` int(11) NOT NULL,
  `cantidad_objetivo` int(11) NOT NULL,
  `hora_reporte_limite` time NOT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cuota_turno` (`turno_id`),
  CONSTRAINT `fk_cuota_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `habitaciones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `numero` varchar(10) NOT NULL,
  `piso` int(11) NOT NULL,
  `tipo` enum('matrimonial_privada_ducha','matrimonial_bano','tv_cable','simple','doble_privada','doble_tv_cable') NOT NULL,
  `capacidad` int(11) NOT NULL DEFAULT 1,
  `bano_privado` tinyint(1) NOT NULL DEFAULT 1,
  `tiene_ducha` tinyint(1) NOT NULL DEFAULT 1,
  `bano_con_jacuzzi` tinyint(1) NOT NULL DEFAULT 0,
  `tiene_tv` tinyint(1) NOT NULL DEFAULT 0,
  `tiene_control_remoto` tinyint(1) NOT NULL DEFAULT 0,
  `tiene_cable_tv` tinyint(1) NOT NULL DEFAULT 0,
  `tiene_wifi` tinyint(1) NOT NULL DEFAULT 1,
  `tiene_calefaccion` tinyint(1) NOT NULL DEFAULT 0,
  `tiene_ventana` tinyint(1) NOT NULL DEFAULT 1,
  `tiene_balcon` tinyint(1) NOT NULL DEFAULT 0,
  `estado_ocupacion` enum('disponible','ocupada','reservada','fuera_de_servicio') NOT NULL DEFAULT 'disponible',
  `estado_limpieza` enum('limpia','sucia','en_limpieza','limpieza_pendiente_validacion') NOT NULL DEFAULT 'limpia',
  `precio_base_noche` decimal(10,2) NOT NULL DEFAULT 0.00,
  `notas` text DEFAULT NULL,
  `imagen_url` varchar(500) DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `cantidad_frazadas` tinyint(4) DEFAULT NULL,
  `cantidad_veladores` tinyint(4) DEFAULT NULL,
  `cantidad_tachos` tinyint(4) DEFAULT NULL,
  `tiene_ropero` tinyint(1) NOT NULL DEFAULT 0,
  `color_colcha` varchar(50) DEFAULT NULL,
  `detalle_frazadas` varchar(150) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `numero` (`numero`),
  KEY `idx_hab_estado_ocup` (`estado_ocupacion`),
  KEY `idx_hab_estado_limp` (`estado_limpieza`),
  KEY `idx_hab_piso` (`piso`),
  KEY `idx_hab_tipo` (`tipo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `insumos_entregados` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `reserva_id` int(11) NOT NULL,
  `tipo_insumo` enum('toalla','jabon','papel_higienico') NOT NULL,
  `cantidad` int(11) NOT NULL DEFAULT 1,
  `fecha_entrega` datetime NOT NULL DEFAULT current_timestamp(),
  `entregado_por_usuario_id` int(11) DEFAULT NULL,
  `notas` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `entregado_por_usuario_id` (`entregado_por_usuario_id`),
  KEY `idx_insumos_reserva` (`reserva_id`),
  CONSTRAINT `insumos_entregados_ibfk_1` FOREIGN KEY (`reserva_id`) REFERENCES `reservas` (`id`) ON DELETE CASCADE,
  CONSTRAINT `insumos_entregados_ibfk_2` FOREIGN KEY (`entregado_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lavanderia_checklist_diario` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `turno_id` int(11) NOT NULL,
  `item_id` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `completado` tinyint(1) NOT NULL DEFAULT 0,
  `notas` varchar(255) DEFAULT NULL,
  `completado_por` int(11) DEFAULT NULL,
  `completado_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_turno_item_fecha` (`turno_id`,`item_id`,`fecha`),
  KEY `fk_lcd_item` (`item_id`),
  KEY `fk_lcd_usuario` (`completado_por`),
  CONSTRAINT `fk_lcd_item` FOREIGN KEY (`item_id`) REFERENCES `lavanderia_checklist_items` (`id`),
  CONSTRAINT `fk_lcd_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`),
  CONSTRAINT `fk_lcd_usuario` FOREIGN KEY (`completado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lavanderia_checklist_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `clave` varchar(60) NOT NULL,
  `etiqueta` varchar(200) NOT NULL,
  `orden` int(11) NOT NULL DEFAULT 0,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `clave` (`clave`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lavanderia_entrega_insumos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `fecha` date NOT NULL,
  `detergente_kg` decimal(5,2) DEFAULT NULL,
  `jabon_und` int(11) DEFAULT NULL,
  `dawny_und` int(11) DEFAULT NULL,
  `cloro_und` int(11) DEFAULT NULL,
  `ayudin_ml` int(11) DEFAULT NULL,
  `entregado_a` int(11) NOT NULL,
  `entregado_por` int(11) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_lav_entrega_a` (`entregado_a`),
  KEY `fk_lav_entrega_por` (`entregado_por`),
  CONSTRAINT `fk_lav_entrega_a` FOREIGN KEY (`entregado_a`) REFERENCES `usuarios` (`id`),
  CONSTRAINT `fk_lav_entrega_por` FOREIGN KEY (`entregado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lavanderia_lenceria` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `categoria` enum('sabana','almohada','frazada','colcha','cubrecolchon','protector_almohada','toalla') NOT NULL,
  `tamano` varchar(20) DEFAULT NULL,
  `descripcion` varchar(150) NOT NULL,
  `cantidad` int(11) NOT NULL,
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `lavanderia_registro_diario` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `fecha` date NOT NULL,
  `sabanas_recibidas_nochero` int(11) DEFAULT NULL,
  `tendido_completado` tinyint(1) NOT NULL DEFAULT 0,
  `hora_tendido` time DEFAULT NULL,
  `agua_verificada` tinyint(1) NOT NULL DEFAULT 0,
  `notas` varchar(500) DEFAULT NULL,
  `registrado_por` int(11) NOT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_lav_reg_dia` (`fecha`),
  KEY `fk_lav_reg_usuario` (`registrado_por`),
  CONSTRAINT `fk_lav_reg_usuario` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `limpieza_registros` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `habitacion_id` int(11) NOT NULL,
  `reserva_previa_id` int(11) DEFAULT NULL,
  `empleado_limpieza_id` int(11) DEFAULT NULL,
  `recepcionista_validador_id` int(11) DEFAULT NULL,
  `turno` enum('mañana','tarde','noche') DEFAULT NULL,
  `estado` enum('pendiente','en_progreso','completada_por_limpieza','validada_por_recepcion','rechazada') NOT NULL DEFAULT 'pendiente',
  `fecha_creacion` datetime NOT NULL DEFAULT current_timestamp(),
  `fecha_inicio_limpieza` datetime DEFAULT NULL,
  `fecha_fin_limpieza` datetime DEFAULT NULL,
  `fecha_validacion` datetime DEFAULT NULL,
  `fecha_rechazo` datetime DEFAULT NULL,
  `notas_limpieza` text DEFAULT NULL,
  `notas_validacion` text DEFAULT NULL,
  `motivo_rechazo` text DEFAULT NULL,
  `duracion_minutos` int(11) GENERATED ALWAYS AS (timestampdiff(MINUTE,`fecha_inicio_limpieza`,`fecha_fin_limpieza`)) VIRTUAL,
  PRIMARY KEY (`id`),
  KEY `reserva_previa_id` (`reserva_previa_id`),
  KEY `recepcionista_validador_id` (`recepcionista_validador_id`),
  KEY `idx_limpieza_estado` (`estado`),
  KEY `idx_limpieza_empleado` (`empleado_limpieza_id`),
  KEY `idx_limpieza_hab` (`habitacion_id`),
  KEY `idx_limpieza_fecha` (`fecha_creacion`),
  KEY `idx_limpieza_turno` (`turno`),
  CONSTRAINT `limpieza_registros_ibfk_1` FOREIGN KEY (`habitacion_id`) REFERENCES `habitaciones` (`id`) ON DELETE CASCADE,
  CONSTRAINT `limpieza_registros_ibfk_2` FOREIGN KEY (`reserva_previa_id`) REFERENCES `reservas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `limpieza_registros_ibfk_3` FOREIGN KEY (`empleado_limpieza_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL,
  CONSTRAINT `limpieza_registros_ibfk_4` FOREIGN KEY (`recepcionista_validador_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'NO_AUTO_VALUE_ON_ZERO' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50003 TRIGGER tr_limpieza_actualiza_habitacion
AFTER UPDATE ON limpieza_registros
FOR EACH ROW
BEGIN
  IF NEW.estado = 'en_progreso' AND OLD.estado <> 'en_progreso' THEN
    UPDATE habitaciones
    SET estado_limpieza = 'en_limpieza'
    WHERE id = NEW.habitacion_id;
  END IF;

  IF NEW.estado = 'completada_por_limpieza'
     AND OLD.estado <> 'completada_por_limpieza' THEN
    UPDATE habitaciones
    SET estado_limpieza = 'limpieza_pendiente_validacion'
    WHERE id = NEW.habitacion_id;
  END IF;

  IF NEW.estado = 'validada_por_recepcion'
     AND OLD.estado <> 'validada_por_recepcion' THEN
    UPDATE habitaciones
    SET estado_limpieza = 'limpia'
    WHERE id = NEW.habitacion_id;
  END IF;
END */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `mantenimiento_asignaciones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `habitacion_id` int(11) NOT NULL,
  `tarea_id` int(11) NOT NULL,
  `asignado_a` int(11) NOT NULL,
  `asignado_por` int(11) DEFAULT NULL,
  `fecha_asignada` date NOT NULL DEFAULT curdate(),
  `notas` varchar(255) DEFAULT NULL,
  `completada` tinyint(1) NOT NULL DEFAULT 0,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_masig_habitacion` (`habitacion_id`),
  KEY `fk_masig_tarea` (`tarea_id`),
  KEY `fk_masig_asignado_a` (`asignado_a`),
  KEY `fk_masig_asignado_por` (`asignado_por`),
  CONSTRAINT `fk_masig_asignado_a` FOREIGN KEY (`asignado_a`) REFERENCES `usuarios` (`id`),
  CONSTRAINT `fk_masig_asignado_por` FOREIGN KEY (`asignado_por`) REFERENCES `usuarios` (`id`),
  CONSTRAINT `fk_masig_habitacion` FOREIGN KEY (`habitacion_id`) REFERENCES `habitaciones` (`id`),
  CONSTRAINT `fk_masig_tarea` FOREIGN KEY (`tarea_id`) REFERENCES `mantenimiento_tareas` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `mantenimiento_registro` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `habitacion_id` int(11) NOT NULL,
  `tarea_id` int(11) NOT NULL,
  `fecha_realizado` date NOT NULL,
  `fecha_proxima` date NOT NULL,
  `realizado_por` int(11) DEFAULT NULL,
  `notas` varchar(500) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_mant_habitacion` (`habitacion_id`),
  KEY `fk_mant_tarea` (`tarea_id`),
  KEY `fk_mant_usuario` (`realizado_por`),
  CONSTRAINT `fk_mant_habitacion` FOREIGN KEY (`habitacion_id`) REFERENCES `habitaciones` (`id`),
  CONSTRAINT `fk_mant_tarea` FOREIGN KEY (`tarea_id`) REFERENCES `mantenimiento_tareas` (`id`),
  CONSTRAINT `fk_mant_usuario` FOREIGN KEY (`realizado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `mantenimiento_tareas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `periodicidad` enum('mensual','semestral','anual') NOT NULL,
  `descripcion` varchar(255) DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `mobiliario_habitacion` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `habitacion_id` int(11) NOT NULL,
  `tipo_item` enum('tv','closet','mesa','silla','velador','escritorio','sofa','espejo','cortina','caja_fuerte','frigobar','lampara','colchon','sabanas','frazada','colcha','almohada','aforo','colgador','tacho_basura','alfombra','repisa','otro') NOT NULL,
  `cantidad` int(11) NOT NULL DEFAULT 1,
  `estado` enum('bueno','danado','faltante') NOT NULL DEFAULT 'bueno',
  `notas` varchar(255) DEFAULT NULL,
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_mobiliario_habitacion` (`habitacion_id`),
  CONSTRAINT `fk_mobiliario_habitacion` FOREIGN KEY (`habitacion_id`) REFERENCES `habitaciones` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `notificaciones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `destinatario_rol` enum('admin','recepcionista','limpieza','todos') NOT NULL,
  `destinatario_usuario_id` int(11) DEFAULT NULL,
  `tipo` varchar(50) NOT NULL,
  `titulo` varchar(150) NOT NULL,
  `mensaje` text DEFAULT NULL,
  `data_extra` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`data_extra`)),
  `leida` tinyint(1) NOT NULL DEFAULT 0,
  `fecha_lectura` datetime DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_notif_destinatario` (`destinatario_usuario_id`,`leida`),
  KEY `idx_notif_rol` (`destinatario_rol`,`leida`),
  CONSTRAINT `notificaciones_ibfk_1` FOREIGN KEY (`destinatario_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `notificaciones_sistema` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tipo` enum('stock_bajo','pago_por_vencer','checklist_pendiente','lavanderia','almacen','otro') NOT NULL,
  `titulo` varchar(150) NOT NULL,
  `mensaje` varchar(500) NOT NULL,
  `prioridad` enum('info','advertencia','critica') NOT NULL DEFAULT 'info',
  `entidad_tabla` varchar(50) DEFAULT NULL,
  `entidad_id` int(11) DEFAULT NULL,
  `resuelta` tinyint(1) NOT NULL DEFAULT 0,
  `resuelta_en` datetime DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_notif_entidad` (`tipo`,`entidad_tabla`,`entidad_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `objetos_perdidos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `reserva_id` int(11) DEFAULT NULL,
  `habitacion_id` int(11) DEFAULT NULL,
  `descripcion` varchar(255) NOT NULL,
  `ubicacion` varchar(150) DEFAULT NULL,
  `fecha_encontrado` date NOT NULL,
  `reportado_por_usuario_id` int(11) DEFAULT NULL,
  `estado` enum('en_custodia','devuelto','desechado') NOT NULL DEFAULT 'en_custodia',
  `notas` text DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `reserva_id` (`reserva_id`),
  KEY `habitacion_id` (`habitacion_id`),
  KEY `reportado_por_usuario_id` (`reportado_por_usuario_id`),
  CONSTRAINT `objetos_perdidos_ibfk_1` FOREIGN KEY (`reserva_id`) REFERENCES `reservas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `objetos_perdidos_ibfk_2` FOREIGN KEY (`habitacion_id`) REFERENCES `habitaciones` (`id`) ON DELETE SET NULL,
  CONSTRAINT `objetos_perdidos_ibfk_3` FOREIGN KEY (`reportado_por_usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `pagos_recurrentes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(80) NOT NULL,
  `dia_del_mes` tinyint(4) NOT NULL,
  `monto_estimado` decimal(10,2) DEFAULT NULL,
  `dias_antelacion_alerta` tinyint(4) NOT NULL DEFAULT 3,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `notas` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `pagos_recurrentes_registro` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `pago_id` int(11) NOT NULL,
  `mes_anio` varchar(7) NOT NULL,
  `fecha_pago` date NOT NULL,
  `monto_pagado` decimal(10,2) DEFAULT NULL,
  `registrado_por` int(11) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_pago_mes` (`pago_id`,`mes_anio`),
  KEY `fk_pagoreg_usuario` (`registrado_por`),
  CONSTRAINT `fk_pagoreg_pago` FOREIGN KEY (`pago_id`) REFERENCES `pagos_recurrentes` (`id`),
  CONSTRAINT `fk_pagoreg_usuario` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `pagos_trabajadores_config` (
  `usuario_id` int(11) NOT NULL,
  `unidad` enum('horas','dias','meses') NOT NULL DEFAULT 'meses',
  `intervalo` int(11) DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`usuario_id`),
  CONSTRAINT `fk_pagos_trabajadores_config_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `pagos_trabajadores_registro` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `tipo` enum('regular','horas','dia') NOT NULL DEFAULT 'regular',
  `horas_trabajadas` decimal(5,2) DEFAULT NULL,
  `dias_trabajados` decimal(5,2) DEFAULT NULL,
  `fecha_pago` date NOT NULL,
  `monto_pagado` decimal(10,2) NOT NULL,
  `notas` varchar(255) DEFAULT NULL,
  `registrado_por` int(11) NOT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_pagos_trabajadores_registro_usuario` (`usuario_id`),
  KEY `fk_pagos_trabajadores_registro_registrador` (`registrado_por`),
  CONSTRAINT `fk_pagos_trabajadores_registro_registrador` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id`),
  CONSTRAINT `fk_pagos_trabajadores_registro_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `periodos_especiales` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `tipo` enum('semana','fiestas','agosto','personalizado') NOT NULL,
  `fecha_inicio` date NOT NULL,
  `fecha_fin` date NOT NULL,
  `recargo_monto` decimal(10,2) NOT NULL DEFAULT 0.00,
  `hora_desde` time DEFAULT NULL,
  `hora_hasta` time DEFAULT NULL,
  `activo` tinyint(1) DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `personal_asignacion_turno` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `turno_id` int(11) NOT NULL,
  `dia_semana` enum('lunes','martes','miercoles','jueves','viernes','sabado','domingo') DEFAULT NULL,
  `es_titular` tinyint(1) NOT NULL DEFAULT 1,
  `observaciones` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `fk_pat_usuario` (`usuario_id`),
  KEY `fk_pat_turno` (`turno_id`),
  CONSTRAINT `fk_pat_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_pat_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `presupuesto_categorias` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(60) NOT NULL,
  `orden` int(11) NOT NULL DEFAULT 0,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `presupuesto_gastos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `categoria_id` int(11) NOT NULL,
  `concepto` varchar(150) NOT NULL,
  `monto` decimal(10,2) NOT NULL,
  `fecha` date NOT NULL,
  `registrado_por` int(11) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `fk_gasto_usuario` (`registrado_por`),
  KEY `idx_gastos_categoria_fecha` (`categoria_id`,`fecha`),
  CONSTRAINT `fk_gasto_categoria` FOREIGN KEY (`categoria_id`) REFERENCES `presupuesto_categorias` (`id`),
  CONSTRAINT `fk_gasto_usuario` FOREIGN KEY (`registrado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `presupuesto_metas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `categoria_id` int(11) NOT NULL,
  `mes_anio` varchar(7) NOT NULL,
  `monto_objetivo` decimal(10,2) NOT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_meta_categoria_mes` (`categoria_id`,`mes_anio`),
  CONSTRAINT `fk_meta_categoria` FOREIGN KEY (`categoria_id`) REFERENCES `presupuesto_categorias` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `productos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(100) NOT NULL,
  `categoria` enum('alquiler','consumible','servicio','surtido','otro') NOT NULL DEFAULT 'otro',
  `precio` decimal(10,2) NOT NULL,
  `stock` int(11) DEFAULT NULL,
  `stock_minimo` int(11) NOT NULL DEFAULT 5,
  `unidad_medida` varchar(20) NOT NULL DEFAULT 'unidad',
  `descripcion` text DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `categoria_pos` varchar(30) NOT NULL DEFAULT 'otros',
  `contenido` varchar(30) DEFAULT NULL,
  `precio_compra` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `recepcion_checklist_diario` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `turno_id` int(11) NOT NULL,
  `item_id` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `completado` tinyint(1) NOT NULL DEFAULT 0,
  `notas` varchar(255) DEFAULT NULL,
  `completado_por` int(11) DEFAULT NULL,
  `completado_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_turno_item_fecha` (`turno_id`,`item_id`,`fecha`),
  KEY `fk_rcd_item` (`item_id`),
  KEY `fk_rcd_usuario` (`completado_por`),
  CONSTRAINT `fk_rcd_item` FOREIGN KEY (`item_id`) REFERENCES `recepcion_checklist_items` (`id`),
  CONSTRAINT `fk_rcd_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`),
  CONSTRAINT `fk_rcd_usuario` FOREIGN KEY (`completado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `recepcion_checklist_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `clave` varchar(60) NOT NULL,
  `etiqueta` varchar(150) NOT NULL,
  `orden` int(11) NOT NULL DEFAULT 0,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `clave` (`clave`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `recepcion_reportes_semanales` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `turno_id` int(11) NOT NULL,
  `semana_inicio` date NOT NULL,
  `observaciones` text DEFAULT NULL,
  `creado_por` int(11) NOT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_usuario_semana` (`usuario_id`,`semana_inicio`),
  KEY `fk_rrs_turno` (`turno_id`),
  KEY `fk_rrs_admin` (`creado_por`),
  CONSTRAINT `fk_rrs_admin` FOREIGN KEY (`creado_por`) REFERENCES `usuarios` (`id`),
  CONSTRAINT `fk_rrs_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`),
  CONSTRAINT `fk_rrs_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `reserva_acompanantes` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `reserva_id` int(11) NOT NULL,
  `nombres` varchar(100) NOT NULL,
  `apellidos` varchar(100) NOT NULL,
  `es_menor_edad` tinyint(1) NOT NULL DEFAULT 0,
  `edad` int(11) DEFAULT NULL,
  `tipo_documento` enum('DNI','CI','Pasaporte','Otros') DEFAULT NULL,
  `numero_documento` varchar(20) DEFAULT NULL,
  `notas` text DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_acomp_reserva` (`reserva_id`),
  CONSTRAINT `reserva_acompanantes_ibfk_1` FOREIGN KEY (`reserva_id`) REFERENCES `reservas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `reservas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `codigo` varchar(20) NOT NULL,
  `cliente_id` int(11) NOT NULL,
  `habitacion_id` int(11) NOT NULL,
  `recepcionista_id` int(11) NOT NULL,
  `fecha_check_in` datetime NOT NULL,
  `fecha_check_out` datetime DEFAULT NULL,
  `fecha_check_out_real` datetime DEFAULT NULL,
  `noches` int(11) DEFAULT NULL,
  `horas` int(11) DEFAULT NULL,
  `tipo_estancia` enum('por_horas','por_noche','fecha_abierta') NOT NULL DEFAULT 'por_noche',
  `precio_total` decimal(10,2) NOT NULL DEFAULT 0.00,
  `monto_pagado` decimal(10,2) NOT NULL DEFAULT 0.00,
  `descuento_aplicado` decimal(10,2) DEFAULT 0.00,
  `estado_pago` enum('pagado','pendiente','parcial','reembolsado') NOT NULL DEFAULT 'pendiente',
  `metodo_pago` enum('efectivo','tarjeta','transferencia','yape','plin','online') DEFAULT NULL,
  `numero_operacion` varchar(50) DEFAULT NULL,
  `telefono_pago` varchar(20) DEFAULT NULL,
  `codigo_pago_online` varchar(50) DEFAULT NULL,
  `estado` enum('activa','check_out','cancelada','fecha_abierta','no_show') NOT NULL DEFAULT 'activa',
  `origen` enum('presencial','telefono','web','booking','otro') NOT NULL DEFAULT 'presencial',
  `notas` text DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `codigo` (`codigo`),
  KEY `recepcionista_id` (`recepcionista_id`),
  KEY `idx_reservas_cliente` (`cliente_id`),
  KEY `idx_reservas_hab` (`habitacion_id`),
  KEY `idx_reservas_fechas` (`fecha_check_in`,`fecha_check_out`),
  KEY `idx_reservas_estado` (`estado`),
  CONSTRAINT `reservas_ibfk_1` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`),
  CONSTRAINT `reservas_ibfk_2` FOREIGN KEY (`habitacion_id`) REFERENCES `habitaciones` (`id`),
  CONSTRAINT `reservas_ibfk_3` FOREIGN KEY (`recepcionista_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'NO_AUTO_VALUE_ON_ZERO' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50003 TRIGGER tr_reserva_checkout_crea_limpieza
AFTER UPDATE ON reservas
FOR EACH ROW
BEGIN
  IF NEW.estado = 'check_out' AND OLD.estado <> 'check_out' THEN
    INSERT INTO limpieza_registros (habitacion_id, reserva_previa_id, estado)
    VALUES (NEW.habitacion_id, NEW.id, 'pendiente');

    UPDATE habitaciones
    SET estado_ocupacion = 'disponible',
        estado_limpieza = 'sucia'
    WHERE id = NEW.habitacion_id;
  END IF;
END */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!50003 SET @saved_cs_client      = @@character_set_client */ ;
/*!50003 SET @saved_cs_results     = @@character_set_results */ ;
/*!50003 SET @saved_col_connection = @@collation_connection */ ;
/*!50003 SET character_set_client  = utf8mb4 */ ;
/*!50003 SET character_set_results = utf8mb4 */ ;
/*!50003 SET collation_connection  = utf8mb4_unicode_ci */ ;
/*!50003 SET @saved_sql_mode       = @@sql_mode */ ;
/*!50003 SET sql_mode              = 'NO_AUTO_VALUE_ON_ZERO' */ ;
DELIMITER ;;
/*!50003 CREATE*/ /*!50003 TRIGGER tr_reserva_actualiza_cliente
AFTER UPDATE ON reservas
FOR EACH ROW
BEGIN
  IF NEW.estado = 'check_out' AND OLD.estado <> 'check_out' THEN
    UPDATE clientes
    SET total_estancias = total_estancias + 1,
        monto_total_gastado = monto_total_gastado + NEW.monto_pagado,
        fecha_ultima_estancia = DATE(NEW.fecha_check_out_real)
    WHERE id = NEW.cliente_id;

    
    UPDATE clientes
    SET tipo_cliente = 'frecuente',
        descuento_monto = COALESCE((
          SELECT CAST(valor AS DECIMAL(10,2))
          FROM configuracion_hotel
          WHERE clave = 'descuento_frecuente_monto'
          LIMIT 1
        ), 5.00)
    WHERE id = NEW.cliente_id
      AND total_estancias >= (
        SELECT CAST(valor AS UNSIGNED)
        FROM configuracion_hotel
        WHERE clave = 'estancias_para_frecuente'
        LIMIT 1
      )
      AND tipo_cliente = 'temporal';
  END IF;
END */;;
DELIMITER ;
/*!50003 SET sql_mode              = @saved_sql_mode */ ;
/*!50003 SET character_set_client  = @saved_cs_client */ ;
/*!50003 SET character_set_results = @saved_cs_results */ ;
/*!50003 SET collation_connection  = @saved_col_connection */ ;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `sesiones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `refresh_token` varchar(500) NOT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `user_agent` varchar(255) DEFAULT NULL,
  `expira_en` datetime NOT NULL,
  `revocada` tinyint(1) NOT NULL DEFAULT 0,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `refresh_token` (`refresh_token`),
  KEY `idx_sesiones_usuario` (`usuario_id`),
  KEY `idx_sesiones_token` (`refresh_token`),
  CONSTRAINT `sesiones_ibfk_1` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `tarifas_franjas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(80) NOT NULL,
  `hora_inicio` time NOT NULL,
  `hora_fin` time NOT NULL,
  `tipo_habitacion` enum('matrimonial_privada_ducha','matrimonial_bano','tv_cable','simple','doble_privada','doble_tv_cable','todas') NOT NULL DEFAULT 'todas',
  `precio` decimal(10,2) DEFAULT NULL,
  `dia_semana` enum('lunes','martes','miercoles','jueves','viernes','sabado','domingo') DEFAULT NULL,
  `vigente_desde` date DEFAULT NULL,
  `vigente_hasta` date DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_tarifas_horario` (`hora_inicio`,`hora_fin`),
  KEY `idx_tarifas_tipo` (`tipo_habitacion`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `tarifas_horas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tipo_habitacion` varchar(50) NOT NULL,
  `franja` enum('hasta_12','hasta_19','hasta_22','madrugada') NOT NULL,
  `precio_normal` decimal(10,2) NOT NULL,
  `precio_semana` decimal(10,2) DEFAULT NULL,
  `precio_fiestas` decimal(10,2) DEFAULT NULL,
  `precio_agosto` decimal(10,2) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `tipo_habitacion` (`tipo_habitacion`,`franja`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `tarifas_horas_extra` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tipo_habitacion` varchar(50) NOT NULL,
  `horas_extra` tinyint(4) NOT NULL,
  `precio` decimal(10,2) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tipo_horas` (`tipo_habitacion`,`horas_extra`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `tarifas_horas_salida` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tipo_habitacion` enum('matrimonial_privada_ducha','matrimonial_bano','tv_cable','simple','doble_privada','doble_tv_cable') NOT NULL,
  `hora_entrada` time NOT NULL,
  `hora_salida` time NOT NULL,
  `cruza_dia` tinyint(1) NOT NULL DEFAULT 0,
  `precio` decimal(10,2) NOT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tipo_entrada_salida_dia` (`tipo_habitacion`,`hora_entrada`,`hora_salida`,`cruza_dia`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `tarifas_matriz` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tipo_habitacion` enum('matrimonial_privada_ducha','matrimonial_bano','tv_cable','simple','doble_privada','doble_tv_cable') NOT NULL,
  `turno` enum('noche','manana','tarde1','tarde2') NOT NULL,
  `hora_checkin` time NOT NULL,
  `checkout_tipo` enum('hora','hasta_manana') NOT NULL,
  `hora_checkout` time DEFAULT NULL,
  `precio` decimal(6,2) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tarifa` (`tipo_habitacion`,`turno`,`hora_checkin`,`checkout_tipo`,`hora_checkout`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `tarifas_noche_temporada` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `temporada_id` int(11) NOT NULL,
  `tipo_habitacion` enum('matrimonial_privada_ducha','matrimonial_bano','tv_cable','simple','doble_privada','doble_tv_cable') NOT NULL,
  `precio` decimal(10,2) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_temp_tipo` (`temporada_id`,`tipo_habitacion`),
  CONSTRAINT `tarifas_noche_temporada_ibfk_1` FOREIGN KEY (`temporada_id`) REFERENCES `temporadas` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `temporadas` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nombre` varchar(80) NOT NULL,
  `tipo` enum('regular','fiestas_patrias','ano_nuevo','semana_santa','temporada_alta','otro') NOT NULL DEFAULT 'otro',
  `fecha_inicio` date NOT NULL,
  `fecha_fin` date NOT NULL,
  `multiplicador_precio` decimal(4,2) DEFAULT 1.00,
  `notas` text DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `nombre` (`nombre`),
  KEY `idx_temp_fechas` (`fecha_inicio`,`fecha_fin`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `toallas_alquiler` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `cantidad` int(11) NOT NULL DEFAULT 1,
  `monto_cobrado` decimal(10,2) NOT NULL DEFAULT 0.00,
  `nombre_cliente` varchar(150) DEFAULT NULL,
  `reserva_id` int(11) DEFAULT NULL,
  `recepcionista_id` int(11) NOT NULL,
  `estado` enum('prestada','devuelta') NOT NULL DEFAULT 'prestada',
  `notas` text DEFAULT NULL,
  `fecha_prestamo` datetime NOT NULL DEFAULT current_timestamp(),
  `fecha_devolucion` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `reserva_id` (`reserva_id`),
  KEY `recepcionista_id` (`recepcionista_id`),
  KEY `idx_toallas_estado` (`estado`),
  KEY `idx_toallas_fecha` (`fecha_prestamo`),
  CONSTRAINT `toallas_alquiler_ibfk_1` FOREIGN KEY (`reserva_id`) REFERENCES `reservas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `toallas_alquiler_ibfk_2` FOREIGN KEY (`recepcionista_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `turno_observaciones_diarias` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `area` enum('recepcion','limpieza','lavanderia') NOT NULL,
  `turno_id` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `notas` text DEFAULT NULL,
  `actualizado_por` int(11) DEFAULT NULL,
  `actualizado_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_area_turno_fecha` (`area`,`turno_id`,`fecha`),
  KEY `fk_tod_turno` (`turno_id`),
  KEY `fk_tod_usuario` (`actualizado_por`),
  CONSTRAINT `fk_tod_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`),
  CONSTRAINT `fk_tod_usuario` FOREIGN KEY (`actualizado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `turno_sesiones` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `turno_id` int(11) NOT NULL,
  `area` varchar(20) NOT NULL,
  `fecha` date NOT NULL,
  `hora_login` datetime NOT NULL,
  `hora_ultima_actividad` datetime NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_usuario_turno_fecha` (`usuario_id`,`turno_id`,`fecha`),
  KEY `fk_ts_turno` (`turno_id`),
  CONSTRAINT `fk_ts_turno` FOREIGN KEY (`turno_id`) REFERENCES `turnos` (`id`),
  CONSTRAINT `fk_ts_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `turnos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `area` enum('recepcion','limpieza','lavanderia') NOT NULL,
  `nombre` varchar(50) NOT NULL,
  `hora_inicio` time NOT NULL,
  `hora_fin` time NOT NULL,
  `orden` tinyint(4) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_turno` (`area`,`nombre`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `turnos_limpieza` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `fecha` date NOT NULL,
  `turno` enum('mañana','tarde','noche') NOT NULL,
  `encargado_id` int(11) NOT NULL,
  `hora_inicio` datetime DEFAULT NULL,
  `hora_fin` datetime DEFAULT NULL,
  `total_habitaciones_asignadas` int(11) DEFAULT 0,
  `total_habitaciones_limpiadas` int(11) DEFAULT 0,
  `notas` text DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_turno_fecha` (`fecha`,`turno`,`encargado_id`),
  KEY `encargado_id` (`encargado_id`),
  KEY `idx_turnos_fecha` (`fecha`),
  CONSTRAINT `turnos_limpieza_ibfk_1` FOREIGN KEY (`encargado_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `usuarios` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `username` varchar(50) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `nombres` varchar(100) NOT NULL,
  `apellidos` varchar(100) NOT NULL,
  `dni` varchar(20) DEFAULT NULL,
  `email` varchar(150) DEFAULT NULL,
  `telefono` varchar(30) DEFAULT NULL,
  `rol` enum('admin','recepcionista','limpieza','lavanderia') NOT NULL,
  `rol_secundario` enum('recepcionista','limpieza','lavanderia') DEFAULT NULL,
  `turno` enum('mañana','tarde','noche','rotativo') DEFAULT NULL,
  `hora_inicio_turno` time DEFAULT NULL,
  `hora_fin_turno` time DEFAULT NULL,
  `salario` decimal(10,2) DEFAULT NULL,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  `ultimo_login` datetime DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `actualizado_en` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `username` (`username`),
  UNIQUE KEY `dni` (`dni`),
  UNIQUE KEY `email` (`email`),
  KEY `idx_usuarios_rol` (`rol`),
  KEY `idx_usuarios_activo` (`activo`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `ventas_productos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `reserva_id` int(11) DEFAULT NULL,
  `producto_id` int(11) NOT NULL,
  `cantidad` int(11) NOT NULL DEFAULT 1,
  `precio_unitario` decimal(10,2) NOT NULL,
  `subtotal` decimal(10,2) GENERATED ALWAYS AS (`cantidad` * `precio_unitario`) STORED,
  `vendido_por_usuario_id` int(11) NOT NULL,
  `metodo_pago` enum('efectivo','tarjeta','yape','plin','transferencia','pendiente') NOT NULL DEFAULT 'efectivo',
  `numero_operacion` varchar(50) DEFAULT NULL,
  `telefono_pago` varchar(20) DEFAULT NULL,
  `fecha_venta` datetime NOT NULL DEFAULT current_timestamp(),
  `notas` text DEFAULT NULL,
  `cliente_id` int(11) DEFAULT NULL,
  `pagado` tinyint(1) NOT NULL DEFAULT 1,
  `pagado_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `producto_id` (`producto_id`),
  KEY `vendido_por_usuario_id` (`vendido_por_usuario_id`),
  KEY `idx_ventas_reserva` (`reserva_id`),
  KEY `idx_ventas_fecha` (`fecha_venta`),
  KEY `fk_venta_cliente` (`cliente_id`),
  CONSTRAINT `fk_venta_cliente` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`id`) ON DELETE SET NULL,
  CONSTRAINT `ventas_productos_ibfk_1` FOREIGN KEY (`reserva_id`) REFERENCES `reservas` (`id`) ON DELETE SET NULL,
  CONSTRAINT `ventas_productos_ibfk_2` FOREIGN KEY (`producto_id`) REFERENCES `productos` (`id`),
  CONSTRAINT `ventas_productos_ibfk_3` FOREIGN KEY (`vendido_por_usuario_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8;
/*!50001 CREATE VIEW `vista_clientes_frecuentes` AS SELECT
 1 AS `id`,
  1 AS `tipo_documento`,
  1 AS `numero_documento`,
  1 AS `nombres`,
  1 AS `apellidos`,
  1 AS `fecha_nacimiento`,
  1 AS `nacionalidad`,
  1 AS `procedencia`,
  1 AS `motivo_viaje`,
  1 AS `telefono`,
  1 AS `email`,
  1 AS `direccion`,
  1 AS `tipo_cliente`,
  1 AS `descuento_monto`,
  1 AS `total_estancias`,
  1 AS `monto_total_gastado`,
  1 AS `fecha_ultima_estancia`,
  1 AS `notas`,
  1 AS `activo`,
  1 AS `creado_en`,
  1 AS `actualizado_en`,
  1 AS `total_reservas`,
  1 AS `ultima_visita` */;
SET character_set_client = @saved_cs_client;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8;
/*!50001 CREATE VIEW `vista_dashboard_modulos` AS SELECT
 1 AS `hab_disponibles`,
  1 AS `hab_ocupadas`,
  1 AS `hab_reservadas`,
  1 AS `hab_por_limpiar`,
  1 AS `hab_en_limpieza`,
  1 AS `hab_pendiente_validacion`,
  1 AS `clientes_frecuentes`,
  1 AS `reservas_activas` */;
SET character_set_client = @saved_cs_client;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8;
/*!50001 CREATE VIEW `vista_habitaciones_completa` AS SELECT
 1 AS `id`,
  1 AS `numero`,
  1 AS `piso`,
  1 AS `tipo`,
  1 AS `capacidad`,
  1 AS `bano_privado`,
  1 AS `tiene_ducha`,
  1 AS `bano_con_jacuzzi`,
  1 AS `tiene_tv`,
  1 AS `tiene_control_remoto`,
  1 AS `tiene_cable_tv`,
  1 AS `tiene_wifi`,
  1 AS `tiene_calefaccion`,
  1 AS `tiene_ventana`,
  1 AS `tiene_balcon`,
  1 AS `estado_ocupacion`,
  1 AS `estado_limpieza`,
  1 AS `precio_base_noche`,
  1 AS `notas`,
  1 AS `imagen_url`,
  1 AS `activo`,
  1 AS `creado_en`,
  1 AS `actualizado_en`,
  1 AS `tipo_descripcion`,
  1 AS `resumen_camas`,
  1 AS `reservas_activas` */;
SET character_set_client = @saved_cs_client;
SET @saved_cs_client     = @@character_set_client;
SET character_set_client = utf8;
/*!50001 CREATE VIEW `vista_limpieza_por_empleado` AS SELECT
 1 AS `empleado_id`,
  1 AS `empleado_nombre`,
  1 AS `fecha`,
  1 AS `turno`,
  1 AS `habitaciones_limpiadas`,
  1 AS `promedio_minutos` */;
SET character_set_client = @saved_cs_client;
/*!50001 DROP VIEW IF EXISTS `vista_clientes_frecuentes`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = cp850 */;
/*!50001 SET character_set_results     = cp850 */;
/*!50001 SET collation_connection      = cp850_general_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `vista_clientes_frecuentes` AS select `c`.`id` AS `id`,`c`.`tipo_documento` AS `tipo_documento`,`c`.`numero_documento` AS `numero_documento`,`c`.`nombres` AS `nombres`,`c`.`apellidos` AS `apellidos`,`c`.`fecha_nacimiento` AS `fecha_nacimiento`,`c`.`nacionalidad` AS `nacionalidad`,`c`.`procedencia` AS `procedencia`,`c`.`motivo_viaje` AS `motivo_viaje`,`c`.`telefono` AS `telefono`,`c`.`email` AS `email`,`c`.`direccion` AS `direccion`,`c`.`tipo_cliente` AS `tipo_cliente`,`c`.`descuento_monto` AS `descuento_monto`,`c`.`total_estancias` AS `total_estancias`,`c`.`monto_total_gastado` AS `monto_total_gastado`,`c`.`fecha_ultima_estancia` AS `fecha_ultima_estancia`,`c`.`notas` AS `notas`,`c`.`activo` AS `activo`,`c`.`creado_en` AS `creado_en`,`c`.`actualizado_en` AS `actualizado_en`,(select count(0) from `reservas` `r` where `r`.`cliente_id` = `c`.`id`) AS `total_reservas`,(select max(`r`.`fecha_check_in`) from `reservas` `r` where `r`.`cliente_id` = `c`.`id`) AS `ultima_visita` from `clientes` `c` where `c`.`tipo_cliente` = 'frecuente' */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!50001 DROP VIEW IF EXISTS `vista_dashboard_modulos`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_unicode_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `vista_dashboard_modulos` AS select (select count(0) from `habitaciones` where `habitaciones`.`estado_ocupacion` = 'disponible' and `habitaciones`.`estado_limpieza` = 'limpia' and `habitaciones`.`activo` = 1) AS `hab_disponibles`,(select count(0) from `habitaciones` where `habitaciones`.`estado_ocupacion` = 'ocupada' and `habitaciones`.`activo` = 1) AS `hab_ocupadas`,(select count(0) from `habitaciones` where `habitaciones`.`estado_ocupacion` = 'reservada' and `habitaciones`.`activo` = 1) AS `hab_reservadas`,(select count(0) from `habitaciones` where `habitaciones`.`estado_limpieza` = 'sucia' and `habitaciones`.`activo` = 1) AS `hab_por_limpiar`,(select count(0) from `habitaciones` where `habitaciones`.`estado_limpieza` = 'en_limpieza' and `habitaciones`.`activo` = 1) AS `hab_en_limpieza`,(select count(0) from `habitaciones` where `habitaciones`.`estado_limpieza` = 'limpieza_pendiente_validacion' and `habitaciones`.`activo` = 1) AS `hab_pendiente_validacion`,(select count(0) from `clientes` where `clientes`.`tipo_cliente` = 'frecuente' and `clientes`.`activo` = 1) AS `clientes_frecuentes`,(select count(0) from `reservas` where `reservas`.`estado` = 'activa') AS `reservas_activas` */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!50001 DROP VIEW IF EXISTS `vista_habitaciones_completa`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_unicode_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `vista_habitaciones_completa` AS select `h`.`id` AS `id`,`h`.`numero` AS `numero`,`h`.`piso` AS `piso`,`h`.`tipo` AS `tipo`,`h`.`capacidad` AS `capacidad`,`h`.`bano_privado` AS `bano_privado`,`h`.`tiene_ducha` AS `tiene_ducha`,`h`.`bano_con_jacuzzi` AS `bano_con_jacuzzi`,`h`.`tiene_tv` AS `tiene_tv`,`h`.`tiene_control_remoto` AS `tiene_control_remoto`,`h`.`tiene_cable_tv` AS `tiene_cable_tv`,`h`.`tiene_wifi` AS `tiene_wifi`,`h`.`tiene_calefaccion` AS `tiene_calefaccion`,`h`.`tiene_ventana` AS `tiene_ventana`,`h`.`tiene_balcon` AS `tiene_balcon`,`h`.`estado_ocupacion` AS `estado_ocupacion`,`h`.`estado_limpieza` AS `estado_limpieza`,`h`.`precio_base_noche` AS `precio_base_noche`,`h`.`notas` AS `notas`,`h`.`imagen_url` AS `imagen_url`,`h`.`activo` AS `activo`,`h`.`creado_en` AS `creado_en`,`h`.`actualizado_en` AS `actualizado_en`,case `h`.`tipo` when 'matrimonial_privada_ducha' then 'Matrimonial privada c/n ducha y baño' when 'matrimonial_bano' then 'Matrimonial solo c/n baño' when 'tv_cable' then 'TV cable' when 'simple' then 'Simple' when 'doble_privada' then 'Doble privada baño y ducha' when 'doble_tv_cable' then 'Doble c/n TV cable' end AS `tipo_descripcion`,coalesce((select group_concat(concat(`c`.`cantidad`,' ',`c`.`tipo_cama`) separator ', ') from `camas_habitacion` `c` where `c`.`habitacion_id` = `h`.`id`),'Sin camas') AS `resumen_camas`,(select count(0) from `reservas` `r` where `r`.`habitacion_id` = `h`.`id` and `r`.`estado` = 'activa') AS `reservas_activas` from `habitaciones` `h` */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!50001 DROP VIEW IF EXISTS `vista_limpieza_por_empleado`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_unicode_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 SQL SECURITY INVOKER */
/*!50001 VIEW `vista_limpieza_por_empleado` AS select `u`.`id` AS `empleado_id`,concat(`u`.`nombres`,' ',`u`.`apellidos`) AS `empleado_nombre`,cast(`lr`.`fecha_fin_limpieza` as date) AS `fecha`,`lr`.`turno` AS `turno`,count(0) AS `habitaciones_limpiadas`,avg(timestampdiff(MINUTE,`lr`.`fecha_inicio_limpieza`,`lr`.`fecha_fin_limpieza`)) AS `promedio_minutos` from (`limpieza_registros` `lr` join `usuarios` `u` on(`u`.`id` = `lr`.`empleado_limpieza_id`)) where `lr`.`estado` in ('completada_por_limpieza','validada_por_recepcion') group by `u`.`id`,cast(`lr`.`fecha_fin_limpieza` as date),`lr`.`turno` */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;


-- Historial de reposiciones de stock (ver migrations/2026_reposiciones_stock.sql)
-- Historial de reposiciones de stock de los productos de venta (Tiendita / Cafetería):
-- cada vez que llega mercadería se SUMA al stock y queda registrado quién, cuánto y cuándo.
CREATE TABLE IF NOT EXISTS `reposiciones_stock` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `producto_id` int(11) NOT NULL,
  `cantidad` int(11) NOT NULL,
  `stock_antes` int(11) NOT NULL,
  `stock_despues` int(11) NOT NULL,
  `usuario_id` int(11) NOT NULL,
  `nota` varchar(255) DEFAULT NULL,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_repo_producto_fecha` (`producto_id`,`creado_en`),
  CONSTRAINT `fk_repo_producto` FOREIGN KEY (`producto_id`) REFERENCES `productos` (`id`),
  CONSTRAINT `fk_repo_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Limpieza: registro rápido, asignaciones y observaciones (ver migrations/2026_limpieza_registro_rapido.sql)
-- Limpieza: registrar la limpieza de una habitación en pocos toques + cuota y observaciones configurables
-- (punto 20 de MEJORAS-PENDIENTES.md). Se puede volver a correr sin problema.

-- 1) Los turnos pueden desactivarse (sin borrarlos) y la cuota tiene un valor para temporada alta
ALTER TABLE turnos ADD COLUMN activo TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE cuota_limpieza ADD COLUMN cantidad_temporada_alta INT(11) NULL DEFAULT NULL;

-- 2) El registro de limpieza guarda en qué turno se hizo y con qué estado final
ALTER TABLE limpieza_registros ADD COLUMN turno_id INT(11) NULL DEFAULT NULL;
ALTER TABLE limpieza_registros ADD COLUMN estado_final ENUM('limpia','limpia_con_observacion','requiere_mantenimiento') NULL DEFAULT NULL;

-- 3) Habitaciones asignadas a un turno (y opcionalmente a una trabajadora) cada día
CREATE TABLE IF NOT EXISTS limpieza_asignaciones (
  id INT(11) NOT NULL AUTO_INCREMENT,
  fecha DATE NOT NULL,
  turno_id INT(11) NOT NULL,
  habitacion_id INT(11) NOT NULL,
  usuario_id INT(11) NULL DEFAULT NULL,
  creado_por INT(11) NULL DEFAULT NULL,
  creado_en DATETIME NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (id),
  UNIQUE KEY uq_asignacion_dia (fecha, turno_id, habitacion_id),
  KEY idx_asignacion_usuario (fecha, usuario_id),
  CONSTRAINT fk_asig_turno FOREIGN KEY (turno_id) REFERENCES turnos (id) ON DELETE CASCADE,
  CONSTRAINT fk_asig_habitacion FOREIGN KEY (habitacion_id) REFERENCES habitaciones (id) ON DELETE CASCADE,
  CONSTRAINT fk_asig_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios (id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4) Catálogo de observaciones rápidas (lo administra el admin) y lo que se envió a cada área
CREATE TABLE IF NOT EXISTS limpieza_obs_catalogo (
  id INT(11) NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(60) NOT NULL,
  destino ENUM('mantenimiento','lavanderia','compras') NOT NULL,
  activa TINYINT(1) NOT NULL DEFAULT 1,
  orden INT(11) NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uq_obs_nombre_destino (nombre, destino)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS limpieza_obs_enviadas (
  id INT(11) NOT NULL AUTO_INCREMENT,
  registro_id INT(11) NULL DEFAULT NULL,
  habitacion_id INT(11) NOT NULL,
  catalogo_id INT(11) NULL DEFAULT NULL,
  texto VARCHAR(120) NOT NULL,
  destino ENUM('mantenimiento','lavanderia','compras') NOT NULL,
  prioridad ENUM('normal','urgente') NOT NULL DEFAULT 'normal',
  creado_por INT(11) NULL DEFAULT NULL,
  creado_en DATETIME NOT NULL DEFAULT current_timestamp(),
  atendida TINYINT(1) NOT NULL DEFAULT 0,
  atendida_en DATETIME NULL DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_obs_destino (destino, atendida),
  CONSTRAINT fk_obs_habitacion FOREIGN KEY (habitacion_id) REFERENCES habitaciones (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- Actividades del día del personal de LIMPIEZA (además de limpiar habitaciones): el administrador
-- las agrega, renombra o quita; el personal las ve y las marca; todo queda con quién y a qué hora.
CREATE TABLE IF NOT EXISTS `limpieza_checklist_items` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `clave` varchar(60) NOT NULL,
  `etiqueta` varchar(200) NOT NULL,
  `orden` int(11) NOT NULL DEFAULT 0,
  `activo` tinyint(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_limpieza_item_clave` (`clave`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `limpieza_checklist_diario` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `item_id` int(11) NOT NULL,
  `fecha` date NOT NULL,
  `completado` tinyint(1) NOT NULL DEFAULT 0,
  `completado_por` int(11) DEFAULT NULL,
  `completado_en` datetime DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_limpieza_item_fecha` (`item_id`,`fecha`),
  KEY `fk_lcheck_usuario` (`completado_por`),
  CONSTRAINT `fk_lcheck_item` FOREIGN KEY (`item_id`) REFERENCES `limpieza_checklist_items` (`id`),
  CONSTRAINT `fk_lcheck_usuario` FOREIGN KEY (`completado_por`) REFERENCES `usuarios` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- Recuperación de contraseña SIN correo: la persona pide el restablecimiento (usuario + DNI),
-- el administrador recibe el aviso y le genera una clave temporal que debe cambiar al entrar.
ALTER TABLE usuarios ADD COLUMN IF NOT EXISTS debe_cambiar_password TINYINT(1) NOT NULL DEFAULT 0 AFTER password_hash;

CREATE TABLE IF NOT EXISTS `solicitudes_password` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `estado` enum('pendiente','atendida','descartada') NOT NULL DEFAULT 'pendiente',
  `solicitado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `atendido_en` datetime DEFAULT NULL,
  `atendido_por` int(11) DEFAULT NULL,
  `ip` varchar(45) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sol_pass_usuario_estado` (`usuario_id`,`estado`),
  CONSTRAINT `fk_sol_pass_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Recuperación de la contraseña del ADMINISTRADOR por correo de respaldo: se envía un código de
-- 6 dígitos (vence en 15 minutos, un solo uso, máximo 5 intentos). Se guarda cifrado, nunca el código.
CREATE TABLE IF NOT EXISTS `codigos_recuperacion` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `usuario_id` int(11) NOT NULL,
  `codigo_hash` varchar(255) NOT NULL,
  `expira_en` datetime NOT NULL,
  `intentos` tinyint(4) NOT NULL DEFAULT 0,
  `usado` tinyint(1) NOT NULL DEFAULT 0,
  `creado_en` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_cod_rec_usuario` (`usuario_id`,`usado`),
  CONSTRAINT `fk_cod_rec_usuario` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
