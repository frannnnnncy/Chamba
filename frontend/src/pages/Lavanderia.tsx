// ============================================================================
// Lavanderia.tsx — Módulo de Lavandería
// UBICACIÓN: src/pages/Lavanderia.tsx
// ============================================================================

import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import {
  Shirt,
  Package,
  Truck,
  Loader2,
  Check,
  Droplets,
  Save,
  Plus,
  BedDouble,
  Moon,
  Snowflake,
  Layers,
  Shield,
  Waves,
  Clock,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Label } from '../components/ui/Label';
import { Input } from '../components/ui/Input';
import { hoyLocal } from '../lib/fecha';

type Tab = 'registro' | 'inventario' | 'entregas';

interface LenceriaItem {
  id: number;
  categoria: string;
  tamano: string | null;
  descripcion: string;
  cantidad: number;
}

interface EntregaInsumos {
  id: number;
  fecha: string;
  detergente_kg: number | null;
  jabon_und: number | null;
  dawny_und: number | null;
  cloro_und: number | null;
  ayudin_ml: number | null;
  entregado_a_nombre: string;
}

const CATEGORIA_LABEL: Record<string, string> = {
  sabana: 'Sábanas',
  almohada: 'Almohadas',
  frazada: 'Frazadas',
  colcha: 'Colchas',
  cubrecolchon: 'Cubrecolchones',
  protector_almohada: 'Protectores de almohada',
  toalla: 'Toallas',
};

const CATEGORIA_ICON: Record<string, typeof BedDouble> = {
  sabana: BedDouble,
  almohada: Moon,
  frazada: Snowflake,
  colcha: Layers,
  cubrecolchon: Shield,
  protector_almohada: Shield,
  toalla: Waves,
};

export default function LavanderiaPage() {
  const [tab, setTab] = useState<Tab>('registro');

  return (
    <>
      <Header
        title="Lavandería"
        description="Registro diario, inventario de lencería y entrega de insumos"
      />
      <div className="flex-1 p-4 md:p-8 space-y-4">
        <div className="flex gap-1 border-b border-border-color overflow-x-auto">
          <TabButton active={tab === 'registro'} onClick={() => setTab('registro')} icon={Droplets} label="Registro diario" />
          <TabButton active={tab === 'inventario'} onClick={() => setTab('inventario')} icon={Package} label="Inventario de lencería" />
          <TabButton active={tab === 'entregas'} onClick={() => setTab('entregas')} icon={Truck} label="Entregas semanales" />
        </div>

        <div className="pt-2">
          {tab === 'registro' && <RegistroDiarioTab />}
          {tab === 'inventario' && <InventarioTab />}
          {tab === 'entregas' && <EntregasTab />}
        </div>
      </div>
    </>
  );
}

