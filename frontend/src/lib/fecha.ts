// new Date().toISOString() usa UTC — en Perú (UTC-5) eso adelanta la fecha
// a partir de las 7pm hora local, desalineando con la fecha real del servidor/BD.
export function formatFechaLocal(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function hoyLocal(): string {
  return formatFechaLocal(new Date());
}

// Para inputs <input type="datetime-local">, que esperan hora LOCAL
// (usar d.toISOString() ahí también corre la hora mostrada por defecto).
export function datetimeLocalInput(d: Date = new Date()): string {
  const fecha = formatFechaLocal(d);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${fecha}T${hh}:${mm}`;
}
