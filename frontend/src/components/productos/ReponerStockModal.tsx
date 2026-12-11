// ============================================================================
// ReponerStockModal.tsx — "Llegó mercadería": se SUMA la cantidad al stock del producto
// y queda registrado (quién, cuánto, cuándo). No reemplaza el número que había.
// ============================================================================

import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { PackagePlus } from 'lucide-react';
import { Modal } from '../dialogs/Modal';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../services/api';
import type { Producto } from '../../types';

interface Props {
  open: boolean;
  producto: Producto | null;
  onClose: () => void;
  onSaved: () => void;
}

const ATAJOS = [6, 12, 24, 50];

export function ReponerStockModal({ open, producto, onClose, onSaved }: Props) {
  const [cantidad, setCantidad] = useState('');
  const [nota, setNota] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setCantidad('');
      setNota('');
    }
  }, [open, producto?.id]);

  if (!producto) return null;

  const n = Number(cantidad);
  const valida = Number.isInteger(n) && n > 0;
  const quedara = valida ? producto.stock + n : producto.stock;

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!valida) {
      toast.error('Escribe cuántas unidades llegaron (un número entero mayor a 0)');
      return;
    }
    setBusy(true);
    try {
      await api.post(`/productos/${producto!.id}/reponer`, { cantidad: n, nota: nota.trim() || null });
      toast.success(`Stock repuesto: ${producto!.nombre} ahora tiene ${quedara}`);
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo reponer el stock');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Reponer stock — ${producto.nombre}`}
      description="Escribe cuántas unidades llegaron. Se suman al stock que ya hay."
      size="sm"
    >
      <form onSubmit={guardar} className="space-y-4">
        <div className="flex items-center justify-between rounded-lg bg-bg-elevated px-4 py-3">
          <div>
            <p className="text-xs text-text-muted uppercase tracking-wide">Stock actual</p>
            <p className="text-2xl font-bold text-text-primary tabular-nums">{producto.stock}</p>
          </div>
          <div className="text-text-muted text-xl">→</div>
          <div className="text-right">
            <p className="text-xs text-text-muted uppercase tracking-wide">Quedará en</p>
            <p className={`text-2xl font-bold tabular-nums ${valida ? 'text-success' : 'text-text-muted'}`}>{quedara}</p>
          </div>
        </div>

        <div>
          <Label htmlFor="cantidad-reponer">¿Cuántas unidades llegaron? *</Label>
          <Input
            id="cantidad-reponer"
            type="number"
            min={1}
            step={1}
            inputMode="numeric"
            autoFocus
            value={cantidad}
            onChange={(e) => setCantidad(e.target.value)}
            placeholder="Ej: 24"
            className="mt-1 text-lg"
          />
          <div className="flex flex-wrap gap-2 mt-2">
            {ATAJOS.map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setCantidad(String((valida ? n : 0) + a))}
                className="px-3 py-1.5 rounded-md border border-border-color bg-bg-surface text-sm font-medium text-text-primary hover:border-accent hover:text-accent"
              >
                +{a}
              </button>
            ))}
          </div>
        </div>

        <div>
          <Label htmlFor="nota-reponer">Nota (opcional)</Label>
          <Input
            id="nota-reponer"
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            placeholder="Ej: compra al proveedor, factura 0012"
            maxLength={255}
            className="mt-1"
          />
        </div>

        <div className="flex gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy} className="flex-1">Cancelar</Button>
          <Button type="submit" isLoading={busy} disabled={!valida} className="flex-1">
            <PackagePlus className="size-4" />Reponer {valida ? `+${n}` : ''}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
