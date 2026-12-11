-- Pagos de trabajadores: tercer tipo "Por día" (jornal), además de "regular" y "por horas".
-- Guarda cuántos días cubre el pago. Ejecutar una sola vez.
ALTER TABLE pagos_trabajadores_registro
  MODIFY COLUMN tipo ENUM('regular','horas','dia') NOT NULL DEFAULT 'regular',
  ADD COLUMN dias_trabajados DECIMAL(5,2) NULL AFTER horas_trabajadas;
