-- ============================================================================
-- 03_stock_inicial_25.sql — Carga inicial de stock (15-dic-2026)
--
-- Deja en 25 unidades el stock de todos los PRODUCTOS (categoría "surtido":
-- bebidas, galletas, licores, aseo, electrónica...) y de todos los PLATOS /
-- COMIDAS de la cafetería (categoría "consumible").
--
-- NO toca los servicios (ducha, baño, Netflix, calefacción, guardaje, toalla
-- extra...): esos tienen stock 9999 = "ilimitado" y bajarlos a 25 los bloquearía.
--
-- CÓMO USAR (una sola vez, en la base de datos de Plesk):
--   Plesk > Bases de datos > phpMyAdmin > elegir la base > pestaña "SQL" >
--   pegar este archivo > Continuar.
-- NO hace falta volver a importar 01 ni 02 (borrarían los datos reales).
-- Es seguro repetirlo: siempre deja el stock en 25.
-- ============================================================================

UPDATE productos
   SET stock = 25
 WHERE categoria IN ('surtido', 'consumible');

-- Comprobación: debe mostrar 25 como mínimo y como máximo en ambas categorías
SELECT categoria,
       COUNT(*)   AS productos,
       MIN(stock) AS stock_minimo,
       MAX(stock) AS stock_maximo
  FROM productos
 WHERE categoria IN ('surtido', 'consumible')
 GROUP BY categoria;
