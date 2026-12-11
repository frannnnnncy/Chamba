import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Search } from "lucide-react";
import { BotonReponerStock } from "../components/productos/BotonReponerStock";
import { api } from "../services/api"; // mismo servicio que usan tus otras páginas (maneja el login correctamente)
import {
  Coffee,
  CupSoda,
  Cookie,
  Candy,
  Utensils,
  Wine,
  Sparkles,
  Smartphone,
  Package,
  Plus,
  Minus,
  Trash2,
  Banknote,
  Wallet,
  ShoppingBag,
  DoorOpen,
} from "lucide-react";

// ============================================================================
// TiendaPOS.tsx — Punto de venta de la tiendita, Hotel Sol de Mayo
// Tema alineado a src/index.css (@theme "Hotel Dark Elegante"):
//   bg-base #0a0e1a · bg-surface #111827 · bg-surface-2 #1a2238 ·
//   bg-elevated #1f2937 · border-color #2a3447 · accent dorado #d4a574 ·
//   success #10b981 (verde, mismo que "Disponible" en el mapa de habitaciones)
// ============================================================================
// INTEGRACIÓN CON TU BACKEND REAL (reemplaza los 3 bloques marcados abajo):
//
// 1) Cargar productos reales al montar el componente:
//      useEffect(() => {
//        fetch(`${import.meta.env.VITE_API_URL}/api/productos?activo=1`)
//          .then(r => r.json())
//          .then(setProductos);
//      }, []);
//
// 1b) Cargar reservas activas (habitaciones ocupadas) para el selector de cargo a cuenta:
//      useEffect(() => {
//        fetch(`${import.meta.env.VITE_API_URL}/api/reservas?estado=ocupada`)
//          .then(r => r.json())
//          .then(setReservasActivas);
//      }, []);
//
// 2) Al confirmar, reemplaza `registrarVentaMock` por:
//      await fetch(`${import.meta.env.VITE_API_URL}/api/productos/venta`, {
//        method: "POST",
//        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
//        body: JSON.stringify({
//          items: carrito.map(i => ({ producto_id: i.id, cantidad: i.cantidad })),
//          metodo_pago: datos.metodoPago,       // null si se carga a cuenta (se paga en el check-out)
//          reserva_id: datos.reservaId,         // null si es venta directa
//        }),
//      });
// ============================================================================

type CategoriaPos =
  | "cafeteria_autoservicio"
  | "utiles_aseo"
  | "galletas"
  | "chocolates"
  | "papas_lays"
  | "licores"
  | "bebidas"
  | "electronica"
  | "otros";

interface Producto {
  id: number;
  nombre: string;
  contenido: string | null;
  categoria_pos: CategoriaPos;
  precio: number;
  stock: number;
}

interface ItemCarrito extends Producto {
  cantidad: number;
}

interface ReservaActiva {
  id: number;
  habitacion: string;
  huesped: string;
  clienteId: number | null;
}

interface ClienteFrecuente {
  id: number;
  nombre: string;
}

type ModoVenta = "directa" | "cuenta_habitacion";

// Sidebar en el orden del documento de Gerencia (INVERTARIO_DE_TIENDA_CATEGORIAS.docx),
// agrupado por sentido de uso: "Consumo" = se sirve/consume ahí mismo; "Tienda" = empaquetado
const GRUPOS_CATEGORIA: {
  titulo: string;
  categorias: { key: CategoriaPos; label: string; icon: typeof CupSoda }[];
}[] = [
  {
    titulo: "Consumo",
    categorias: [
      { key: "cafeteria_autoservicio", label: "Cafetería", icon: Coffee },
      { key: "bebidas", label: "Bebidas", icon: CupSoda },
      { key: "licores", label: "Licores", icon: Wine },
      { key: "galletas", label: "Galletas", icon: Cookie },
      { key: "chocolates", label: "Chocolates", icon: Candy },
      { key: "papas_lays", label: "Papas Lays", icon: Utensils },
    ],
  },
  {
    titulo: "Tienda",
    categorias: [
      { key: "utiles_aseo", label: "Útiles de aseo", icon: Sparkles },
      { key: "electronica", label: "Electrónica", icon: Smartphone },
      { key: "otros", label: "Otros", icon: Package },
    ],
  },
];

