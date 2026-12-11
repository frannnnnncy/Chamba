-- Compras y Almacén conectados: una compra puede estar ligada a un insumo del almacén.
-- Al marcarla como comprada, la cantidad se SUMA sola al stock de ese insumo.
ALTER TABLE compras_frecuencia ADD COLUMN IF NOT EXISTS stock_id INT(11) NULL DEFAULT NULL AFTER categoria;
