import { useEffect, useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import {
  Search,
  UserPlus,
  CheckCircle,
  Calendar,
  Clock,
  Receipt,
  Loader2,
  AlertTriangle,
  Users,
  Baby,
  X,
  ShoppingBag,
  Plus,
  Minus,
} from 'lucide-react';
import { Modal } from '../dialogs/Modal';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { Button } from '../ui/Button';
import { useDebounce } from '../../hooks/useDebounce';
import { api, ApiError } from '../../services/api';
import {
  MetodoPagoFields,
  validarMetodoPago,
  type MetodoPagoExt,
} from '../cobros/MetodoPagoFields';
import { TIPO_HABITACION_LABEL } from '../../types';
import type { Habitacion, Cliente, TipoDocumento, Producto } from '../../types';
import { cn } from '../../lib/cn';
import { limpiarDocumento, errorDocumento } from '../../lib/documento';
import { formatFechaLocal } from '../../lib/fecha';

interface RecepcionExpressModalProps {
  open: boolean;
  habitacion: Habitacion | null;
  onClose: () => void;
  onSaved: () => void;
}

type TipoEstancia = 'por_noche' | 'por_horas';

interface TarifaActual {
  franja: 'hasta_12' | 'hasta_19' | 'hasta_22' | 'madrugada';
  periodo: 'normal' | 'semana' | 'fiestas' | 'agosto' | 'personalizado';
  periodo_nombre: string | null;
  precio: string | null;
  disponible: boolean;
}

const FRANJA_LABEL: Record<string, string> = {
  hasta_12:  'Hasta las 12:00 pm',
  hasta_19:  'Hasta las 7:00 pm',
  hasta_22:  'Hasta las 10:00 pm',
  madrugada: 'Madrugada',
};

const PERIODO_COLOR: Record<string, string> = {
  normal:        'bg-bg-elevated text-text-secondary border-border-color',
  semana:        'bg-blue-500/10 text-blue-400 border-blue-500/30',
  fiestas:       'bg-orange-500/10 text-orange-400 border-orange-500/30',
  agosto:        'bg-red-500/10 text-red-400 border-red-500/30',
  personalizado: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
};

interface Acompanante {
  nombres: string;
  apellidos: string;
  es_menor_edad: boolean;
  edad: number | null;
}

interface ConsumoExtra {
  producto_id: number;
  nombre: string;
  precio: number;
  cantidad: number;
}

export function RecepcionExpressModal({
  open,
  habitacion,
  onClose,
  onSaved,
}: RecepcionExpressModalProps) {
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const debounced = useDebounce(busqueda, 300);
  const [resultados, setResultados] = useState<Cliente[]>([]);
  const [modoNuevo, setModoNuevo] = useState(false);
  const [nuevoTipoDoc, setNuevoTipoDoc] = useState<TipoDocumento>('DNI');
  const [nuevoNumeroDoc, setNuevoNumeroDoc] = useState('');
  const [nuevoNombres, setNuevoNombres] = useState('');
  const [nuevoApellidos, setNuevoApellidos] = useState('');
  const [nuevaNacionalidad, setNuevaNacionalidad] = useState('Peruana');
  const [nuevaProcedencia, setNuevaProcedencia] = useState('');
  const [nuevoTelefono, setNuevoTelefono] = useState('');
  const [tipoEstancia, setTipoEstancia] = useState<TipoEstancia>('por_noche');
  const [noches, setNoches] = useState(1);
  const [precioTotal, setPrecioTotal] = useState(0);
  const [articulos, setArticulos] = useState({ papel: true, toalla: true, jabon: true });
  const [notas, setNotas] = useState('');
  const [tarifaActual, setTarifaActual] = useState<TarifaActual | null>(null);
  const [loadingTarifa, setLoadingTarifa] = useState(false);
  const [horaActual, setHoraActual] = useState(() => new Date());
  const [metodoPago, setMetodoPago] = useState<MetodoPagoExt>('efectivo');
  const [numeroOperacion, setNumeroOperacion] = useState('');
  const [telefonoPago, setTelefonoPago] = useState('');
  const [pagoConfirmado, setPagoConfirmado] = useState(false);
  const [busy, setBusy] = useState(false);

  // Acompañantes (además del titular): un menor de edad requiere nombre y
  // edad sí o sí; un adulto acompañante es opcional de registrar.
  const [acompanantes, setAcompanantes] = useState<Acompanante[]>([]);
  const [nuevoAcompNombres, setNuevoAcompNombres] = useState('');
  const [nuevoAcompApellidos, setNuevoAcompApellidos] = useState('');
  const [nuevoAcompEsMenor, setNuevoAcompEsMenor] = useState(false);
  const [nuevoAcompEdad, setNuevoAcompEdad] = useState('');
  const [horarioCheckOut, setHorarioCheckOut] = useState('11:00');

  // "Cliente libre": check-in rápido sin datos, con comentario obligatorio.
  // El admin puede desactivarlo desde Configuración.
  const [clienteLibreActivo, setClienteLibreActivo] = useState(true);
  const [modoLibre, setModoLibre] = useState(false);
  const [comentarioLibre, setComentarioLibre] = useState('');

  // Consumos extra (ej. gaseosa, snacks) que se cargan y cobran junto con
  // el ingreso — usa el mismo /productos/ventas que la Tiendita.
  const [productos, setProductos] = useState<Producto[]>([]);
  const [busquedaProducto, setBusquedaProducto] = useState('');
  const [consumosExtra, setConsumosExtra] = useState<ConsumoExtra[]>([]);

  useEffect(() => {
    if (!open) return undefined;
    const interval = setInterval(() => setHoraActual(new Date()), 60_000);
    return () => clearInterval(interval);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    api.get<{ clave: string; valor: string }[]>('/configuracion')
      .then((items) => {
        const item = items.find((i) => i.clave === 'horario_check_out');
        if (item?.valor) setHorarioCheckOut(item.valor);
        setClienteLibreActivo(items.find((i) => i.clave === 'cliente_libre_activo')?.valor !== '0');
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    api.get<Producto[]>('/productos?activo=1')
      .then(setProductos)
      .catch(() => setProductos([]));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setCliente(null); setBusqueda(''); setResultados([]); setModoNuevo(false);
    setNuevoTipoDoc('DNI'); setNuevoNumeroDoc(''); setNuevoNombres(''); setNuevoApellidos('');
    setNuevaNacionalidad('Peruana'); setNuevaProcedencia(''); setNuevoTelefono('');
    setTipoEstancia('por_noche'); setNoches(1); setNotas('');
    setArticulos({ papel: true, toalla: true, jabon: true });
    setMetodoPago('efectivo'); setNumeroOperacion(''); setTelefonoPago('');
    setPagoConfirmado(false); setTarifaActual(null); setHoraActual(new Date());
    setAcompanantes([]); setNuevoAcompNombres(''); setNuevoAcompApellidos('');
    setNuevoAcompEsMenor(false); setNuevoAcompEdad('');
    setBusquedaProducto(''); setConsumosExtra([]);
    setModoLibre(false); setComentarioLibre('');
    if (habitacion) setPrecioTotal(Number(habitacion.precio_base_noche) || 0);
  }, [open, habitacion]);

  function agregarConsumo(producto: Producto) {
    setConsumosExtra((prev) => {
      const existe = prev.find((c) => c.producto_id === producto.id);
      if (existe) {
        return prev.map((c) => c.producto_id === producto.id ? { ...c, cantidad: c.cantidad + 1 } : c);
      }
      return [...prev, { producto_id: producto.id, nombre: producto.nombre, precio: Number(producto.precio), cantidad: 1 }];
    });
    setBusquedaProducto('');
  }

  function cambiarCantidadConsumo(productoId: number, delta: number) {
    setConsumosExtra((prev) =>
      prev
        .map((c) => (c.producto_id === productoId ? { ...c, cantidad: c.cantidad + delta } : c))
        .filter((c) => c.cantidad > 0)
    );
  }

  function quitarConsumo(productoId: number) {
    setConsumosExtra((prev) => prev.filter((c) => c.producto_id !== productoId));
  }

  const totalConsumos = consumosExtra.reduce((sum, c) => sum + c.precio * c.cantidad, 0);

  function agregarAcompanante() {
    if (!nuevoAcompNombres.trim() || !nuevoAcompApellidos.trim()) {
      toast.error('Falta el nombre o apellido del acompañante'); return;
    }
    if (nuevoAcompEsMenor && !nuevoAcompEdad.trim()) {
      toast.error('La edad es obligatoria para un menor de edad'); return;
    }
    setAcompanantes((prev) => [
      ...prev,
      {
        nombres: nuevoAcompNombres.trim(),
        apellidos: nuevoAcompApellidos.trim(),
        es_menor_edad: nuevoAcompEsMenor,
        edad: nuevoAcompEdad.trim() ? Number(nuevoAcompEdad) : null,
      },
    ]);
    setNuevoAcompNombres(''); setNuevoAcompApellidos(''); setNuevoAcompEsMenor(false); setNuevoAcompEdad('');
  }

  function quitarAcompanante(index: number) {
    setAcompanantes((prev) => prev.filter((_, i) => i !== index));
  }

  useEffect(() => {
    if (!open || !habitacion || tipoEstancia !== 'por_horas') return;
    setLoadingTarifa(true);
    api.get<TarifaActual>(`/tarifas/precio-actual/${habitacion.tipo}`)
      .then((data) => {
        setTarifaActual(data);
      })
      .catch(() => { setTarifaActual(null); toast.error('No se pudo cargar la tarifa por horas'); })
      .finally(() => setLoadingTarifa(false));
  }, [open, habitacion, tipoEstancia]);

  // Lista de tarifas por hora (entrada → salida): la hora de salida elegida define el precio
  const [opcionesSalida, setOpcionesSalida] = useState<Array<{ id: number; hora_salida: string; cruza_dia: number; precio: string }>>([]);
  const [salidaSel, setSalidaSel] = useState<{ id: number; hora_salida: string; cruza_dia: number; precio: string } | null>(null);
  const [recargoHoy, setRecargoHoy] = useState<{ total: number; nombres: string[] }>({ total: 0, nombres: [] });
  const horaEntradaFila = `${String(horaActual.getHours()).padStart(2, '0')}:00:00`;
  // Hora de salida cuando el precio sale de la franja (no hay fila en la lista de tarifas para esta hora de entrada)
  const [salidaManual, setSalidaManual] = useState('');
  const hhmmAhoraExpress = `${String(horaActual.getHours()).padStart(2, '0')}:${String(horaActual.getMinutes()).padStart(2, '0')}`;
  const cruzaManual = !!salidaManual && salidaManual <= hhmmAhoraExpress; // si esa hora ya pasó hoy, es mañana

  useEffect(() => {
    setSalidaSel(null);
    setSalidaManual(''); // cada vez que se abre o cambia de habitación se vuelve a proponer la hora de la franja
    if (!open || !habitacion || tipoEstancia !== 'por_horas') { setOpcionesSalida([]); return; }
    api.get<Array<{ id: number; hora_entrada: string; hora_salida: string; cruza_dia: number; precio: string }>>(`/tarifas-horas-salida?tipo=${habitacion.tipo}`)
      .then((filas) => setOpcionesSalida(
        filas.filter((f) => f.hora_entrada === horaEntradaFila)
          .sort((a, b) => a.cruza_dia - b.cruza_dia || a.hora_salida.localeCompare(b.hora_salida))
      ))
      .catch(() => setOpcionesSalida([]));
    const hoy = formatFechaLocal(new Date());
    const hhmmAhora = `${String(horaActual.getHours()).padStart(2, '0')}:${String(horaActual.getMinutes()).padStart(2, '0')}`;
    api.get<{ total: number; items: Array<{ nombre: string }> }>(`/tarifas/recargos-activos?fecha=${hoy}&hora=${hhmmAhora}`)
      .then((r) => setRecargoHoy({ total: r.total, nombres: r.items.map((i) => i.nombre) }))
      .catch(() => setRecargoHoy({ total: 0, nombres: [] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, habitacion, tipoEstancia, horaEntradaFila]);

  // El total sale de la salida elegida (+ recargo por fiestas si lo hay); si no hay lista, de la franja antigua
  useEffect(() => {
    if (tipoEstancia !== 'por_horas') return;
    if (salidaSel) setPrecioTotal(Number(salidaSel.precio) + recargoHoy.total);
    else if (opcionesSalida.length > 0) setPrecioTotal(0);
    else if (tarifaActual?.disponible && tarifaActual.precio !== null) setPrecioTotal(Number(tarifaActual.precio));
  }, [salidaSel, opcionesSalida, tarifaActual, tipoEstancia, recargoHoy]);

  useEffect(() => {
    if (tipoEstancia !== 'por_horas' || opcionesSalida.length > 0 || !tarifaActual) return;
    const FIN_FRANJA: Record<string, string> = { hasta_12: '12:00', hasta_19: '19:00', hasta_22: '22:00', madrugada: '11:00' };
    setSalidaManual((prev) => prev || FIN_FRANJA[tarifaActual.franja] || '');
  }, [tipoEstancia, opcionesSalida, tarifaActual]);

  useEffect(() => {
    if (!habitacion || tipoEstancia !== 'por_noche') return;
    setPrecioTotal((Number(habitacion.precio_base_noche) || 0) * noches);
  }, [tipoEstancia, noches, habitacion]);

  useEffect(() => {
    if (!debounced.trim()) { setResultados([]); return; }
    api.get<Cliente[]>(`/clientes/buscar?q=${encodeURIComponent(debounced)}`)
      .then((data) => setResultados(data.slice(0, 5)))
      .catch(() => setResultados([]));
  }, [debounced]);

  // Horas que dura la estancia hasta la salida elegida (mínimo 1)
  const horasDeEstancia = (() => {
    const origen = salidaSel
      ? { hora: salidaSel.hora_salida, cruza: !!salidaSel.cruza_dia }
      : salidaManual ? { hora: salidaManual, cruza: cruzaManual } : null;
    if (!origen) return 1;
    const [h, m] = origen.hora.split(':').map(Number);
    const salidaMin = (h ?? 0) * 60 + (m ?? 0) + (origen.cruza ? 1440 : 0);
    const ahoraMin = horaActual.getHours() * 60 + horaActual.getMinutes();
    return Math.max(1, Math.ceil((salidaMin - ahoraMin) / 60));
  })();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!habitacion) return;
    if (!cliente && !modoNuevo && !modoLibre) { toast.error('Selecciona o registra un cliente'); return; }
    if (modoLibre && comentarioLibre.trim().length < 5) {
      toast.error('Escribe un comentario (mínimo 5 caracteres) explicando por qué no se registran los datos'); return;
    }
    if (modoNuevo) {
      const errDoc = errorDocumento(nuevoTipoDoc, nuevoNumeroDoc);
      if (errDoc) { toast.error(errDoc); return; }
    }
    if (modoNuevo && (!nuevoNumeroDoc.trim() || !nuevoNombres.trim() || !nuevoApellidos.trim())) {
      toast.error('Llena documento, nombres y apellidos del cliente'); return;
    }
    // Datos escritos en "nuevo acompañante" sin pulsar Agregar se perderían en silencio
    if (nuevoAcompNombres.trim() || nuevoAcompApellidos.trim() || nuevoAcompEdad.trim()) {
      toast.error('Tienes un acompañante escrito sin agregar: pulsa "Agregar" o bórralo antes de registrar'); return;
    }
    if (precioTotal <= 0) { toast.error('El precio total debe ser mayor a 0'); return; }
    if (tipoEstancia === 'por_horas' && opcionesSalida.length > 0 && !salidaSel) {
      toast.error('Elige a qué hora se va el huésped: esa hora define el precio'); return;
    }
    if (tipoEstancia === 'por_horas' && opcionesSalida.length === 0 && !salidaManual) {
      toast.error('Indica a qué hora se va el huésped'); return;
    }
    if (tipoEstancia === 'por_horas' && opcionesSalida.length === 0 && tarifaActual && !tarifaActual.disponible) {
      toast.error('No hay tarifa disponible para esta hora. Puedes ingresar el precio manualmente.'); return;
    }
    const totalACobrar = precioTotal + totalConsumos;
    const errorMP = validarMetodoPago(metodoPago, numeroOperacion, { confirmado: pagoConfirmado, montoTotal: totalACobrar });
    if (errorMP) { toast.error(errorMP); return; }
    if (metodoPago === 'online') { toast.error('Método "online" no aplica para recepción presencial'); return; }

    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        habitacion_id: habitacion.id, tipo_estancia: tipoEstancia,
        noches: tipoEstancia === 'por_noche' ? noches : null,
        horas: tipoEstancia === 'por_horas' ? horasDeEstancia : null,
        hora_salida: tipoEstancia === 'por_horas' ? (salidaSel ? salidaSel.hora_salida.slice(0, 5) : salidaManual || null) : null,
        cruza_dia: tipoEstancia === 'por_horas' ? (salidaSel ? !!salidaSel.cruza_dia : cruzaManual) : false,
        precio_total: precioTotal, notas: (() => {
          const arts = [
            articulos.papel && 'Papel higiénico',
            articulos.toalla && 'Toalla',
            articulos.jabon && 'Jabón',
          ].filter(Boolean).join(', ');
          const articulosStr = arts ? `Artículos: ${arts}` : '';
          const notasStr = notas.trim();
          return [articulosStr, notasStr].filter(Boolean).join(' | ') || null;
        })(),
        metodo_pago: metodoPago, numero_operacion: numeroOperacion.trim() || null,
        telefono_pago: telefonoPago.trim() || null,
        acompanantes,
      };
      if (modoLibre) {
        payload.cliente_libre = { comentario: comentarioLibre.trim() };
      } else if (cliente) {
        payload.cliente_id = cliente.id;
      } else {
        payload.cliente_nuevo = {
          tipo_documento: nuevoTipoDoc, numero_documento: nuevoNumeroDoc.trim(),
          nombres: nuevoNombres.trim(), apellidos: nuevoApellidos.trim(),
          nacionalidad: nuevaNacionalidad.trim() || 'Peruana',
          procedencia: nuevaProcedencia.trim() || null, telefono: nuevoTelefono.trim() || null,
        };
      }
      const resp = await api.post<{ reserva_id: number; codigo: string; habitacion_numero: string; precio_total: number }>(
        '/reservas/recepcion-express', payload
      );

      if (consumosExtra.length > 0) {
        const resultados = await Promise.allSettled(
          consumosExtra.map((c) =>
            api.post('/productos/ventas', {
              producto_id: c.producto_id,
              cantidad: c.cantidad,
              metodo_pago: metodoPago,
              reserva_id: resp.reserva_id,
              numero_operacion: numeroOperacion.trim() || null,
            })
          )
        );
        if (resultados.some((r) => r.status === 'rejected')) {
          toast.warning('El check-in se registró, pero algún consumo extra no se pudo cobrar');
        }
      }

      toast.success(`✓ Recepción ${resp.codigo} · Hab. ${resp.habitacion_numero} · S/ ${(Number(resp.precio_total) + totalConsumos).toFixed(2)} cobrado`);
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  if (!habitacion) return null;

  return (
    <Modal open={open} onClose={onClose}
      title={`Recepción express - Habitación ${habitacion.numero}`}
      description={`${TIPO_HABITACION_LABEL[habitacion.tipo]} · Piso ${habitacion.piso}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* 1. CLIENTE */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2">1. Cliente</h3>
          {cliente ? (
            <div className="p-3 bg-success/10 border border-success/40 rounded-md flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle className="size-4 text-success" />
                <div>
                  <p className="text-sm font-medium text-text-primary">{cliente.nombres} {cliente.apellidos}</p>
                  <p className="text-xs text-text-secondary">{cliente.tipo_documento}: {cliente.numero_documento}</p>
                </div>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={() => setCliente(null)}>Cambiar</Button>
            </div>
          ) : modoLibre ? (
            <div className="space-y-2 p-3 bg-warning/10 border border-warning/40 rounded-md">
              <div className="flex justify-between items-center">
                <p className="text-sm font-medium text-warning flex items-center gap-1.5">
                  <AlertTriangle className="size-4" />Cliente libre — sin datos del huésped
                </p>
                <Button type="button" variant="ghost" size="sm" onClick={() => setModoLibre(false)}>Registrar datos</Button>
              </div>
              <textarea
                value={comentarioLibre}
                onChange={(e) => setComentarioLibre(e.target.value)}
                rows={2}
                placeholder="Comentario obligatorio: por qué no se registran los datos ahora (ej. sin DNI a la mano, se completará luego)"
                className="w-full px-3 py-2 rounded-md bg-bg-surface border border-border-color text-sm text-text-primary resize-none"
              />
              <p className="text-xs text-text-muted">Otro recepcionista podrá regularizar el registro después.</p>
            </div>
          ) : modoNuevo ? (
            <div className="space-y-2 p-3 bg-bg-elevated rounded-md">
              <div className="flex justify-between items-center mb-2">
                <p className="text-xs text-text-secondary">Datos del cliente nuevo</p>
                <Button type="button" variant="ghost" size="sm" onClick={() => setModoNuevo(false)}>Buscar existente</Button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select value={nuevoTipoDoc} onChange={(e) => setNuevoTipoDoc(e.target.value as TipoDocumento)} className="h-9 px-2 rounded-md bg-bg-surface border border-border-color text-text-primary text-sm">
                  <option value="DNI">DNI</option><option value="CI">CI</option>
                  <option value="Pasaporte">Pasaporte</option><option value="Otros">Otros</option>
                </select>
                <Input value={nuevoNumeroDoc} onChange={(e) => setNuevoNumeroDoc(limpiarDocumento(nuevoTipoDoc, e.target.value))} inputMode={nuevoTipoDoc === 'DNI' ? 'numeric' : 'text'} maxLength={nuevoTipoDoc === 'DNI' ? 8 : 20} placeholder={nuevoTipoDoc === 'DNI' ? 'DNI (8 números) *' : 'N° documento *'} className="col-span-2 h-9" />
                <Input value={nuevoNombres} onChange={(e) => setNuevoNombres(e.target.value)} placeholder="Nombres *" className="h-9" />
                <Input value={nuevoApellidos} onChange={(e) => setNuevoApellidos(e.target.value)} placeholder="Apellidos *" className="col-span-2 h-9" />
                <Input value={nuevaNacionalidad} onChange={(e) => setNuevaNacionalidad(e.target.value)} placeholder="Nacionalidad" className="h-9" />
                <Input value={nuevaProcedencia} onChange={(e) => setNuevaProcedencia(e.target.value)} placeholder="Procedencia (ciudad)" className="h-9" />
                <Input value={nuevoTelefono} onChange={(e) => setNuevoTelefono(e.target.value)} placeholder="Teléfono" className="h-9" />
              </div>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <Input value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar por DNI o nombre..." className="pl-9" />
              </div>
              {resultados.length > 0 && (
                <div className="mt-1 bg-bg-surface border border-border-color rounded-md max-h-40 overflow-y-auto">
                  {resultados.map((c) => (
                    <button key={c.id} type="button" onClick={() => { setCliente(c); setBusqueda(''); setResultados([]); }} className="w-full text-left px-3 py-2 hover:bg-bg-elevated text-sm border-b border-border-color/40 last:border-0">
                      <span className="text-text-primary">{c.nombres} {c.apellidos}</span>
                      <span className="text-text-muted text-xs ml-2">{c.tipo_documento} {c.numero_documento}</span>
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-2 flex-wrap mt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setModoNuevo(true)}>
                  <UserPlus className="size-3.5" />Cliente nuevo (no está registrado)
                </Button>
                {clienteLibreActivo && (
                  <Button type="button" variant="outline" size="sm" onClick={() => setModoLibre(true)}>
                    <Users className="size-3.5" />Cliente libre (sin datos)
                  </Button>
                )}
              </div>
            </>
          )}
        </div>

        {/* 1b. ACOMPAÑANTES (opcional para adultos, obligatorio nombre+edad si es menor) */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2 flex items-center gap-1.5">
            <Users className="size-4 text-accent" />
            Acompañantes <span className="text-xs font-normal text-text-muted">(opcional; obligatorio si hay menores de edad)</span>
          </h3>

          {acompanantes.length > 0 && (
            <div className="space-y-1.5 mb-2">
              {acompanantes.map((a, i) => (
                <div key={i} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-bg-elevated border border-border-color">
                  <div className="flex items-center gap-2 min-w-0">
                    {a.es_menor_edad && <Baby className="size-3.5 text-accent shrink-0" />}
                    <span className="text-sm text-text-primary truncate">{a.nombres} {a.apellidos}</span>
                    {a.es_menor_edad && (
                      <span className="text-xs text-accent shrink-0">Menor · {a.edad} años</span>
                    )}
                    {!a.es_menor_edad && a.edad !== null && (
                      <span className="text-xs text-text-muted shrink-0">{a.edad} años</span>
                    )}
                  </div>
                  <button type="button" onClick={() => quitarAcompanante(i)} className="text-text-muted hover:text-danger shrink-0">
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="p-3 bg-bg-elevated rounded-md space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <Input value={nuevoAcompNombres} onChange={(e) => setNuevoAcompNombres(e.target.value)} placeholder="Nombres" className="h-9" />
              <Input value={nuevoAcompApellidos} onChange={(e) => setNuevoAcompApellidos(e.target.value)} placeholder="Apellidos" className="h-9" />
            </div>
            <div className="flex items-center gap-3 flex-wrap">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={nuevoAcompEsMenor}
                  onChange={(e) => setNuevoAcompEsMenor(e.target.checked)}
                  className="size-4 rounded border-border-color bg-bg-surface text-accent" />
                <span className="text-sm text-text-primary">Es menor de edad</span>
              </label>
              <Input type="number" min={0} max={120} value={nuevoAcompEdad}
                onChange={(e) => setNuevoAcompEdad(e.target.value)}
                placeholder={nuevoAcompEsMenor ? 'Edad *' : 'Edad (opcional)'}
                className="h-9 w-32" />
              <Button type="button" variant="outline" size="sm" onClick={agregarAcompanante}>
                <UserPlus className="size-3.5" />Agregar
              </Button>
            </div>
          </div>
        </div>

        {/* 2. TIPO DE ESTANCIA */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2">2. Tipo de estancia</h3>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => setTipoEstancia('por_noche')}
              className={cn('p-3 rounded-md border text-left transition', tipoEstancia === 'por_noche' ? 'bg-accent/10 border-accent/50' : 'bg-bg-elevated border-border-color hover:border-accent/30')}>
              <div className="flex items-center gap-2 mb-1"><Calendar className="size-4 text-accent" /><span className="text-sm font-medium text-text-primary">Por noche</span></div>
              <p className="text-xs text-text-secondary">Check-out al día siguiente</p>
            </button>
            <button type="button" onClick={() => setTipoEstancia('por_horas')}
              className={cn('p-3 rounded-md border text-left transition', tipoEstancia === 'por_horas' ? 'bg-accent/10 border-accent/50' : 'bg-bg-elevated border-border-color hover:border-accent/30')}>
              <div className="flex items-center gap-2 mb-1"><Clock className="size-4 text-accent" /><span className="text-sm font-medium text-text-primary">Por horas</span></div>
              <p className="text-xs text-text-secondary">Tú eliges a qué hora se va</p>
            </button>
          </div>

          {tipoEstancia === 'por_noche' && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3">
              <Label htmlFor="noches" className="whitespace-nowrap">Cantidad de noches</Label>
              <Input id="noches" type="number" min={1} max={30} value={noches} onChange={(e) => setNoches(Math.max(1, Number(e.target.value)))} className="w-24" />
              <div className="flex items-center gap-2 sm:ml-2 text-xs text-text-muted">
                <span>? Check-out:</span>
                <span className="text-accent font-medium">{(() => {
                  const [h, m] = horarioCheckOut.split(':').map(Number);
                  const d = new Date();
                  d.setDate(d.getDate() + noches);
                  d.setHours(Number.isFinite(h) ? h : 11, Number.isFinite(m) ? m : 0, 0, 0);
                  return d.toLocaleDateString('es-PE', { weekday: 'short', day: 'numeric', month: 'short' })
                    + ' ' + d.toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });
                })()}</span>
              </div>
            </div>
          )}

          {tipoEstancia === 'por_horas' && (
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between p-3 bg-bg-elevated border border-border-color rounded-md">
                <div className="flex items-center gap-2"><Clock className="size-4 text-accent" /><span className="text-sm text-text-secondary">Hora actual</span></div>
                <span className="text-lg font-bold text-text-primary tabular-nums">
                  {horaActual.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
              {opcionesSalida.length > 0 && (
                <div className="p-3 rounded-md border-2 border-accent/40 bg-accent/5 space-y-2">
                  <p className="text-sm font-semibold text-text-primary">¿A qué hora se va el huésped? <span className="text-danger">*</span></p>
                  <p className="text-xs text-text-secondary">Entra ahora ({horaActual.toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' })}). La hora de salida define el precio según la lista de tarifas.</p>
                  <div className="flex flex-wrap gap-2">
                    {opcionesSalida.map((o) => {
                      const sel = salidaSel?.id === o.id;
                      const [hh, mm] = o.hora_salida.split(':').map(Number);
                      const etiqueta = new Date(2000, 0, 1, hh ?? 0, mm ?? 0).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' });
                      return (
                        <button
                          key={o.id}
                          type="button"
                          onClick={() => setSalidaSel(o)}
                          className={cn('px-3 py-2 rounded-lg border-2 text-left transition', sel ? 'bg-accent text-text-inverse border-accent' : 'bg-bg-surface border-border-color hover:border-accent')}
                        >
                          <span className="block text-sm font-bold">{etiqueta}{o.cruza_dia ? ' (día siguiente)' : ''}</span>
                          <span className={cn('block text-xs tabular-nums', sel ? 'opacity-90' : 'text-text-secondary')}>S/ {Number(o.precio).toFixed(2)}</span>
                        </button>
                      );
                    })}
                  </div>
                  {salidaSel ? (
                    <p className="text-sm font-semibold text-success">
                      ✓ Entra {horaActual.toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' })} → sale {new Date(2000, 0, 1, Number(salidaSel.hora_salida.slice(0, 2)), Number(salidaSel.hora_salida.slice(3, 5))).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' })}{salidaSel.cruza_dia ? ' del día siguiente' : ''} · {horasDeEstancia} h aprox.
                      {recargoHoy.total > 0 && <span className="text-amber-500"> · incluye recargo {recargoHoy.nombres.join(', ')} (+S/ {recargoHoy.total.toFixed(2)})</span>}
                    </p>
                  ) : (
                    <p className="text-xs text-danger">Falta elegir la hora de salida.</p>
                  )}
                </div>
              )}
              {loadingTarifa && opcionesSalida.length === 0 ? (
                <div className="flex items-center gap-2 p-3 bg-bg-elevated border border-border-color rounded-md">
                  <Loader2 className="size-4 animate-spin text-accent" />
                  <span className="text-sm text-text-secondary">Calculando tarifa...</span>
                </div>
              ) : tarifaActual && opcionesSalida.length === 0 ? (
                <>
                  <div className="flex items-center justify-between p-3 bg-accent/5 border border-accent/30 rounded-md">
                    <div>
                      <p className="text-xs text-text-muted">Franja activa</p>
                      <p className="text-sm font-medium text-text-primary">{FRANJA_LABEL[tarifaActual.franja]}</p>
                    </div>
                    {tarifaActual.disponible
                      ? <span className="text-xl font-bold text-accent tabular-nums">S/ {Number(tarifaActual.precio).toFixed(2)}</span>
                      : <span className="text-sm text-danger font-medium">No disponible</span>}
                  </div>
                  <div className="p-3 rounded-md border-2 border-accent/40 bg-accent/5 space-y-1.5">
                    <Label htmlFor="salida-manual" className="font-semibold text-text-primary">¿A qué hora se va el huésped? <span className="text-danger">*</span></Label>
                    <div className="flex flex-wrap items-center gap-3">
                      <Input id="salida-manual" type="time" value={salidaManual} onChange={(e) => setSalidaManual(e.target.value)} className="w-36" />
                      {salidaManual && (
                        <span className="text-sm font-semibold text-success">
                          ✓ Entra {horaActual.toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' })} → sale {new Date(2000, 0, 1, Number(salidaManual.slice(0, 2)), Number(salidaManual.slice(3, 5))).toLocaleTimeString('es-PE', { hour: 'numeric', minute: '2-digit' })}{cruzaManual ? ' de mañana' : ''} · {horasDeEstancia} h aprox.
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-text-muted">Ya viene la hora en que termina la franja; cámbiala si el cliente avisó otra. Así el sistema sabe cuándo alertar que se pasó de hora.</p>
                  </div>
                  {tarifaActual.periodo !== 'normal' && tarifaActual.periodo_nombre && (
                    <div className={cn('flex items-center gap-2 px-3 py-2 rounded-md border text-xs font-medium', PERIODO_COLOR[tarifaActual.periodo])}>
                      <span>🎉</span><span>Tarifa especial: {tarifaActual.periodo_nombre}</span>
                    </div>
                  )}
                  {!tarifaActual.disponible && (
                    <div className="flex items-start gap-2 p-3 bg-danger/5 border border-danger/30 rounded-md">
                      <AlertTriangle className="size-4 text-danger shrink-0 mt-0.5" />
                      <p className="text-xs text-danger">Esta habitación no tiene tarifa para la franja actual. Puedes ingresar el precio manualmente.</p>
                    </div>
                  )}
                </>
              ) : null}
            </div>
          )}
        </div>

        {/* 3. PRECIO */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2">3. Precio total</h3>
          <div className="flex items-center gap-3 p-3 bg-accent/5 border border-accent/30 rounded-md">
            <Label htmlFor="precio" className="whitespace-nowrap">Total S/</Label>
            <Input id="precio" type="number" min={0} step="0.01" value={precioTotal}
              onChange={(e) => setPrecioTotal(Number(e.target.value))}
              className="text-lg font-semibold text-accent tabular-nums" />
            <span className="text-xs text-text-muted whitespace-nowrap">
              {tipoEstancia === 'por_noche' ? `base: S/ ${Number(habitacion.precio_base_noche).toFixed(2)}/noche` : salidaSel ? 'según la hora de salida elegida' : 'por horas'}
            </span>
          </div>
        </div>

        {/* 4. PAGO */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2">4. Pago 100% al ingresar</h3>
          <MetodoPagoFields metodo={metodoPago} onMetodoChange={setMetodoPago}
            numeroOperacion={numeroOperacion} onNumeroOperacionChange={setNumeroOperacion}
            telefonoPago={telefonoPago} onTelefonoPagoChange={setTelefonoPago}
            montoTotal={precioTotal + totalConsumos} onConfirmadoChange={setPagoConfirmado}
            incluirOnline={false} idPrefix="recep" />
        </div>

        {/* Artículos por defecto */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2">5. Artículos entregados</h3>
          <div className="space-y-2">
            {[
              { key: 'papel', label: 'Papel higiénico' },
              { key: 'toalla', label: 'Toalla' },
              { key: 'jabon', label: 'Jabón' },
            ].map(item => (
              <label key={item.key} className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={articulos[item.key as keyof typeof articulos]}
                  onChange={e => setArticulos(prev => ({ ...prev, [item.key]: e.target.checked }))}
                  className="size-4 rounded border-border-color bg-bg-elevated text-accent" />
                <span className="text-sm text-text-primary">{item.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Consumos extra */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2 flex items-center gap-1.5">
            <ShoppingBag className="size-4 text-accent" />
            6. Consumos extra (opcional)
          </h3>

          {consumosExtra.length > 0 && (
            <div className="space-y-1.5 mb-2">
              {consumosExtra.map((c) => (
                <div key={c.producto_id} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-bg-elevated border border-border-color">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-text-primary truncate">{c.nombre}</p>
                    <p className="text-xs text-text-muted">S/ {c.precio.toFixed(2)} c/u</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button type="button" onClick={() => cambiarCantidadConsumo(c.producto_id, -1)}
                      className="flex h-6 w-6 items-center justify-center rounded-md border border-border-color hover:bg-bg-surface">
                      <Minus className="size-3" />
                    </button>
                    <span className="w-5 text-center text-sm tabular-nums">{c.cantidad}</span>
                    <button type="button" onClick={() => cambiarCantidadConsumo(c.producto_id, 1)}
                      className="flex h-6 w-6 items-center justify-center rounded-md border border-border-color hover:bg-bg-surface">
                      <Plus className="size-3" />
                    </button>
                  </div>
                  <span className="text-sm text-accent font-medium tabular-nums shrink-0 w-16 text-right">
                    S/ {(c.precio * c.cantidad).toFixed(2)}
                  </span>
                  <button type="button" onClick={() => quitarConsumo(c.producto_id)} className="text-text-muted hover:text-danger shrink-0">
                    <X className="size-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="relative">
            <Input value={busquedaProducto} onChange={(e) => setBusquedaProducto(e.target.value)} placeholder="Buscar producto (gaseosa, snacks...)" />
            {busquedaProducto.trim() && (
              <div className="mt-1 bg-bg-surface border border-border-color rounded-md max-h-40 overflow-y-auto absolute z-10 w-full">
                {productos.filter((p) => p.nombre.toLowerCase().includes(busquedaProducto.trim().toLowerCase())).length === 0 ? (
                  <p className="px-3 py-2 text-sm text-text-muted">Sin coincidencias</p>
                ) : (
                  productos
                    .filter((p) => p.nombre.toLowerCase().includes(busquedaProducto.trim().toLowerCase()))
                    .slice(0, 8)
                    .map((p) => (
                      <button key={p.id} type="button" onClick={() => agregarConsumo(p)}
                        disabled={p.stock <= 0}
                        className="w-full text-left px-3 py-2 hover:bg-bg-elevated text-sm border-b border-border-color/40 last:border-0 flex items-center justify-between disabled:opacity-40 disabled:cursor-not-allowed">
                        <span className="text-text-primary">{p.nombre}</span>
                        <span className="text-text-muted text-xs">S/ {Number(p.precio).toFixed(2)}{p.stock <= 0 ? ' · sin stock' : ''}</span>
                      </button>
                    ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Notas */}
        <div>
          <Label htmlFor="notas">Notas (opcional)</Label>
          <textarea id="notas" value={notas} onChange={(e) => setNotas(e.target.value)} rows={2}
            placeholder="Ej: Cliente pidió cama extra"
            className="w-full mt-1 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none" />
        </div>

        {/* TOTAL */}
        <div className="bg-accent/5 border border-accent/40 rounded-md p-3 flex justify-between items-center">
          <div>
            <p className="text-xs text-text-secondary">Total a cobrar AHORA</p>
            <p className="text-[10px] text-text-muted">
              vía {metodoPago}{tipoEstancia === 'por_horas' && tarifaActual?.periodo !== 'normal' && tarifaActual?.periodo_nombre ? ` · ${tarifaActual.periodo_nombre}` : ''}
              {totalConsumos > 0 ? ` · incluye S/ ${totalConsumos.toFixed(2)} en consumos` : ''}
            </p>
          </div>
          <span className="text-2xl font-bold text-accent tabular-nums">S/ {(precioTotal + totalConsumos).toFixed(2)}</span>
        </div>

        {/* Botones */}
        <div className="flex justify-end gap-2 pt-2 border-t border-border-color">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button type="submit" isLoading={busy}>
            <Receipt className="size-4" />Registrar y cobrar S/ {(precioTotal + totalConsumos).toFixed(2)}
          </Button>
        </div>
      </form>
    </Modal>
  );
}