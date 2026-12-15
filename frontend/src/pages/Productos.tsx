import { useState, useMemo, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  Package,
  ShoppingCart,
  Receipt,
  Plus,
  Pencil,
  Loader2,
  Smartphone,
  Ban,
  Tags,
  PackagePlus,
  FileSpreadsheet,
  Search,
  AlertTriangle,
  Info,
} from 'lucide-react';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { ProductoFormModal } from '../components/productos/ProductoFormModal';
import { ReponerStockModal } from '../components/productos/ReponerStockModal';
import { ReponerLoteModal } from '../components/productos/ReponerLoteModal';
import { ImportarProductosModal } from '../components/productos/ImportarProductosModal';
import { CategoriasTiendaModal } from '../components/productos/CategoriasTiendaModal';
import { VentaFormModal } from '../components/productos/VentaFormModal';
import { CobroRapidoModal } from '../components/cobros/CobroRapidoModal';
import { TIPO_COBRO_LABEL } from '../types';
import { cn } from '../lib/cn';
import type { Producto, Venta, Habitacion, Cobro } from '../types';

type Tab = 'historial' | 'cobros' | 'catalogo';

const TABS: Array<{ id: Tab; label: string; icon: typeof Package; ayuda: string }> = [
  {
    id: 'historial',
    label: 'Historial de ventas',
    icon: ShoppingCart,
    ayuda:
      'Todo lo que se vendió de la tienda y la cafetería, día por día. Para vender rápido usa Tiendita o Cafetería (menú de la izquierda), o el botón "Nueva venta".',
  },
  {
    id: 'cobros',
    label: 'Cobros sueltos',
    icon: Receipt,
    ayuda: 'Pagos directos que no son de la tienda: un servicio extra, uso de baño, etc. Aquí puedes ver y anular cobros.',
  },
  {
    id: 'catalogo',
    label: 'Catálogo y stock',
    icon: Package,
    ayuda: 'Los productos que se venden: precios, cuánto stock queda y botón para reponer cuando llega mercadería.',
  },
];

