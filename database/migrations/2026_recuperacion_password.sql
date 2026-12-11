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
