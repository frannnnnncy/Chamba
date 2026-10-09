// Ayudas para huéspedes que se pasaron de la hora de salida.

/** Minutos que han pasado desde la hora de salida (0 si aún no se pasa o no hay salida definida). */
export function minutosPasados(fechaCheckOut: string | null | undefined, ahoraMs: number = Date.now()): number {
  if (!fechaCheckOut) return 0;
  const salida = new Date(fechaCheckOut).getTime();
  if (Number.isNaN(salida)) return 0;
  const min = Math.floor((ahoraMs - salida) / 60000);
  return min > 0 ? min : 0;
}

/** "45 min", "3h 20min" o "5 días": corto para que quepa en una etiqueta. */
export function formatTiempoPasado(min: number): string {
  if (min < 60) return `${min} min`;
  if (min >= 2880) return `${Math.floor(min / 1440)} días`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}
