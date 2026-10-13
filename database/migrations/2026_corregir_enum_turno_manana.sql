-- ============================================================================
-- Migración: corrige la "ñ" de 'mañana' en tres columnas de turno.
-- Estaban guardadas como 'ma??ana' (error de codificación al crear la tabla), y
-- el código escribe 'mañana'. XAMPP lo tolera en silencio; un MySQL en modo
-- estricto (lo normal en un hosting) rechazaría el registro.
-- Los datos existentes se conservan (los enum se guardan por posición).
-- Ejecutar una sola vez, con el cliente en UTF-8 (mysql --default-character-set=utf8mb4).
-- ============================================================================

ALTER TABLE limpieza_registros MODIFY turno ENUM('mañana','tarde','noche') DEFAULT NULL;
ALTER TABLE turnos_limpieza    MODIFY turno ENUM('mañana','tarde','noche') NOT NULL;
ALTER TABLE usuarios           MODIFY turno ENUM('mañana','tarde','noche','rotativo') DEFAULT NULL;

-- Las filas que debían ser de mañana quedaron en blanco ('') porque el valor no cabía en el enum corrupto.
UPDATE limpieza_registros SET turno = 'mañana' WHERE turno = '';
UPDATE turnos_limpieza    SET turno = 'mañana' WHERE turno = '';
UPDATE usuarios           SET turno = 'mañana' WHERE turno = '';
