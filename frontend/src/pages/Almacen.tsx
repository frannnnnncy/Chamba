// ============================================================================
// Almacen.tsx — Módulo de Almacén
// UBICACIÓN: src/pages/Almacen.tsx
// ============================================================================

import { useState, useEffect, useMemo } from 'react';
import { toast } from 'sonner';
import {
  Package,
  Boxes,
  Loader2,
  Plus,
  AlertTriangle,
  Droplet,
  Sparkles,
  Waves,
  ShowerHead,
  Pencil,
  Search,
  PackagePlus,
  Info,
  Minus,
  X,
  ShoppingBag,
  Download,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { armarListaCompras, listaComprasPDF, listaComprasExcel } from '../lib/listaCompras';
import CompraseInsumosPage from './CompraseInsumos';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Modal } from '../components/dialogs/Modal';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Label } from '../components/ui/Label';
import { Input } from '../components/ui/Input';
import { cn } from '../lib/cn';
import { hoyLocal } from '../lib/fecha';

type Tab = 'stock' | 'distribucion' | 'compras';

interface StockItem {
  id: number;
  area: 'limpieza' | 'recepcion' | 'lavanderia';
  nombre: string;
  unidad: string;
  cantidad_actual: number;
  umbral_minimo: number | null;
  /** Si ya está en la lista de Compras (ligado: al marcarlo comprado, el stock sube solo) */
  compra_id?: number | null;
}

// Ícono aproximado según el nombre del insumo, para que el catálogo se
// reconozca de un vistazo en vez de ser solo texto plano.
function iconoInsumo(nombre: string): typeof Package {
  const n = nombre.toLowerCase();
  if (n.includes('papel')) return Droplet;
  if (n.includes('jabon') || n.includes('jabón') || n.includes('shampoo') || n.includes('champú')) return ShowerHead;
  if (n.includes('toalla')) return Waves;
  if (n.includes('detergente') || n.includes('cloro') || n.includes('limpia')) return Sparkles;
  return Package;
}

const AREA_LABEL: Record<string, string> = {
  limpieza: 'Limpieza',
  recepcion: 'Recepción',
  lavanderia: 'Lavandería',
};

const TABS: Array<{ id: Tab; label: string; icon: typeof Boxes; ayuda: string }> = [
  {
    id: 'stock',
    label: 'Stock de insumos',
    icon: Boxes,
    ayuda:
      'Lo que hay en el almacén (papel, jabón, detergente, etc.). El color te avisa qué hay que comprar: rojo = agotado, amarillo = queda poco, verde = hay suficiente. Cuando llegue una compra usa "+ Llegó mercadería".',
  },
  {
    id: 'compras',
    label: 'Compras y pagos',
    icon: ShoppingBag,
    ayuda: 'Cuándo comprar de nuevo y qué servicios hay que pagar (calendario). Lo que se acaba en "Stock de insumos" se repone aquí; cuando llega la mercadería vuelve a Stock con "+ Llegó mercadería".',
  },
  {
    id: 'distribucion',
    label: 'Entregas al personal',
    icon: Package,
    ayuda: 'Registro de los insumos que se le entregan a cada trabajador (quién se llevó qué y cuándo). Al registrar una entrega, el stock baja solo.',
  },
];

