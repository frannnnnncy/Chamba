import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Search,
  Plus,
  Star,
  User,
  Loader2,
  History,
  Users,
  ChevronDown,
  ChevronUp,
  BedDouble,
  Info,
  StarOff,
  Save,
} from 'lucide-react';
import { useDebounce } from '../hooks/useDebounce';
import { useApi } from '../hooks/useApi';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { confirmar } from '../components/dialogs/ConfirmDialog';
import { ClienteFormModal } from '../components/clientes/ClienteFormModal';
import { ClienteDetailModal } from '../components/clientes/ClienteDetailModal';
import { ClienteHistorialEstanciasPanel } from '../components/clientes/ClienteHistorialEstanciasPanel';
import { PrecioEditable } from '../components/tarifas/PrecioEditable';
import { ESTADO_RESERVA_LABEL, TIPO_HABITACION_LABEL } from '../types';
import { cn } from '../lib/cn';
import type { Cliente, Reserva } from '../types';

type Pestana = 'clientes' | 'historial';
type Filtro = 'todos' | 'frecuentes' | 'nuevos';

const esFrecuente = (c: Cliente) => c.tipo_cliente === 'frecuente';
const esPrimeraVez = (c: Cliente) => !esFrecuente(c) && Number(c.total_estancias) <= 1;

function fechaCorta(s: string | null | undefined): string {
  if (!s) return '—';
  const d = new Date(s.length <= 10 ? `${s}T00:00:00` : s.replace(' ', 'T'));
  return isNaN(d.getTime()) ? '—' : d.toLocaleDateString('es-PE', { day: '2-digit', month: 'short', year: 'numeric' });
}

export default function ClientesPage() {
  const [pestana, setPestana] = useState<Pestana>('clientes');

  return (
    <>
      <Header title="Clientes" description="Todos los huéspedes, su historial y sus descuentos" />
      <div className="flex-1 p-4 md:p-8 space-y-4">
        <div className="flex gap-1 border-b border-border-color overflow-x-auto">
          <TabButton activa={pestana === 'clientes'} onClick={() => setPestana('clientes')} icono={Users}>Clientes</TabButton>
          <TabButton activa={pestana === 'historial'} onClick={() => setPestana('historial')} icono={History}>Historial de estancias</TabButton>
        </div>
        {pestana === 'clientes' ? <ListaClientes /> : <HistorialGeneral />}
      </div>
    </>
  );
}

function TabButton({ activa, onClick, icono: Icono, children }: { activa: boolean; onClick: () => void; icono: typeof Users; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition whitespace-nowrap',
        activa ? 'border-accent text-accent' : 'border-transparent text-text-secondary hover:text-text-primary'
      )}
    >
      <Icono className="size-4" />
      {children}
    </button>
  );
}

// ============================================================================
// Pestaña 1 — Clientes (todos, frecuentes y de primera vez)
// ============================================================================

