// ============================================================================
// tarifaMatrizService.ts
// Motor de tarifas granular — Hotel Sol de Mayo
// Reemplaza la lógica de "4 franjas + cruce de ventanas" por la tabla real
// de precios entregada por Gerencia General (tarifas_matriz).
//
// UBICACIÓN SUGERIDA: backend/src/services/tarifaMatrizService.ts
// Requiere: pool de MySQL ya configurado (ajusta el import de tu conexión).
// ============================================================================

import { db } from "../config/db.js";

export type TipoHabitacion =
  | "matrimonial_privada_ducha"
  | "matrimonial_bano"
  | "tv_cable"
  | "simple"
  | "doble_privada"
  | "doble_tv_cable";

export type Turno = "noche" | "manana" | "tarde1" | "tarde2";

interface FilaTarifa {
  hora_checkin: string; // "HH:MM:SS"
  checkout_tipo: "hora" | "hasta_manana";
  hora_checkout: string | null;
  precio: number;
}

/**
 * Determina el turno según la hora de check-in (regla real del hotel):
 *   noche  : 22:00 – 06:59
 *   manana : 07:00 – 11:59
 *   tarde1 : 12:00 – 16:59
 *   tarde2 : 17:00 – 21:59
 */
export function determinarTurno(horaCheckin: Date): Turno {
  const h = horaCheckin.getHours();
  if (h >= 22 || h < 7) return "noche";
  if (h >= 7 && h < 12) return "manana";
  if (h >= 12 && h < 17) return "tarde1";
  return "tarde2";
}

function horaAMinutos(hhmmss: string): number {
  const [h = 0, m = 0] = hhmmss.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Calcula el precio según la matriz real de tarifas.
 *
 * REGLA DE REDONDEO CONFIRMADA CON GERENCIA:
 *  - Hora de check-in: se redondea HACIA ABAJO a la última hora de la
 *    tabla ya transcurrida (ej. entra 1:37pm -> se usa la fila de la 1:00pm).
 *  - Hora de check-out: se toma el primer tramo de la tabla cuyo horario
 *    de salida sea IGUAL O POSTERIOR a la salida real/estimada del huésped
 *    (redondeo hacia arriba). Si la estadía supera todos los tramos listados,
 *    se cobra la tarifa "hasta_manana" (la más alta de ese bloque).
 *    -> Este criterio de redondeo del check-out es una propuesta razonable
 *       mientras no se confirme explícitamente con Gerencia; queda fácil
 *       de ajustar en la función `elegirTramoCheckout`.
 */
export async function calcularTarifaMatriz(
  tipoHabitacion: TipoHabitacion,
  fechaHoraCheckin: Date,
  fechaHoraCheckoutEstimado: Date
): Promise<{ precio: number; turno: Turno; horaCheckinUsada: string; tramoCheckout: string }> {
  const turno = determinarTurno(fechaHoraCheckin);

  const [rows] = await db.query<any[]>(
    `SELECT hora_checkin, checkout_tipo, hora_checkout, precio
     FROM tarifas_matriz
     WHERE tipo_habitacion = ? AND turno = ?
     ORDER BY hora_checkin ASC`,
    [tipoHabitacion, turno]
  );

  if (!rows || rows.length === 0) {
    throw new Error(
      `No hay tarifas configuradas para tipo=${tipoHabitacion} turno=${turno}`
    );
  }

  // 1) Elegir la hora de check-in: floor a la última hora de tabla ya transcurrida
  const minutosCheckinReal =
    fechaHoraCheckin.getHours() * 60 + fechaHoraCheckin.getMinutes();

  const horasDisponibles = [...new Set(rows.map((r) => r.hora_checkin))].sort(
    (a, b) => horaAMinutos(a) - horaAMinutos(b)
  );

  let horaCheckinUsada = horasDisponibles[0];
  for (const h of horasDisponibles) {
    const minutosFila = horaAMinutos(h);
    // Turno "noche" cruza medianoche: horas < 7am se tratan como +24h para comparar
    const minutosFilaAjustado =
      turno === "noche" && minutosFila < 7 * 60 ? minutosFila + 24 * 60 : minutosFila;
    const minutosCheckinAjustado =
      turno === "noche" && minutosCheckinReal < 7 * 60
        ? minutosCheckinReal + 24 * 60
        : minutosCheckinReal;

    if (minutosFilaAjustado <= minutosCheckinAjustado) {
      horaCheckinUsada = h;
    }
  }

  const tramosDeEsaHora: FilaTarifa[] = rows.filter(
    (r) => r.hora_checkin === horaCheckinUsada
  );

  // 2) Elegir el tramo de checkout: primer tramo >= checkout real (redondeo hacia arriba)
  const tramo = elegirTramoCheckout(tramosDeEsaHora, fechaHoraCheckoutEstimado);

  return {
    precio: tramo.precio,
    turno,
    horaCheckinUsada,
    tramoCheckout:
      tramo.checkout_tipo === "hasta_manana" ? "HASTA_MAÑANA" : tramo.hora_checkout!,
  };
}

function elegirTramoCheckout(
  tramos: FilaTarifa[],
  checkoutEstimado: Date
): FilaTarifa {
  const conHora = tramos
    .filter((t) => t.checkout_tipo === "hora")
    .sort((a, b) => horaAMinutos(a.hora_checkout!) - horaAMinutos(b.hora_checkout!));
  const hastaManana = tramos.find((t) => t.checkout_tipo === "hasta_manana");

  const minutosCheckout =
    checkoutEstimado.getHours() * 60 + checkoutEstimado.getMinutes();

  for (const t of conHora) {
    if (horaAMinutos(t.hora_checkout!) >= minutosCheckout) {
      return t;
    }
  }
  // Ningún tramo alcanza -> usar "hasta mañana" si existe, si no el tramo más caro
  const respaldo = hastaManana ?? conHora[conHora.length - 1] ?? tramos[0];
  if (!respaldo) throw new Error("No hay tramos de tarifa configurados");
  return respaldo;
}