export default function ProductosPage() {
  const { user } = useAuth();
  // Se puede entrar directo al catálogo (ej. desde Tiendita o Cafetería con "Reponer stock")
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>(params.get('tab') === 'catalogo' ? 'catalogo' : 'historial');
  const soloReponerInicial = params.get('reponer') === '1';

  const productos = useApi<Producto[]>(() => api.get('/productos'));
  const [reponiendoLote, setReponiendoLote] = useState(false);
  const [importando, setImportando] = useState(false);
  const [categoriasLote, setCategoriasLote] = useState<{ value: string; label: string }[]>([]);
  useEffect(() => {
    api.get<{ value: string; label: string }[]>('/categorias-tienda').then((d) => setCategoriasLote(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);
  const ventas = useApi<Venta[]>(() => api.get('/productos/ventas/lista'));
  const habitaciones = useApi<Habitacion[]>(() => api.get('/habitaciones'));
  const cobros = useApi<Cobro[]>(() => api.get('/cobros'));

  const [productoEditando, setProductoEditando] = useState<Producto | null>(null);
  const [productoReponiendo, setProductoReponiendo] = useState<Producto | null>(null);
  const [creandoProducto, setCreandoProducto] = useState(false);
  const [registrandoVenta, setRegistrandoVenta] = useState(false);
  const [registrandoCobro, setRegistrandoCobro] = useState(false);
  const [gestionandoCategorias, setGestionandoCategorias] = useState(false);

  const esAdmin = user?.rol === 'admin';
  // Solo el administrador repone stock (recepción vende pero no ajusta el inventario)
  const puedeReponer = esAdmin;

  const handleVentaCreada = () => {
    setRegistrandoVenta(false);
    ventas.refetch();
    productos.refetch();
  };

  const handleCobroCreado = () => {
    setRegistrandoCobro(false);
    cobros.refetch();
  };

  // Botón principal según la pestaña activa
  const accionPrincipal =
    tab === 'historial' ? (
      <Button onClick={() => setRegistrandoVenta(true)}>
        <Plus className="size-4" />
        Nueva venta
      </Button>
    ) : tab === 'cobros' ? (
      <Button onClick={() => setRegistrandoCobro(true)}>
        <Plus className="size-4" />
        Nuevo cobro
      </Button>
    ) : esAdmin ? (
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => setGestionandoCategorias(true)}>
          <Tags className="size-4" />
          Categorías
        </Button>
        <Button onClick={() => setCreandoProducto(true)}>
          <Plus className="size-4" />
          Nuevo producto
        </Button>
      </div>
    ) : undefined;

  const actual = TABS.find((t) => t.id === tab)!;

  return (
    <>
      <Header
        title="Productos y Ventas"
        description="Lo vendido, los cobros sueltos y el catálogo con su stock"
        actions={accionPrincipal}
      />

      <div className="flex-1 p-4 md:p-8 space-y-4">
        {/* Pestañas */}
        <div className="flex gap-1 border-b border-border-color overflow-x-auto">
          {TABS.map((t) => (
            <TabButton key={t.id} active={tab === t.id} onClick={() => setTab(t.id)} icon={t.icon} label={t.label} />
          ))}
        </div>

        {/* Qué es esta pestaña */}
        <p className="flex items-start gap-2 text-sm text-text-secondary">
          <Info className="size-4 mt-0.5 shrink-0 text-accent" />
          {actual.ayuda}
        </p>

        <div className="pt-1">
          {tab === 'historial' && (
            <VentasTab ventas={ventas.data ?? []} loading={ventas.loading} error={ventas.error} />
          )}
          {tab === 'cobros' && (
            <CobrosTab
              cobros={cobros.data ?? []}
              loading={cobros.loading}
              error={cobros.error}
              onAnulado={() => cobros.refetch()}
            />
          )}
          {tab === 'catalogo' && (
            <ProductosTab
              productos={productos.data ?? []}
              loading={productos.loading}
              error={productos.error}
              esAdmin={esAdmin}
              puedeReponer={puedeReponer}
              soloReponerInicial={soloReponerInicial}
              onEdit={(p) => setProductoEditando(p)}
              onReponer={(p) => setProductoReponiendo(p)}
              onReponerLote={() => setReponiendoLote(true)}
              onImportar={() => setImportando(true)}
              onCrear={() => setCreandoProducto(true)}
            />
          )}
        </div>
      </div>

      {/* Modales */}
      <ProductoFormModal
        open={creandoProducto || !!productoEditando}
        producto={productoEditando}
        onClose={() => {
          setCreandoProducto(false);
          setProductoEditando(null);
        }}
        onSaved={() => {
          setCreandoProducto(false);
          setProductoEditando(null);
          productos.refetch();
        }}
      />
      <ReponerLoteModal
        open={reponiendoLote}
        productos={productos.data ?? []}
        categorias={categoriasLote}
        onClose={() => setReponiendoLote(false)}
        onSaved={() => { setReponiendoLote(false); productos.refetch(); }}
      />

      <ImportarProductosModal
        open={importando}
        productos={productos.data ?? []}
        categorias={categoriasLote}
        onClose={() => setImportando(false)}
        onSaved={() => { setImportando(false); productos.refetch(); }}
      />

      <ReponerStockModal
        open={!!productoReponiendo}
        producto={productoReponiendo}
        onClose={() => setProductoReponiendo(null)}
        onSaved={() => {
          setProductoReponiendo(null);
          productos.refetch();
        }}
      />
      <VentaFormModal
        open={registrandoVenta}
        productos={productos.data ?? []}
        habitaciones={habitaciones.data ?? []}
        onClose={() => setRegistrandoVenta(false)}
        onSaved={handleVentaCreada}
      />
      <CobroRapidoModal
        open={registrandoCobro}
        habitaciones={habitaciones.data ?? []}
        onClose={() => setRegistrandoCobro(false)}
        onSaved={handleCobroCreado}
      />
      <CategoriasTiendaModal
        open={gestionandoCategorias}
        onClose={() => setGestionandoCategorias(false)}
        onCambio={() => productos.refetch()}
      />
    </>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Package;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 -mb-px transition whitespace-nowrap',
        active
          ? 'border-accent text-accent'
          : 'border-transparent text-text-secondary hover:text-text-primary'
      )}
    >
      <Icon className="size-4" />
      {label}
    </button>
  );
}

function Cargando() {
  return (
    <div className="flex justify-center py-12">
      <Loader2 className="size-6 text-accent animate-spin" />
    </div>
  );
}

function ErrorCaja({ mensaje }: { mensaje: string }) {
  return (
    <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">Error: {mensaje}</div>
  );
}

