-- ============================================================================
-- Migración: acompañantes por reserva (titular + huéspedes adicionales)
-- El titular sigue siendo reservas.cliente_id (sin cambios). Esta tabla
-- guarda a las demás personas hospedadas en la habitación: obligatorio
-- para menores de edad (nombre + edad), opcional para adultos.
-- Ejecutar una sola vez contra la base de datos existente.
-- ============================================================================

CREATE TABLE IF NOT EXISTS reserva_acompanantes (
  id                INT AUTO_INCREMENT PRIMARY KEY,
  reserva_id        INT NOT NULL,
  nombres           VARCHAR(100) NOT NULL,
  apellidos         VARCHAR(100) NOT NULL,
  es_menor_edad     BOOLEAN NOT NULL DEFAULT FALSE,
  edad              INT DEFAULT NULL,
  tipo_documento    ENUM('DNI','CI','Pasaporte','Otros') DEFAULT NULL,
  numero_documento  VARCHAR(20) DEFAULT NULL,
  notas             TEXT,
  creado_en         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (reserva_id) REFERENCES reservas(id) ON DELETE CASCADE,
  INDEX idx_acomp_reserva (reserva_id)
) ENGINE=InnoDB;
