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

INSERT INTO limpieza_checklist_items (clave, etiqueta, orden)
SELECT * FROM (
  SELECT 'revisar_carrito' AS clave, 'Revisar el carrito de limpieza (productos y ropa)' AS etiqueta, 1 AS orden
  UNION ALL SELECT 'ordenar_cuarto_limpieza', 'Dejar ordenado el cuarto de limpieza', 2
  UNION ALL SELECT 'avisar_ropa_sucia', 'Llevar la ropa sucia a lavandería', 3
) t
WHERE NOT EXISTS (SELECT 1 FROM limpieza_checklist_items);