// ============================================================================
// Método de pago: etiqueta de color sólido
// ============================================================================

const METODO_ESTILO: Record<string, string> = {
  efectivo: 'bg-emerald-600 text-white',
  tarjeta: 'bg-indigo-600 text-white',
  yape: 'bg-purple-600 text-white',
  plin: 'bg-cyan-600 text-white',
  transferencia: 'bg-blue-600 text-white',
  pendiente: 'bg-amber-500 text-slate-900',
};

function MetodoChip({ metodo, pagado = true, operacion }: { metodo: string; pagado?: boolean; operacion?: string | null }) {
  const esPendiente = metodo === 'pendiente' || !pagado;
  const clave = esPendiente ? 'pendiente' : metodo;
  return (
    <span className="inline-flex items-center gap-1">
      <span
        className={cn(
          'inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide',
          METODO_ESTILO[clave] ?? 'bg-slate-500 text-white'
        )}
      >
        {(clave === 'yape' || clave === 'plin') && <Smartphone className="size-3" />}
        {esPendiente ? 'Pendiente de cobro' : metodo}
      </span>
      {operacion && (
        <span className="text-text-muted text-[10px]" title={`N.° de operación: ${operacion}`}>
          #{operacion.slice(-6)}
        </span>
      )}
    </span>
  );
}

// ============================================================================
// Catálogo y stock
// ============================================================================

type EstadoStock = 'agotado' | 'bajo' | 'ok';

function estadoStock(p: Producto): EstadoStock {
  const minimo = p.stock_minimo ?? 5;
  if (p.stock <= 0) return 'agotado';
  if (minimo > 0 && p.stock < minimo) return 'bajo';
  return 'ok';
}

const STOCK_ESTILO: Record<EstadoStock, { caja: string; barra: string; etiqueta: string }> = {
  agotado: { caja: 'bg-red-600 text-white', barra: 'bg-red-300', etiqueta: 'AGOTADO' },
  bajo: { caja: 'bg-amber-500 text-slate-900', barra: 'bg-amber-200', etiqueta: 'STOCK BAJO' },
  ok: { caja: 'bg-emerald-600 text-white', barra: 'bg-emerald-300', etiqueta: 'STOCK OK' },
};

function formatCorto(s: string | null | undefined): string | null {
  if (!s) return null;
  const d = new Date(s.replace(' ', 'T'));
  if (isNaN(d.getTime())) return null;
  return d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit' });
}

