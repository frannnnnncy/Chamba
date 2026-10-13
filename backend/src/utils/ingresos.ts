// ============================================================================
// ingresos.ts — fragmentos SQL para no contar dos veces el pago de una reserva
//
// Cada pago de hospedaje (check-in, pago inicial, cobro de saldo) se registra
// como un cobro 'anticipo_reserva' Y suma a reservas.monto_pagado. Caja y
// Reportes toman los COBROS como fuente de verdad; de la reserva solo cuentan
// lo que NO tiene cobro registrado (reservas anteriores al registro en cobros).
//
// La cobertura incluye los cobros anulados a propósito: si se anula un cobro,
// ese dinero no debe reaparecer a través de la reserva.
// ============================================================================

/** JOIN para usar con `reservas r`: suma de lo que ya está cubierto por cobros de pago de reserva */
export const COBERTURA_COBROS_JOIN = `
  LEFT JOIN (
    SELECT reserva_id, SUM(monto) AS total
    FROM cobros
    WHERE tipo_cobro = 'anticipo_reserva' AND reserva_id IS NOT NULL
    GROUP BY reserva_id
  ) cb ON cb.reserva_id = r.id`;

/** Lo pagado de la reserva que NO está en cobros (monto histórico) */
export const SIN_COBRO_SQL = 'GREATEST(r.monto_pagado - COALESCE(cb.total, 0), 0)';

/** Estados de reserva cuyo pago se considera ingreso */
export const ESTADOS_CONTADOS_SQL = "r.estado IN ('activa','check_out','fecha_abierta')";
