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
