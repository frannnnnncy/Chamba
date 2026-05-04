import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { Smartphone, AlertCircle } from 'lucide-react';

export type MetodoPagoExt =
  | 'efectivo'
  | 'tarjeta'
  | 'yape'
  | 'plin'
  | 'transferencia'
  | 'online';

interface MetodoPagoFieldsProps {
  metodo: MetodoPagoExt;
  onMetodoChange: (m: MetodoPagoExt) => void;
  numeroOperacion: string;
  onNumeroOperacionChange: (s: string) => void;
  telefonoPago: string;
  onTelefonoPagoChange: (s: string) => void;
  /** Incluir 'online' en las opciones (por defecto sí) */
  incluirOnline?: boolean;
  idPrefix?: string;
}

const METODO_LABEL: Record<MetodoPagoExt, string> = {
  efectivo: 'Efectivo',
  tarjeta: 'Tarjeta',
  yape: 'Yape',
  plin: 'Plin',
  transferencia: 'Transferencia',
  online: 'Online',
};

export const REQUIERE_OPERACION: MetodoPagoExt[] = [
  'yape',
  'plin',
  'transferencia',
];

export function MetodoPagoFields({
  metodo,
  onMetodoChange,
  numeroOperacion,
  onNumeroOperacionChange,
  telefonoPago,
  onTelefonoPagoChange,
  incluirOnline = true,
  idPrefix = 'mp',
}: MetodoPagoFieldsProps) {
  const requiereOperacion = REQUIERE_OPERACION.includes(metodo);

  const opciones: MetodoPagoExt[] = [
    'efectivo',
    'tarjeta',
    'yape',
    'plin',
    'transferencia',
  ];
  if (incluirOnline) opciones.push('online');

  return (
    <div className="space-y-3">
      <div>
        <Label htmlFor={`${idPrefix}-metodo`}>Método de pago *</Label>
        <select
          id={`${idPrefix}-metodo`}
          value={metodo}
          onChange={(e) => onMetodoChange(e.target.value as MetodoPagoExt)}
          className="w-full h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary mt-1"
        >
          {opciones.map((m) => (
            <option key={m} value={m}>
              {METODO_LABEL[m]}
            </option>
          ))}
        </select>
      </div>

      {requiereOperacion && (
        <div className="bg-info/5 border border-info/30 rounded-md p-3 space-y-3">
          <div className="flex items-start gap-2 text-info text-xs">
            <Smartphone className="size-4 shrink-0 mt-0.5" />
            <p>
              Verifica el pago en tu app de {METODO_LABEL[metodo]} y registra el
              N° de operación que aparece ahí.
            </p>
          </div>

          <div>
            <Label htmlFor={`${idPrefix}-op`}>
              N° de operación{' '}
              <span className="text-danger">*</span>
            </Label>
            <Input
              id={`${idPrefix}-op`}
              value={numeroOperacion}
              onChange={(e) => onNumeroOperacionChange(e.target.value)}
              placeholder="Ej: 12345678"
              required
              className="mt-1"
            />
          </div>

          <div>
            <Label htmlFor={`${idPrefix}-tel`}>
              Últimos 3 dígitos del teléfono que pagó (opcional)
            </Label>
            <Input
              id={`${idPrefix}-tel`}
              value={telefonoPago}
              onChange={(e) => onTelefonoPagoChange(e.target.value)}
              placeholder="Ej: 567"
              maxLength={3}
              className="mt-1"
            />
            <p className="text-xs text-text-muted mt-1 flex items-center gap-1">
              <AlertCircle className="size-3" />
              Sirve para verificar luego en tu app de Yape/Plin
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export function validarMetodoPago(
  metodo: MetodoPagoExt,
  numeroOperacion: string
): string | null {
  if (REQUIERE_OPERACION.includes(metodo) && !numeroOperacion.trim()) {
    return `Para ${METODO_LABEL[metodo]} es obligatorio el N° de operación`;
  }
  return null;
}