/** Baja la lista de compras: lo que falta en el almacén + las compras programadas que ya tocan */
function DescargarListaCompras() {
  const [abierto, setAbierto] = useState(false);
  const [busy, setBusy] = useState(false);

  async function bajar(formato: 'pdf' | 'excel') {
    setBusy(true);
    try {
      const lista = await armarListaCompras();
      if (lista.insumos.length === 0 && lista.programadas.length === 0) {
        toast.info('No hay nada por comprar ahora: el almacén está completo y no hay compras programadas esta semana.');
        return;
      }
      if (formato === 'pdf') listaComprasPDF(lista); else listaComprasExcel(lista);
      toast.success(`Lista descargada: ${lista.insumos.length} insumos que faltan y ${lista.programadas.length} compras programadas`);
      setAbierto(false);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo armar la lista');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <Button variant="outline" onClick={() => setAbierto((v) => !v)} isLoading={busy} title="Descargar lo que hay que comprar">
        <Download className="size-4" />
        <span className="hidden sm:inline">Descargar lista de compras</span>
      </Button>
      {abierto && (
        <div className="absolute right-0 mt-2 w-64 rounded-xl border border-border-color bg-bg-surface shadow-xl z-50 p-2 space-y-1">
          <p className="px-2 pt-1 text-xs text-text-secondary">Incluye los insumos que faltan y las compras programadas de esta semana.</p>
          <button type="button" onClick={() => bajar('pdf')} className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-text-primary hover:bg-bg-elevated">📄 PDF para imprimir (con casillas ☐)</button>
          <button type="button" onClick={() => bajar('excel')} className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-text-primary hover:bg-bg-elevated">📊 Excel (para editar)</button>
        </div>
      )}
    </div>
  );
}

export default function AlmacenPage() {
  const [params, setParams] = useSearchParams();
  const pedida = params.get('tab');
  const tab: Tab = pedida === 'compras' || pedida === 'distribucion' ? pedida : 'stock';
  const setTab = (t: Tab) => setParams(t === 'stock' ? {} : { tab: t });
  const actual = TABS.find((t) => t.id === tab)!;

  return (
    <>
      <Header title="Almacén y Compras" description="Los insumos del hotel: cuánto hay, quién se los lleva y cuándo comprar o pagar" actions={<DescargarListaCompras />} />
      <div className="flex-1 p-4 md:p-8 space-y-4">
        <div className="flex gap-1 border-b border-border-color overflow-x-auto">
          {TABS.map((t) => (
            <TabButton key={t.id} active={tab === t.id} onClick={() => setTab(t.id)} icon={t.icon} label={t.label} />
          ))}
        </div>
        <p className="flex items-start gap-2 text-sm text-text-secondary">
          <Info className="size-4 mt-0.5 shrink-0 text-accent" />
          {actual.ayuda}
        </p>
        <div className="pt-1">
          {tab === 'stock' && <StockTab />}
          {tab === 'distribucion' && <DistribucionTab />}
          {tab === 'compras' && <CompraseInsumosPage embedded />}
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

type EstadoInsumo = 'agotado' | 'bajo' | 'ok';

function estadoInsumo(it: StockItem): EstadoInsumo {
  if (it.cantidad_actual <= 0) return 'agotado';
  if (it.umbral_minimo != null && it.cantidad_actual < it.umbral_minimo) return 'bajo';
  return 'ok';
}

const INSUMO_ESTILO: Record<EstadoInsumo, { caja: string; barra: string; etiqueta: string }> = {
  agotado: { caja: 'bg-red-600 text-white', barra: 'bg-red-300', etiqueta: 'AGOTADO' },
  bajo: { caja: 'bg-amber-500 text-slate-900', barra: 'bg-amber-200', etiqueta: 'QUEDA POCO' },
  ok: { caja: 'bg-emerald-600 text-white', barra: 'bg-emerald-300', etiqueta: 'HAY SUFICIENTE' },
};

/** Sin decimales cuando la cantidad es entera (10, no 10.00) */
function numero(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(2);
}

function StockTab() {
  const stock = useApi<StockItem[]>(() => api.get('/almacen/stock'));
  const [creando, setCreando] = useState(false);
  const [editandoDetalle, setEditandoDetalle] = useState<StockItem | null>(null);
  const [recibiendo, setRecibiendo] = useState<StockItem | null>(null);
  const [area, setArea] = useState<string>('todas');
  const [busqueda, setBusqueda] = useState('');
  const [soloReponer, setSoloReponer] = useState(false);

  // MySQL entrega los DECIMAL como texto: se convierten a número una sola vez
  const items = useMemo<StockItem[]>(
    () =>
      (stock.data ?? []).map((it) => ({
        ...it,
        cantidad_actual: Number(it.cantidad_actual),
        umbral_minimo: it.umbral_minimo == null ? null : Number(it.umbral_minimo),
      })),
    [stock.data]
  );

  const resumen = useMemo(() => {
    let agotados = 0;
    let bajos = 0;
    for (const it of items) {
      const e = estadoInsumo(it);
      if (e === 'agotado') agotados += 1;
      else if (e === 'bajo') bajos += 1;
    }
    return { agotados, bajos };
  }, [items]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const peso: Record<EstadoInsumo, number> = { agotado: 0, bajo: 1, ok: 2 };
    return items
      .filter((it) => area === 'todas' || it.area === area)
      .filter((it) => !q || it.nombre.toLowerCase().includes(q))
      .filter((it) => !soloReponer || estadoInsumo(it) !== 'ok')
      .sort((a, b) => peso[estadoInsumo(a)] - peso[estadoInsumo(b)] || a.nombre.localeCompare(b.nombre));
  }, [items, area, busqueda, soloReponer]);

  async function agregarACompras(it: StockItem) {
    try {
      const r = await api.post<{ cantidad: number }>(`/almacen/stock/${it.id}/agregar-a-compras`, {});
      toast.success(`✓ ${it.nombre} agregado a Compras (${r.cantidad} ${it.unidad}). Al marcarlo comprado, el stock sube solo.`);
      stock.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo agregar a Compras');
    }
  }

  if (stock.loading) {
    return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;
  }

  const areas = [
    { id: 'todas', label: 'Todas', n: items.length },
    ...(['limpieza', 'recepcion', 'lavanderia'] as const).map((a) => ({
      id: a, label: AREA_LABEL[a], n: items.filter((it) => it.area === a).length,
    })),
  ];

  return (
    <div className="space-y-4">
      {/* Resumen de lo urgente */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="px-4 py-2 rounded-lg bg-bg-surface border border-border-color text-sm">
          <span className="font-bold text-text-primary tabular-nums">{items.length}</span>{' '}
          <span className="text-text-secondary">insumos</span>
        </div>
        <button
          type="button"
          onClick={() => setSoloReponer((v) => !v)}
          title="Ver solo lo que hay que comprar"
          className={cn('px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2',
            resumen.agotados > 0 ? 'bg-red-600 text-white' : 'bg-bg-surface border border-border-color text-text-secondary')}
        >
          <AlertTriangle className="size-4" />{resumen.agotados} agotado{resumen.agotados !== 1 ? 's' : ''}
        </button>
        <button
          type="button"
          onClick={() => setSoloReponer((v) => !v)}
          title="Ver solo lo que hay que comprar"
          className={cn('px-4 py-2 rounded-lg text-sm font-semibold',
            resumen.bajos > 0 ? 'bg-amber-500 text-slate-900' : 'bg-bg-surface border border-border-color text-text-secondary')}
        >
          {resumen.bajos} con poco stock
        </button>
        <label className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border-color bg-bg-surface text-sm text-text-primary cursor-pointer">
          <input type="checkbox" checked={soloReponer} onChange={(e) => setSoloReponer(e.target.checked)} className="accent-accent" />
          Solo lo que hay que comprar
        </label>
        <div className="flex-1" />
        <Button size="sm" onClick={() => setCreando(true)}>
          <Plus className="size-4" />
          Nuevo insumo
        </Button>
      </div>

      {/* Áreas */}
      <div className="flex flex-wrap gap-2">
        {areas.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setArea(a.id)}
            className={cn('px-3.5 py-1.5 rounded-full border-2 text-sm font-medium transition',
              area === a.id ? 'border-accent bg-accent text-text-inverse' : 'border-border-color bg-bg-surface text-text-primary hover:border-accent/60')}
          >
            {a.label} <span className={cn('ml-1 text-xs', area === a.id ? 'opacity-80' : 'text-text-muted')}>{a.n}</span>
          </button>
        ))}
      </div>

      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted" />
        <input
          type="text"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar insumo por nombre..."
          className="w-full rounded-lg border border-border-color bg-bg-surface pl-9 pr-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
        />
      </div>

      {items.length === 0 && (
        <Card>
          <CardContent className="p-12 text-center">
            <Boxes className="size-12 text-text-muted mx-auto mb-3" />
            <p className="text-text-secondary">Aún no hay insumos registrados</p>
          </CardContent>
        </Card>
      )}
      {items.length > 0 && filtrados.length === 0 && <p className="text-center text-text-muted py-8">No hay insumos con ese filtro.</p>}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {filtrados.map((it) => {
          const estado = estadoInsumo(it);
          const est = INSUMO_ESTILO[estado];
          const Icono = iconoInsumo(it.nombre);
          const minimo = it.umbral_minimo;
          const tope = Math.max((minimo ?? 0) * 3, it.cantidad_actual, 1);
          return (
            <Card key={it.id}>
              <CardContent className="p-0 overflow-hidden">
                <div className="p-3.5 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="size-9 rounded-lg bg-accent/10 flex items-center justify-center shrink-0">
                      <Icono className="size-5 text-accent" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-text-primary leading-snug">{it.nombre}</p>
                      <p className="text-xs text-text-muted">{AREA_LABEL[it.area] ?? it.area} · en {it.unidad}</p>
                    </div>
                  </div>
                  <button type="button" onClick={() => setEditandoDetalle(it)} className="p-1.5 rounded-md text-text-muted hover:text-accent hover:bg-bg-elevated shrink-0" title="Editar nombre, unidad o mínimo">
                    <Pencil className="size-4" />
                  </button>
                </div>

                {/* Semáforo: color sólido */}
                <div className={cn('px-3.5 py-2.5', est.caja)}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold tracking-wider">{est.etiqueta}</span>
                    <span className="text-2xl font-extrabold tabular-nums leading-none">{numero(it.cantidad_actual)}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-black/25 overflow-hidden">
                    <div className={cn('h-full rounded-full', est.barra)} style={{ width: `${Math.min(100, (it.cantidad_actual / tope) * 100)}%` }} />
                  </div>
                  <p className="text-[11px] mt-1 opacity-90">{minimo != null ? `Avisar cuando queden menos de ${numero(minimo)}` : 'Sin mínimo definido'}</p>
                </div>

                {estado !== 'ok' && (
                  it.compra_id ? (
                    <Link to="/almacen?tab=compras" className="w-full flex items-center justify-center gap-2 py-2 text-xs font-semibold text-emerald-500 border-t border-border-color hover:bg-bg-elevated">
                      ✓ Ya está en Compras · ver
                    </Link>
                  ) : (
                    <button type="button" onClick={() => agregarACompras(it)} className="w-full flex items-center justify-center gap-2 py-2 text-xs font-bold text-amber-500 border-t border-border-color hover:bg-amber-500 hover:text-slate-900 transition">
                      <ShoppingBag className="size-3.5" />Agregar a la lista de Compras
                    </button>
                  )
                )}
                <button
                  type="button"
                  onClick={() => setRecibiendo(it)}
                  className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-accent hover:bg-accent hover:text-text-inverse transition border-t border-border-color"
                >
                  <PackagePlus className="size-4" />
                  + Llegó mercadería
                </button>
              </CardContent>
            </Card>
          );
        })}
      </div>

      <NuevoInsumoModal open={creando} onClose={() => setCreando(false)} onSaved={() => { setCreando(false); stock.refetch(); }} />
      <EditarInsumoModal item={editandoDetalle} onClose={() => setEditandoDetalle(null)} onSaved={() => { setEditandoDetalle(null); stock.refetch(); }} />
      <EntradaInsumoModal item={recibiendo} onClose={() => setRecibiendo(null)} onSaved={() => { setRecibiendo(null); stock.refetch(); }} />
    </div>
  );
}