function ProductosTab({
  productos,
  loading,
  error,
  esAdmin,
  puedeReponer,
  soloReponerInicial,
  onEdit,
  onReponer,
  onReponerLote,
  onImportar,
  onCrear,
}: {
  productos: Producto[];
  loading: boolean;
  error: string | null;
  esAdmin: boolean;
  puedeReponer: boolean;
  soloReponerInicial: boolean;
  onEdit: (p: Producto) => void;
  onReponer: (p: Producto) => void;
  onReponerLote: () => void;
  onImportar: () => void;
  onCrear: () => void;
}) {
  const [filtroCategoria, setFiltroCategoria] = useState<string>('todas');
  const [busquedaProducto, setBusquedaProducto] = useState('');
  const [soloReponer, setSoloReponer] = useState(soloReponerInicial);
  const [paginaActual, setPaginaActual] = useState(1);
  const PRODUCTOS_POR_PAGINA = 30;

  const [categoriasApi, setCategoriasApi] = useState<{ value: string; label: string }[]>([]);

  useEffect(() => {
    api.get('/categorias-tienda')
      .then((res: any) => {
        const lista = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setCategoriasApi(lista.map((c: any) => ({ value: c.value, label: c.label })));
      })
      .catch(() => setCategoriasApi([]));
  }, []);

  const resumen = useMemo(() => {
    let agotados = 0;
    let bajos = 0;
    for (const p of productos) {
      const e = estadoStock(p);
      if (e === 'agotado') agotados += 1;
      else if (e === 'bajo') bajos += 1;
    }
    return { agotados, bajos };
  }, [productos]);

  const conteoPorCategoria = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of productos) m.set(p.categoria_pos ?? 'otros', (m.get(p.categoria_pos ?? 'otros') ?? 0) + 1);
    return m;
  }, [productos]);

  const productosFiltrados = useMemo(() => {
    const q = busquedaProducto.trim().toLowerCase();
    let base = productos.filter((p) => filtroCategoria === 'todas' || p.categoria_pos === filtroCategoria);
    if (q) base = base.filter((p) => p.nombre.toLowerCase().includes(q));
    if (soloReponer) base = base.filter((p) => estadoStock(p) !== 'ok');
    // Lo más urgente primero (agotado, bajo, ok) y luego por nombre
    const peso: Record<EstadoStock, number> = { agotado: 0, bajo: 1, ok: 2 };
    return [...base].sort((a, b) => peso[estadoStock(a)] - peso[estadoStock(b)] || a.nombre.localeCompare(b.nombre));
  }, [productos, filtroCategoria, busquedaProducto, soloReponer]);

  useEffect(() => {
    setPaginaActual(1);
  }, [filtroCategoria, busquedaProducto, soloReponer]);

  if (loading) return <Cargando />;
  if (error) return <ErrorCaja mensaje={error} />;
  if (productos.length === 0) {
    return (
      <Card>
        <CardContent className="p-12 text-center">
          <Package className="size-12 text-text-muted mx-auto mb-3" />
          <p className="text-text-secondary mb-4">No hay productos registrados</p>
          {esAdmin && (
            <Button onClick={onCrear}>
              <Plus className="size-4" />
              Crear primer producto
            </Button>
          )}
        </CardContent>
      </Card>
    );
  }

  const totalPaginas = Math.max(1, Math.ceil(productosFiltrados.length / PRODUCTOS_POR_PAGINA));
  const visibles = productosFiltrados.slice((paginaActual - 1) * PRODUCTOS_POR_PAGINA, paginaActual * PRODUCTOS_POR_PAGINA);
  const categorias = [{ value: 'todas', label: 'Todas' }, ...categoriasApi];

  return (
    <div className="space-y-4">
      {/* Resumen de stock */}
      <div className="flex flex-wrap gap-2">
        <div className="px-4 py-2 rounded-lg bg-bg-surface border border-border-color text-sm">
          <span className="font-bold text-text-primary tabular-nums">{productos.length}</span>{' '}
          <span className="text-text-secondary">productos</span>
        </div>
        <button
          type="button"
          onClick={() => setSoloReponer((v) => !v)}
          className={cn(
            'px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 transition',
            resumen.agotados > 0 ? 'bg-red-600 text-white' : 'bg-bg-surface border border-border-color text-text-secondary'
          )}
          title="Ver solo lo que hay que reponer"
        >
          <AlertTriangle className="size-4" />
          {resumen.agotados} agotado{resumen.agotados !== 1 ? 's' : ''}
        </button>
        <button
          type="button"
          onClick={() => setSoloReponer((v) => !v)}
          className={cn(
            'px-4 py-2 rounded-lg text-sm font-semibold transition',
            resumen.bajos > 0 ? 'bg-amber-500 text-slate-900' : 'bg-bg-surface border border-border-color text-text-secondary'
          )}
          title="Ver solo lo que hay que reponer"
        >
          {resumen.bajos} con stock bajo
        </button>
        {puedeReponer && (
          <button type="button" onClick={onReponerLote} className="px-4 py-2 rounded-lg text-sm font-bold bg-accent text-text-inverse hover:bg-accent-hover flex items-center gap-2" title="Sumar lo que llegó, o dejar el stock de varios productos en un número">
            <PackagePlus className="size-4" />Reponer o ajustar varios
          </button>
        )}
        {esAdmin && (
          <button type="button" onClick={onImportar} className="px-4 py-2 rounded-lg text-sm font-bold border-2 border-accent text-accent hover:bg-accent hover:text-text-inverse flex items-center gap-2 transition" title="Crear o actualizar muchos productos desde un Excel">
            <FileSpreadsheet className="size-4" />Importar desde Excel
          </button>
        )}
        <label className="flex items-center gap-2 px-4 py-2 rounded-lg border border-border-color bg-bg-surface text-sm text-text-primary cursor-pointer">
          <input type="checkbox" checked={soloReponer} onChange={(e) => setSoloReponer(e.target.checked)} className="accent-accent" />
          Solo lo que hay que reponer
        </label>
      </div>

      {/* Categorías */}
      <div className="flex flex-wrap gap-2">
        {categorias.map((c) => {
          const n = c.value === 'todas' ? productos.length : conteoPorCategoria.get(c.value) ?? 0;
          const activa = filtroCategoria === c.value;
          return (
            <button
              key={c.value}
              type="button"
              onClick={() => setFiltroCategoria(c.value)}
              className={cn(
                'px-3.5 py-1.5 rounded-full border-2 text-sm font-medium transition',
                activa
                  ? 'border-accent bg-accent text-text-inverse'
                  : 'border-border-color bg-bg-surface text-text-primary hover:border-accent/60'
              )}
            >
              {c.label} <span className={cn('ml-1 text-xs', activa ? 'opacity-80' : 'text-text-muted')}>{n}</span>
            </button>
          );
        })}
      </div>

      {/* Buscador */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted" />
        <input
          type="text"
          value={busquedaProducto}
          onChange={(e) => setBusquedaProducto(e.target.value)}
          placeholder="Buscar producto por nombre..."
          className="w-full rounded-lg border border-border-color bg-bg-surface pl-9 pr-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
        />
      </div>

      {visibles.length === 0 && (
        <p className="text-center text-text-muted py-8">No hay productos con ese filtro.</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {visibles.map((p) => {
          const estado = estadoStock(p);
          const est = STOCK_ESTILO[estado];
          const minimo = p.stock_minimo ?? 5;
          const tope = Math.max(minimo * 3, p.stock, 1);
          const ultima = formatCorto(p.ultima_reposicion);
          return (
            <Card key={p.id} className={cn(!p.activo && 'opacity-60')}>
              <CardContent className="p-0 overflow-hidden">
                <div className="p-3.5 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-text-primary leading-snug">{p.nombre}{p.contenido ? ` · ${p.contenido}` : ''}</p>
                    {esAdmin && (
                      <button type="button" onClick={() => onEdit(p)} className="p-1.5 rounded-md text-text-muted hover:text-accent hover:bg-bg-elevated shrink-0" title="Editar producto">
                        <Pencil className="size-4" />
                      </button>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-xl font-bold text-accent tabular-nums">S/ {Number(p.precio).toFixed(2)}</span>
                    <span className="text-xs text-text-muted">por {p.unidad_medida}</span>
                  </div>
                </div>

                {/* Stock: color sólido para verlo de un vistazo */}
                <div className={cn('px-3.5 py-2.5', est.caja)}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-extrabold tracking-wider">{est.etiqueta}</span>
                    <span className="text-2xl font-extrabold tabular-nums leading-none">{p.stock}</span>
                  </div>
                  <div className="mt-1.5 h-1.5 rounded-full bg-black/25 overflow-hidden">
                    <div className={cn('h-full rounded-full', est.barra)} style={{ width: `${Math.min(100, (p.stock / tope) * 100)}%` }} />
                  </div>
                  <p className="text-[11px] mt-1 opacity-90">
                    Avisar bajo {minimo}{ultima ? ` · Última reposición ${ultima}` : ''}
                  </p>
                </div>

                {puedeReponer && (
                  <button
                    type="button"
                    onClick={() => onReponer(p)}
                    className="w-full flex items-center justify-center gap-2 py-2.5 text-sm font-semibold text-accent hover:bg-accent hover:text-text-inverse transition border-t border-border-color"
                  >
                    <PackagePlus className="size-4" />
                    Reponer stock
                  </button>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      {productosFiltrados.length > PRODUCTOS_POR_PAGINA && (
        <div className="flex items-center justify-center gap-1 mt-6 flex-wrap">
          <button
            onClick={() => setPaginaActual((p) => Math.max(1, p - 1))}
            disabled={paginaActual === 1}
            className="px-3 py-1.5 text-sm text-text-secondary hover:text-accent disabled:opacity-30"
          >
            Anterior
          </button>
          {Array.from({ length: totalPaginas }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              onClick={() => setPaginaActual(n)}
              className={cn(
                'size-8 rounded-md text-sm',
                n === paginaActual ? 'bg-accent text-text-inverse font-medium' : 'text-text-secondary hover:bg-bg-elevated'
              )}
            >
              {n}
            </button>
          ))}
          <button
            onClick={() => setPaginaActual((p) => Math.min(totalPaginas, p + 1))}
            disabled={paginaActual === totalPaginas}
            className="px-3 py-1.5 text-sm text-text-secondary hover:text-accent disabled:opacity-30"
          >
            Siguiente
          </button>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// Historial de ventas
// ============================================================================

const hoyISO = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD en hora local

function VentasTab({
  ventas,
  loading,
  error,
}: {
  ventas: Venta[];
  loading: boolean;
  error: string | null;
}) {
  const [busqueda, setBusqueda] = useState('');
  const [metodo, setMetodo] = useState('todos');
  const [soloPendientes, setSoloPendientes] = useState(false);

  const esPendiente = (v: Venta) => v.metodo_pago === 'pendiente' || v.pagado === 0;

  const resumen = useMemo(() => {
    const hoy = hoyISO();
    let hoyMonto = 0;
    let hoyCant = 0;
    let porCobrar = 0;
    let porCobrarCant = 0;
    for (const v of ventas) {
      if (esPendiente(v)) {
        porCobrar += Number(v.subtotal);
        porCobrarCant += 1;
      } else if (v.fecha.slice(0, 10) === hoy) {
        hoyMonto += Number(v.subtotal);
        hoyCant += 1;
      }
    }
    return { hoyMonto, hoyCant, porCobrar, porCobrarCant };
  }, [ventas]);

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return ventas.filter((v) => {
      if (soloPendientes && !esPendiente(v)) return false;
      if (metodo !== 'todos' && (metodo === 'pendiente' ? !esPendiente(v) : v.metodo_pago !== metodo)) return false;
      if (q) {
        const texto = `${v.producto_nombre} ${v.cliente_nombre ?? ''} ${v.habitacion_numero ?? ''} ${v.vendedor_nombre ?? ''}`.toLowerCase();
        if (!texto.includes(q)) return false;
      }
      return true;
    });
  }, [ventas, busqueda, metodo, soloPendientes]);

  if (loading) return <Cargando />;
  if (error) return <ErrorCaja mensaje={error} />;
  if (ventas.length === 0) {
    return (
      <Card>
        <CardContent className="p-12 text-center">
          <ShoppingCart className="size-12 text-text-muted mx-auto mb-3" />
          <p className="text-text-secondary">Todavía no hay ventas registradas</p>
        </CardContent>
      </Card>
    );
  }

  const porDia = filtradas.reduce<Record<string, Venta[]>>((acc, v) => {
    const dia = v.fecha.slice(0, 10);
    if (!acc[dia]) acc[dia] = [];
    acc[dia].push(v);
    return acc;
  }, {});

  // Más reciente primero: días descendente, y dentro de cada día, hora descendente
  const diasOrdenados = Object.entries(porDia)
    .sort(([fechaA], [fechaB]) => fechaB.localeCompare(fechaA))
    .map(([fecha, items]) => [fecha, [...items].sort((a, b) => b.fecha.localeCompare(a.fecha))] as [string, Venta[]]);

  return (
    <div className="space-y-4">
      {/* Resumen */}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border-color bg-bg-surface p-4">
          <p className="text-xs uppercase tracking-wide text-text-muted">Vendido y cobrado hoy</p>
          <p className="text-2xl font-extrabold text-accent tabular-nums mt-1">S/ {resumen.hoyMonto.toFixed(2)}</p>
          <p className="text-xs text-text-secondary">{resumen.hoyCant} venta{resumen.hoyCant !== 1 ? 's' : ''}</p>
        </div>
        <button
          type="button"
          onClick={() => setSoloPendientes((v) => !v)}
          className={cn(
            'rounded-xl p-4 text-left transition',
            resumen.porCobrarCant > 0 ? 'bg-amber-500 text-slate-900' : 'border border-border-color bg-bg-surface text-text-primary'
          )}
        >
          <p className="text-xs uppercase tracking-wide opacity-80">Por cobrar (cargado a habitaciones)</p>
          <p className="text-2xl font-extrabold tabular-nums mt-1">S/ {resumen.porCobrar.toFixed(2)}</p>
          <p className="text-xs opacity-80">{resumen.porCobrarCant} venta{resumen.porCobrarCant !== 1 ? 's' : ''} · se cobra al hacer el check-out</p>
        </button>
        <div className="rounded-xl border border-border-color bg-bg-surface p-4">
          <p className="text-xs uppercase tracking-wide text-text-muted">Mostrando</p>
          <p className="text-2xl font-extrabold text-text-primary tabular-nums mt-1">{filtradas.length}</p>
          <p className="text-xs text-text-secondary">de las últimas {ventas.length} ventas</p>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por producto, cliente, habitación o vendedor..."
            className="w-full rounded-lg border border-border-color bg-bg-surface pl-9 pr-3 py-2 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>
        <select
          value={metodo}
          onChange={(e) => setMetodo(e.target.value)}
          className="rounded-lg border border-border-color bg-bg-surface px-3 py-2 text-sm text-text-primary focus:border-accent focus:outline-none"
        >
          <option value="todos">Todos los métodos de pago</option>
          <option value="efectivo">Efectivo</option>
          <option value="tarjeta">Tarjeta</option>
          <option value="yape">Yape</option>
          <option value="plin">Plin</option>
          <option value="transferencia">Transferencia</option>
          <option value="pendiente">Pendientes de cobro</option>
        </select>
        <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-border-color bg-bg-surface text-sm text-text-primary cursor-pointer whitespace-nowrap">
          <input type="checkbox" checked={soloPendientes} onChange={(e) => setSoloPendientes(e.target.checked)} className="accent-accent" />
          Solo pendientes
        </label>
      </div>

      {diasOrdenados.length === 0 && <p className="text-center text-text-muted py-8">No hay ventas con ese filtro.</p>}

      {diasOrdenados.map(([fecha, items]) => {
        const totalDia = items.filter((v) => !esPendiente(v)).reduce((sum, v) => sum + Number(v.subtotal), 0);
        return (
          <div key={fecha}>
            <div className="flex items-center justify-between mb-2 px-1">
              <h3 className="text-sm font-semibold text-text-primary first-letter:uppercase">{formatDate(fecha)}</h3>
              <p className="text-sm text-text-secondary">
                {items.length} venta{items.length !== 1 ? 's' : ''} · Cobrado{' '}
                <span className="text-accent font-semibold tabular-nums">S/ {totalDia.toFixed(2)}</span>
              </p>
            </div>
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border-color text-xs text-text-muted uppercase bg-bg-surface-2">
                        <th className="text-left py-2 px-3">Hora</th>
                        <th className="text-left py-2 px-3">Producto</th>
                        <th className="text-right py-2 px-3">Cant.</th>
                        <th className="text-right py-2 px-3">Subtotal</th>
                        <th className="text-left py-2 px-3">Cliente / Habitación</th>
                        <th className="text-left py-2 px-3">Pago</th>
                        <th className="text-left py-2 px-3">Vendedor</th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((v) => (
                        <tr key={v.id} className={cn('border-b border-border-color/40 text-sm', esPendiente(v) && 'bg-amber-500/10')}>
                          <td className="py-2 px-3 text-text-secondary tabular-nums">{v.fecha.slice(11, 16)}</td>
                          <td className="py-2 px-3 text-text-primary font-medium">{v.producto_nombre}</td>
                          <td className="py-2 px-3 text-right tabular-nums">{v.cantidad}</td>
                          <td className="py-2 px-3 text-right text-accent font-semibold tabular-nums">S/ {Number(v.subtotal).toFixed(2)}</td>
                          <td className="py-2 px-3 text-text-secondary text-xs">
                            {v.habitacion_numero ? <span className="font-semibold text-text-primary">Hab. {v.habitacion_numero}</span> : null}
                            {v.habitacion_numero && v.cliente_nombre ? ' · ' : ''}
                            {v.cliente_nombre ?? (v.habitacion_numero ? '' : 'Cliente libre')}
                          </td>
                          <td className="py-2 px-3"><MetodoChip metodo={v.metodo_pago} pagado={v.pagado !== 0} operacion={v.numero_operacion} /></td>
                          <td className="py-2 px-3 text-text-secondary text-xs">{v.vendedor_nombre ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================================
// Cobros (cobros directos sin reserva ni stock)
// ============================================================================

function CobrosTab({
  cobros,
  loading,
  error,
  onAnulado,
}: {
  cobros: Cobro[];
  loading: boolean;
  error: string | null;
  onAnulado: () => void;
}) {
  const handleAnular = async (c: Cobro) => {
    const motivo = prompt(
      `Motivo de anulación del cobro ${c.codigo}:\n(${c.concepto} · S/ ${Number(c.monto).toFixed(2)})`
    );
    if (!motivo || motivo.trim().length < 3) return;

    try {
      await api.post(`/cobros/${c.id}/anular`, { motivo: motivo.trim() });
      toast.success(`Cobro ${c.codigo} anulado`);
      onAnulado();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="size-6 text-accent animate-spin" />
      </div>
    );
  }
  if (error) {
    return (
      <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
        Error: {error}
      </div>
    );
  }
  if (cobros.length === 0) {
    return (
      <Card>
        <CardContent className="p-12 text-center">
          <Receipt className="size-12 text-text-muted mx-auto mb-3" />
          <p className="text-text-secondary">No hay cobros directos registrados</p>
        </CardContent>
      </Card>
    );
  }

  const porDia = cobros.reduce<Record<string, Cobro[]>>((acc, c) => {
    const dia = c.fecha.slice(0, 10);
    if (!acc[dia]) acc[dia] = [];
    acc[dia].push(c);
    return acc;
  }, {});

  return (
    <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
      {Object.entries(porDia).map(([fecha, items]) => {
        const totalDia = items
          .filter((c) => !c.anulado)
          .reduce((sum, c) => sum + Number(c.monto), 0);
        return (
          <div key={fecha}>
            <div className="flex items-center justify-between mb-2 px-1">
              <h3 className="text-sm font-medium text-text-primary">
                {formatDate(fecha)}
              </h3>
              <p className="text-sm text-text-secondary">
                {items.length} cobro{items.length !== 1 ? 's' : ''} · Total{' '}
                <span className="text-accent font-semibold tabular-nums">
                  S/ {totalDia.toFixed(2)}
                </span>
              </p>
            </div>
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-border-color text-xs text-text-muted uppercase">
                        <th className="text-left py-2 px-3">Código</th>
                        <th className="text-left py-2 px-3">Hora</th>
                        <th className="text-left py-2 px-3">Concepto</th>
                        <th className="text-left py-2 px-3">Cliente</th>
                        <th className="text-right py-2 px-3">Monto</th>
                        <th className="text-left py-2 px-3">Método</th>
                        <th className="text-right py-2 px-3"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {items.map((c) => (
                        <tr
                          key={c.id}
                          className={cn(
                            'border-b border-border-color/40 text-sm',
                            c.anulado && 'opacity-50 line-through'
                          )}
                        >
                          <td className="py-2 px-3 text-xs font-mono text-text-secondary">
                            {c.codigo}
                          </td>
                          <td className="py-2 px-3 text-text-secondary tabular-nums">
                            {c.fecha.slice(11, 16)}
                          </td>
                          <td className="py-2 px-3">
                            <p className="text-text-primary">{c.concepto}</p>
                            <p className="text-xs text-text-muted">
                              {TIPO_COBRO_LABEL[c.tipo_cobro]}
                              {c.habitacion_numero && ` · Hab. ${c.habitacion_numero}`}
                            </p>
                          </td>
                          <td className="py-2 px-3 text-text-secondary text-xs">
                            {c.cliente_display ?? '—'}
                          </td>
                          <td className="py-2 px-3 text-right text-accent font-medium tabular-nums">
                            S/ {Number(c.monto).toFixed(2)}
                          </td>
                          <td className="py-2 px-3 text-xs text-text-secondary">
                            <div className="flex items-center gap-1">
                              {(c.metodo_pago === 'yape' ||
                                c.metodo_pago === 'plin') && (
                                <Smartphone className="size-3 text-info" />
                              )}
                              {c.metodo_pago}
                              {c.numero_operacion && (
                                <span
                                  className="text-text-muted text-[10px] ml-1"
                                  title={`Op: ${c.numero_operacion}`}
                                >
                                  #{c.numero_operacion.slice(-6)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right">
                            {!c.anulado && (
                              <button
                                type="button"
                                onClick={() => handleAnular(c)}
                                className="text-danger hover:text-danger/80 text-xs"
                                title="Anular cobro"
                              >
                                <Ban className="size-3.5" />
                              </button>
                            )}
                            {c.anulado && (
                              <span
                                className="text-xs text-text-muted"
                                title={c.motivo_anulacion ?? ''}
                              >
                                Anulado
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        );
      })}
    </div>
  );
}

function formatDate(s: string): string {
  return new Date(s + 'T00:00:00').toLocaleDateString('es-PE', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}
