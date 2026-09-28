-- ============================================================================
-- Migración: panel de notas/incidentes de recepción por cliente
-- Historial acumulable (quién reportó, cuándo, y si fue nota o incidente)
-- para saber si conviene volver a recibir a un cliente. Ejecutar una sola
-- vez contra la base de datos existente.
-- ============================================================================

CREATE TABLE IF NOT EXISTS cliente_incidentes (
  id              INT AUTO_INCREMENT PRIMARY KEY,
  cliente_id      INT NOT NULL,
  tipo            ENUM('nota','incidente') NOT NULL DEFAULT 'nota',
  descripcion     TEXT NOT NULL,
  creado_por      INT,
  creado_en       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (cliente_id) REFERENCES clientes(id) ON DELETE CASCADE,
  FOREIGN KEY (creado_por) REFERENCES usuarios(id) ON DELETE SET NULL,
  INDEX idx_cliente_incidentes_cliente (cliente_id)
) ENGINE=InnoDB;
