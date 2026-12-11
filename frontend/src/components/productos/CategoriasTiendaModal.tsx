// ============================================================================
// CategoriasTiendaModal.tsx — Gestión de categorías (agregar/renombrar/eliminar)
// UBICACIÓN SUGERIDA: src/components/productos/CategoriasTiendaModal.tsx
// ============================================================================

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { Modal } from '../dialogs/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../services/api';
import { confirmar } from '../dialogs/ConfirmDialog';

interface CategoriaTienda {
  id: number;
  value: string;
  label: string;
  orden: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  onCambio?: () => void; // llamar cuando algo cambió, para refrescar listas en otras pantallas
}

export function CategoriasTiendaModal({ open, onClose, onCambio }: Props) {
  const [categorias, setCategorias] = useState<CategoriaTienda[]>([]);
  const [cargando, setCargando] = useState(false);
  const [nuevoLabel, setNuevoLabel] = useState('');
  const [creando, setCreando] = useState(false);
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [labelEditado, setLabelEditado] = useState('');

  async function cargar() {
    setCargando(true);
    try {
      const res: any = await api.get('/categorias-tienda');
      const lista = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
      setCategorias(lista);
    } catch (err) {
      toast.error('No se pudieron cargar las categorías');
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    if (open) cargar();
  }, [open]);

  async function crear() {
    if (!nuevoLabel.trim()) return;
    setCreando(true);
    try {
      await api.post('/categorias-tienda', { label: nuevoLabel.trim() });
      toast.success(`Categoría "${nuevoLabel.trim()}" creada`);
      setNuevoLabel('');
      await cargar();
      onCambio?.();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al crear la categoría');
    } finally {
      setCreando(false);
    }
  }

  function empezarEdicion(c: CategoriaTienda) {
    setEditandoId(c.id);
    setLabelEditado(c.label);
  }

  async function guardarEdicion(id: number) {
    if (!labelEditado.trim()) return;
    try {
      await api.put(`/categorias-tienda/${id}`, { label: labelEditado.trim() });
      toast.success('Categoría renombrada');
      setEditandoId(null);
      await cargar();
      onCambio?.();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al renombrar');
    }
  }

  async function eliminar(c: CategoriaTienda) {
    if (!(await confirmar(`¿Eliminar la categoría "${c.label}"? Solo se puede si no tiene productos.`))) return;
    try {
      await api.delete(`/categorias-tienda/${c.id}`);
      toast.success('Categoría eliminada');
      await cargar();
      onCambio?.();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al eliminar');
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Categorías de la tienda"
      description="Agrega, renombra o elimina categorías. El orden es el que se usa en la Tiendita."
      size="md"
    >
      <div className="space-y-4">
        {/* Alta de categoría nueva */}
        <div className="flex gap-2">
          <Input
            value={nuevoLabel}
            onChange={(e) => setNuevoLabel(e.target.value)}
            placeholder="Nombre de la nueva categoría..."
            onKeyDown={(e) => e.key === 'Enter' && crear()}
          />
          <Button onClick={crear} disabled={creando || !nuevoLabel.trim()}>
            <Plus className="size-4" />
            Agregar
          </Button>
        </div>

        {/* Lista */}
        {cargando ? (
          <p className="text-sm text-text-muted">Cargando…</p>
        ) : (
          <ul className="divide-y divide-border-color">
            {(categorias ?? []).map((c) => (
              <li key={c.id} className="flex items-center gap-2 py-2">
                {editandoId === c.id ? (
                  <>
                    <Input
                      value={labelEditado}
                      onChange={(e) => setLabelEditado(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && guardarEdicion(c.id)}
                      className="flex-1"
                      autoFocus
                    />
                    <button
                      onClick={() => guardarEdicion(c.id)}
                      className="text-success hover:opacity-70"
                      aria-label="Guardar"
                    >
                      <Check className="size-4" />
                    </button>
                    <button
                      onClick={() => setEditandoId(null)}
                      className="text-text-muted hover:opacity-70"
                      aria-label="Cancelar"
                    >
                      <X className="size-4" />
                    </button>
                  </>
                ) : (
                  <>
                    <span className="flex-1 text-sm text-text-primary">{c.label}</span>
                    <button
                      onClick={() => empezarEdicion(c)}
                      className="text-text-muted hover:text-accent"
                      aria-label={`Renombrar ${c.label}`}
                    >
                      <Pencil className="size-4" />
                    </button>
                    <button
                      onClick={() => eliminar(c)}
                      className="text-text-muted hover:text-danger"
                      aria-label={`Eliminar ${c.label}`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                  </>
                )}
              </li>
            ))}
          </ul>
        )}

        <div className="flex justify-end pt-2 border-t border-border-color">
          <Button variant="outline" onClick={onClose}>Cerrar</Button>
        </div>
      </div>
    </Modal>
  );
}
