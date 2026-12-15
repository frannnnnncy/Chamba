-- ============================================================================
-- Migración: agenda del administrador + registro del resumen diario por correo
--  · agenda_eventos: fechas que el administrador programa a mano (llegada de un
--    proveedor, reunión, vencimiento…). avisar_dias: NULL = sin correo,
--    0 = avisar el mismo día, N = avisar desde N días antes.
--  · avisos_correo_log: una fila por día en que ya se envió el resumen (evita repetirlo).
-- Seguro de ejecutar más de una vez (IF NOT EXISTS). No toca datos existentes.
-- ============================================================================

CREATE TABLE IF NOT EXISTS `agenda_eventos` (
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

CREATE TABLE IF NOT EXISTS `avisos_correo_log` (
  `fecha` date NOT NULL,
  `enviado_en` datetime NOT NULL DEFAULT current_timestamp(),
  `pagos` smallint(6) NOT NULL DEFAULT 0,
  `eventos` smallint(6) NOT NULL DEFAULT 0,
  PRIMARY KEY (`fecha`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
