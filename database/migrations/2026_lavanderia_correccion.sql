-- Lavandería: el registro del día se puede corregir unos minutos después de guardarlo y luego se bloquea.
INSERT IGNORE INTO configuracion_hotel (clave, valor, tipo, descripcion) VALUES ('lavanderia_minutos_correccion', '15', 'number', 'Minutos que tiene lavandería para corregir su registro del día antes de que se bloquee');
