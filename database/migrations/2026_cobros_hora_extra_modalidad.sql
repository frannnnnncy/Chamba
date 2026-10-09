-- ============================================================================
-- Migración: cobro de tiempo extra con 3 modalidades
--   horas      → las horas que se pasó el huésped (según tarifas_horas_extra)
--   dia_entero → se cobra un día completo (precio base de la habitación)
--   manual     → monto escrito a mano por recepción
-- Además guarda el cobro generado (cobro_id) para poder rastrearlo en Caja.
-- Ejecutar una sola vez contra la base de datos existente.
-- ============================================================================

ALTER TABLE cobros_hora_extra
  ADD COLUMN modalidad ENUM('horas','dia_entero','manual') NOT NULL DEFAULT 'horas' AFTER reserva_id,
  ADD COLUMN cobro_id INT NULL AFTER cobrado;

-- Corrige el nombre del tipo de habitación en la tabla de tarifas de horas
-- extra: estaba como 'doble_privado' pero las habitaciones usan 'doble_privada',
-- por eso la 203 nunca encontraba tarifa.
UPDATE tarifas_horas_extra SET tipo_habitacion = 'doble_privada' WHERE tipo_habitacion = 'doble_privado';