function ListaClientes() {
  const { user } = useAuth();
  const esAdmin = user?.rol === 'admin';

  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const debounced = useDebounce(busqueda, 300);

  const [todos, setTodos] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [seleccionado, setSeleccionado] = useState<Cliente | null>(null);
  const [editando, setEditando] = useState<Cliente | null>(null);
  const [creando, setCreando] = useState(false);
  const [abiertos, setAbiertos] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setLoading(true);
    setError(null);
    const q = debounced.trim();
    api.get<Cliente[]>(q ? `/clientes/buscar?q=${encodeURIComponent(q)}` : '/clientes')
      .then(setTodos)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Error'))
      .finally(() => setLoading(false));
  }, [debounced]);

  const conteo = useMemo(
    () => ({
      todos: todos.length,
      frecuentes: todos.filter(esFrecuente).length,
      nuevos: todos.filter((c) => !esFrecuente(c)).length,
    }),
    [todos]
  );

  const visibles = useMemo(
    () => todos.filter((c) => filtro === 'todos' || (filtro === 'frecuentes' ? esFrecuente(c) : !esFrecuente(c))),
    [todos, filtro]
  );

  const [config, setConfig] = useState<ConfigFrecuentes | null>(null);
  const cargarConfig = () => { api.get<ConfigFrecuentes>('/clientes/config-frecuentes').then(setConfig).catch(() => {}); };
  useEffect(cargarConfig, []);

  async function recargarLista() {
    const q = debounced.trim();
    setTodos(await api.get<Cliente[]>(q ? `/clientes/buscar?q=${encodeURIComponent(q)}` : '/clientes'));
  }

  async function guardarConfig(descuento: number, estancias: number) {
    try {
      const r = await api.put<ConfigFrecuentes & { actualizados: number }>('/clientes/config-frecuentes', { descuento_monto: descuento, estancias_minimas: estancias });
      setConfig(r);
      await recargarLista();
      toast.success(`Listo: los ${r.actualizados} clientes frecuentes ahora tienen S/ ${descuento.toFixed(2)} de descuento`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo guardar');
    }
  }

  async function alternarFrecuente(c: Cliente) {
    const volver = !esFrecuente(c);
    const nombre = `${c.nombres} ${c.apellidos}`.trim();
    const ok = await confirmar(
      volver
        ? `¿Marcar a ${nombre} como cliente frecuente?\nDesde su próxima reserva recibirá S/ ${(config?.descuento_monto ?? 5).toFixed(2)} de descuento.`
        : `¿Quitar a ${nombre} de los clientes frecuentes?\nDejará de recibir el descuento.`,
      { textoConfirmar: volver ? 'Marcar como frecuente' : 'Quitar', peligro: !volver }
    );
    if (!ok) return;
    try {
      const actualizado = await api.put<Cliente>(`/clientes/${c.id}`, { tipo_cliente: volver ? 'frecuente' : 'temporal' });
      setTodos((prev) => prev.map((x) => (x.id === c.id ? { ...x, ...actualizado } : x)));
      cargarConfig();
      toast.success(volver ? `${nombre} ahora es cliente frecuente` : `${nombre} ya no es cliente frecuente`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo cambiar');
    }
  }

  async function guardarDescuento(c: Cliente, monto: number | null) {
    if (monto === null) return;
    try {
      const actualizado = await api.put<Cliente>(`/clientes/${c.id}`, { descuento_monto: monto });
      setTodos((prev) => prev.map((x) => (x.id === c.id ? { ...x, descuento_monto: String(actualizado.descuento_monto ?? monto) } : x)));
      toast.success(`Descuento de ${c.nombres} actualizado a S/ ${monto.toFixed(2)}`);
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo cambiar el descuento');
      throw e;
    }
  }

  const handleClienteSaved = (cliente: Cliente) => {
    setCreando(false);
    setEditando(null);
    setSeleccionado(cliente);
    setTodos((prev) => {
      const existe = prev.some((c) => c.id === cliente.id);
      return existe ? prev.map((c) => (c.id === cliente.id ? cliente : c)) : [cliente, ...prev];
    });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-start gap-2 text-sm text-text-secondary max-w-2xl">
          <Info className="size-4 mt-0.5 shrink-0 text-accent" />
          Aquí están todos los clientes, el que se hospedó más recientemente primero. Toca "Ver estancias" para ver su historial sin abrir su perfil.
          {esAdmin && ' El descuento de los frecuentes se cambia directo en su fila.'}
        </p>
        <Button onClick={() => setCreando(true)}>
          <Plus className="size-4" />
          Nuevo cliente
        </Button>
      </div>

      {config && <PanelFrecuentes config={config} esAdmin={esAdmin} onGuardar={guardarConfig} />}

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        {([
          { id: 'todos', label: 'Todos', n: conteo.todos },
          { id: 'frecuentes', label: 'Frecuentes', n: conteo.frecuentes },
          { id: 'nuevos', label: 'Primera vez / ocasionales', n: conteo.nuevos },
        ] as Array<{ id: Filtro; label: string; n: number }>).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFiltro(f.id)}
            className={cn(
              'px-3.5 py-1.5 rounded-full border-2 text-sm font-medium transition',
              filtro === f.id ? 'border-accent bg-accent text-text-inverse' : 'border-border-color bg-bg-surface text-text-primary hover:border-accent/60'
            )}
          >
            {f.label} <span className={cn('ml-1 text-xs', filtro === f.id ? 'opacity-80' : 'text-text-muted')}>{f.n}</span>
          </button>
        ))}
        <div className="relative flex-1 min-w-[240px]">
          <Search className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre o número de documento..."
            className="pl-9"
          />
        </div>
      </div>

      {loading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="size-6 text-accent animate-spin" />
        </div>
      )}

      {error && (
        <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">Error: {error}</div>
      )}

      {!loading && visibles.length === 0 && !error && (
        <Card>
          <CardContent className="p-12 text-center">
            <div className="size-16 rounded-full bg-bg-elevated flex items-center justify-center mx-auto mb-3">
              <User className="size-8 text-text-muted" />
            </div>
            <p className="text-text-primary font-medium">
              {busqueda ? 'No se encontraron clientes' : 'No hay clientes con ese filtro'}
            </p>
            <p className="text-sm text-text-secondary mt-1">
              {busqueda ? `No hay coincidencias para "${busqueda}". Prueba con otro término.` : 'Crea un cliente nuevo para empezar.'}
            </p>
          </CardContent>
        </Card>
      )}

      {!loading && visibles.length > 0 && (
        <div className="space-y-2">
          {visibles.map((c) => (
            <ClienteFila
              key={c.id}
              cliente={c}
              esAdmin={esAdmin}
              abierto={!!abiertos[c.id]}
              onAbrirCerrar={() => setAbiertos((p) => ({ ...p, [c.id]: !p[c.id] }))}
              onPerfil={() => setSeleccionado(c)}
              onDescuento={(m) => guardarDescuento(c, m)}
              onAlternarFrecuente={() => alternarFrecuente(c)}
            />
          ))}
        </div>
      )}

      <ClienteDetailModal
        cliente={seleccionado}
        onClose={() => setSeleccionado(null)}
        onEdit={() => {
          if (seleccionado) {
            setEditando(seleccionado);
            setSeleccionado(null);
          }
        }}
      />

      <ClienteFormModal
        open={creando || !!editando}
        cliente={editando}
        onClose={() => {
          setCreando(false);
          setEditando(null);
        }}
        onSaved={handleClienteSaved}
      />
    </div>
  );
}

