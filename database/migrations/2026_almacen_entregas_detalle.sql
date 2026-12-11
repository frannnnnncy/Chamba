-- Entregas de insumos al personal: una entrega puede llevar VARIOS insumos (mismo "lote")
-- y una nota (para qué se entregó). Ejecutar una sola vez.
ALTER TABLE almacen_distribucion
  ADD COLUMN nota VARCHAR(255) NULL AFTER cantidad,
  ADD COLUMN lote VARCHAR(24) NULL AFTER nota,
  ADD KEY idx_dist_lote (lote);
