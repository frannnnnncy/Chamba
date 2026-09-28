// new Date().toISOString() usa UTC — en Perú (UTC-5) eso adelanta la fecha
// a partir de las 7pm hora local, desalineando con MySQL CURDATE() (hora local).
export function formatFechaLocal(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function hoyLocal(): string {
  return formatFechaLocal(new Date());
}

// Para guardar un DATETIME en MySQL con la hora LOCAL tal cual se ve en
// pantalla — usar d.toISOString() ahí adelanta la hora guardada 5 horas
// en Perú (UTC-5), ej. un check-in de las 3pm se guardaba como las 8pm.
export function formatDateTimeLocal(d: Date): string {
  const fecha = formatFechaLocal(d);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${fecha} ${hh}:${mm}:${ss}`;
}

// Fecha "operativa" de un turno: para turnos que cruzan medianoche (ej. Nochero,
// 22:00 a 06:00), la madrugada (00:00-06:00) sigue perteneciendo al turno que
// empezó el día anterior. Sin esto, el checklist diario (guardado con
// fecha = CURDATE()) se veía "vacío" apenas pasaba la medianoche, como si se
// hubiera desmarcado todo, aunque el turno seguía en curso.
export function fechaOperativaTurno(
  horaInicio: string,
  horaFin: string,
  ahora: Date = new Date()
): string {
  const horaActual = ahora.toTimeString().slice(0, 8);
  const cruzaMedianoche = horaInicio > horaFin;
  if (cruzaMedianoche && horaActual < horaFin) {
    const ayer = new Date(ahora);
    ayer.setDate(ayer.getDate() - 1);
    return formatFechaLocal(ayer);
  }
  return formatFechaLocal(ahora);
}