interface ConfigFrecuentes { descuento_monto: number; estancias_minimas: number; total_frecuentes: number }

function PanelFrecuentes({ config, esAdmin, onGuardar }: { config: ConfigFrecuentes; esAdmin: boolean; onGuardar: (descuento: number, estancias: number) => Promise<void> }) {
  const [descuento, setDescuento] = useState(String(config.descuento_monto));
  const [estancias, setEstancias] = useState(String(config.estancias_minimas));
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { setDescuento(String(config.descuento_monto)); setEstancias(String(config.estancias_minimas)); }, [config]);

  const cambio = Number(descuento) !== config.descuento_monto || Number(estancias) !== config.estancias_minimas;
  const valido = descuento.trim() !== '' && Number(descuento) >= 0 && Number(estancias) >= 1;

  return (
    <div className="rounded-xl border-2 border-accent/40 bg-accent/5 p-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3 flex-1 min-w-[16rem]">
          <span className="size-11 rounded-full bg-accent text-text-inverse flex items-center justify-center shrink-0"><Star className="size-5 fill-current" /></span>
          <div>
            <p className="font-semibold text-text-primary">Descuento de clientes frecuentes</p>
            <p className="text-xs text-text-secondary">
              Un solo descuento para todos los frecuentes ({config.total_frecuentes} ahora).
              Se vuelven frecuentes solos al llegar a {config.estancias_minimas} estancias{esAdmin ? ' y tú puedes marcar a quien quieras con "Hacer frecuente".' : '.'}
            </p>
          </div>
        </div>
        {esAdmin ? (
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-text-secondary">
              Descuento por estancia (S/)
              <Input type="number" min="0" step="0.5" value={descuento} onChange={(e) => setDescuento(e.target.value)} className="mt-1 w-32 tabular-nums" />
            </label>
            <label className="text-xs text-text-secondary">
              Estancias mínimas
              <Input type="number" min="1" step="1" value={estancias} onChange={(e) => setEstancias(e.target.value)} className="mt-1 w-28 tabular-nums" />
            </label>
            <Button
              disabled={!cambio || !valido}
              isLoading={guardando}
              onClick={async () => { setGuardando(true); try { await onGuardar(Number(descuento), Math.floor(Number(estancias))); } finally { setGuardando(false); } }}
            >
              <Save className="size-4" />
              Guardar para todos
            </Button>
          </div>
        ) : (
          <p className="text-lg font-bold text-success">− S/ {config.descuento_monto.toFixed(2)} por estancia</p>
        )}
      </div>
    </div>
  );
}

