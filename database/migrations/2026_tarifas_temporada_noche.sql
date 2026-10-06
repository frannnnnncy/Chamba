-- ============================================================================
-- Migración: tarifas por noche y temporada (matrimonial, simple, etc. con
-- precio distinto en fiestas patrias, año nuevo, etc.). Estas tablas ya
-- estaban definidas en schema.sql pero el backend nunca tuvo rutas para
-- ellas, así que el selector de temporada en "Nueva reserva" nunca
-- encontraba nada (la llamada a /tarifas/temporadas no existía).
-- Usa IF NOT EXISTS por si tu base de datos ya las tiene creadas.
-- ============================================================================

CREATE TABLE IF NOT EXISTS temporadas (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  nombre          VARCHAR(80) NOT NULL UNIQUE,
  tipo            ENUM('regular','fiestas_patrias','ano_nuevo','semana_santa','temporada_alta','otro') NOT NULL DEFAULT 'otro',
  fecha_inicio    DATE NOT NULL,
  fecha_fin       DATE NOT NULL,
  multiplicador_precio DECIMAL(4,2) DEFAULT 1.00,
  notas           TEXT,
  activo          BOOLEAN NOT NULL DEFAULT TRUE,
  creado_en       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_temp_fechas (fecha_inicio, fecha_fin)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tarifas_noche_temporada (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  temporada_id    INT NOT NULL,
  tipo_habitacion ENUM(
                    'matrimonial_privada_ducha',
                    'matrimonial_bano',
                    'tv_cable',
                    'simple',
                    'doble_privada',
                    'doble_tv_cable'
                  ) NOT NULL,
  precio          DECIMAL(10,2) NOT NULL,

  FOREIGN KEY (temporada_id) REFERENCES temporadas(id) ON DELETE CASCADE,
  UNIQUE KEY uk_temp_tipo (temporada_id, tipo_habitacion)
) ENGINE=InnoDB;