/** "Llegó mercadería": se SUMA lo que llegó a lo que ya había */
function EntradaInsumoModal({ item, onClose, onSaved }: { item: StockItem | null; onClose: () => void; onSaved: () => void }) {
  const [cantidad, setCantidad] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => { setCantidad(''); }, [item?.id]);

  if (!item) return null;
  const n = Number(cantidad);
  const valida = Number.isFinite(n) && n > 0;

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!valida) { toast.error('Escribe cuánto llegó (un número mayor a 0)'); return; }
    setBusy(true);
    try {
      await api.put(`/almacen/stock/${item!.id}`, { cantidad_actual: Math.round((item!.cantidad_actual + n) * 100) / 100 });
      toast.success(`${item!.nombre}: ahora hay ${numero(item!.cantidad_actual + n)} ${item!.unidad}`);
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`+ Llegó mercadería — ${item.nombre}`} description="Escribe cuánto llegó. Se suma a lo que ya había." size="sm">
      <form onSubmit={guardar} className="space-y-4">
        <div className="flex items-center justify-between rounded-lg bg-bg-elevated px-4 py-3">
          <div>
            <p className="text-xs text-text-muted uppercase tracking-wide">Hay ahora</p>
            <p className="text-2xl font-bold text-text-primary tabular-nums">{numero(item.cantidad_actual)}</p>
          </div>
          <div className="text-text-muted text-xl">→</div>
          <div className="text-right">
            <p className="text-xs text-text-muted uppercase tracking-wide">Quedará en</p>
            <p className={cn('text-2xl font-bold tabular-nums', valida ? 'text-success' : 'text-text-muted')}>{numero(valida ? item.cantidad_actual + n : item.cantidad_actual)}</p>
          </div>
        </div>
        <div>
          <Label htmlFor="entrada-cantidad">¿Cuánto llegó? (en {item.unidad}) *</Label>
          <Input id="entrada-cantidad" type="number" min={0} step="any" autoFocus value={cantidad} onChange={(e) => setCantidad(e.target.value)} placeholder="Ej: 20" className="mt-1 text-lg" />
        </div>
        <div className="flex gap-2">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy} className="flex-1">Cancelar</Button>
          <Button type="submit" isLoading={busy} disabled={!valida} className="flex-1"><PackagePlus className="size-4" />Sumar</Button>
        </div>
      </form>
    </Modal>
  );
}

function NuevoInsumoModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [area, setArea] = useState<'limpieza' | 'recepcion' | 'lavanderia'>('limpieza');
  const [nombre, setNombre] = useState('');
  const [unidad, setUnidad] = useState('');
  const [cantidadInicial, setCantidadInicial] = useState('0');
  const [umbralMinimo, setUmbralMinimo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setArea('limpieza'); setNombre(''); setUnidad(''); setCantidadInicial('0'); setUmbralMinimo('');
    }
  }, [open]);

  if (!open) return null;

  async function guardar() {
    if (!nombre.trim() || !unidad.trim()) { toast.error('Falta el nombre o la unidad'); return; }
    setBusy(true);
    try {
      await api.post('/almacen/stock', {
        area,
        nombre: nombre.trim(),
        unidad: unidad.trim(),
        cantidad_actual: Number(cantidadInicial) || 0,
        umbral_minimo: umbralMinimo.trim() ? Number(umbralMinimo) : null,
      });
      toast.success('Insumo registrado');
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
          <h3 className="text-sm font-semibold text-text-primary mb-2">Nuevo insumo</h3>
          <div>
            <Label htmlFor="nuevo-area">Área</Label>
            <select id="nuevo-area" value={area} onChange={(e) => setArea(e.target.value as typeof area)}
              className="w-full mt-1 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary focus:outline-none focus:border-accent"
            >
              <option value="limpieza">Limpieza</option>
              <option value="recepcion">Recepción</option>
              <option value="lavanderia">Lavandería</option>
            </select>
          </div>
          <div>
            <Label htmlFor="nuevo-nombre">Nombre</Label>
            <Input id="nuevo-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Ej: Papel higiénico" className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label htmlFor="nuevo-unidad">Unidad</Label><Input id="nuevo-unidad" value={unidad} onChange={(e) => setUnidad(e.target.value)} placeholder="rollos, und, kg..." className="mt-1" /></div>
            <div><Label htmlFor="nuevo-cantidad">Cantidad inicial</Label><Input id="nuevo-cantidad" type="number" min={0} step="0.01" value={cantidadInicial} onChange={(e) => setCantidadInicial(e.target.value)} className="mt-1" /></div>
          </div>
          <div>
            <Label htmlFor="nuevo-umbral">Mínimo antes de alertar (opcional)</Label>
            <Input id="nuevo-umbral" type="number" min={0} step="0.01" value={umbralMinimo} onChange={(e) => setUmbralMinimo(e.target.value)} className="mt-1" />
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

function EditarInsumoModal({ item, onClose, onSaved }: { item: StockItem | null; onClose: () => void; onSaved: () => void }) {
  const [nombre, setNombre] = useState('');
  const [unidad, setUnidad] = useState('');
  const [umbralMinimo, setUmbralMinimo] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (item) {
      setNombre(item.nombre);
      setUnidad(item.unidad);
      setUmbralMinimo(item.umbral_minimo != null ? String(item.umbral_minimo) : '');
    }
  }, [item]);

  if (!item) return null;

  async function guardar() {
    if (!nombre.trim() || !unidad.trim()) { toast.error('Falta el nombre o la unidad'); return; }
    setBusy(true);
    try {
      await api.put(`/almacen/stock/${item!.id}/detalle`, {
        nombre: nombre.trim(),
        unidad: unidad.trim(),
        umbral_minimo: umbralMinimo.trim() ? Number(umbralMinimo) : null,
      });
      toast.success('Insumo actualizado');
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
          <h3 className="text-sm font-semibold text-text-primary mb-2">Editar insumo</h3>
          <div>
            <Label htmlFor="editar-nombre">Nombre</Label>
            <Input id="editar-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label htmlFor="editar-unidad">Unidad</Label><Input id="editar-unidad" value={unidad} onChange={(e) => setUnidad(e.target.value)} className="mt-1" /></div>
            <div><Label htmlFor="editar-umbral">Mínimo</Label><Input id="editar-umbral" type="number" min={0} step="0.01" value={umbralMinimo} onChange={(e) => setUmbralMinimo(e.target.value)} className="mt-1" /></div>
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

// ============================================================================
// Entregas al personal: a quién se le entregó qué, cuánto y cuándo
// ============================================================================

interface DistribucionItem {
  id: number;
  fecha: string;
  creado_en: string;
  lote: string | null;
  usuario_id: number;
  usuario_nombre: string;
  usuario_rol: string;
  entregado_por_nombre: string | null;
  nota: string | null;
  stock_nombre: string;
  stock_unidad: string;
  area: string;
  cantidad: number | string;
}

interface PersonaAlmacen {
  id: number;
  nombres: string;
  apellidos: string;
  rol: string;
  activo?: boolean | number;
}

const ROL_LABEL: Record<string, string> = {
  admin: 'Administración',
  recepcionista: 'Recepción',
  limpieza: 'Limpieza',
  lavanderia: 'Lavandería',
};

const ROL_COLOR: Record<string, string> = {
  limpieza: 'bg-sky-600 text-white',
  lavanderia: 'bg-violet-600 text-white',
  recepcionista: 'bg-amber-600 text-white',
  admin: 'bg-slate-600 text-white',
};

const nombreCorto = (p: { nombres: string; apellidos: string }) =>
  `${p.nombres} ${p.apellidos}`.replace(/\(pendiente\)/i, '').replace(/\s+/g, ' ').trim();

const num = (v: number | string) => Number(v);
const fmtCant = (v: number | string) => {
  const n = num(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, '');
};

type Rango = 'hoy' | 'semana' | 'mes' | 'todo';
const RANGOS: Array<{ id: Rango; label: string }> = [
  { id: 'hoy', label: 'Hoy' },
  { id: 'semana', label: 'Últimos 7 días' },
  { id: 'mes', label: 'Este mes' },
  { id: 'todo', label: 'Todo' },
];

function desdeDe(rango: Rango): string | null {
  const hoy = hoyLocal();
  if (rango === 'hoy') return hoy;
  if (rango === 'mes') return `${hoy.slice(0, 8)}01`;
  if (rango === 'semana') {
    const d = new Date(`${hoy}T00:00:00`);
    d.setDate(d.getDate() - 6);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  return null;
}

interface Entrega {
  key: string;
  fecha: string;
  creado_en: string;
  usuario_id: number;
  usuario_nombre: string;
  usuario_rol: string;
  por: string | null;
  nota: string | null;
  items: DistribucionItem[];
}

function agruparEntregas(filas: DistribucionItem[]): Entrega[] {
  const mapa = new Map<string, Entrega>();
  for (const f of filas) {
    const key = f.lote ? `L-${f.lote}` : `S-${f.id}`;
    const e = mapa.get(key);
    if (e) e.items.push(f);
    else mapa.set(key, { key, fecha: f.fecha, creado_en: f.creado_en, usuario_id: f.usuario_id, usuario_nombre: f.usuario_nombre, usuario_rol: f.usuario_rol, por: f.entregado_por_nombre, nota: f.nota, items: [f] });
  }
  return [...mapa.values()];
}

function formatHora(s: string): string {
  const d = new Date(s.replace(' ', 'T'));
  return isNaN(d.getTime()) ? '' : d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' });
}

function DistribucionTab() {
  const [persona, setPersona] = useState('');
  const [rango, setRango] = useState<Rango>('mes');
  const [creando, setCreando] = useState(false);
  const personal = useApi<PersonaAlmacen[]>(() => api.get('/personal'));

  const consulta = useMemo(() => {
    const p = new URLSearchParams();
    const desde = desdeDe(rango);
    if (desde) p.set('desde', desde);
    if (persona) p.set('usuario_id', persona);
    const q = p.toString();
    return `/almacen/distribucion${q ? `?${q}` : ''}`;
  }, [persona, rango]);

  const distribucion = useApi<DistribucionItem[]>(() => api.get(consulta), { deps: [consulta] });
  const entregas = useMemo(() => agruparEntregas(distribucion.data ?? []), [distribucion.data]);

  // Resumen: cuánto se llevó cada trabajador en el período
  const resumen = useMemo(() => {
    const m = new Map<number, { id: number; nombre: string; rol: string; entregas: Set<string>; totales: Map<string, { n: number; unidad: string; nombre: string }> }>();
    for (const e of entregas) {
      const r = m.get(e.usuario_id) ?? { id: e.usuario_id, nombre: e.usuario_nombre, rol: e.usuario_rol, entregas: new Set<string>(), totales: new Map() };
      r.entregas.add(e.key);
      for (const it of e.items) {
        const k = `${it.stock_nombre}|${it.stock_unidad}`;
        const t = r.totales.get(k) ?? { n: 0, unidad: it.stock_unidad, nombre: it.stock_nombre };
        t.n += num(it.cantidad);
        r.totales.set(k, t);
      }
      m.set(e.usuario_id, r);
    }
    return [...m.values()].sort((a, b) => b.entregas.size - a.entregas.size);
  }, [entregas]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <p className="text-xs text-text-muted mb-1">Período</p>
            <div className="flex flex-wrap gap-1.5">
              {RANGOS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setRango(r.id)}
                  className={cn(
                    'px-3.5 py-2 rounded-full border-2 text-sm font-medium transition',
                    rango === r.id ? 'border-accent bg-accent text-text-inverse' : 'border-border-color bg-bg-surface text-text-primary hover:border-accent/60'
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label htmlFor="filtro-persona" className="text-xs text-text-muted mb-1 block">Trabajador</label>
            <select
              id="filtro-persona"
              value={persona}
              onChange={(e) => setPersona(e.target.value)}
              className="h-10 min-w-[12rem] rounded-md bg-bg-elevated border border-border-color px-3 text-sm text-text-primary"
            >
              <option value="">Todos los trabajadores</option>
              {(personal.data ?? []).filter((p) => p.rol !== 'admin').map((p) => (
                <option key={p.id} value={p.id}>{nombreCorto(p)} · {ROL_LABEL[p.rol] ?? p.rol}</option>
              ))}
            </select>
          </div>
        </div>
        <Button onClick={() => setCreando(true)} size="lg">
          <Plus className="size-5" />
          Registrar entrega
        </Button>
      </div>

      {distribucion.loading && !distribucion.data ? (
        <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>
      ) : entregas.length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Boxes className="size-12 text-text-muted mx-auto mb-3" />
            <p className="text-text-primary font-medium">No hay entregas en este período</p>
            <p className="text-sm text-text-secondary mt-1">Pulsa "Registrar entrega" cuando le des insumos a alguien del personal.</p>
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Resumen por trabajador */}
          {!persona && (
            <div>
              <h3 className="text-sm font-semibold text-text-primary mb-2">Quién se llevó qué (resumen del período)</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {resumen.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setPersona(String(r.id))}
                    className="text-left rounded-xl border-2 border-border-color bg-bg-surface p-3.5 hover:border-accent transition"
                    title="Ver solo las entregas de esta persona"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="size-10 rounded-full bg-accent text-text-inverse flex items-center justify-center font-bold shrink-0">
                        {nombreCorto({ nombres: r.nombre, apellidos: '' }).charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-text-primary truncate">{nombreCorto({ nombres: r.nombre, apellidos: '' })}</p>
                        <span className={cn('inline-block px-2 py-0.5 rounded-md text-[11px] font-bold uppercase', ROL_COLOR[r.rol] ?? 'bg-slate-600 text-white')}>
                          {ROL_LABEL[r.rol] ?? r.rol}
                        </span>
                      </div>
                      <span className="ml-auto text-right shrink-0">
                        <span className="block text-xl font-bold text-text-primary tabular-nums leading-none">{r.entregas.size}</span>
                        <span className="text-[11px] text-text-muted">entrega{r.entregas.size !== 1 ? 's' : ''}</span>
                      </span>
                    </div>
                    <ul className="mt-2.5 text-sm text-text-secondary space-y-0.5">
                      {[...r.totales.values()].map((t) => (
                        <li key={t.nombre + t.unidad} className="flex justify-between gap-2">
                          <span className="truncate">{t.nombre}</span>
                          <span className="font-semibold text-text-primary tabular-nums shrink-0">{fmtCant(t.n)} {t.unidad}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Registro detallado */}
          <div>
            <h3 className="text-sm font-semibold text-text-primary mb-2">
              Registro de entregas {persona && <button type="button" onClick={() => setPersona('')} className="ml-2 text-xs font-medium text-accent hover:underline">Ver a todos</button>}
            </h3>
            <div className="space-y-2">
              {entregas.map((e) => (
                <Card key={e.key}>
                  <CardContent className="p-4">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <p className="font-semibold text-text-primary">{nombreCorto({ nombres: e.usuario_nombre, apellidos: '' })}</p>
                      <span className={cn('px-2 py-0.5 rounded-md text-[11px] font-bold uppercase', ROL_COLOR[e.usuario_rol] ?? 'bg-slate-600 text-white')}>
                        {ROL_LABEL[e.usuario_rol] ?? e.usuario_rol}
                      </span>
                      <span className="ml-auto text-xs text-text-muted tabular-nums">
                        {formatFecha(e.fecha)}{formatHora(e.creado_en) && ` · ${formatHora(e.creado_en)}`}
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {e.items.map((it) => (
                        <span key={it.id} className="inline-flex items-center gap-1.5 rounded-lg bg-bg-elevated border border-border-color px-2.5 py-1 text-sm">
                          <span className="font-bold text-accent tabular-nums">{fmtCant(it.cantidad)} {it.stock_unidad}</span>
                          <span className="text-text-primary">{it.stock_nombre}</span>
                        </span>
                      ))}
                    </div>
                    {(e.nota || e.por) && (
                      <p className="mt-2 text-xs text-text-secondary">
                        {e.nota && <span>📝 {e.nota}</span>}
                        {e.nota && e.por && ' · '}
                        {e.por && <span>Entregó: {nombreCorto({ nombres: e.por, apellidos: '' })}</span>}
                      </p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </>
      )}

      <NuevaDistribucionModal
        open={creando}
        personal={(personal.data ?? []).filter((p) => p.rol !== 'admin' && p.activo !== 0 && p.activo !== false)}
        onClose={() => setCreando(false)}
        onSaved={() => { setCreando(false); distribucion.refetch(); }}
      />
    </div>
  );
}

interface FilaInsumo { clave: number; stockId: string; cantidad: number }

function NuevaDistribucionModal({ open, personal, onClose, onSaved }: { open: boolean; personal: PersonaAlmacen[]; onClose: () => void; onSaved: () => void }) {
  // Se vuelve a pedir cada vez que se abre (si no, la lista quedaba vacía)
  const stock = useApi<StockItem[]>(() => (open ? api.get('/almacen/stock') : Promise.resolve([])), { deps: [open] });
  const [fecha, setFecha] = useState(hoyLocal());
  const [busqueda, setBusqueda] = useState('');
  const [persona, setPersona] = useState<PersonaAlmacen | null>(null);
  const [filas, setFilas] = useState<FilaInsumo[]>([{ clave: 1, stockId: '', cantidad: 1 }]);
  const [nota, setNota] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setFecha(hoyLocal()); setBusqueda(''); setPersona(null); setFilas([{ clave: 1, stockId: '', cantidad: 1 }]); setNota('');
    }
  }, [open]);

  const items = stock.data ?? [];
  const q = busqueda.trim().toLowerCase();
  const grupos = useMemo(() => {
    const visibles = personal.filter((p) => !q || nombreCorto(p).toLowerCase().includes(q));
    const orden = ['limpieza', 'lavanderia', 'recepcionista'];
    return orden
      .map((rol) => ({ rol, gente: visibles.filter((p) => p.rol === rol) }))
      .filter((g) => g.gente.length > 0);
  }, [personal, q]);

  const stockDe = (id: string) => items.find((s) => String(s.id) === id);
  const pedidoPorInsumo = (id: string) => filas.filter((f) => f.stockId === id).reduce((a, f) => a + f.cantidad, 0);

  function cambiarFila(clave: number, cambios: Partial<FilaInsumo>) {
    setFilas((prev) => prev.map((f) => (f.clave === clave ? { ...f, ...cambios } : f)));
  }

  const filasValidas = filas.filter((f) => f.stockId && f.cantidad > 0);
  const excedido = filasValidas.find((f) => { const s = stockDe(f.stockId); return s && pedidoPorInsumo(f.stockId) > num(s.cantidad_actual); });

  async function guardar() {
    if (!persona) { toast.error('Elige a quién se le entrega'); return; }
    if (filasValidas.length === 0) { toast.error('Elige al menos un insumo y su cantidad'); return; }
    if (excedido) { toast.error('Estás entregando más de lo que hay en el almacén'); return; }
    setBusy(true);
    try {
      await api.post('/almacen/distribucion', {
        fecha,
        usuario_id: persona.id,
        nota: nota.trim() || null,
        items: filasValidas.map((f) => ({ stock_id: Number(f.stockId), cantidad: f.cantidad })),
      });
      toast.success(`✓ Entrega registrada para ${nombreCorto(persona)} · ${filasValidas.length} insumo${filasValidas.length !== 1 ? 's' : ''}`);
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Registrar entrega de insumos" description="Quién recibe, qué se lleva y cuánto. El stock baja solo." size="lg">
      <div className="p-5 sm:p-6 space-y-5 overflow-y-auto">
        {/* 1. Quién */}
        <section>
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="font-semibold text-text-primary"><span className="text-accent">1.</span> ¿A quién se le entrega?</p>
            <Input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="w-40" aria-label="Fecha de la entrega" />
          </div>
          {persona ? (
            <div className="flex items-center justify-between rounded-xl border-2 border-accent bg-accent/10 px-4 py-3">
              <span className="flex items-center gap-3">
                <span className="size-10 rounded-full bg-accent text-text-inverse flex items-center justify-center font-bold">{nombreCorto(persona).charAt(0).toUpperCase()}</span>
                <span>
                  <span className="block font-semibold text-text-primary">{nombreCorto(persona)}</span>
                  <span className="text-xs text-text-secondary">{ROL_LABEL[persona.rol] ?? persona.rol}</span>
                </span>
              </span>
              <button type="button" onClick={() => setPersona(null)} className="text-sm font-medium text-accent hover:underline">Cambiar</button>
            </div>
          ) : (
            <>
              {personal.length > 8 && (
                <div className="relative mb-2">
                  <Search className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por nombre..." className="pl-9" />
                </div>
              )}
              {personal.length === 0 ? (
                <p className="text-sm text-text-muted py-3">No hay personal registrado todavía. Créalo en el módulo "Personal".</p>
              ) : grupos.length === 0 ? (
                <p className="text-sm text-text-muted py-3">Nadie coincide con "{busqueda}".</p>
              ) : (
                <div className="space-y-3">
                  {grupos.map((g) => (
                    <div key={g.rol}>
                      <p className="text-[11px] uppercase tracking-wide text-text-muted mb-1.5">{ROL_LABEL[g.rol]}</p>
                      <div className="flex flex-wrap gap-2">
                        {g.gente.map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setPersona(p)}
                            className="inline-flex items-center gap-2 h-12 pl-1.5 pr-4 rounded-full border-2 border-border-color bg-bg-surface hover:border-accent hover:bg-accent/5 transition text-sm font-medium text-text-primary"
                          >
                            <span className={cn('size-9 rounded-full flex items-center justify-center text-sm font-bold', ROL_COLOR[g.rol])}>{nombreCorto(p).charAt(0).toUpperCase()}</span>
                            {nombreCorto(p)}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </section>

        {/* 2. Qué */}
        <section>
          <p className="font-semibold text-text-primary mb-2"><span className="text-accent">2.</span> ¿Qué se lleva?</p>
          {stock.loading && !stock.data ? (
            <div className="flex justify-center py-4"><Loader2 className="size-5 text-accent animate-spin" /></div>
          ) : (
            <div className="space-y-2">
              {filas.map((f, i) => {
                const s = stockDe(f.stockId);
                const disp = s ? num(s.cantidad_actual) : null;
                const pasa = s ? pedidoPorInsumo(f.stockId) > num(s.cantidad_actual) : false;
                return (
                  <div key={f.clave} className={cn('rounded-xl border-2 p-3', pasa ? 'border-danger bg-danger/5' : 'border-border-color bg-bg-surface')}>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={f.stockId}
                        onChange={(e) => cambiarFila(f.clave, { stockId: e.target.value })}
                        aria-label={`Insumo ${i + 1}`}
                        className="flex-1 min-w-[12rem] h-12 rounded-md bg-bg-elevated border border-border-color px-3 text-sm text-text-primary"
                      >
                        <option value="">Elige un insumo...</option>
                        {(['limpieza', 'lavanderia', 'recepcion'] as const).map((area) => {
                          const delArea = items.filter((it) => it.area === area);
                          return delArea.length === 0 ? null : (
                            <optgroup key={area} label={AREA_LABEL[area]}>
                              {delArea.map((it) => (
                                <option key={it.id} value={it.id}>{it.nombre} — hay {fmtCant(it.cantidad_actual)} {it.unidad}</option>
                              ))}
                            </optgroup>
                          );
                        })}
                      </select>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => cambiarFila(f.clave, { cantidad: Math.max(0, +(f.cantidad - 1).toFixed(2)) })}
                          className="size-12 rounded-xl border-2 border-border-color bg-bg-elevated flex items-center justify-center hover:border-accent" aria-label="Una menos"><Minus className="size-5" /></button>
                        <Input type="number" min={0} step="any" value={f.cantidad} onChange={(e) => cambiarFila(f.clave, { cantidad: Number(e.target.value) })}
                          className="h-12 w-24 text-center text-xl font-bold" aria-label="Cantidad" />
                        <button type="button" onClick={() => cambiarFila(f.clave, { cantidad: +(f.cantidad + 1).toFixed(2) })}
                          className="size-12 rounded-xl border-2 border-border-color bg-bg-elevated flex items-center justify-center hover:border-accent" aria-label="Una más"><Plus className="size-5" /></button>
                        <span className="w-12 text-sm text-text-secondary">{s?.unidad ?? ''}</span>
                      </div>
                      {filas.length > 1 && (
                        <button type="button" onClick={() => setFilas((prev) => prev.filter((x) => x.clave !== f.clave))}
                          className="size-10 rounded-lg text-text-muted hover:text-danger hover:bg-bg-elevated flex items-center justify-center" aria-label="Quitar este insumo"><X className="size-5" /></button>
                      )}
                    </div>
                    {s && (
                      <p className={cn('mt-1.5 text-xs', pasa ? 'text-danger font-semibold' : 'text-text-muted')}>
                        {pasa ? `⚠ Solo hay ${fmtCant(disp!)} ${s.unidad} en el almacén` : `Quedarían ${fmtCant(disp! - pedidoPorInsumo(f.stockId))} ${s.unidad} en el almacén`}
                      </p>
                    )}
                  </div>
                );
              })}
              <button
                type="button"
                onClick={() => setFilas((prev) => [...prev, { clave: Math.max(...prev.map((x) => x.clave)) + 1, stockId: '', cantidad: 1 }])}
                className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-accent/50 text-accent font-medium py-2.5 hover:bg-accent/10 transition"
              >
                <Plus className="size-4" /> Agregar otro insumo a esta entrega
              </button>
            </div>
          )}
        </section>

        {/* 3. Nota */}
        <section>
          <p className="font-semibold text-text-primary mb-2"><span className="text-accent">3.</span> Nota <span className="font-normal text-text-muted text-sm">(opcional)</span></p>
          <Input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={255} placeholder="Ej. Para el piso 3 / reposición de la semana" />
        </section>

        <div className="sticky bottom-0 -mx-5 sm:-mx-6 px-5 sm:px-6 pt-3 pb-1 bg-bg-surface border-t border-border-color flex flex-wrap items-center gap-3">
          <p className="text-sm text-text-secondary flex-1 min-w-[10rem]">
            {persona ? <>Entrega para <strong className="text-text-primary">{nombreCorto(persona)}</strong>: {filasValidas.length} insumo{filasValidas.length !== 1 ? 's' : ''}</> : 'Elige a quién se le entrega'}
          </p>
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button onClick={guardar} isLoading={busy} disabled={!persona || filasValidas.length === 0 || !!excedido} size="lg">
            <Package className="size-5" />
            Registrar entrega
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function formatFecha(s: string): string {
  return new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}