function TabButton({ active, onClick, icon: Icon, label }: {
  active: boolean; onClick: () => void; icon: typeof Droplets; label: string;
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
// Registro diario
// ============================================================================

function RegistroDiarioTab() {
  const hoy = hoyLocal();
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [sabanas, setSabanas] = useState<number | ''>('');
  const [tendido, setTendido] = useState(false);
  const [horaTendido, setHoraTendido] = useState('');
  const [agua, setAgua] = useState(false);
  const [notas, setNotas] = useState('');

  useEffect(() => {
    setCargando(true);
    api.get(`/lavanderia/registro/${hoy}`)
      .then((res: any) => {
        const data = Array.isArray(res) ? null : res?.data ?? res;
        if (data) {
          setSabanas(data.sabanas_recibidas_nochero ?? '');
          setTendido(!!data.tendido_completado);
          setHoraTendido(data.hora_tendido ?? '');
          setAgua(!!data.agua_verificada);
          setNotas(data.notas ?? '');
        }
      })
      .catch(() => {})
      .finally(() => setCargando(false));
  }, [hoy]);

  async function guardar() {
    setGuardando(true);
    try {
      await api.post('/lavanderia/registro', {
        fecha: hoy,
        sabanas_recibidas_nochero: sabanas === '' ? null : Number(sabanas),
        tendido_completado: tendido,
        hora_tendido: horaTendido || null,
        agua_verificada: agua,
        notas: notas.trim() || null,
      });
      toast.success('Registro de hoy guardado');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error al guardar');
    } finally {
      setGuardando(false);
    }
  }

  if (cargando) {
    return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;
  }

  return (
    <Card className="max-w-4xl">
      <CardContent className="p-5 space-y-5">
        <div className="grid gap-4 md:grid-cols-2">
          {/* Recepción de sábanas */}
          <div className="rounded-lg border border-border-color bg-bg-elevated/40 p-4">
            <Label htmlFor="sabanas" className="flex items-center gap-1.5">
              <BedDouble className="size-4 text-accent" />
              Sábanas recibidas del nochero
            </Label>
            <Input
              id="sabanas"
              type="number"
              min={0}
              value={sabanas}
              onChange={(e) => setSabanas(e.target.value === '' ? '' : Number(e.target.value))}
              className="mt-2 text-lg"
            />
          </div>

          {/* Tendido de almohadas */}
          <div className={`rounded-lg border p-4 transition ${tendido ? 'border-success/50 bg-success/5' : 'border-border-color bg-bg-elevated/40'}`}>
            <label className="flex items-center gap-2 text-sm text-text-primary cursor-pointer">
              <input type="checkbox" checked={tendido} onChange={(e) => setTendido(e.target.checked)} className="accent-accent size-4" />
              <Moon className="size-4 text-accent shrink-0" />
              Tendido de almohadas completado (antes de las 11:00 am)
            </label>
            {tendido && (
              <div className="mt-3">
                <Label htmlFor="hora-tendido" className="flex items-center gap-1.5">
                  <Clock className="size-4 text-accent" />
                  Hora del tendido
                </Label>
                <Input id="hora-tendido" type="time" value={horaTendido} onChange={(e) => setHoraTendido(e.target.value)} className="mt-1" />
              </div>
            )}
          </div>

          {/* Agua */}
          <div className={`rounded-lg border p-4 transition ${agua ? 'border-success/50 bg-success/5' : 'border-border-color bg-bg-elevated/40'}`}>
            <label className="flex items-center gap-2 text-sm text-text-primary cursor-pointer">
              <input type="checkbox" checked={agua} onChange={(e) => setAgua(e.target.checked)} className="accent-accent size-4" />
              <Droplets className="size-4 text-accent shrink-0" />
              Agua verificada
            </label>
          </div>

          {/* Notas */}
          <div className="rounded-lg border border-border-color bg-bg-elevated/40 p-4">
            <Label htmlFor="notas">Notas / requerimientos</Label>
            <textarea
              id="notas"
              value={notas}
              onChange={(e) => setNotas(e.target.value)}
              rows={3}
              className="w-full mt-1 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none text-sm"
            />
          </div>
        </div>

        <Button onClick={guardar} isLoading={guardando} className="w-full" size="lg">
          <Save className="size-4" />
          Guardar registro de hoy
        </Button>
      </CardContent>
    </Card>
  );
}

// ============================================================================
// Inventario de lencería
// ============================================================================

function InventarioTab() {
  const lenceria = useApi<LenceriaItem[]>(() => api.get('/lavanderia/lenceria'));
  const [editandoId, setEditandoId] = useState<number | null>(null);
  const [valorEditado, setValorEditado] = useState<number>(0);

  async function guardarEdicion(id: number) {
    try {
      await api.put(`/lavanderia/lenceria/${id}`, { cantidad: valorEditado });
      toast.success('Cantidad actualizada');
      setEditandoId(null);
      lenceria.refetch();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    }
  }

  if (lenceria.loading) {
    return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;
  }

  const items = lenceria.data ?? [];
  const porCategoria = items.reduce<Record<string, LenceriaItem[]>>((acc, it) => {
    (acc[it.categoria] ??= []).push(it);
    return acc;
  }, {});

  const totalGeneral = items.reduce((sum, it) => sum + it.cantidad, 0);

  return (
    <div className="space-y-6 max-h-[70vh] overflow-y-auto pr-1">
      <p className="text-sm text-text-secondary">
        {totalGeneral} unidades en total, en {items.length} ítems distintos
      </p>
      {Object.entries(porCategoria).map(([categoria, lista]) => {
        const subtotal = lista.reduce((sum, it) => sum + it.cantidad, 0);
        const IconoCategoria = CATEGORIA_ICON[categoria] ?? Package;
        return (
          <div key={categoria}>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-text-primary flex items-center gap-1.5">
                <IconoCategoria className="size-4 text-accent" />
                {CATEGORIA_LABEL[categoria] ?? categoria}
              </h3>
              <span className="text-xs text-text-muted">{subtotal} unidades</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {lista.map((it) => (
                <Card key={it.id}>
                  <CardContent className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm text-text-primary truncate">{it.descripcion}</p>
                      {it.tamano && <p className="text-xs text-text-muted">{it.tamano}</p>}
                    </div>
                    {editandoId === it.id ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          min={0}
                          value={valorEditado}
                          onChange={(e) => setValorEditado(Number(e.target.value))}
                          className="w-16 rounded-md border border-border-color bg-bg-elevated px-2 py-1 text-sm text-text-primary"
                          autoFocus
                        />
                        <button onClick={() => guardarEdicion(it.id)} className="text-success hover:opacity-70">
                          <Check className="size-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => { setEditandoId(it.id); setValorEditado(it.cantidad); }}
                        className="shrink-0 text-lg font-semibold text-accent tabular-nums hover:opacity-70"
                        title="Click para editar"
                      >
                        {it.cantidad}
                      </button>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================================
// Entregas semanales
// ============================================================================

function EntregasTab() {
  const entregas = useApi<EntregaInsumos[]>(() => api.get('/lavanderia/entregas'));
  const [creando, setCreando] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setCreando(true)}>
          <Plus className="size-4" />
          Registrar entrega
        </Button>
      </div>

      {entregas.loading ? (
        <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>
      ) : (entregas.data ?? []).length === 0 ? (
        <Card>
          <CardContent className="p-12 text-center">
            <Shirt className="size-12 text-text-muted mx-auto mb-3" />
            <p className="text-text-secondary">Aún no hay entregas registradas</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {(entregas.data ?? []).map((e) => (
            <Card key={e.id}>
              <CardContent className="p-4">
                <div className="flex items-center justify-between mb-2">
                  <p className="text-sm font-medium text-text-primary">{e.entregado_a_nombre}</p>
                  <span className="text-xs text-text-muted tabular-nums">{formatFecha(e.fecha)}</span>
                </div>
                <div className="flex flex-wrap gap-3 text-xs text-text-secondary">
                  {e.detergente_kg != null && <span>Detergente: {e.detergente_kg}kg</span>}
                  {e.jabon_und != null && <span>Jabón: {e.jabon_und}und</span>}
                  {e.dawny_und != null && <span>Dawny: {e.dawny_und}und</span>}
                  {e.cloro_und != null && <span>Cloro: {e.cloro_und}und</span>}
                  {e.ayudin_ml != null && <span>Ayudín: {e.ayudin_ml}ml</span>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <NuevaEntregaModal open={creando} onClose={() => setCreando(false)} onSaved={() => { setCreando(false); entregas.refetch(); }} />
    </div>
  );
}

function NuevaEntregaModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [fecha, setFecha] = useState(hoyLocal());
  const [detergente, setDetergente] = useState('3.5');
  const [jabon, setJabon] = useState('3');
  const [dawny, setDawny] = useState('2');
  const [cloro, setCloro] = useState('4');
  const [ayudin, setAyudin] = useState('650');
  const [entregadoA, setEntregadoA] = useState('');
  const [busy, setBusy] = useState(false);

  // El modal no se desmonta al cerrarse, así que sin este reset los campos
  // (sobre todo "entregadoA") quedaban con los valores de la entrega anterior
  // y parecía que la nueva entrega no se había registrado.
  useEffect(() => {
    if (open) {
      setFecha(hoyLocal());
      setDetergente('3.5');
      setJabon('3');
      setDawny('2');
      setCloro('4');
      setAyudin('650');
      setEntregadoA('');
    }
  }, [open]);

  if (!open) return null;

  async function guardar() {
    if (!entregadoA) { toast.error('Falta indicar a quién se entrega'); return; }
    setBusy(true);
    try {
      await api.post('/lavanderia/entregas', {
        fecha,
        detergente_kg: detergente ? Number(detergente) : null,
        jabon_und: jabon ? Number(jabon) : null,
        dawny_und: dawny ? Number(dawny) : null,
        cloro_und: cloro ? Number(cloro) : null,
        ayudin_ml: ayudin ? Number(ayudin) : null,
        entregado_a: Number(entregadoA),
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
          <h3 className="text-sm font-semibold text-text-primary mb-2">Registrar entrega semanal</h3>
          <div>
            <Label htmlFor="fecha-entrega">Fecha</Label>
            <Input id="fecha-entrega" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="entregado-a">ID de usuario que recibe (Luz)</Label>
            <Input id="entregado-a" type="number" value={entregadoA} onChange={(e) => setEntregadoA(e.target.value)} placeholder="Ej: 10" className="mt-1" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div><Label htmlFor="detergente">Detergente (kg)</Label><Input id="detergente" type="number" step="0.1" value={detergente} onChange={(e) => setDetergente(e.target.value)} className="mt-1" /></div>
            <div><Label htmlFor="jabon">Jabón (und)</Label><Input id="jabon" type="number" value={jabon} onChange={(e) => setJabon(e.target.value)} className="mt-1" /></div>
            <div><Label htmlFor="dawny">Dawny (und)</Label><Input id="dawny" type="number" value={dawny} onChange={(e) => setDawny(e.target.value)} className="mt-1" /></div>
            <div><Label htmlFor="cloro">Cloro (und)</Label><Input id="cloro" type="number" value={cloro} onChange={(e) => setCloro(e.target.value)} className="mt-1" /></div>
            <div className="col-span-2"><Label htmlFor="ayudin">Ayudín (ml)</Label><Input id="ayudin" type="number" value={ayudin} onChange={(e) => setAyudin(e.target.value)} className="mt-1" /></div>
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
