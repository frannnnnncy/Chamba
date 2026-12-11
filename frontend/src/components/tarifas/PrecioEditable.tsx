import { useEffect, useRef, useState } from 'react';
import { Check, X, Pencil, Loader2 } from 'lucide-react';
import { cn } from '../../lib/cn';

interface PrecioEditableProps {
  /** Precio actual (puede ser null = sin precio) */
  precio: number | null;
  /** Si lo guarda con éxito */
  onSave: (nuevoPrecio: number | null) => Promise<void>;
  /** Si quieres mostrar moneda */
  currency?: string;
  /** Permite dejarlo vacío (null): quita el precio */
  allowNull?: boolean;
  /** Ya no se usa (una celda vacía siempre muestra "+ Agregar"); se mantiene para no romper otros usos */
  nullLabel?: string;
}

/**
 * Celda con precio que se puede editar haciendo click.
 * Se ve como un campo (borde y lápiz siempre visibles) y se transforma en input al hacer click.
 * Si no tiene precio muestra "+ Agregar".
 */
export function PrecioEditable({
  precio,
  onSave,
  currency = 'S/',
  allowNull = false,
}: PrecioEditableProps) {
  const [editing, setEditing] = useState(false);
  const [valor, setValor] = useState(precio !== null ? String(precio) : '');
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  // Sincronizar cuando el precio cambia desde fuera
  useEffect(() => {
    if (!editing) {
      setValor(precio !== null ? String(precio) : '');
    }
  }, [precio, editing]);

  const handleSave = async () => {
    const trimmed = valor.trim();
    let nuevoValor: number | null;

    if (trimmed === '' || trimmed === '-' || trimmed === '—') {
      if (!allowNull) {
        setValor(precio !== null ? String(precio) : '');
        setEditing(false);
        return;
      }
      nuevoValor = null;
    } else {
      const n = Number(trimmed);
      if (isNaN(n) || n < 0) {
        // Valor inválido: revertir
        setValor(precio !== null ? String(precio) : '');
        setEditing(false);
        return;
      }
      nuevoValor = n;
    }

    // Si no cambió, salir sin guardar
    if (nuevoValor === precio) {
      setEditing(false);
      return;
    }

    setBusy(true);
    try {
      await onSave(nuevoValor);
      setEditing(false);
    } catch {
      // El padre debería mostrar el toast de error
      setValor(precio !== null ? String(precio) : '');
      setEditing(false);
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = () => {
    setValor(precio !== null ? String(precio) : '');
    setEditing(false);
  };

  if (!editing) {
    // Se ve como un campo (borde + lápiz siempre visibles) para que se note que se puede editar
    return (
      <button
        type="button"
        onClick={() => setEditing(true)}
        title={precio === null ? 'Sin precio: clic para agregarlo' : 'Clic para editar el precio'}
        className={cn(
          'group w-full flex items-center justify-end gap-2 px-2.5 py-1.5 rounded-md border transition-colors cursor-text',
          precio === null
            ? 'border-dashed border-border-hover text-accent hover:border-accent hover:bg-accent/10'
            : 'border-border-color bg-bg-elevated/60 hover:border-accent hover:bg-accent/10'
        )}
      >
        {precio !== null ? (
          <span className="tabular-nums text-text-primary font-semibold">
            {currency} {precio.toFixed(2)}
          </span>
        ) : (
          <span className="text-xs font-medium">+ Agregar</span>
        )}
        <Pencil className="size-3.5 text-text-muted group-hover:text-accent shrink-0" />
      </button>
    );
  }

  return (
    <div className="flex items-center gap-1">
      <input
        ref={inputRef}
        type="number"
        step="0.01"
        min={0}
        value={valor}
        onChange={(e) => setValor(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') handleSave();
          if (e.key === 'Escape') handleCancel();
        }}
        disabled={busy}
        className="w-24 h-8 px-2 rounded bg-bg-elevated border border-accent text-text-primary text-right text-sm tabular-nums focus:outline-none"
      />
      <button
        type="button"
        onClick={handleSave}
        disabled={busy}
        className="p-1 rounded text-success hover:bg-success/10"
        title="Guardar (Enter)"
      >
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
      </button>
      <button
        type="button"
        onClick={handleCancel}
        disabled={busy}
        className="p-1 rounded text-text-muted hover:bg-bg-elevated"
        title="Cancelar (Esc)"
      >
        <X className="size-4" />
      </button>
    </div>
  );
}