// Catálogo de muestra (tomado de tu Excel real) — bórralo cuando conectes el fetch (bloque 1)
const PRODUCTOS_MOCK: Producto[] = [
  { id: 1, nombre: "Café Cortado", contenido: null, categoria_pos: "cafeteria_autoservicio", precio: 3.0, stock: 99 },
  { id: 2, nombre: "Doble", contenido: null, categoria_pos: "cafeteria_autoservicio", precio: 4.0, stock: 99 },
  { id: 3, nombre: "Coca Cola", contenido: "600ml", categoria_pos: "bebidas", precio: 3.5, stock: 6 },
  { id: 4, nombre: "Inka Cola", contenido: "600ml", categoria_pos: "bebidas", precio: 3.5, stock: 4 },
  { id: 5, nombre: "Agua San Luis", contenido: "625ml", categoria_pos: "bebidas", precio: 1.5, stock: 8 },
  { id: 6, nombre: "Red Bull", contenido: "250ml", categoria_pos: "bebidas", precio: 8.0, stock: 2 },
  { id: 7, nombre: "Cerveza Pilsen", contenido: "630ml", categoria_pos: "licores", precio: 7.5, stock: 4 },
  { id: 8, nombre: "Vino Sol Tierra", contenido: "750ml", categoria_pos: "licores", precio: 16.0, stock: 2 },
  { id: 9, nombre: "Ron Cartavio Black", contenido: "250ml", categoria_pos: "licores", precio: 12.0, stock: 1 },
  { id: 10, nombre: "Cream Crackers", contenido: "120g", categoria_pos: "galletas", precio: 6.0, stock: 2 },
  { id: 11, nombre: "Galletas Rocklets", contenido: "165g", categoria_pos: "galletas", precio: 7.0, stock: 2 },
  { id: 12, nombre: "Chocolate Iberica Grande", contenido: "50g", categoria_pos: "chocolates", precio: 6.0, stock: 2 },
  { id: 13, nombre: "Sublime Sonrisa", contenido: "38g", categoria_pos: "chocolates", precio: 3.0, stock: 5 },
  { id: 14, nombre: "Papas Pringles Grande", contenido: "104g", categoria_pos: "papas_lays", precio: 10.0, stock: 2 },
  { id: 15, nombre: "Doritos Negro Queso Fuego", contenido: "45g", categoria_pos: "papas_lays", precio: 2.0, stock: 3 },
  { id: 16, nombre: "Cheetos Grande Picante", contenido: "90g", categoria_pos: "papas_lays", precio: 3.5, stock: 2 },
  { id: 17, nombre: "Jabón Dea", contenido: "15g", categoria_pos: "utiles_aseo", precio: 1.0, stock: 20 },
  { id: 18, nombre: "Pasta Colgate", contenido: "90g", categoria_pos: "utiles_aseo", precio: 5.0, stock: 3 },
  { id: 19, nombre: "Cargador rápido", contenido: null, categoria_pos: "electronica", precio: 25.0, stock: 2 },
  { id: 20, nombre: "Audífonos", contenido: null, categoria_pos: "electronica", precio: 15.0, stock: 15 },
];


const formatoSoles = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

const CATEGORIAS_VALIDAS = new Set<string>(
  GRUPOS_CATEGORIA.flatMap((g) => g.categorias.map((c) => c.key))
);