function ClienteFila({
  cliente,
  esAdmin,
  abierto,
  onAbrirCerrar,
  onPerfil,
  onDescuento,
  onAlternarFrecuente,
}: {
  cliente: Cliente;
  esAdmin: boolean;
  abierto: boolean;
  onAbrirCerrar: () => void;
  onPerfil: () => void;
  onDescuento: (monto: number | null) => Promise<void>;
  onAlternarFrecuente: () => void;
}) {
  const frecuente = esFrecuente(cliente);
  const primeraVez = esPrimeraVez(cliente);
  const descuento = Number(cliente.descuento_monto);

  return (
    <div className={cn('bg-bg-surface border rounded-xl overflow-hidden', frecuente ? 'border-accent/40' : 'border-border-color')}>
      <div className="p-3.5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onPerfil} className="flex items-center gap-3 flex-1 min-w-[16rem] text-left" title="Abrir el perfil del cliente">
          <div
            className={cn(
              'size-12 rounded-full flex items-center justify-center shrink-0',
              frecuente ? 'bg-accent text-text-inverse' : 'bg-bg-elevated border-2 border-border-color'
            )}
          >
            {frecuente ? <Star className="size-5 fill-current" /> : <User className="size-5 text-text-secondary" />}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-semibold text-text-primary">{cliente.nombres} {cliente.apellidos}</p>
              {frecuente && <span className="px-2 py-0.5 rounded-md bg-accent text-text-inverse text-[11px] font-bold uppercase">Frecuente</span>}
              {primeraVez && <span className="px-2 py-0.5 rounded-md bg-blue-600 text-white text-[11px] font-bold uppercase">Primera vez</span>}
            </div>
            <p className="mt-0.5 text-xs text-text-secondary">
              {cliente.tipo_documento}: {cliente.numero_documento}
              {cliente.nacionalidad && ` · ${cliente.nacionalidad}`}
              {cliente.procedencia && ` · ${cliente.procedencia}`}
            </p>
            <p className="text-xs text-text-muted">Última estancia: {fechaCorta(cliente.fecha_ultima_estancia)}</p>
          </div>
        </button>

        {/* Descuento del cliente frecuente: se ve y, el admin, lo edita aquí mismo */}
        {frecuente && (
          <div className="shrink-0 w-40">
            <p className="text-[11px] uppercase tracking-wide text-text-muted mb-1">Descuento por estancia</p>
            {esAdmin ? (
              <PrecioEditable precio={descuento} onSave={onDescuento} />
            ) : (
              <p className="text-sm font-bold text-success">− S/ {descuento.toFixed(2)}</p>
            )}
          </div>
        )}

        <div className="text-right shrink-0">
          <p className="text-sm font-semibold text-text-primary tabular-nums">
            {cliente.total_estancias}{' '}
            <span className="font-normal text-text-secondary text-xs">estancia{Number(cliente.total_estancias) !== 1 ? 's' : ''}</span>
          </p>
          <p className="text-xs text-text-muted tabular-nums">S/ {Number(cliente.monto_total_gastado).toFixed(2)} gastados</p>
        </div>

        {esAdmin && (
          <button
            type="button"
            onClick={onAlternarFrecuente}
            title={frecuente ? 'Quitar de los clientes frecuentes' : 'Marcar como cliente frecuente (recibe el descuento)'}
            className={cn(
              'shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium transition',
              frecuente ? 'border-border-color text-text-secondary hover:border-danger hover:text-danger' : 'border-accent/50 text-accent hover:bg-accent/10'
            )}
          >
            {frecuente ? <StarOff className="size-4" /> : <Star className="size-4" />}
            {frecuente ? 'Quitar frecuente' : 'Hacer frecuente'}
          </button>
        )}

        <button
          type="button"
          onClick={onAbrirCerrar}
          className={cn(
            'shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-sm font-medium transition',
            abierto ? 'bg-accent text-text-inverse border-accent' : 'border-border-color text-accent hover:bg-accent/10'
          )}
        >
          <History className="size-4" />
          {abierto ? 'Ocultar estancias' : 'Ver estancias'}
          {abierto ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
        </button>
      </div>

      {abierto && (
        <div className="px-3.5 pb-3.5 border-t border-border-color pt-3 bg-bg-surface-2/40">
          <ClienteHistorialEstanciasPanel clienteId={cliente.id} />
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Pestaña 2 — Historial de estancias de TODOS los clientes
// ============================================================================

const ESTADO_CHIP: Record<string, string> = {
  activa: 'bg-blue-600 text-white',
  check_out: 'bg-emerald-600 text-white',
  cancelada: 'bg-red-600 text-white',
  fecha_abierta: 'bg-purple-600 text-white',
  no_show: 'bg-slate-500 text-white',
};

function HistorialGeneral() {
  const reservas = useApi<Reserva[]>(() => api.get('/reservas'));
  const clientes = useApi<Cliente[]>(() => api.get('/clientes?limite=500'));
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState('todos');
  const [limite, setLimite] = useState(40);

  const clientePorId = useMemo(() => new Map((clientes.data ?? []).map((c) => [c.id, c])), [clientes.data]);

  const filas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return (reservas.data ?? [])
      .slice()
      .sort((a, b) => b.fecha_check_in.localeCompare(a.fecha_check_in))
      .filter((r) => estado === 'todos' || r.estado === estado)
      .filter((r) => !q || `${r.cliente_nombre ?? ''} ${r.habitacion_numero ?? ''} ${r.codigo ?? ''}`.toLowerCase().includes(q));
  }, [reservas.data, busqueda, estado]);

  if (reservas.loading) {
    return <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>;
  }

  return (
    <div className="space-y-4">
      <p className="flex items-start gap-2 text-sm text-text-secondary">
        <Info className="size-4 mt-0.5 shrink-0 text-accent" />
        Todas las estancias del hotel, de la más reciente a la más antigua, de clientes frecuentes y de primera vez.
      </p>

      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted" />
          <Input value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setLimite(40); }} placeholder="Buscar por cliente, habitación o código..." className="pl-9" />
        </div>
        <select
          value={estado}
          onChange={(e) => { setEstado(e.target.value); setLimite(40); }}
          className="rounded-lg border border-border-color bg-bg-surface px-3 py-2 text-sm text-text-primary focus:border-accent focus:outline-none"
        >
          <option value="todos">Todos los estados</option>
          {Object.entries(ESTADO_RESERVA_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <Card>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-bg-surface-2 text-xs uppercase text-text-muted">
                <th className="text-left py-2.5 px-3">Cliente</th>
                <th className="text-left py-2.5 px-3">Habitación</th>
                <th className="text-left py-2.5 px-3">Entrada</th>
                <th className="text-left py-2.5 px-3">Salida</th>
                <th className="text-left py-2.5 px-3">Estado</th>
                <th className="text-right py-2.5 px-3">Total</th>
              </tr>
            </thead>
            <tbody>
              {filas.slice(0, limite).map((r) => {
                const c = clientePorId.get(r.cliente_id);
                return (
                  <tr key={r.id} className="border-t border-border-color/60">
                    <td className="py-2 px-3">
                      <p className="font-medium text-text-primary">{r.cliente_nombre}</p>
                      {c && esFrecuente(c) && <span className="text-[10px] font-bold uppercase text-accent">Frecuente</span>}
                      {c && esPrimeraVez(c) && <span className="text-[10px] font-bold uppercase text-blue-500">Primera vez</span>}
                    </td>
                    <td className="py-2 px-3 text-text-primary">
                      <span className="inline-flex items-center gap-1.5"><BedDouble className="size-3.5 text-accent" />{r.habitacion_numero}</span>
                      <span className="block text-xs text-text-muted">{TIPO_HABITACION_LABEL[r.habitacion_tipo]}</span>
                    </td>
                    <td className="py-2 px-3 text-text-secondary tabular-nums">{fechaCorta(r.fecha_check_in)}</td>
                    <td className="py-2 px-3 text-text-secondary tabular-nums">{fechaCorta(r.fecha_check_out)}</td>
                    <td className="py-2 px-3">
                      <span className={cn('px-2 py-0.5 rounded-md text-[11px] font-bold uppercase', ESTADO_CHIP[r.estado] ?? 'bg-slate-500 text-white')}>
                        {ESTADO_RESERVA_LABEL[r.estado]}
                      </span>
                    </td>
                    <td className="py-2 px-3 text-right font-semibold text-accent tabular-nums">S/ {Number(r.precio_total).toFixed(2)}</td>
                  </tr>
                );
              })}
              {filas.length === 0 && (
                <tr><td colSpan={6} className="py-10 text-center text-text-muted">No hay estancias con ese filtro.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {filas.length > limite && (
        <button type="button" onClick={() => setLimite((l) => l + 40)} className="w-full py-2.5 rounded-lg border border-border-color text-sm font-medium text-accent hover:bg-bg-surface">
          Ver más ({filas.length - limite} estancias restantes)
        </button>
      )}
    </div>
  );
}
