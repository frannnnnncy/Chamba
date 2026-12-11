import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { PackagePlus, Search } from 'lucide-react';
import { Modal } from '../dialogs/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { api, ApiError } from '../../services/api';
import { cn } from '../../lib/cn';
import type { Producto } from '../../types';

interface Props {
  open: boolean;
  productos: Producto[];
  categorias: { value: string; label: string }[];
  onClose: () => void;
  onSaved: () => void;
}

const stockDe = (p: Producto) => Number(p.stock) || 0;
const minDe = (p: Producto) => Number(p.stock_minimo ?? 5);

/** Reponer varios productos de golpe: marcas los que llegaron y pones cuántos (ej. de 10 en 10) */
export function ReponerLoteModal({ open, productos, categorias, onClose, onSaved }: Props) {
  const [categoria, setCategoria] = useState('todas');
  const [soloFaltan, setSoloFaltan] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [marcados, setMarcados] = useState<Record<number, boolean>>({});
  const [cantidades, setCantidades] = useState<Record<number, number>>({});
  const [paraTodos, setParaTodos] = useState(10);
  const [nota, setNota] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setCategoria('todas'); setSoloFaltan(true); setBusqueda(''); setMarcados({}); setCantidades({}); setParaTodos(10); setNota(''); }
  }, [open]);

  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return productos
      .filter((p) => p.activo)
      .filter((p) => categoria === 'todas' || p.categoria_pos === categoria)
      .filter((p) => !soloFaltan || stockDe(p) < minDe(p))
      .filter((p) => !q || p.nombre.toLowerCase().includes(q))
      .sort((a, b) => stockDe(a) - stockDe(b) || a.nombre.localeCompare(b.nombre));
  }, [productos, categoria, soloFaltan, busqueda]);

  const cant = (p: Producto) => cantidades[p.id] ?? paraTodos;
  const elegidos = productos.filter((p) => marcados[p.id]);
  const unidades = elegidos.reduce((a, p) => a + cant(p), 0);
  const todosMarcados = visibles.length > 0 && visibles.every((p) => marcados[p.id]);

  function marcarVista(valor: boolean) {
    setMarcados((prev) => { const n = { ...prev }; for (const p of visibles) n[p.id] = valor; return n; });
  }
  function aplicarATodos(n: number) {
    setParaTodos(n);
    setCantidades((prev) => { const c = { ...prev }; for (const p of elegidos) c[p.id] = n; return c; });
  }

  async function guardar() {
    if (elegidos.length === 0) { toast.error('Marca al menos un producto'); return; }
    if (elegidos.some((p) => !(cant(p) >= 1))) { toast.error('Todas las cantidades deben ser 1 o más'); return; }
    setBusy(true);
    try {
      const r = await api.post<{ productos: number; unidades: number }>('/productos/reponer-lote', {
        items: elegidos.map((p) => ({ producto_id: p.id, cantidad: Math.floor(cant(p)) })),
        nota: nota.trim() || null,
      });
      toast.success(`✓ Stock repuesto: ${r.productos} producto${r.productos !== 1 ? 's' : ''} · ${r.unidades} unidades`);
      onSaved();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo reponer');
    } finally { setBusy(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title="Reponer varios productos" description="Marca lo que llegó y cuántos. Puedes poner la misma cantidad a todos de golpe." size="lg">
      <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
        <div className="flex flex-wrap gap-2">
          {[{ value: 'todas', label: 'Todas' }, ...categorias].map((c) => (
            <button key={c.value} type="button" onClick={() => setCategoria(c.value)}
              className={cn('px-3 py-1.5 rounded-full border-2 text-sm font-medium transition', categoria === c.value ? 'border-accent bg-accent text-text-inverse' : 'border-border-color bg-bg-surface hover:border-accent/60')}>
              {c.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[12rem]">
            <Search className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar producto..." className="pl-9" />
          </div>
          <label className="flex items-center gap-2 text-sm cursor-pointer"><input type="checkbox" checked={soloFaltan} onChange={(e) => setSoloFaltan(e.target.checked)} className="size-4" />Solo lo que falta</label>
        </div>

        <div className="rounded-xl border-2 border-accent/40 bg-accent/5 p-3 flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-sm font-semibold cursor-pointer">
            <input type="checkbox" checked={todosMarcados} onChange={(e) => marcarVista(e.target.checked)} className="size-5" />
            Marcar todos los de esta lista ({visibles.length})
          </label>
          <span className="text-sm text-text-secondary ml-auto">Cantidad para todos los marcados:</span>
          {[5, 10, 20, 50].map((n) => (
            <button key={n} type="button" onClick={() => aplicarATodos(n)} className={cn('h-9 px-3 rounded-lg border-2 text-sm font-bold', paraTodos === n ? 'bg-accent text-text-inverse border-accent' : 'border-border-color bg-bg-surface hover:border-accent')}>{n}</button>
          ))}
          <Input type="number" min={1} value={paraTodos} onChange={(e) => aplicarATodos(Math.max(1, Math.floor(Number(e.target.value) || 1)))} className="w-20 text-center font-bold" aria-label="Otra cantidad" />
        </div>

        <div className="max-h-[22rem] overflow-y-auto rounded-xl border border-border-color divide-y divide-border-color">
          {visibles.length === 0 && <p className="p-8 text-center text-sm text-text-muted">No hay productos con ese filtro.</p>}
          {visibles.map((p) => {
            const agotado = stockDe(p) === 0;
            const marcado = !!marcados[p.id];
            return (
              <div key={p.id} className={cn('flex items-center gap-3 px-3 py-2.5', marcado && 'bg-accent/5')}>
                <input type="checkbox" checked={marcado} onChange={(e) => setMarcados((m) => ({ ...m, [p.id]: e.target.checked }))} className="size-5 shrink-0" aria-label={`Marcar ${p.nombre}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-text-primary truncate">{p.nombre}</span>
                  <span className={cn('inline-block mt-0.5 px-2 py-0.5 rounded-md text-[11px] font-bold', agotado ? 'bg-red-600 text-white' : stockDe(p) < minDe(p) ? 'bg-amber-500 text-slate-900' : 'bg-emerald-600 text-white')}>
                    {agotado ? 'AGOTADO' : `Hay ${stockDe(p)}`}
                  </span>
                </span>
                <Input type="number" min={1} value={cant(p)} disabled={!marcado} onChange={(e) => setCantidades((c) => ({ ...c, [p.id]: Math.max(1, Math.floor(Number(e.target.value) || 1)) }))} className="w-20 text-center font-bold" aria-label={`Cantidad de ${p.nombre}`} />
              </div>
            );
          })}
        </div>

        <Input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={255} placeholder="Nota (opcional). Ej. Pedido del proveedor del lunes" />

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <p className="text-sm text-text-secondary flex-1">{elegidos.length === 0 ? 'Marca los productos que llegaron' : <><strong className="text-text-primary">{elegidos.length}</strong> productos · <strong className="text-text-primary">{unidades}</strong> unidades</>}</p>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button size="lg" onClick={guardar} isLoading={busy} disabled={elegidos.length === 0}><PackagePlus className="size-5" />Reponer {elegidos.length || ''} producto{elegidos.length !== 1 ? 's' : ''}</Button>
        </div>
      </div>
    </Modal>
  );
}
