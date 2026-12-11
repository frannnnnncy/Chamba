-- Clientes frecuentes: UN solo descuento para todos (lo cambia el admin una vez) y
-- el mínimo de estancias para volverse frecuente automáticamente pasa a 10.
-- El admin también puede marcar a mano a quien quiera como frecuente (clientes que
-- ya venían de antes, en papel). Ejecutar una sola vez; es seguro repetirla.

INSERT INTO configuracion_hotel (clave, valor, tipo, descripcion) VALUES
  ('descuento_frecuente_monto', '5', 'number', 'Descuento fijo en soles por estancia para TODOS los clientes frecuentes')
ON DUPLICATE KEY UPDATE descripcion = VALUES(descripcion);

UPDATE configuracion_hotel
SET valor = '10', descripcion = 'Estancias mínimas para volverse frecuente automáticamente'
WHERE clave = 'estancias_para_frecuente';

-- Al promocionar a frecuente por estancias, el cliente recibe el descuento general vigente.
DROP TRIGGER IF EXISTS tr_reserva_actualiza_cliente;
DELIMITER //
CREATE TRIGGER tr_reserva_actualiza_cliente
AFTER UPDATE ON reservas
FOR EACH ROW
BEGIN
  IF NEW.estado = 'check_out' AND OLD.estado <> 'check_out' THEN
    UPDATE clientes
    SET total_estancias = total_estancias + 1,
        monto_total_gastado = monto_total_gastado + NEW.monto_pagado,
        fecha_ultima_estancia = DATE(NEW.fecha_check_out_real)
    WHERE id = NEW.cliente_id;

    -- Auto-promoción a frecuente al alcanzar X estancias
    UPDATE clientes
    SET tipo_cliente = 'frecuente',
        descuento_monto = COALESCE((
          SELECT CAST(valor AS DECIMAL(10,2))
          FROM configuracion_hotel
          WHERE clave = 'descuento_frecuente_monto'
          LIMIT 1
        ), 5.00)
    WHERE id = NEW.cliente_id
      AND total_estancias >= (
        SELECT CAST(valor AS UNSIGNED)
        FROM configuracion_hotel
        WHERE clave = 'estancias_para_frecuente'
        LIMIT 1
      )
      AND tipo_cliente = 'temporal';
  END IF;
END//
DELIMITER ;
