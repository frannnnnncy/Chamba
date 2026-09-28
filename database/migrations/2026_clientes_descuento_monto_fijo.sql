-- ============================================================================
-- Migración: rebaja de clientes frecuentes pasa de % a monto fijo en soles
-- Reemplaza clientes.descuento_porcentaje por clientes.descuento_monto
-- (editable por el admin), aplicado como resta fija al subtotal en vez de
-- porcentaje. Ejecutar una sola vez contra la base de datos existente.
-- ============================================================================

ALTER TABLE clientes
  ADD COLUMN descuento_monto DECIMAL(10,2) NOT NULL DEFAULT 5.00 AFTER tipo_cliente;

-- Los clientes que ya tenían descuento_porcentaje > 0 quedan con el nuevo
-- monto fijo por defecto (S/5); ajústalo manualmente si algún cliente
-- necesita un monto distinto.

ALTER TABLE clientes DROP COLUMN descuento_porcentaje;

-- La vista usa SELECT c.* así que hay que recrearla para que tome la nueva columna.
DROP VIEW IF EXISTS vista_clientes_frecuentes;
CREATE VIEW vista_clientes_frecuentes AS
SELECT
  c.*,
  (SELECT COUNT(*) FROM reservas r WHERE r.cliente_id = c.id) AS total_reservas,
  (SELECT MAX(r.fecha_check_in) FROM reservas r WHERE r.cliente_id = c.id) AS ultima_visita
FROM clientes c
WHERE c.tipo_cliente = 'frecuente';
