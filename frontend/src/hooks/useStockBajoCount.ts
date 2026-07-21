// ============================================================================
// useStockBajoCount.ts — cuenta productos con stock bajo (stock < 5, activos)
// UBICACIÓN SUGERIDA: src/hooks/useStockBajoCount.ts
// Se usa tanto en el Dashboard como en el badge del Sidebar, para no repetir
// la misma lógica de fetch + cálculo en cada lugar.
// ============================================================================

import { useEffect, useState } from 'react';
import { api } from '../services/api';

const UMBRAL_STOCK_BAJO = 5;

export function useStockBajoCount() {
  const [cantidad, setCantidad] = useState(0);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;
    setCargando(true);
    api.get('/productos?activo=1')
      .then((res: any) => {
        const lista = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        const bajos = lista.filter((p: any) => Number(p.stock) < UMBRAL_STOCK_BAJO).length;
        if (activo) setCantidad(bajos);
      })
      .catch(() => {
        if (activo) setCantidad(0);
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => { activo = false; };
  }, []);

  return { cantidad, cargando };
}
