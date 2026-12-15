import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { PackagePlus, Search, ClipboardCheck } from 'lucide-react';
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
const sinCargar = (p: Producto) => p.stock === null || p.stock === undefined;
const minDe = (p: Producto) => Number(p.stock_minimo ?? 5);

type Modo = 'sumar' | 'fijar';

/**
 * Stock de varios productos de golpe.
 *  · Sumar: llegó mercadería → marcas los que llegaron y pones cuántos se SUMAN.
 *  · Fijar: inventario/corrección → marcas productos y los dejas EN un número (ej. todos en 25).
 */
export function ReponerLoteModal({ open, productos, categorias, onClose, onSaved }: Props) {
  const [categoria, setCategoria] = useState('todas');
  const [soloFaltan, setSoloFaltan] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [marcados, setMarcados] = useState<Record<number, boolean>>({});
  const [cantidades, setCantidades] = useState<Record<number, number>>({});
  const [modo, setModo] = useState<Modo>('sumar');
  const [paraTodos, setParaTodos] = useState(10);
  const [nota, setNota] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) { setModo('sumar'); setCategoria('todas'); setSoloFaltan(true); setBusqueda(''); setMarcados({}); setCantidades({}); setParaTodos(10); setNota(''); }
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

  const minimo = modo === 'sumar' ? 1 : 0;
  const rapidos = modo === 'sumar' ? [5, 10, 20, 50] : [0, 10, 25, 50];
  const cant = (p: Producto) => cantidades[p.id] ?? paraTodos;

  function cambiarModo(m: Modo) {
    if (m === modo) return;
    setModo(m);
    setCantidades({});
    setParaTodos(m === 'sumar' ? 10 : 25);
    // Para fijar un inventario se trabaja sobre TODO; para sumar, sobre lo que falta
    setSoloFaltan(m === 'sumar');
  }
  const elegidos = productos.filter((p) => marcados[p.id]);
  const unidades = elegidos.reduce((a, p) => a + cant(p), 0);
  const suben = elegidos.filter((p) => cant(p) > stockDe(p)).length;
  const bajan = elegidos.filter((p) => cant(p) < stockDe(p)).length;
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
    if (elegidos.some((p) => !(cant(p) >= minimo))) { toast.error(modo === 'sumar' ? 'Todas las cantidades deben ser 1 o más' : 'Las cantidades no pueden ser negativas'); return; }
    setBusy(true);
    try {
      if (modo === 'sumar') {
        const r = await api.post<{ productos: number; unidades: number }>('/productos/reponer-lote', {
          items: elegidos.map((p) => ({ producto_id: p.id, cantidad: Math.floor(cant(p)) })),
          nota: nota.trim() || null,
        });
        toast.success(`✓ Stock repuesto: ${r.productos} producto${r.productos !== 1 ? 's' : ''} · ${r.unidades} unidades`);
      } else {
        const r = await api.post<{ productos: number; subieron: number; bajaron: number }>('/productos/fijar-stock-lote', {
          items: elegidos.map((p) => ({ producto_id: p.id, stock: Math.floor(cant(p)) })),
          nota: nota.trim() || null,
        });
        toast.success(`✓ Stock ajustado en ${r.productos} producto${r.productos !== 1 ? 's' : ''} (${r.subieron} subieron · ${r.bajaron} bajaron)`);
      }
      onSaved();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo guardar el stock');
    } finally { setBusy(false); }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={modo === 'sumar' ? 'Reponer varios productos' : 'Ajustar el stock de varios productos'}
      description={modo === 'sumar'
        ? 'Marca lo que llegó y cuántos se SUMAN. Puedes poner la misma cantidad a todos de golpe.'
        : 'Marca los productos y déjalos EN un número (por ejemplo, todos en 25). Reemplaza el stock actual.'}
      size="lg"
    >
      <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
        <div className="flex gap-1 p-1 rounded-xl bg-bg-elevated border border-border-color" role="group" aria-label="Qué quieres hacer con el stock">
          <button type="button" aria-pressed={modo === 'sumar'} onClick={() => cambiarModo('sumar')}
            className={cn('flex-1 flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition', modo === 'sumar' ? 'bg-accent text-text-inverse shadow-sm' : 'text-text-secondary hover:text-text-primary')}>
            <PackagePlus className="size-4" aria-hidden />Sumar lo que llegó
          </button>
          <button type="button" aria-pressed={modo === 'fijar'} onClick={() => cambiarModo('fijar')}
            className={cn('flex-1 flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition', modo === 'fijar' ? 'bg-accent text-text-inverse shadow-sm' : 'text-text-secondary hover:text-text-primary')}>
            <ClipboardCheck className="size-4" aria-hidden />Dejar el stock en…
          </button>
        </div>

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
          <span className="text-sm text-text-secondary ml-auto whitespace-nowrap">{modo === 'sumar' ? 'Cantidad para todos los marcados:' : 'Dejar todos los marcados en:'}</span>
          {rapidos.map((n) => (
            <button key={n} type="button" onClick={() => aplicarATodos(n)} className={cn('h-9 px-3 rounded-lg border-2 text-sm font-bold', paraTodos === n ? 'bg-accent text-text-inverse border-accent' : 'border-border-color bg-bg-surface hover:border-accent')}>{n}</button>
          ))}
          <div className="w-20 shrink-0"><Input type="number" min={minimo} value={paraTodos} onChange={(e) => aplicarATodos(Math.max(minimo, Math.floor(Number(e.target.value) || minimo)))} className="w-full text-center font-bold" aria-label="Otra cantidad" /></div>
        </div>

        <div className="max-h-[22rem] overflow-y-auto rounded-xl border border-border-color divide-y divide-border-color">
          {visibles.length === 0 && <p className="p-8 text-center text-sm text-text-muted">No hay productos con ese filtro.</p>}
          {visibles.map((p) => {
            const agotado = stockDe(p) === 0;
            const vacio = sinCargar(p);
            const marcado = !!marcados[p.id];
            return (
              <div key={p.id} className={cn('flex items-center gap-3 px-3 py-2.5', marcado && 'bg-accent/5')}>
                <input type="checkbox" checked={marcado} onChange={(e) => setMarcados((m) => ({ ...m, [p.id]: e.target.checked }))} className="size-5 shrink-0" aria-label={`Marcar ${p.nombre}`} />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium text-text-primary truncate">{p.nombre}</span>
                  <span className={cn('inline-block mt-0.5 px-2 py-0.5 rounded-md text-[11px] font-bold', agotado ? 'bg-red-600 text-white' : stockDe(p) < minDe(p) ? 'bg-amber-500 text-slate-900' : 'bg-emerald-600 text-white')}>
                    {vacio ? 'SIN STOCK CARGADO' : agotado ? 'AGOTADO' : `Hay ${stockDe(p)}`}
                  </span>
                </span>
                {marcado && (
                  <span className="text-xs text-text-muted tabular-nums hidden sm:inline">
                    {modo === 'sumar' ? `→ quedará ${stockDe(p) + cant(p)}` : `${stockDe(p)} → ${cant(p)}`}
                  </span>
                )}
                <div className="w-20 shrink-0"><Input type="number" min={minimo} value={cant(p)} disabled={!marcado} onChange={(e) => setCantidades((c) => ({ ...c, [p.id]: Math.max(minimo, Math.floor(Number(e.target.value) || minimo)) }))} className="w-full text-center font-bold" aria-label={`${modo === 'sumar' ? 'Cantidad' : 'Stock final'} de ${p.nombre}`} /></div>
              </div>
            );
          })}
        </div>

        <Input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={255} placeholder={modo === 'sumar' ? 'Nota (opcional). Ej. Pedido del proveedor del lunes' : 'Nota (opcional). Ej. Inventario de diciembre'} />

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <p className="text-sm text-text-secondary flex-1">{elegidos.length === 0 ? (modo === 'sumar' ? 'Marca los productos que llegaron' : 'Marca los productos que quieres ajustar') : modo === 'sumar' ? <><strong className="text-text-primary">{elegidos.length}</strong> productos · <strong className="text-text-primary">{unidades}</strong> unidades</> : <><strong className="text-text-primary">{elegidos.length}</strong> productos · <strong className="text-text-primary">{suben}</strong> subirán · <strong className="text-text-primary">{bajan}</strong> bajarán</>}</p>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button size="lg" onClick={guardar} isLoading={busy} disabled={elegidos.length === 0}>{modo === 'sumar' ? <PackagePlus className="size-5" /> : <ClipboardCheck className="size-5" />}{modo === 'sumar' ? 'Reponer' : 'Ajustar'} {elegidos.length || ''} producto{elegidos.length !== 1 ? 's' : ''}</Button>
        </div>
      </div>
    </Modal>
  );
}
