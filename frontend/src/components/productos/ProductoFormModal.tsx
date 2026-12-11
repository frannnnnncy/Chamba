import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Modal } from '../dialogs/Modal';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../services/api';
import type { Producto } from '../../types';

interface ProductoFormModalProps {
  open: boolean;
  producto?: Producto | null;
  onClose: () => void;
  onSaved: () => void;
}

interface FormState {
  nombre: string;
  descripcion: string;
  precio: number;
  stock: number;
  stock_minimo: number;
  unidad_medida: string;
  categoria: string;
  categoria_pos: string;
  contenido: string;
}

const empty: FormState = {
  nombre: '',
  descripcion: '',
  precio: 0,
  stock: 0,
  stock_minimo: 5,
  unidad_medida: 'unidad',
  categoria: 'otro',
  categoria_pos: 'otros',
  contenido: '',
};

const CATEGORIAS_POS: { value: string; label: string }[] = [
  { value: 'cafeteria_autoservicio', label: 'Cafetería' },
  { value: 'bebidas', label: 'Bebidas' },
  { value: 'licores', label: 'Licores' },
  { value: 'galletas', label: 'Galletas' },
  { value: 'chocolates', label: 'Chocolates' },
  { value: 'papas_lays', label: 'Papas Lays' },
  { value: 'utiles_aseo', label: 'Útiles de aseo' },
  { value: 'electronica', label: 'Electrónica' },
  { value: 'otros', label: 'Otros' },
];

export function ProductoFormModal({
  open,
  producto,
  onClose,
  onSaved,
}: ProductoFormModalProps) {
  const editando = !!producto;
  const [form, setForm] = useState<FormState>(empty);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && producto) {
      setForm({
        nombre: producto.nombre,
        descripcion: producto.descripcion ?? '',
        precio: Number(producto.precio),
        stock: producto.stock,
        stock_minimo: producto.stock_minimo ?? 5,
        unidad_medida: producto.unidad_medida,
        categoria: producto.categoria,
        categoria_pos: producto.categoria_pos ?? 'otros',
        contenido: producto.contenido ?? '',
      });
    } else if (open) {
      setForm(empty);
    }
  }, [open, producto]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!form.nombre.trim()) {
      toast.error('El nombre es obligatorio');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        ...form,
        descripcion: form.descripcion.trim() || null,
      };
      if (editando) {
        await api.put(`/productos/${producto!.id}`, payload);
        toast.success(`Producto "${form.nombre}" actualizado`);
      } else {
        await api.post('/productos', payload);
        toast.success(`Producto "${form.nombre}" creado`);
      }
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editando ? `Editar ${producto?.nombre}` : 'Nuevo producto'}
      description="Productos para venta directa o consumo del hotel"
      size="md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <Label htmlFor="nombre">Nombre del producto *</Label>
          <Input
            id="nombre"
            value={form.nombre}
            onChange={(e) => update('nombre', e.target.value)}
            placeholder="Ej: Cepillo de dientes, Botella de agua, Toalla extra..."
            required
            className="mt-1"
          />
        </div>

        <div>
          <Label htmlFor="descripcion">Descripción</Label>
          <textarea
            id="descripcion"
            value={form.descripcion}
            onChange={(e) => update('descripcion', e.target.value)}
            rows={2}
            placeholder="Detalles del producto..."
            className="w-full mt-1 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="precio">Precio (S/) *</Label>
            <Input
              id="precio"
              type="number"
              min={0}
              step="0.01"
              value={form.precio}
              onChange={(e) => update('precio', Number(e.target.value))}
              required
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="stock">{editando ? 'Stock actual (corrección)' : 'Stock inicial'}</Label>
            <Input
              id="stock"
              type="number"
              min={0}
              step={1}
              value={form.stock}
              onChange={(e) => update('stock', Number(e.target.value))}
              className="mt-1"
            />
            {editando && (
              <p className="text-xs text-text-muted mt-1">
                Esto <strong>reemplaza</strong> el stock. Si llegó mercadería, usa el botón "Reponer stock" del producto.
              </p>
            )}
          </div>
          <div>
            <Label htmlFor="stock_minimo">Avisar cuando queden menos de</Label>
            <Input
              id="stock_minimo"
              type="number"
              min={0}
              step={1}
              value={form.stock_minimo}
              onChange={(e) => update('stock_minimo', Number(e.target.value))}
              className="mt-1"
            />
            <p className="text-xs text-text-muted mt-1">Ej. 2 para licores, 10 para gaseosas. Con 0 no avisa.</p>
          </div>
          <div>
            <Label htmlFor="unidad_medida">Unidad</Label>
            <Input
              id="unidad_medida"
              value={form.unidad_medida}
              onChange={(e) => update('unidad_medida', e.target.value)}
              placeholder="unidad, kg, litro..."
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor="categoria">Categoría (interna)</Label>
            <select
              id="categoria"
              value={form.categoria}
              onChange={(e) => update('categoria', e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
            >
              <option value="surtido">Surtido</option>
              <option value="consumible">Consumible</option>
              <option value="alquiler">Alquiler</option>
              <option value="servicio">Servicio</option>
              <option value="otro">Otro</option>
            </select>
          </div>
        </div>



        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="categoria_pos">Categoría (tienda) *</Label>
            <select
              id="categoria_pos"
              value={form.categoria_pos}
              onChange={(e) => update('categoria_pos', e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
            >
              {CATEGORIAS_POS.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="contenido">Contenido (ml, g, etc.)</Label>
            <Input
              id="contenido"
              value={form.contenido}
              onChange={(e) => update('contenido', e.target.value)}
              placeholder="600ml, 100g..."
              className="mt-1"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-border-color">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={busy}>
            {editando ? 'Guardar' : 'Crear producto'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
