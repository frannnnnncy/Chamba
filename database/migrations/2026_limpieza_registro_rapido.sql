-- Limpieza: registrar la limpieza de una habitación en pocos toques + cuota y observaciones configurables
-- (punto 20 de MEJORAS-PENDIENTES.md). Se puede volver a correr sin problema.

-- 1) Los turnos pueden desactivarse (sin borrarlos) y la cuota tiene un valor para temporada alta
ALTER TABLE turnos ADD COLUMN IF NOT EXISTS activo TINYINT(1) NOT NULL DEFAULT 1;
ALTER TABLE cuota_limpieza ADD COLUMN IF NOT EXISTS cantidad_temporada_alta INT(11) NULL DEFAULT NULL;

-- 2) El registro de limpieza guarda en qué turno se hizo y con qué estado final
ALTER TABLE limpieza_registros ADD COLUMN IF NOT EXISTS turno_id INT(11) NULL DEFAULT NULL;
ALTER TABLE limpieza_registros ADD COLUMN IF NOT EXISTS estado_final ENUM('limpia','limpia_con_observacion','requiere_mantenimiento') NULL DEFAULT NULL;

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

-- 5) Datos iniciales
-- (Los turnos de limpieza son los que el hotel configura en Limpieza → Configuración; no se crean turnos de ejemplo.)

-- Observaciones rápidas (chips) y el área a la que se envía cada una
INSERT IGNORE INTO limpieza_obs_catalogo (nombre, destino, orden) VALUES
  ('Foco quemado', 'mantenimiento', 1),
  ('Control remoto', 'mantenimiento', 2),
  ('Caño gotea', 'mantenimiento', 3),
  ('Falta toalla', 'lavanderia', 4),
  ('Falta papel higiénico', 'compras', 5);

-- Temporada alta de la cuota (apagada al inicio)
INSERT IGNORE INTO configuracion_hotel (clave, valor, tipo, descripcion) VALUES
  ('limpieza_temporada_alta_activa', '0', 'boolean', 'Aplicar la cuota de temporada alta de limpieza'),
  ('limpieza_temporada_alta_desde', '', 'string', 'Inicio de la temporada alta de limpieza (AAAA-MM-DD)'),
  ('limpieza_temporada_alta_hasta', '', 'string', 'Fin de la temporada alta de limpieza (AAAA-MM-DD)');
