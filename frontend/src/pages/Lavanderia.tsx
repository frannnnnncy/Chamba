// ============================================================================
// Lavanderia.tsx — Módulo de Lavandería
// Pensado para usarse todos los días y en el celular: tareas claras, botones grandes
// y el estado del día siempre visible.
// UBICACIÓN: src/pages/Lavanderia.tsx
// ============================================================================

import { useEffect, useMemo, useState } from 'react';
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
  Minus,
  BedDouble,
  Moon,
  Snowflake,
  Layers,
  Shield,
  Waves,
  Clock,
  ClipboardCheck,
  CheckCircle2,
  Circle,
  Info,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { ObservacionesDeLimpieza } from '../components/limpieza/ObservacionesDeLimpieza';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Label } from '../components/ui/Label';
import { Input } from '../components/ui/Input';
import { cn } from '../lib/cn';
import { hoyLocal } from '../lib/fecha';
import type { Usuario } from '../types';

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

const TABS: Array<{ id: Tab; label: string; icon: typeof Droplets; ayuda: string }> = [
  {
    id: 'registro',
    label: 'Mis tareas de hoy',
    icon: ClipboardCheck,
    ayuda: 'Lo que hay que hacer cada día en lavandería. Marca lo que ya hiciste y pulsa "Guardar" al final. Si falta algo, avísalo en las notas.',
  },
  {
    id: 'inventario',
    label: 'Lencería (inventario)',
    icon: Package,
    ayuda: 'Cuántas sábanas, almohadas, frazadas y toallas hay. Usa los botones + y − para corregir la cantidad cuando se compra o se da de baja algo.',
  },
  {
    id: 'entregas',
    label: 'Insumos recibidos',
    icon: Truck,
    ayuda: 'Registro semanal de los productos de limpieza (detergente, jabón, cloro…) que se le entregan a lavandería.',
  },
];

export default function LavanderiaPage() {
  const [tab, setTab] = useState<Tab>('registro');
  const actual = TABS.find((t) => t.id === tab)!;

  return (
    <>
      <Header
        title="Lavandería"
        description="Tus tareas del día, la lencería y los insumos"
      />
      <div className="flex-1 p-4 md:p-8 space-y-4">
        <ObservacionesDeLimpieza destino="lavanderia" />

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
// Tareas de hoy (registro diario)
// ============================================================================

/** Tarjeta grande de una tarea: se ve claro si está hecha (verde sólido) o pendiente */
function TareaCard({
  hecha, titulo, detalle, icono: Icono, children,
}: {
  hecha: boolean; titulo: string; detalle?: string; icono: typeof Droplets; children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        'rounded-xl border-2 p-4 transition',
        hecha ? 'border-emerald-500 bg-emerald-600/15' : 'border-border-color bg-bg-surface'
      )}
    >
      <div className="flex items-start gap-3">
        <div className={cn('size-11 rounded-xl flex items-center justify-center shrink-0', hecha ? 'bg-emerald-600 text-white' : 'bg-accent/15 text-accent')}>
          <Icono className="size-6" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-bold text-text-primary leading-snug">{titulo}</p>
          {detalle && <p className="text-sm text-text-secondary mt-0.5">{detalle}</p>}
        </div>
        {hecha ? <CheckCircle2 className="size-6 text-emerald-500 shrink-0" /> : <Circle className="size-6 text-text-muted shrink-0" />}
      </div>
      {children && <div className="mt-3">{children}</div>}
    </div>
  );
}

const AVISOS_RAPIDOS: Array<{ texto: string; bueno?: boolean }> = [
  { texto: 'Todo en orden', bueno: true },
  { texto: 'Falta detergente' },
  { texto: 'Falta suavizante' },
  { texto: 'Falta cloro' },
  { texto: 'Faltan bolsas' },
  { texto: 'Faltan ganchos' },
  { texto: 'Se dañó una lavadora' },
  { texto: 'Se dañó una secadora' },
  { texto: 'No hay agua' },
  { texto: 'Faltan sábanas limpias' },
  { texto: 'Faltan toallas' },
];

