// ============================================================================
// Almacen.tsx — Módulo de Almacén
// UBICACIÓN: src/pages/Almacen.tsx
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import {
  Package,
  Boxes,
  Loader2,
  Check,
  Plus,
  AlertTriangle,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Label } from '../components/ui/Label';
import { Input } from '../components/ui/Input';
import { cn } from '../lib/cn';

type Tab = 'stock' | 'distribucion';

interface StockItem {
  id: number;
  area: 'limpieza' | 'recepcion' | 'lavanderia';
  nombre: string;
  unidad: string;
  cantidad_actual: number;
  umbral_minimo: number | null;
}

interface DistribucionItem {
  id: number;
  fecha: string;
  usuario_nombre: string;
  stock_nombre: string;
  stock_unidad: string;
  area: string;
  cantidad: number;
}

const AREA_LABEL: Record<string, string> = {
  limpieza: 'Limpieza',
  recepcion: 'Recepción',
  lavanderia: 'Lavandería',
};

export default function AlmacenPage() {
  const [tab, setTab] = useState<Tab>('stock');

  return (
    <>
      <Header title="Almacén" description="Stock de insumos y distribución a trabajadores" />
      <div className="flex-1 p-4 md:p-8 space-y-4">
        <div className="flex gap-1 border-b border-border-color overflow-x-auto">
          <TabButton active={tab === 'stock'} onClick={() => setTab('stock')} icon={Boxes} label="Stock" />
          <TabButton active={tab === 'distribucion'} onClick={() => setTab('distribucion')} icon={Package} label="Distribución" />
        </div>
        <div className="pt-2">
          {tab === 'stock' && <StockTab />}
          {tab === 'distribucion' && <DistribucionTab />}
        </div>
      </div>
    </>
  );
}

