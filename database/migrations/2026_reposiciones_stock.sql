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