export default function TiendaPOS() {
  const [searchParams] = useSearchParams();
  const categoriaDesdeUrl = searchParams.get("categoria");
  const categoriaInicial: CategoriaPos =
    categoriaDesdeUrl && CATEGORIAS_VALIDAS.has(categoriaDesdeUrl)
      ? (categoriaDesdeUrl as CategoriaPos)
      : "cafeteria_autoservicio";

  const [productos, setProductos] = useState<Producto[]>([]);
  const [cargandoProductos, setCargandoProductos] = useState(true);
  const [reservasActivas, setReservasActivas] = useState<ReservaActiva[]>([]);
  const [categoriaActiva, setCategoriaActiva] = useState<CategoriaPos>(categoriaInicial);
  const [busqueda, setBusqueda] = useState("");
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);

  // Carga el catálogo real desde el backend, usando el mismo servicio `api`
  // que ya maneja tu sesión/login (nada de fetch crudo ni localStorage).
  useEffect(() => {
    setCargandoProductos(true);
    api.get("/productos?activo=1")
      .then((res: any) => {
        const lista = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setProductos(lista.length > 0 ? lista : PRODUCTOS_MOCK);
      })
      .catch((err: any) => {
        console.error("Error cargando productos, usando catálogo de muestra:", err);
        setProductos(PRODUCTOS_MOCK);
      })
      .finally(() => setCargandoProductos(false));
  }, []);

  // Carga las reservas activas reales (habitaciones ocupadas con huésped),
  // usando el mismo endpoint que ya usa el resto del sistema.
  useEffect(() => {
    api.get("/reservas?estado=activa")
      .then((res: any) => {
        const lista = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setReservasActivas(
          lista.map((r: any) => ({
            id: r.id,
            habitacion: r.habitacion_numero,
            huesped: r.cliente_nombre,
            clienteId: r.cliente_id ?? null,
          }))
        );
      })
      .catch((err: any) => {
        console.error("Error cargando reservas activas:", err);
        setReservasActivas([]);
      });
  }, []);

  // Clientes frecuentes/registrados, para vincular una venta directa aunque
  // no esté hospedado (ej. vecino habitual que compra en la tiendita)
  const [clientesFrecuentes, setClientesFrecuentes] = useState<ClienteFrecuente[]>([]);
  const [clienteSeleccionado, setClienteSeleccionado] = useState<number | null>(null);

  useEffect(() => {
    api.get("/clientes/frecuentes")
      .then((res: any) => {
        const lista = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setClientesFrecuentes(
          lista.map((c: any) => ({
            id: c.id,
            nombre: c.nombre_completo ?? `${c.nombres ?? ""} ${c.apellidos ?? ""}`.trim(),
          }))
        );
      })
      .catch((err: any) => {
        console.error("Error cargando clientes frecuentes:", err);
        setClientesFrecuentes([]);
      });
  }, []);

  const [modoVenta, setModoVenta] = useState<ModoVenta>("directa");
  const [reservaSeleccionada, setReservaSeleccionada] = useState<number | null>(null);
  const [metodoPago, setMetodoPago] = useState<"efectivo" | "yape">("efectivo");
  const [numeroOperacion, setNumeroOperacion] = useState("");
  const [confirmando, setConfirmando] = useState(false);

  const productosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (q) {
      // Buscando: ignora la categoría activa, busca en TODO el catálogo
      return productos.filter((p) => p.nombre.toLowerCase().includes(q));
    }
    return productos.filter((p) => p.categoria_pos === categoriaActiva);
  }, [productos, categoriaActiva, busqueda]);

  const total = useMemo(
    () => carrito.reduce((acc, item) => acc + item.precio * item.cantidad, 0),
    [carrito]
  );

  function agregarAlCarrito(producto: Producto) {
    setCarrito((prev) => {
      const existe = prev.find((i) => i.id === producto.id);
      if (existe) {
        return prev.map((i) =>
          i.id === producto.id ? { ...i, cantidad: i.cantidad + 1 } : i
        );
      }
      return [...prev, { ...producto, cantidad: 1 }];
    });
  }

  function cambiarCantidad(id: number, delta: number) {
    setCarrito((prev) =>
      prev
        .map((i) => (i.id === id ? { ...i, cantidad: i.cantidad + delta } : i))
        .filter((i) => i.cantidad > 0)
    );
  }

  function quitarDelCarrito(id: number) {
    setCarrito((prev) => prev.filter((i) => i.id !== id));
  }

  const puedeConfirmar =
    carrito.length > 0 &&
    (modoVenta === "cuenta_habitacion"
      ? reservaSeleccionada !== null
      : metodoPago !== "yape" || numeroOperacion.trim().length > 0);

  const [errorCobro, setErrorCobro] = useState<string | null>(null);

  async function confirmarCobro() {
    setConfirmando(true);
    setErrorCobro(null);
    // El backend acepta un producto por llamada, así que mandamos uno por
    // cada línea del carrito. Vamos quitando del carrito cada línea que ya
    // se registró: si una falla a mitad de camino, un reintento solo reenvía
    // lo que falta y no vuelve a cargarle al huésped lo que ya se cobró.
    const pendientes = [...carrito];
    try {
      while (pendientes.length > 0) {
        const item = pendientes[0];
        await api.post("/productos/ventas", {
          producto_id: item.id,
          cantidad: item.cantidad,
          metodo_pago: modoVenta === "directa" ? metodoPago : "pendiente",
          reserva_id: modoVenta === "cuenta_habitacion" ? reservaSeleccionada : null,
          cliente_id: modoVenta === "directa" ? clienteSeleccionado : null,
          numero_operacion:
            modoVenta === "directa" && metodoPago === "yape" ? numeroOperacion.trim() : null,
        });
        pendientes.shift();
        setCarrito([...pendientes]);
      }
      setReservaSeleccionada(null);
      setClienteSeleccionado(null);
      setModoVenta("directa");
      setNumeroOperacion("");
    } catch (err: any) {
      console.error("Error registrando la venta:", err);
      setErrorCobro(
        err?.response?.data?.error ?? err?.message ?? "No se pudo registrar la venta. Intenta de nuevo."
      );
    } finally {
      setConfirmando(false);
    }
  }

  return (
    <div className="flex h-screen flex-col bg-bg-base text-text-primary md:flex-row">
      {/* Rail de categorías, agrupado por sentido de uso.
          En mobile es una barra horizontal con scroll; desde md es la columna original. */}
      <aside className="flex shrink-0 gap-4 overflow-x-auto border-b border-border-color bg-bg-surface-2 px-3 py-3 md:w-24 md:flex-col md:overflow-x-visible md:overflow-y-auto md:border-b-0 md:border-r md:px-0 md:py-4 lg:w-32">
        <div className="hidden shrink-0 items-center justify-center gap-1.5 px-2 pb-2 text-text-primary md:flex">
          <ShoppingBag className="h-4 w-4 text-accent" strokeWidth={2} />
          <span className="text-[11px] font-medium">Tiendita</span>
        </div>

        {GRUPOS_CATEGORIA.map((grupo) => (
          <div key={grupo.titulo} className="shrink-0">
            <p className="mb-1 whitespace-nowrap px-1 text-[10px] uppercase tracking-wide text-text-muted md:px-3">
              {grupo.titulo}
            </p>
            <div className="flex gap-1 md:flex-col md:gap-0.5">
              {grupo.categorias.map(({ key, label, icon: Icon }) => {
                const activo = key === categoriaActiva;
                return (
                  <button
                    key={key}
                    onClick={() => {
                      setCategoriaActiva(key);
                      setBusqueda("");
                    }}
                    className={`flex w-16 shrink-0 flex-col items-center gap-1 px-1 py-2 text-[11px] transition-colors md:w-full ${
                      activo
                        ? "border-l-2 border-accent bg-accent/10 text-accent"
                        : "border-l-2 border-transparent text-text-secondary hover:bg-bg-elevated hover:text-text-primary"
                    }`}
                  >
                    <Icon className="h-5 w-5" strokeWidth={activo ? 2.25 : 1.75} />
                    <span className="text-center leading-tight">{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </aside>

      {/* Grid de productos */}
      <main className="flex-1 overflow-y-auto p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-semibold text-text-primary">
            Tiendita — Sol de Mayo
          </h1>
          <BotonReponerStock />
        </div>

        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar producto por nombre…"
            className="w-full rounded-lg border border-border-color bg-bg-surface py-2 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>

        {cargandoProductos && (
          <p className="mb-3 text-sm text-text-muted">Cargando catálogo…</p>
        )}

        {!cargandoProductos && productosFiltrados.length === 0 && (
          <p className="mb-3 text-sm text-text-muted">
            {busqueda ? "No hay productos que coincidan con la búsqueda." : "No hay productos en esta categoría."}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {productosFiltrados.map((p) => (
            <button
              key={p.id}
              onClick={() => agregarAlCarrito(p)}
              disabled={p.stock <= 0}
              className="group relative flex flex-col items-start rounded-lg border border-border-color bg-bg-surface p-3 text-left transition-colors hover:border-border-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="absolute right-2 top-2 rounded-md bg-accent/10 px-2 py-0.5 text-[13px] font-medium tabular-nums text-accent">
                {formatoSoles.format(p.precio)}
              </span>
              <span className="mt-6 text-sm font-medium leading-snug text-text-primary">
                {p.nombre}
              </span>
              {p.contenido && (
                <span className="text-xs text-text-secondary">{p.contenido}</span>
              )}
              <span className="mt-2 text-[11px] text-text-muted">
                Stock: {p.stock}
              </span>
            </button>
          ))}
        </div>
      </main>

      {/* Carrito */}
      <aside className="flex w-full shrink-0 flex-col border-t border-border-color bg-bg-surface md:w-72 lg:w-80 xl:w-96 md:border-l md:border-t-0">
        <div className="max-h-64 overflow-y-auto p-5 md:max-h-none md:flex-1">
          <h2 className="mb-3 text-base font-semibold text-text-primary">
            Pedido actual
          </h2>

          {carrito.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-16 text-center text-text-muted">
              <ShoppingBag className="h-8 w-8 text-accent" strokeWidth={1.5} />
              <p className="text-sm">Toca un producto para agregarlo</p>
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {carrito.map((item) => (
                <li key={item.id} className="flex items-center gap-2">
                  <div className="flex-1">
                    <p className="text-sm font-medium leading-tight text-text-primary">
                      {item.nombre}
                    </p>
                    <p className="text-xs tabular-nums text-text-secondary">
                      {formatoSoles.format(item.precio)} c/u
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => cambiarCantidad(item.id, -1)}
                      className="flex h-6 w-6 items-center justify-center rounded-md border border-border-color hover:bg-bg-elevated"
                      aria-label="Quitar uno"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-5 text-center text-sm tabular-nums">
                      {item.cantidad}
                    </span>
                    <button
                      onClick={() => cambiarCantidad(item.id, 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-md border border-border-color hover:bg-bg-elevated"
                      aria-label="Agregar uno"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                  <button
                    onClick={() => quitarDelCarrito(item.id)}
                    className="text-text-muted hover:text-danger"
                    aria-label="Eliminar del pedido"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Modo de venta + método de pago o cuenta + total + checkout */}
        <div className="border-t border-border-color p-5">
          {/* Toggle: venta directa vs cargo a cuenta de huésped */}
          <div className="mb-3 flex gap-2">
            <button
              onClick={() => setModoVenta("directa")}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg border py-3.5 text-base font-medium ${
                modoVenta === "directa"
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border-color text-text-secondary"
              }`}
            >
              <Wallet className="h-5 w-5" /> Venta directa
            </button>
            <button
              onClick={() => setModoVenta("cuenta_habitacion")}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg border py-3.5 text-base font-medium ${
                modoVenta === "cuenta_habitacion"
                  ? "border-accent bg-accent/10 text-accent"
                  : "border-border-color text-text-secondary"
              }`}
            >
              <DoorOpen className="h-5 w-5" /> Cargar a habitación
            </button>
          </div>

          {modoVenta === "directa" ? (
            <div className="mb-3 flex flex-wrap gap-2">
              <button
                onClick={() => setMetodoPago("efectivo")}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg border py-3.5 text-base font-medium ${
                  metodoPago === "efectivo"
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-border-color text-text-secondary"
                }`}
              >
                <Banknote className="h-5 w-5" /> Efectivo
              </button>
              <button
                onClick={() => setMetodoPago("yape")}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg border py-3.5 text-base font-medium ${
                  metodoPago === "yape"
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-border-color text-text-secondary"
                }`}
              >
                <Wallet className="h-5 w-5" /> Yape
              </button>

              {metodoPago === "yape" && (
                <div className="w-full">
                  <label className="mb-1.5 block text-sm font-medium text-text-secondary">
                    N° de operación (Yape)
                  </label>
                  <input
                    type="text"
                    value={numeroOperacion}
                    onChange={(e) => setNumeroOperacion(e.target.value)}
                    placeholder="Ej. 123456"
                    className="w-full rounded-lg border border-border-color bg-bg-elevated px-3 py-3 text-base text-text-primary"
                  />
                </div>
              )}

              <div className="w-full">
                <label className="mb-1.5 block text-sm font-medium text-text-secondary">
                  Cliente (opcional)
                </label>
                <select
                  value={clienteSeleccionado ?? ""}
                  onChange={(e) =>
                    setClienteSeleccionado(e.target.value ? Number(e.target.value) : null)
                  }
                  className="w-full rounded-lg border border-border-color bg-bg-elevated px-3 py-3 text-base text-text-primary"
                >
                  <option value="">Sin cliente (venta libre)</option>
                  {reservasActivas.filter((r) => r.clienteId).length > 0 && (
                    <optgroup label="Hospedados ahora">
                      {reservasActivas
                        .filter((r) => r.clienteId)
                        .map((r) => (
                          <option key={`hosp-${r.clienteId}`} value={r.clienteId!}>
                            Hab. {r.habitacion} — {r.huesped}
                          </option>
                        ))}
                    </optgroup>
                  )}
                  {clientesFrecuentes.length > 0 && (
                    <optgroup label="Clientes frecuentes">
                      {clientesFrecuentes.map((c) => (
                        <option key={`frec-${c.id}`} value={c.id}>
                          {c.nombre}
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
              </div>
            </div>
          ) : (
            <div className="mb-3">
              <label className="mb-1.5 block text-sm font-medium text-text-secondary">
                Habitación / huésped
              </label>
              {reservasActivas.length === 0 ? (
                <p className="rounded-lg border border-border-color bg-bg-elevated px-2.5 py-2 text-sm text-text-muted">
                  No hay habitaciones ocupadas con reserva activa ahora mismo.
                </p>
              ) : (
                <select
                  value={reservaSeleccionada ?? ""}
                  onChange={(e) =>
                    setReservaSeleccionada(e.target.value ? Number(e.target.value) : null)
                  }
                  className="w-full rounded-lg border border-border-color bg-bg-elevated px-3 py-3 text-base text-text-primary"
                >
                  <option value="" disabled>
                    Selecciona una habitación ocupada…
                  </option>
                  {reservasActivas.map((r) => (
                    <option key={r.id} value={r.id}>
                      Hab. {r.habitacion} — {r.huesped}
                    </option>
                  ))}
                </select>
              )}
              <p className="mt-1 text-[11px] text-text-muted">
                Se suma a su cuenta y se cobra en el check-out.
              </p>
            </div>
          )}

          <div className="mb-3 flex items-baseline justify-between">
            <span className="text-base text-text-secondary">Total</span>
            <span className="text-2xl font-bold tabular-nums text-accent">
              {formatoSoles.format(total)}
            </span>
          </div>

          {errorCobro && (
            <p className="mb-3 rounded-md bg-danger/10 border border-danger/30 px-3 py-2 text-xs text-danger">
              {errorCobro}
            </p>
          )}

          <button
            onClick={confirmarCobro}
            disabled={!puedeConfirmar || confirmando}
            className="w-full rounded-lg bg-success py-5 text-lg font-bold text-text-inverse transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {confirmando
              ? "Registrando…"
              : modoVenta === "directa"
              ? "Cobrar"
              : "Cargar a la cuenta"}
          </button>
        </div>
      </aside>
    </div>
  );
}


