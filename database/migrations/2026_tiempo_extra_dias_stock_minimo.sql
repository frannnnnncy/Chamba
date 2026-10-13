-- ============================================================================
-- Migración:
--  1) cobros_hora_extra.dias: cuántos días se cobraron cuando el huésped se
--     pasó uno o más días (modalidad dia_entero). horas_extra no alcanza
--     (tinyint) y no es una cantidad de horas.
--  2) productos.stock_minimo: el stock por debajo del cual se avisa para
--     reponer; editable por producto (antes era 5 fijo para todos).
-- Ejecutar una sola vez contra la base de datos existente.
-- ============================================================================

ALTER TABLE cobros_hora_extra
  ADD COLUMN dias SMALLINT NULL AFTER horas_extra;

ALTER TABLE productos
  ADD COLUMN stock_minimo INT NOT NULL DEFAULT 5 AFTER stock;