function TabButton({ active, onClick, icon: Icon, label }: {
  active: boolean; onClick: () => void; icon: typeof Boxes; label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 transition whitespace-nowrap ${
        active ? 'border-accent text-accent' : 'border-transparent text-text-secondary hover:text-text-primary'
      }`}
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}

// ============================================================================
// Stock
// ============================================================================

function StockTab() {
  const stock = useApi<StockItem[]>(() => api.get('/almacen/stock'));
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [valorEditado, setValorEditado] = useState<number>(0);

  async function guardarEdicion(id: number) {
    try {
      await api.put(`/almacen/stock/${id}`, { cantidad_actual: valorEditado });
      toast.success('Stock actualizado');
      setEditandoId(null);
      stock.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    }
  }

  if (stock.loading) {
    return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;
  }

  const items = stock.data ?? [];
  const porArea = items.reduce<Record<string, StockItem[]>>((acc, it) => {
    (acc[it.area] ??= []).push(it);
    return acc;
  }, {});

  const bajos = items.filter((it) => it.umbral_minimo != null && it.cantidad_actual < it.umbral_minimo);

  return (
    <div className="space-y-6">
      {bajos.length > 0 && (
        <div className="flex items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning">
          <AlertTriangle className="size-4 shrink-0" />
          {bajos.length} ítem{bajos.length !== 1 ? 's' : ''} con stock bajo el mínimo
        </div>
      )}

      {Object.entries(porArea).map(([area, lista]) => (
        <div key={area}>
          <h3 className="text-sm font-semibold text-text-primary mb-2">{AREA_LABEL[area] ?? area}</h3>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {lista.map((it) => {
              const esBajo = it.umbral_minimo != null && it.cantidad_actual < it.umbral_minimo;
              return (
                <Card key={it.id} className={cn(esBajo && 'border-warning/40')}>
                  <CardContent className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm text-text-primary truncate">{it.nombre}</p>
                      <p className="text-xs text-text-muted">{it.unidad}{it.umbral_minimo != null && ` · mín. ${it.umbral_minimo}`}</p>
                    </div>
                    {editandoId === it.id ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={valorEditado}
                          onChange={(e) => setValorEditado(Number(e.target.value))}
                          className="w-20 rounded-md border border-border-color bg-bg-elevated px-2 py-1 text-sm text-text-primary"
                          autoFocus
                        />
                        <button onClick={() => guardarEdicion(it.id)} className="text-success hover:opacity-70">
                          <Check className="size-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => { setEditandoId(it.id); setValorEditado(it.cantidad_actual); }}
                        className={cn('shrink-0 text-lg font-semibold tabular-nums hover:opacity-70', esBajo ? 'text-warning' : 'text-accent')}
                        title="Click para editar (ej. cuando llega una compra nueva)"
                      >
                        {it.cantidad_actual}
                      </button>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================================
// Distribución
// ============================================================================

function DistribucionTab() {
  const distribucion = useApi<DistribucionItem[]>(() => api.get('/almacen/distribucion'));
  const [creando, setCreando] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setCreando(true)}>
          <Plus className="size-4" />
          Registrar entrega
        </Button>
      </div>

      {distribucion.loading ? (
        <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>
      ) : (distribucion.data ?? []).length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Boxes className="size-12 text-text-muted mx-auto mb-3" />
            <p className="text-text-secondary">Aún no hay entregas registradas</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-2">
          {(distribucion.data ?? []).map((d) => (
            <Card key={d.id}>
              <CardContent className="p-4 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-text-primary">
                    {d.usuario_nombre} <span className="text-text-muted font-normal">· {AREA_LABEL[d.area] ?? d.area}</span>
                  </p>
                  <p className="text-xs text-text-secondary">
                    {d.cantidad} {d.stock_unidad} de {d.stock_nombre}
                  </p>
                </div>
                <span className="text-xs text-text-muted tabular-nums">{formatFecha(d.fecha)}</span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <NuevaDistribucionModal open={creando} onClose={() => setCreando(false)} onSaved={() => { setCreando(false); distribucion.refetch(); }} />
    </div>
  );
}

function NuevaDistribucionModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const stock = useApi<StockItem[]>(() => (open ? api.get('/almacen/stock') : Promise.resolve([])));
  const [fecha, setFecha] = useState(new Date().toISOString().slice(0, 10));
  const [usuarioId, setUsuarioId] = useState('');
  const [stockId, setStockId] = useState('');
  const [cantidad, setCantidad] = useState('1');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function guardar() {
    if (!usuarioId || !stockId) { toast.error('Completa el trabajador y el insumo'); return; }
    setBusy(true);
    try {
      await api.post('/almacen/distribucion', {
        fecha,
        usuario_id: Number(usuarioId),
        stock_id: Number(stockId),
        cantidad: Number(cantidad),
      });
      toast.success('Entrega registrada');
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <Card className="w-full max-w-md" onClick={(e: React.MouseEvent) => e.stopPropagation()}>
        <CardContent className="p-5 space-y-3">
          <h3 className="text-sm font-semibold text-text-primary mb-2">Registrar entrega de insumo</h3>
          <div>
            <Label htmlFor="fecha-dist">Fecha</Label>
            <Input id="fecha-dist" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="usuario-dist">ID de usuario que recibe</Label>
            <Input id="usuario-dist" type="number" value={usuarioId} onChange={(e) => setUsuarioId(e.target.value)} placeholder="Ej: 5" className="mt-1" />
          </div>
          <div>
            <Label htmlFor="stock-dist">Insumo</Label>
            <select
              id="stock-dist"
              value={stockId}
              onChange={(e) => setStockId(e.target.value)}
              className="w-full mt-1 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="">Selecciona un insumo...</option>
              {(stock.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {AREA_LABEL[s.area]} — {s.nombre} (disp. {s.cantidad_actual} {s.unidad})
                </option>
              ))}
            </select>
          </div>
          <div>
            <Label htmlFor="cantidad-dist">Cantidad</Label>
            <Input id="cantidad-dist" type="number" min={0} step="0.01" value={cantidad} onChange={(e) => setCantidad(e.target.value)} className="mt-1" />
          </div>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" onClick={onClose} disabled={busy} className="flex-1">Cancelar</Button>
            <Button onClick={guardar} isLoading={busy} className="flex-1">Guardar</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function formatFecha(s: string): string {
  return new Date(s + 'T00:00:00').toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}
