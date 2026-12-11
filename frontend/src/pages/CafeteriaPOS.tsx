import { useEffect, useMemo, useState } from "react";
import { Search, Coffee } from "lucide-react";
import { BotonReponerStock } from "../components/productos/BotonReponerStock";
import { api } from "../services/api";
import {
  Plus,
  Minus,
  Trash2,
  Banknote,
  Wallet,
  DoorOpen,
} from "lucide-react";

// ============================================================================
// CafeteriaPOS.tsx — Módulo espejo de TiendaPOS, dedicado solo a cafetería.
// Mismo look & feel y mismo backend (/productos, /productos/ventas) que la
// Tiendita general; los productos de cafetería SIGUEN apareciendo también en
// Tienda — este módulo es solo un acceso rápido y enfocado para esa categoría.
// ============================================================================

type CategoriaPos = "cafeteria_autoservicio" | string;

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

const formatoSoles = new Intl.NumberFormat("es-PE", {
  style: "currency",
  currency: "PEN",
});

export default function CafeteriaPOS() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cargandoProductos, setCargandoProductos] = useState(true);
  const [reservasActivas, setReservasActivas] = useState<ReservaActiva[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [carrito, setCarrito] = useState<ItemCarrito[]>([]);

  useEffect(() => {
    setCargandoProductos(true);
    api.get("/productos?activo=1")
      .then((res: any) => {
        const lista = Array.isArray(res) ? res : (Array.isArray(res?.data) ? res.data : []);
        setProductos(lista.filter((p: Producto) => p.categoria_pos === "cafeteria_autoservicio"));
      })
      .catch((err: any) => {
        console.error("Error cargando catálogo de cafetería:", err);
        setProductos([]);
      })
      .finally(() => setCargandoProductos(false));
  }, []);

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
    if (!q) return productos;
    return productos.filter((p) => p.nombre.toLowerCase().includes(q));
  }, [productos, busqueda]);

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
      {/* Grid de productos — sin rail de categorías, es un módulo de una sola categoría */}
      <main className="flex-1 overflow-y-auto p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h1 className="flex items-center gap-2 text-xl font-semibold text-text-primary">
            <Coffee className="h-6 w-6 text-accent" />
            Cafetería — Sol de Mayo
          </h1>
          <BotonReponerStock />
        </div>

        <div className="relative mb-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-muted" />
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar en la carta…"
            className="w-full rounded-lg border border-border-color bg-bg-surface py-2 pl-9 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-accent focus:outline-none"
          />
        </div>

        {cargandoProductos && (
          <p className="mb-3 text-sm text-text-muted">Cargando carta…</p>
        )}

        {!cargandoProductos && productosFiltrados.length === 0 && (
          <p className="mb-3 text-sm text-text-muted">
            {busqueda ? "No hay productos que coincidan con la búsqueda." : "No hay productos de cafetería registrados todavía."}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {productosFiltrados.map((p) => (
            <button
              key={p.id}
              onClick={() => agregarAlCarrito(p)}
              disabled={p.stock <= 0}
              className="group relative flex flex-col items-start rounded-lg border border-border-color bg-bg-surface p-3 text-left transition-colors hover:border-accent/50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="absolute right-2 top-2 rounded-md bg-accent/10 px-2 py-0.5 text-[13px] font-medium tabular-nums text-accent">
                {formatoSoles.format(p.precio)}
              </span>
              <Coffee className="h-4 w-4 text-accent/70" strokeWidth={1.75} />
              <span className="mt-2 text-sm font-medium leading-snug text-text-primary">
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
              <Coffee className="h-8 w-8 text-accent" strokeWidth={1.5} />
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