/** Agrega o quita un aviso rápido de la nota, separados por coma */
function alternarAviso(notas: string, texto: string): string {
  const partes = notas.split(', ').map((p) => p.trim()).filter(Boolean);
  const quedan = partes.includes(texto) ? partes.filter((p) => p !== texto) : [...partes, texto];
  return quedan.join(', ');
}

function RegistroDiarioTab() {
  const { user } = useAuth();
  const esAdmin = user?.rol === 'admin';
  const hoy = hoyLocal();
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);
  const [sabanas, setSabanas] = useState<number | ''>('');
  const [tendido, setTendido] = useState(false);
  const [horaTendido, setHoraTendido] = useState('');
  const [agua, setAgua] = useState(false);
  const [notas, setNotas] = useState('');
  const [yaGuardado, setYaGuardado] = useState(false);
  const [horaGuardado, setHoraGuardado] = useState<string | null>(null);
  const [guardadoPor, setGuardadoPor] = useState<string | null>(null);
  // Después de guardar hay unos minutos para corregir; luego lo contado y marcado se bloquea
  // (solo el admin lo corrige) y los comentarios siguen libres.
  const [guardadoEn, setGuardadoEn] = useState<number | null>(null);
  const [minutosCorreccion, setMinutosCorreccion] = useState(15);
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setAhora(Date.now()), 15000); return () => clearInterval(t); }, []);
  const minutosPasados = guardadoEn ? (ahora - guardadoEn) / 60000 : 0;
  const enGracia = yaGuardado && !esAdmin && minutosPasados < minutosCorreccion;
  const bloqueado = yaGuardado && !esAdmin && !enGracia;
  const minutosQuedan = Math.max(1, Math.min(minutosCorreccion, Math.ceil(minutosCorreccion - Math.max(0, minutosPasados))));

  useEffect(() => {
    setCargando(true);
    api.get(`/lavanderia/registro/${hoy}`)
      .then((res: any) => {
        const data = Array.isArray(res) ? null : res?.data ?? res;
        if (data && (data.id || data.fecha)) {
          setSabanas(data.sabanas_recibidas_nochero ?? '');
          setTendido(!!data.tendido_completado);
          setHoraTendido(data.hora_tendido ?? '');
          setAgua(!!data.agua_verificada);
          setNotas(data.notas ?? '');
          setYaGuardado(true);
          setGuardadoPor(data.registrado_por_nombre ?? null);
          if (typeof data.minutos_desde_guardado === 'number') setGuardadoEn(Date.now() - data.minutos_desde_guardado * 60000);
          if (typeof data.minutos_correccion === 'number') setMinutosCorreccion(data.minutos_correccion);
          const f = data.creado_en ? new Date(String(data.creado_en).replace(' ', 'T')) : null;
          if (f && !isNaN(f.getTime())) setHoraGuardado(f.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }));
        }
      })
      .catch(() => {})
      .finally(() => setCargando(false));
  }, [hoy]);

  const tareasHechas = (sabanas !== '' ? 1 : 0) + (tendido ? 1 : 0) + (agua ? 1 : 0);
  const fechaCruda = new Date(hoy + 'T00:00:00').toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' });
  const fechaLarga = fechaCruda.charAt(0).toUpperCase() + fechaCruda.slice(1);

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
      const primera = !yaGuardado;
      setYaGuardado(true);
      if (primera) {
        setGuardadoEn(Date.now());
        setHoraGuardado(new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }));
        setGuardadoPor(user ? `${user.nombres} ${user.apellidos}` : null);
      }
      toast.success(bloqueado ? 'Comentario guardado' : primera && !esAdmin ? `Listo: guardado. Tienes ${minutosCorreccion} minutos para corregir; después se bloquea` : primera ? 'Listo: el registro de hoy quedó guardado' : 'Registro corregido');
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
    <div className="max-w-3xl space-y-4">
      {/* Estado del día */}
      <div className="rounded-xl bg-bg-surface border border-border-color p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs uppercase tracking-wide text-text-muted">Hoy</p>
            <p className="text-lg font-bold text-text-primary">{fechaLarga}</p>
          </div>
          <span
            className={cn(
              'px-3 py-1.5 rounded-lg text-sm font-bold',
              yaGuardado ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-slate-900'
            )}
          >
            {yaGuardado
              ? `✓ Guardado${horaGuardado ? ` a las ${horaGuardado}` : ''}${guardadoPor ? ` por ${guardadoPor.replace(/\(pendiente\)/i, '').trim()}` : ''}${bloqueado ? ' 🔒' : ''}`
              : 'Falta guardar el registro de hoy'}
          </span>
        </div>
        <div className="mt-3">
          <div className="flex items-center justify-between text-sm mb-1">
            <span className="text-text-secondary">Tareas del día</span>
            <span className="font-semibold text-text-primary tabular-nums">{tareasHechas} de 3 hechas</span>
          </div>
          <div className="h-2.5 rounded-full bg-bg-elevated overflow-hidden">
            <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(tareasHechas / 3) * 100}%` }} />
          </div>
        </div>
      </div>

      {enGracia && (
        <div className="rounded-xl border-2 border-warning/60 bg-warning/10 px-4 py-3 text-sm text-text-primary">
          ⏱ <strong>Guardado.</strong> Tienes unos <strong>{minutosQuedan} minuto{minutosQuedan !== 1 ? 's' : ''}</strong> para corregir si te equivocaste; después el registro se bloquea (solo la administración podrá cambiarlo).
        </div>
      )}
      {bloqueado && (
        <div className="rounded-xl border-2 border-info/50 bg-info/10 px-4 py-3 text-sm text-text-primary">
          🔒 <strong>El registro de hoy ya quedó guardado</strong> y no se puede cambiar. Si te equivocaste en algo, escríbelo abajo en los comentarios: la administración lo verá y lo corrige.
        </div>
      )}

      {/* 1. Sábanas del nochero */}
      <TareaCard
        hecha={sabanas !== ''}
        icono={BedDouble}
        titulo="1. Contar las sábanas que dejó el nochero"
        detalle="Escribe cuántas sábanas recibiste hoy para lavar."
      >
        <div className="flex items-center gap-3">
          <button type="button" disabled={bloqueado} onClick={() => setSabanas(Math.max(0, Number(sabanas || 0) - 1))}
            className="size-12 rounded-xl border-2 border-border-color bg-bg-elevated flex items-center justify-center text-text-primary hover:border-accent" aria-label="Una menos">
            <Minus className="size-5" />
          </button>
          <Input
            id="sabanas"
            type="number"
            min={0}
            inputMode="numeric"
            value={sabanas}
            disabled={bloqueado}
            placeholder="0"
            onChange={(e) => setSabanas(e.target.value === '' ? '' : Number(e.target.value))}
            className="h-12 w-28 text-center text-2xl font-bold"
          />
          <button type="button" disabled={bloqueado} onClick={() => setSabanas(Number(sabanas || 0) + 1)}
            className="size-12 rounded-xl border-2 border-border-color bg-bg-elevated flex items-center justify-center text-text-primary hover:border-accent" aria-label="Una más">
            <Plus className="size-5" />
          </button>
          <span className="text-sm text-text-secondary">sábanas</span>
        </div>
      </TareaCard>

      {/* 2. Tendido de almohadas */}
      <TareaCard
        hecha={tendido}
        icono={Moon}
        titulo="2. Dejar tendidas las almohadas"
        detalle="Debe estar listo antes de las 11:00 de la mañana."
      >
        <button
          type="button"
          disabled={bloqueado}
          onClick={() => setTendido((v) => !v)}
          className={cn(
            'w-full h-12 rounded-xl font-bold text-base transition',
            tendido ? 'bg-emerald-600 text-white' : 'bg-bg-elevated border-2 border-border-color text-text-primary hover:border-accent'
          )}
        >
          {tendido ? '✓ Ya está hecho' : 'Marcar como hecho'}
        </button>
        {tendido && (
          <div className="mt-3 flex items-center gap-2">
            <Label htmlFor="hora-tendido" className="flex items-center gap-1.5 whitespace-nowrap">
              <Clock className="size-4 text-accent" />
              ¿A qué hora lo terminaste?
            </Label>
            <Input id="hora-tendido" type="time" value={horaTendido} disabled={bloqueado} onChange={(e) => setHoraTendido(e.target.value)} className="w-36" />
          </div>
        )}
      </TareaCard>

      {/* 3. Agua */}
      <TareaCard
        hecha={agua}
        icono={Droplets}
        titulo="3. Revisar que haya agua"
        detalle="Comprueba que el agua de la lavandería funciona."
      >
        <button
          type="button"
          disabled={bloqueado}
          onClick={() => setAgua((v) => !v)}
          className={cn(
            'w-full h-12 rounded-xl font-bold text-base transition',
            agua ? 'bg-emerald-600 text-white' : 'bg-bg-elevated border-2 border-border-color text-text-primary hover:border-accent'
          )}
        >
          {agua ? '✓ Hay agua' : 'Marcar como revisado'}
        </button>
      </TareaCard>

      {/* Notas */}
      <div className="rounded-xl border-2 border-border-color bg-bg-surface p-4">
        <Label htmlFor="notas" className="font-bold text-text-primary">¿Necesitas algo o pasó algo? (opcional)</Label>
        <p className="text-sm text-text-secondary mt-0.5">Toca lo que pasó (puedes tocar varios). La administración recibe el aviso al guardar.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {AVISOS_RAPIDOS.map((a) => {
            const activo = notas.split(', ').includes(a.texto);
            return (
              <button
                key={a.texto}
                type="button"
                onClick={() => setNotas((prev) => alternarAviso(prev, a.texto))}
                className={cn(
                  'px-3.5 h-11 rounded-full border-2 text-sm font-semibold transition',
                  activo
                    ? a.bueno ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-amber-500 border-amber-500 text-slate-900'
                    : 'bg-bg-elevated border-border-color text-text-primary hover:border-accent'
                )}
              >
                {activo ? '✓ ' : ''}{a.texto}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-text-muted">¿Otra cosa? Escríbela aquí:</p>
        <textarea
          id="notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          rows={3}
          className="w-full mt-2 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none text-sm"
        />
      </div>

      {esAdmin && <AjusteCorreccion />}

      {/* Guardar: siempre a la vista */}
      <div className="sticky bottom-3 z-10">
        <Button onClick={guardar} isLoading={guardando} className="w-full shadow-lg" size="lg">
          <Save className="size-5" />
          {bloqueado ? 'Guardar comentario' : yaGuardado ? 'Guardar corrección' : 'Guardar el registro de hoy'}
        </Button>
      </div>
    </div>
  );
}

/** Solo el administrador: cuántos minutos tiene el personal para corregir su registro antes del bloqueo */
function AjusteCorreccion() {
  const [minutos, setMinutos] = useState(15);
  const [original, setOriginal] = useState(15);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => {
    api.get<{ minutos: number }>('/lavanderia/config-correccion').then((d) => { setMinutos(d.minutos); setOriginal(d.minutos); }).catch(() => {});
  }, []);
  async function guardar() {
    setGuardando(true);
    try {
      await api.put('/lavanderia/config-correccion', { minutos });
      setOriginal(minutos);
      toast.success(minutos === 0 ? 'Listo: el registro se bloquea apenas se guarda' : `Listo: el personal tiene ${minutos} minutos para corregir`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo guardar');
    } finally { setGuardando(false); }
  }
  return (
    <div className="rounded-xl border border-border-color bg-bg-surface p-4 flex flex-wrap items-center gap-3">
      <div className="flex-1 min-w-[14rem]">
        <p className="text-sm font-bold text-text-primary">⚙ Tiempo para corregir (solo administración)</p>
        <p className="text-xs text-text-secondary">Después de guardar, el personal puede cambiar su registro por estos minutos. Luego se bloquea y solo tú lo corriges. Con 0 se bloquea apenas se guarda.</p>
      </div>
      <Input type="number" min={0} max={240} step={1} value={minutos} onChange={(e) => setMinutos(Math.max(0, Math.min(240, Math.floor(Number(e.target.value) || 0))))} className="w-24 text-center font-bold" aria-label="Minutos para corregir" />
      <span className="text-sm text-text-secondary">minutos</span>
      <Button variant="outline" onClick={guardar} isLoading={guardando} disabled={minutos === original}>Guardar</Button>
    </div>
  );
}

// ============================================================================
// Inventario de lencería
// ============================================================================

function InventarioTab() {
  const lenceria = useApi<LenceriaItem[]>(() => api.get('/lavanderia/lenceria'));
  const [categoria, setCategoria] = useState<string>('todas');
  const [guardandoId, setGuardandoId] = useState<number | null>(null);
  const [cantidades, setCantidades] = useState<Record<number, number>>({});

  const items = useMemo<LenceriaItem[]>(
    () => (lenceria.data ?? []).map((it) => ({ ...it, cantidad: Number(it.cantidad) })),
    [lenceria.data]
  );

  // Cantidad mostrada: la que se está corrigiendo (si hay) o la guardada
  const cantidadDe = (it: LenceriaItem) => cantidades[it.id] ?? it.cantidad;

  async function guardarCantidad(it: LenceriaItem, nueva: number) {
    const valor = Math.max(0, Math.round(nueva));
    setCantidades((p) => ({ ...p, [it.id]: valor }));
    setGuardandoId(it.id);
    try {
      await api.put(`/lavanderia/lenceria/${it.id}`, { cantidad: valor });
      await lenceria.refetch();
      setCantidades((p) => {
        const { [it.id]: _quitado, ...resto } = p;
        void _quitado;
        return resto;
      });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
      setCantidades((p) => {
        const { [it.id]: _quitado, ...resto } = p;
        void _quitado;
        return resto;
      });
    } finally {
      setGuardandoId(null);
    }
  }

  if (lenceria.loading) {
    return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;
  }

  const porCategoria = items.reduce<Record<string, LenceriaItem[]>>((acc, it) => {
    (acc[it.categoria] ??= []).push(it);
    return acc;
  }, {});
  const totalGeneral = items.reduce((sum, it) => sum + it.cantidad, 0);
  const categorias = Object.keys(porCategoria);
  const mostrar = categoria === 'todas' ? categorias : categorias.filter((c) => c === categoria);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="px-4 py-2 rounded-lg bg-bg-surface border border-border-color text-sm">
          <span className="font-bold text-text-primary tabular-nums">{totalGeneral}</span>{' '}
          <span className="text-text-secondary">piezas en total</span>
        </div>
        {[{ id: 'todas', label: 'Todo' }, ...categorias.map((c) => ({ id: c, label: CATEGORIA_LABEL[c] ?? c }))].map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => setCategoria(c.id)}
            className={cn(
              'px-3.5 py-1.5 rounded-full border-2 text-sm font-medium transition',
              categoria === c.id ? 'border-accent bg-accent text-text-inverse' : 'border-border-color bg-bg-surface text-text-primary hover:border-accent/60'
            )}
          >
            {c.label}
          </button>
        ))}
      </div>

      {mostrar.map((cat) => {
        const lista = porCategoria[cat];
        const subtotal = lista.reduce((sum, it) => sum + cantidadDe(it), 0);
        const IconoCategoria = CATEGORIA_ICON[cat] ?? Package;
        return (
          <div key={cat}>
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-text-primary flex items-center gap-2">
                <span className="size-8 rounded-lg bg-accent/15 flex items-center justify-center"><IconoCategoria className="size-4 text-accent" /></span>
                {CATEGORIA_LABEL[cat] ?? cat}
              </h3>
              <span className="text-xs text-text-muted">{subtotal} piezas</span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {lista.map((it) => (
                <Card key={it.id}>
                  <CardContent className="p-3 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-text-primary leading-snug">{it.descripcion}</p>
                      {it.tamano && <p className="text-xs text-text-muted">{it.tamano}</p>}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => guardarCantidad(it, cantidadDe(it) - 1)}
                        disabled={guardandoId === it.id || cantidadDe(it) <= 0}
                        className="size-9 rounded-lg border-2 border-border-color bg-bg-elevated flex items-center justify-center hover:border-accent disabled:opacity-40"
                        aria-label="Una menos"
                      >
                        <Minus className="size-4" />
                      </button>
                      <span className="w-12 text-center text-xl font-extrabold text-accent tabular-nums">{cantidadDe(it)}</span>
                      <button
                        type="button"
                        onClick={() => guardarCantidad(it, cantidadDe(it) + 1)}
                        disabled={guardandoId === it.id}
                        className="size-9 rounded-lg border-2 border-border-color bg-bg-elevated flex items-center justify-center hover:border-accent disabled:opacity-40"
                        aria-label="Una más"
                      >
                        <Plus className="size-4" />
                      </button>
                    </div>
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
// Insumos recibidos (entregas semanales)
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
                  <p className="text-sm font-semibold text-text-primary">Recibió: {e.entregado_a_nombre}</p>
                  <span className="text-xs text-text-muted tabular-nums">{formatFecha(e.fecha)}</span>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {e.detergente_kg != null && <Chip>Detergente {e.detergente_kg} kg</Chip>}
                  {e.jabon_und != null && <Chip>Jabón {e.jabon_und} und</Chip>}
                  {e.dawny_und != null && <Chip>Dawny {e.dawny_und} und</Chip>}
                  {e.cloro_und != null && <Chip>Cloro {e.cloro_und} und</Chip>}
                  {e.ayudin_ml != null && <Chip>Ayudín {e.ayudin_ml} ml</Chip>}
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

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="px-2.5 py-1 rounded-md bg-bg-elevated border border-border-color text-text-primary font-medium">{children}</span>;
}

function NuevaEntregaModal({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const [fecha, setFecha] = useState(hoyLocal());
  const [detergente, setDetergente] = useState('3.5');
  const [jabon, setJabon] = useState('3');
  const [dawny, setDawny] = useState('2');
  const [cloro, setCloro] = useState('4');
  const [ayudin, setAyudin] = useState('650');
  const [entregadoA, setEntregadoA] = useState('');
  const [personal, setPersonal] = useState<Usuario[] | null>(null);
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
      // La lista de personal solo la puede pedir el administrador; si no, se escribe el ID
      api.get<Usuario[]>('/personal')
        .then((res: any) => setPersonal(Array.isArray(res) ? res : res?.data ?? []))
        .catch(() => setPersonal(null));
    }
  }, [open]);

  if (!open) return null;

  async function guardar() {
    if (!entregadoA) { toast.error('Falta indicar quién recibe los insumos'); return; }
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
          <h3 className="text-base font-bold text-text-primary mb-1">Registrar entrega de insumos</h3>
          <div>
            <Label htmlFor="fecha-entrega">Fecha</Label>
            <Input id="fecha-entrega" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="entregado-a">¿Quién recibe los insumos?</Label>
            {personal && personal.length > 0 ? (
              <select
                id="entregado-a"
                value={entregadoA}
                onChange={(e) => setEntregadoA(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary focus:outline-none focus:border-accent"
              >
                <option value="">Elige a la persona…</option>
                {personal.map((u) => (
                  <option key={u.id} value={u.id}>{u.nombres} {u.apellidos}</option>
                ))}
              </select>
            ) : (
              <Input id="entregado-a" type="number" value={entregadoA} onChange={(e) => setEntregadoA(e.target.value)} placeholder="N.° de usuario de quien recibe" className="mt-1" />
            )}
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
            <Button onClick={guardar} isLoading={busy} className="flex-1"><Check className="size-4" />Guardar entrega</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function formatFecha(s: string): string {
  return new Date(s.slice(0, 10) + 'T00:00:00').toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}
