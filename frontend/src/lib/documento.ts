/** El DNI es fijo: exactamente 8 números. Los demás documentos (CI, pasaporte, otros) son de formato libre. */
export type TipoDoc = 'DNI' | 'CI' | 'Pasaporte' | 'Otros';

/** Mientras se escribe: el DNI solo admite números y 8 como máximo */
export function limpiarDocumento(tipo: string, valor: string): string {
  return tipo === 'DNI' ? valor.replace(/\D/g, '').slice(0, 8) : valor;
}

/** Devuelve el mensaje de error, o null si el documento está bien */
export function errorDocumento(tipo: string, numero: string): string | null {
  const n = numero.trim();
  if (!n) return 'Anota el número de documento';
  if (tipo === 'DNI' && !/^\d{8}$/.test(n)) return 'El DNI debe tener exactamente 8 números';
  return null;
}
