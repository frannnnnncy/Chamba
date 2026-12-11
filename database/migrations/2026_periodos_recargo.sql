-- Períodos especiales (fiestas, feriados...): ahora pueden sumar un RECARGO fijo en soles a las
-- estancias por horas, durante las fechas del período y, si se quiere, solo en un rango de horas
-- (ej. de 6 pm a 6 am). Se prende y apaga con el interruptor "Activo". Ejecutar una sola vez.
ALTER TABLE periodos_especiales
  ADD COLUMN recargo_monto DECIMAL(10,2) NOT NULL DEFAULT 0 AFTER fecha_fin,
  ADD COLUMN hora_desde TIME NULL AFTER recargo_monto,
  ADD COLUMN hora_hasta TIME NULL AFTER hora_desde;
