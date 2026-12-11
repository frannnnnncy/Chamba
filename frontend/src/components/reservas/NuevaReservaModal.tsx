import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react';
import { toast } from 'sonner';
import {
  User,
  Search,
  BedDouble,
  Calendar,
  CheckCircle,
  ArrowLeft,
  ArrowRight,
  Loader2,
  Star,
  Users,
  Baby,
  UserPlus,
  X,
} from 'lucide-react';
import { Modal } from '../dialogs/Modal';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { useDebounce } from '../../hooks/useDebounce';
import { api, ApiError } from '../../services/api';
import { calcularPrecio, horaToMinutos } from '../../lib/calcularPrecio';
import { TIPO_HABITACION_LABEL } from '../../types';
import { cn } from '../../lib/cn';
import { limpiarDocumento, errorDocumento } from '../../lib/documento';
import type {
  Cliente,
  Habitacion,
  TipoEstancia,
  TarifaHoraSalida,
  TemporadaConTarifas,
  MetodoPago,
} from '../../types';

interface NuevaReservaModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  /** Pre-selecciona esta habitación (ej. al abrir desde "Reserva programable" de una habitación puntual) */
  habitacionInicial?: Habitacion | null;
}

interface Acompanante {
  nombres: string;
  apellidos: string;
  es_menor_edad: boolean;
  edad: number | null;
}

type Paso = 1 | 2 | 3 | 4;

export function NuevaReservaModal({
  open,
  onClose,
  onCreated,
  habitacionInicial,
}: NuevaReservaModalProps) {
  const [paso, setPaso] = useState<Paso>(1);
  const [busy, setBusy] = useState(false);

  // Datos seleccionados
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [habitacion, setHabitacion] = useState<Habitacion | null>(null);
  const [tipoEstancia, setTipoEstancia] = useState<TipoEstancia>('por_noche');
  const [fechaCheckIn, setFechaCheckIn] = useState(getDefaultCheckIn());
  const [fechaCheckOut, setFechaCheckOut] = useState(getDefaultCheckOut());
  const [horaEntradaSel, setHoraEntradaSel] = useState('');
  const [salidaSel, setSalidaSel] = useState<TarifaHoraSalida | null>(null);
  const [metodoPago, setMetodoPago] = useState<MetodoPago>('efectivo');
  const [montoPagado, setMontoPagado] = useState(0);
  const [notas, setNotas] = useState('');

  // Acompañantes (además del titular): un menor de edad requiere nombre y
  // edad sí o sí; un adulto acompañante es opcional de registrar.
  const [acompanantes, setAcompanantes] = useState<Acompanante[]>([]);

  // Datos cargados del backend
  const [tarifasHorasSalida, setTarifasHorasSalida] = useState<TarifaHoraSalida[]>([]);
  const [temporadas, setTemporadas] = useState<TemporadaConTarifas[]>([]);

  useEffect(() => {
    if (!open) return;
    // Resetear todo al abrir
    setPaso(1);
    setCliente(null);
    setHabitacion(habitacionInicial ?? null);
    setTipoEstancia('por_noche');
    setFechaCheckIn(getDefaultCheckIn());
    setFechaCheckOut(getDefaultCheckOut());
    setHoraEntradaSel('');
    setSalidaSel(null);
    setMetodoPago('efectivo');
    setMontoPagado(0);
    setNotas('');
    setAcompanantes([]);

    // Cargar tarifas por hora de salida y temporadas en background
    Promise.all([
      api.get<TarifaHoraSalida[]>('/tarifas-horas-salida').catch(() => []),
      api.get<TemporadaConTarifas[]>('/tarifas/temporadas').catch(() => []),
    ]).then(([t, te]) => {
      setTarifasHorasSalida(t);
      setTemporadas(te);
    });
  }, [open, habitacionInicial]);

  // Al cambiar de habitación o hora de entrada, la selección de salida ya no es válida
  useEffect(() => {
    setHoraEntradaSel('');
    setSalidaSel(null);
  }, [habitacion?.id]);

  useEffect(() => {
    setSalidaSel(null);
  }, [horaEntradaSel]);

  const entradasDisponibles = useMemo(() => {
    if (!habitacion) return [];
    const set = new Set(
      tarifasHorasSalida
        .filter((t) => t.tipo_habitacion === habitacion.tipo)
        .map((t) => t.hora_entrada)
    );
    return Array.from(set).sort();
  }, [habitacion, tarifasHorasSalida]);

  const salidasDisponibles = useMemo(() => {
    if (!habitacion || !horaEntradaSel) return [];
    return tarifasHorasSalida
      .filter((t) => t.tipo_habitacion === habitacion.tipo && t.hora_entrada === horaEntradaSel)
      .sort((a, b) => a.cruza_dia - b.cruza_dia || a.hora_salida.localeCompare(b.hora_salida));
  }, [habitacion, horaEntradaSel, tarifasHorasSalida]);

  const noches = useMemo(() => {
    if (!fechaCheckIn || !fechaCheckOut) return 0;
    const inicio = new Date(fechaCheckIn);
    const fin = new Date(fechaCheckOut);
    const diff = (fin.getTime() - inicio.getTime()) / (1000 * 60 * 60 * 24);
    return Math.max(0, Math.ceil(diff));
  }, [fechaCheckIn, fechaCheckOut]);

  // ── Fechas y duración efectivas para "por horas" (fecha del check-in + hora elegida) ──
  const fechaCheckInEfectiva = useMemo(() => {
    if (tipoEstancia !== 'por_horas' || !horaEntradaSel) return fechaCheckIn;
    return `${fechaCheckIn.slice(0, 10)}T${horaEntradaSel.slice(0, 5)}`;
  }, [tipoEstancia, fechaCheckIn, horaEntradaSel]);

  const fechaCheckOutEfectiva = useMemo(() => {
    if (tipoEstancia !== 'por_horas' || !salidaSel) return fechaCheckOut;
    const fecha = salidaSel.cruza_dia
      ? sumarDias(fechaCheckIn.slice(0, 10), 1)
      : fechaCheckIn.slice(0, 10);
    return `${fecha}T${salidaSel.hora_salida.slice(0, 5)}`;
  }, [tipoEstancia, fechaCheckIn, fechaCheckOut, salidaSel]);

  const horasCalculadas = useMemo(() => {
    if (tipoEstancia !== 'por_horas' || !horaEntradaSel || !salidaSel) return null;
    const ini = horaToMinutos(horaEntradaSel);
    let fin = horaToMinutos(salidaSel.hora_salida);
    if (salidaSel.cruza_dia) fin += 24 * 60;
    return Math.round((fin - ini) / 60);
  }, [tipoEstancia, horaEntradaSel, salidaSel]);

  // ¿La habitación elegida ya está ocupada o reservada en esas fechas?
  const [conflicto, setConflicto] = useState<{ codigo: string; cliente: string; fecha_check_in: string; fecha_check_out: string | null } | null>(null);
  const [ocupadaAhora, setOcupadaAhora] = useState(false);
  useEffect(() => {
    if (paso < 3 || !habitacion || !fechaCheckInEfectiva) { setConflicto(null); setOcupadaAhora(false); return undefined; }
    let vigente = true;
    const hasta = tipoEstancia === 'fecha_abierta' ? '' : `&hasta=${encodeURIComponent(fechaCheckOutEfectiva)}`;
    api
      .get<{ ocupada_ahora: boolean; conflicto: typeof conflicto }>(`/reservas/conflicto?habitacion_id=${habitacion.id}&desde=${encodeURIComponent(fechaCheckInEfectiva)}${hasta}`)
      .then((r) => { if (vigente) { setConflicto(r.conflicto); setOcupadaAhora(r.ocupada_ahora); } })
      .catch(() => { if (vigente) { setConflicto(null); setOcupadaAhora(false); } });
    return () => { vigente = false; };
  }, [paso, habitacion, tipoEstancia, fechaCheckInEfectiva, fechaCheckOutEfectiva]);

  // Recargos de fiestas/feriados activos para la fecha y hora de entrada (estancias por horas)
  const [recargo, setRecargo] = useState<{ total: number; nombres: string[] } | null>(null);
  useEffect(() => {
    if (tipoEstancia !== 'por_horas' || !horaEntradaSel || !fechaCheckIn) { setRecargo(null); return undefined; }
    let vigente = true;
    api
      .get<{ total: number; items: Array<{ nombre: string }> }>(
        `/tarifas/recargos-activos?fecha=${fechaCheckIn.slice(0, 10)}&hora=${horaEntradaSel.slice(0, 5)}`
      )
      .then((r) => { if (vigente) setRecargo(r.total > 0 ? { total: r.total, nombres: r.items.map((i) => i.nombre) } : null); })
      .catch(() => { if (vigente) setRecargo(null); });
    return () => { vigente = false; };
  }, [tipoEstancia, fechaCheckIn, horaEntradaSel]);

  const precio = useMemo(() => {
    if (!habitacion) return null;
    return calcularPrecio({
      tipoHabitacion: habitacion.tipo,
      tipoEstancia,
      fechaCheckIn: fechaCheckInEfectiva,
      fechaCheckOut: fechaCheckOutEfectiva,
      noches: tipoEstancia === 'por_noche' ? noches : null,
      tarifaHoraSalida: tipoEstancia === 'por_horas' ? salidaSel : null,
      temporadas,
      cliente,
      precioBase: Number(habitacion.precio_base_noche),
      recargo,
    });
  }, [habitacion, tipoEstancia, fechaCheckInEfectiva, fechaCheckOutEfectiva, noches, salidaSel, temporadas, cliente, recargo]);

  // ── Submit final ──
  async function handleSubmit() {
    if (!cliente || !habitacion || !precio) return;
    setBusy(true);
    try {
      const reserva = await api.post<{ id: number; codigo: string }>('/reservas', {
        cliente_id: cliente.id,
        habitacion_id: habitacion.id,
        fecha_check_in: fechaCheckInEfectiva,
        fecha_check_out: tipoEstancia === 'fecha_abierta' ? null : fechaCheckOutEfectiva,
        noches: tipoEstancia === 'por_noche' ? noches : null,
        horas: tipoEstancia === 'por_horas' ? horasCalculadas : null,
        tipo_estancia: tipoEstancia,
        precio_total: precio.total,
        descuento_aplicado: precio.descuento,
        monto_pagado: montoPagado,
        estado_pago:
          montoPagado >= precio.total ? 'pagado' : montoPagado > 0 ? 'parcial' : 'pendiente',
        metodo_pago: metodoPago,
        origen: 'presencial',
        notas: notas.trim() || null,
      });

      if (acompanantes.length > 0) {
        const resultados = await Promise.allSettled(
          acompanantes.map((a) => api.post(`/reservas/${reserva.id}/acompanantes`, a))
        );
        if (resultados.some((r) => r.status === 'rejected')) {
          toast.warning('La reserva se creó, pero algún acompañante no se pudo guardar');
        }
      }

      toast.success(`Reserva creada para ${cliente.nombres} ${cliente.apellidos}`);
      onCreated();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  // ── Validación de pasos ──
  const puedeAvanzar = (() => {
    if (paso === 1) return !!cliente;
    if (paso === 2) return !!habitacion;
    if (paso === 3) {
      if (conflicto || ocupadaAhora) return false;
      if (tipoEstancia === 'por_horas') return !!horaEntradaSel && !!salidaSel;
      return precio !== null && precio.total >= 0;
    }
    return false;
  })();

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Nueva reserva"
      description={`Paso ${paso} de 4`}
      size="lg"
    >
      {/* Indicador de pasos */}
      <div className="flex items-center justify-between mb-6 px-2">
        <Step active={paso === 1} done={paso > 1} icon={User} label="Cliente" />
        <Connector done={paso > 1} />
        <Step active={paso === 2} done={paso > 2} icon={BedDouble} label="Habitación" />
        <Connector done={paso > 2} />
        <Step active={paso === 3} done={paso > 3} icon={Calendar} label="Estancia" />
        <Connector done={paso > 3} />
        <Step active={paso === 4} done={false} icon={CheckCircle} label="Resumen" />
      </div>

      {/* Contenido del paso */}
      <div className="min-h-[280px]">
        {paso === 1 && <PasoCliente cliente={cliente} onSelect={setCliente} />}
        {paso === 2 && (
          <PasoHabitacion habitacion={habitacion} onSelect={setHabitacion} incluirSiempre={habitacionInicial} />
        )}
        {paso === 3 && (conflicto || ocupadaAhora) && habitacion && (
          <div className="mb-4 rounded-xl border-2 border-danger bg-danger/10 p-4 space-y-3" role="alert">
            <p className="font-bold text-danger">
              {conflicto
                ? `La habitación ${habitacion.numero} ya está reservada en esas fechas`
                : `La habitación ${habitacion.numero} está ocupada en este momento`}
            </p>
            {conflicto && (
              <p className="text-sm text-text-primary">
                Reserva <strong>{conflicto.codigo}</strong> de <strong>{conflicto.cliente}</strong>:{' '}
                {new Date(conflicto.fecha_check_in.replace(' ', 'T')).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                {conflicto.fecha_check_out ? ` → ${new Date(conflicto.fecha_check_out.replace(' ', 'T')).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : ' (sin salida definida)'}.
              </p>
            )}
            {!conflicto && <p className="text-sm text-text-primary">Si el huésped llega ahora, elige otra habitación libre. Si es para más tarde, cambia la fecha de entrada.</p>}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => setPaso(2)}><BedDouble className="size-4" />Elegir otra habitación</Button>
              <span className="text-xs text-text-secondary self-center">o cambia las fechas aquí abajo</span>
            </div>
          </div>
        )}
        {paso === 3 && (
          <PasoEstancia
            tipoEstancia={tipoEstancia}
            setTipoEstancia={setTipoEstancia}
            fechaCheckIn={fechaCheckIn}
            setFechaCheckIn={setFechaCheckIn}
            fechaCheckOut={fechaCheckOut}
            setFechaCheckOut={setFechaCheckOut}
            noches={noches}
            horaEntradaSel={horaEntradaSel}
            setHoraEntradaSel={setHoraEntradaSel}
            entradasDisponibles={entradasDisponibles}
            salidaSel={salidaSel}
            setSalidaSel={setSalidaSel}
            salidasDisponibles={salidasDisponibles}
          />
        )}
        {paso === 4 && cliente && habitacion && precio && (
          <PasoResumen
            cliente={cliente}
            habitacion={habitacion}
            tipoEstancia={tipoEstancia}
            fechaCheckIn={fechaCheckInEfectiva}
            fechaCheckOut={fechaCheckOutEfectiva}
            noches={noches}
            horas={horasCalculadas ?? 0}
            precio={precio}
            metodoPago={metodoPago}
            setMetodoPago={setMetodoPago}
            montoPagado={montoPagado}
            setMontoPagado={setMontoPagado}
            notas={notas}
            setNotas={setNotas}
            acompanantes={acompanantes}
            setAcompanantes={setAcompanantes}
          />
        )}
      </div>

      {/* Botones de navegación */}
      <div className="flex justify-between gap-2 pt-4 mt-4 border-t border-border-color">
        <Button
          variant="outline"
          onClick={() => (paso > 1 ? setPaso((paso - 1) as Paso) : onClose())}
          disabled={busy}
        >
          {paso === 1 ? 'Cancelar' : (
            <>
              <ArrowLeft className="size-4" />
              Anterior
            </>
          )}
        </Button>
        {paso < 4 ? (
          <Button
            onClick={() => setPaso((paso + 1) as Paso)}
            disabled={!puedeAvanzar}
          >
            Siguiente
            <ArrowRight className="size-4" />
          </Button>
        ) : (
          <Button onClick={handleSubmit} isLoading={busy}>
            <CheckCircle className="size-4" />
            Confirmar reserva
          </Button>
        )}
      </div>
    </Modal>
  );
}

// ============================================================================
// Indicador de pasos
// ============================================================================

function Step({
  active,
  done,
  icon: Icon,
  label,
}: {
  active: boolean;
  done: boolean;
  icon: typeof User;
  label: string;
}) {
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div
        className={cn(
          'size-9 rounded-full flex items-center justify-center transition',
          done
            ? 'bg-success/15 border-2 border-success/40 text-success'
            : active
            ? 'bg-accent/15 border-2 border-accent/40 text-accent'
            : 'bg-bg-elevated border-2 border-border-color text-text-muted'
        )}
      >
        {done ? <CheckCircle className="size-4" /> : <Icon className="size-4" />}
      </div>
      <span
        className={cn(
          'text-xs',
          active ? 'text-accent font-medium' : 'text-text-muted'
        )}
      >
        {label}
      </span>
    </div>
  );
}

function Connector({ done }: { done: boolean }) {
  return (
    <div className="flex-1 h-0.5 mx-1">
      <div
        className={cn(
          'h-full',
          done ? 'bg-success/40' : 'bg-border-color'
        )}
      />
    </div>
  );
}

// ============================================================================
// PASO 1: Cliente
// ============================================================================

function PasoCliente({
  cliente,
  onSelect,
}: {
  cliente: Cliente | null;
  onSelect: (c: Cliente) => void;
}) {
  const [busqueda, setBusqueda] = useState('');
  const debounced = useDebounce(busqueda, 300);
  const [resultados, setResultados] = useState<Cliente[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!debounced.trim()) {
      api
        .get<Cliente[]>('/clientes/frecuentes')
        .then(setResultados)
        .catch(() => {});
      return;
    }
    setLoading(true);
    api
      .get<Cliente[]>(`/clientes/buscar?q=${encodeURIComponent(debounced.trim())}`)
      .then(setResultados)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [debounced]);

  return (
    <div>
      <h3 className="text-base font-medium text-text-primary mb-3">
        Selecciona el cliente
      </h3>
      <div className="relative mb-3">
        <Search className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
        <Input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre o DNI..."
          className="pl-9"
        />
      </div>

      {cliente && (
        <div className="mb-3 flex items-center gap-3 rounded-lg border-2 border-emerald-500 bg-emerald-600/10 px-3 py-2.5">
          <CheckCircle className="size-5 text-emerald-500 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-text-primary truncate">{cliente.nombres} {cliente.apellidos}</p>
            <p className="text-xs text-text-secondary">{cliente.tipo_documento}: {cliente.numero_documento} · cliente elegido para esta reserva</p>
          </div>
        </div>
      )}
      <div className="space-y-1.5 max-h-72 overflow-y-auto">
        {!busqueda && (
          <p className="text-xs text-text-muted mb-2">Clientes frecuentes:</p>
        )}
        {loading && (
          <div className="flex justify-center py-4">
            <Loader2 className="size-5 text-accent animate-spin" />
          </div>
        )}
        {resultados.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onSelect(c)}
            className={cn(
              'w-full text-left p-3 rounded-md border transition flex items-center gap-3',
              cliente?.id === c.id
                ? 'bg-accent/10 border-accent/50'
                : 'bg-bg-elevated border-border-color hover:border-border-hover'
            )}
          >
            <div
              className={cn(
                'size-9 rounded-full flex items-center justify-center shrink-0',
                c.tipo_cliente === 'frecuente'
                  ? 'bg-accent/15 text-accent'
                  : 'bg-bg-surface text-text-secondary'
              )}
            >
              {c.tipo_cliente === 'frecuente' ? (
                <Star className="size-4 fill-current" />
              ) : (
                <User className="size-4" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-text-primary truncate">
                {c.nombres} {c.apellidos}
              </p>
              <p className="text-xs text-text-secondary">
                {c.tipo_documento}: {c.numero_documento}
                {c.tipo_cliente === 'frecuente' &&
                  Number(c.descuento_monto) > 0 && (
                    <span className="text-accent ml-2">
                      · S/ {Number(c.descuento_monto).toFixed(2)} desc.
                    </span>
                  )}
              </p>
            </div>
            {cliente?.id === c.id && (
              <CheckCircle className="size-5 text-accent shrink-0" />
            )}
          </button>
        ))}
        {!loading && resultados.length === 0 && busqueda && (
          <p className="text-sm text-text-muted text-center py-3">
            No hay ningún cliente con "{busqueda}". Puedes registrarlo aquí mismo ↓
          </p>
        )}
      </div>

      <ClienteNuevoRapido
        textoBusqueda={busqueda}
        abiertoInicial={!loading && resultados.length === 0 && !!busqueda.trim()}
        onCreado={onSelect}
      />
    </div>
  );
}

/** Registro rápido de un cliente que aún no existe (reservas por teléfono o con fecha futura) */
function ClienteNuevoRapido({
  textoBusqueda,
  abiertoInicial,
  onCreado,
}: {
  textoBusqueda: string;
  abiertoInicial: boolean;
  onCreado: (c: Cliente) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  const [nombres, setNombres] = useState('');
  const [apellidos, setApellidos] = useState('');
  const [telefono, setTelefono] = useState('');
  const [tipoDoc, setTipoDoc] = useState<'DNI' | 'CI' | 'Pasaporte' | 'Otros'>('DNI');
  const [numeroDoc, setNumeroDoc] = useState('');
  const [sinDocumento, setSinDocumento] = useState(false);
  const [guardando, setGuardando] = useState(false);

  // Al buscar y no encontrar, se abre solo y precarga el texto buscado como nombre / documento
  useEffect(() => {
    if (!abiertoInicial) return;
    setAbierto(true);
    const t = textoBusqueda.trim();
    if (/^\d+$/.test(t)) setNumeroDoc((prev) => prev || t);
    else {
      const partes = t.split(/\s+/);
      setNombres((prev) => prev || partes[0] || '');
      setApellidos((prev) => prev || partes.slice(1).join(' '));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abiertoInicial]);

  async function guardar() {
    if (!nombres.trim() || !apellidos.trim()) { toast.error('Anota nombres y apellidos'); return; }
    if (sinDocumento) {
      if (telefono.trim().length < 6) { toast.error('Sin documento, anota al menos un teléfono'); return; }
    } else {
      const err = errorDocumento(tipoDoc, numeroDoc);
      if (err) { toast.error(err + ', o marca "Aún no tengo su documento"'); return; }
    }
    setGuardando(true);
    try {
      const creado = await api.post<Cliente>('/clientes', {
        nombres: nombres.trim(),
        apellidos: apellidos.trim(),
        telefono: telefono.trim() || null,
        ...(sinDocumento ? { sin_documento: true } : { tipo_documento: tipoDoc, numero_documento: numeroDoc.trim() }),
      });
      toast.success(`✓ ${creado.nombres} ${creado.apellidos} registrado y seleccionado`);
      setAbierto(false);
      setNombres(''); setApellidos(''); setTelefono(''); setNumeroDoc(''); setSinDocumento(false);
      onCreado(creado);
    } catch (e) {
      const existente = e instanceof ApiError ? (e.details as { cliente_id?: number } | undefined)?.cliente_id : undefined;
      if (e instanceof ApiError && existente) {
        try {
          const ya = await api.get<Cliente>(`/clientes/${existente}`);
          toast.info(`${e.message} Se seleccionó ese cliente.`);
          setAbierto(false);
          onCreado(ya);
          return;
        } catch { /* si no se puede traer, se muestra el aviso normal */ }
      }
      toast.error(e instanceof ApiError ? e.message : 'No se pudo registrar el cliente');
    } finally {
      setGuardando(false);
    }
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="mt-3 w-full flex items-center justify-center gap-2 rounded-md border-2 border-dashed border-accent/50 text-accent font-medium py-2.5 hover:bg-accent/10 transition"
      >
        <UserPlus className="size-4" />
        El cliente no está registrado · Registrarlo ahora
      </button>
    );
  }

  return (
    <div className="mt-3 rounded-lg border-2 border-accent/40 bg-accent/5 p-3 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-text-primary flex items-center gap-2">
          <UserPlus className="size-4 text-accent" />
          Cliente nuevo
        </p>
        <button type="button" onClick={() => setAbierto(false)} className="text-text-muted hover:text-text-primary" aria-label="Cerrar">
          <X className="size-4" />
        </button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <Label>Nombres *</Label>
          <Input value={nombres} onChange={(e) => setNombres(e.target.value)} placeholder="Ej. Lupe" className="mt-1" />
        </div>
        <div>
          <Label>Apellidos *</Label>
          <Input value={apellidos} onChange={(e) => setApellidos(e.target.value)} placeholder="Ej. Quispe Mamani" className="mt-1" />
        </div>
        <div>
          <Label>Teléfono {sinDocumento ? '*' : '(opcional)'}</Label>
          <Input value={telefono} onChange={(e) => setTelefono(e.target.value)} placeholder="999 999 999" inputMode="tel" className="mt-1" />
        </div>
        <div>
          <Label>Documento {sinDocumento ? '' : '*'}</Label>
          <div className="mt-1 flex gap-2">
            <select
              value={tipoDoc}
              disabled={sinDocumento}
              onChange={(e) => { const t = e.target.value as typeof tipoDoc; setTipoDoc(t); setNumeroDoc((n) => limpiarDocumento(t, n)); }}
              className="h-10 rounded-md bg-bg-elevated border border-border-color px-2 text-sm text-text-primary disabled:opacity-50"
            >
              <option value="DNI">DNI</option>
              <option value="CI">CI</option>
              <option value="Pasaporte">Pasaporte</option>
              <option value="Otros">Otros</option>
            </select>
            <Input value={numeroDoc} disabled={sinDocumento} onChange={(e) => setNumeroDoc(limpiarDocumento(tipoDoc, e.target.value))} inputMode={tipoDoc === 'DNI' ? 'numeric' : 'text'} maxLength={tipoDoc === 'DNI' ? 8 : 20} placeholder={tipoDoc === 'DNI' ? '8 números' : 'Número'} className="flex-1" />
          </div>
        </div>
      </div>
      <label className="flex items-start gap-2 text-sm text-text-secondary cursor-pointer">
        <input type="checkbox" checked={sinDocumento} onChange={(e) => setSinDocumento(e.target.checked)} className="mt-1 size-4 accent-[var(--color-accent)]" />
        <span>
          Aún no tengo su documento (reserva por teléfono). Se completa en el check-in desde <strong>Clientes</strong>.
        </span>
      </label>
      <Button onClick={guardar} isLoading={guardando} className="w-full">
        <UserPlus className="size-4" />
        Registrar y usar en la reserva
      </Button>
    </div>
  );
}

// ============================================================================
// PASO 2: Habitación
// ============================================================================

function PasoHabitacion({
  habitacion,
  onSelect,
  incluirSiempre,
}: {
  habitacion: Habitacion | null;
  onSelect: (h: Habitacion) => void;
  /** Habitación que debe aparecer sí o sí (ej. reserva programable desde una habitación puntual), aunque ahora mismo no esté disponible/limpia */
  incluirSiempre?: Habitacion | null;
}) {
  const [habs, setHabs] = useState<Habitacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [proximas, setProximas] = useState<Record<number, string>>({});

  useEffect(() => {
    api.get<Array<{ habitacion_id: number; fecha_check_in: string }>>('/reservas/proximas-por-habitacion')
      .then((filas) => setProximas(Object.fromEntries(filas.map((f) => [f.habitacion_id, f.fecha_check_in]))))
      .catch(() => {});
  }, []);

  useEffect(() => {
    api
      .get<Habitacion[]>('/habitaciones')
      .then((todas) => {
        // Solo disponibles + limpias
        const dispo = todas.filter(
          (h) =>
            h.estado_ocupacion === 'disponible' && h.estado_limpieza === 'limpia'
        );
        if (incluirSiempre && !dispo.some((h) => h.id === incluirSiempre.id)) {
          dispo.unshift(incluirSiempre);
        }
        setHabs(dispo);
      })
      .finally(() => setLoading(false));
  }, [incluirSiempre?.id]);

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader2 className="size-6 text-accent animate-spin" />
      </div>
    );
  }

  if (habs.length === 0) {
    return (
      <div className="text-center py-12">
        <p className="text-text-primary font-medium">
          No hay habitaciones disponibles
        </p>
        <p className="text-sm text-text-secondary mt-1">
          Todas están ocupadas, sucias o fuera de servicio.
        </p>
      </div>
    );
  }

  return (
    <div>
      <h3 className="text-base font-medium text-text-primary mb-3">
        Selecciona una habitación disponible
      </h3>
      <p className="text-xs text-text-muted mb-3">
        {habs.length} habitaciones disponibles y limpias
      </p>
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2 max-h-72 overflow-y-auto">
        {habs.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => onSelect(h)}
            className={cn(
              'p-3 rounded-md border-2 text-left transition',
              habitacion?.id === h.id
                ? 'bg-accent/10 border-accent'
                : 'bg-bg-elevated border-border-color hover:border-border-hover'
            )}
          >
            <p className="text-lg font-bold text-text-primary">{h.numero}</p>
            <p className="text-xs text-text-secondary line-clamp-2 mt-1">
              {TIPO_HABITACION_LABEL[h.tipo]}
            </p>
            <p className="text-xs text-accent mt-1">
              S/ {Number(h.precio_base_noche).toFixed(2)}
            </p>
            {proximas[h.id] && (
              <p className="text-[11px] font-semibold text-amber-500 mt-1">
                📅 Reservada desde {new Date(proximas[h.id].replace(' ', 'T')).toLocaleDateString('es-PE', { day: 'numeric', month: 'short' })}
              </p>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

// ============================================================================
// PASO 3: Estancia (fechas, tipo)
// ============================================================================

function PasoEstancia({
  tipoEstancia,
  setTipoEstancia,
  fechaCheckIn,
  setFechaCheckIn,
  fechaCheckOut,
  setFechaCheckOut,
  noches,
  horaEntradaSel,
  setHoraEntradaSel,
  entradasDisponibles,
  salidaSel,
  setSalidaSel,
  salidasDisponibles,
}: {
  tipoEstancia: TipoEstancia;
  setTipoEstancia: (t: TipoEstancia) => void;
  fechaCheckIn: string;
  setFechaCheckIn: (s: string) => void;
  fechaCheckOut: string;
  setFechaCheckOut: (s: string) => void;
  noches: number;
  horaEntradaSel: string;
  setHoraEntradaSel: (s: string) => void;
  entradasDisponibles: string[];
  salidaSel: TarifaHoraSalida | null;
  setSalidaSel: (t: TarifaHoraSalida | null) => void;
  salidasDisponibles: TarifaHoraSalida[];
}) {
  return (
    <div className="space-y-4">
      <h3 className="text-base font-medium text-text-primary">
        Detalles de la estancia
      </h3>

      {/* Tipo de estancia */}
      <div>
        <Label>Tipo de estancia</Label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-1">
          {(['por_noche', 'por_horas', 'fecha_abierta'] as TipoEstancia[]).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTipoEstancia(t)}
              className={cn(
                'p-3 rounded-md border text-sm font-medium transition',
                tipoEstancia === t
                  ? 'bg-accent/15 border-accent text-accent'
                  : 'bg-bg-elevated border-border-color text-text-secondary hover:border-border-hover'
              )}
            >
              {t === 'por_noche' && 'Por noche'}
              {t === 'por_horas' && 'Por horas'}
              {t === 'fecha_abierta' && 'Fecha abierta'}
            </button>
          ))}
        </div>
      </div>

      {/* Check-in: fecha completa para noche/fecha abierta, solo día para por horas */}
      <div>
        <Label htmlFor="checkin">{tipoEstancia === 'por_horas' ? 'Fecha de check-in' : 'Check-in'}</Label>
        <Input
          id="checkin"
          type={tipoEstancia === 'por_horas' ? 'date' : 'datetime-local'}
          value={tipoEstancia === 'por_horas' ? fechaCheckIn.slice(0, 10) : fechaCheckIn}
          onChange={(e) =>
            setFechaCheckIn(
              tipoEstancia === 'por_horas' ? `${e.target.value}T00:00` : e.target.value
            )
          }
          className="mt-1"
        />
      </div>

      {/* Por noche → check-out */}
      {tipoEstancia === 'por_noche' && (
        <div>
          <Label htmlFor="checkout">Check-out</Label>
          <Input
            id="checkout"
            type="datetime-local"
            value={fechaCheckOut}
            onChange={(e) => setFechaCheckOut(e.target.value)}
            className="mt-1"
          />
          <p className="text-xs text-text-muted mt-1">
            {noches} noche{noches !== 1 ? 's' : ''}
          </p>
        </div>
      )}

      {/* Por horas → hora de entrada y hora de salida (precio exacto de la tarifa) */}
      {tipoEstancia === 'por_horas' && (
        <>
          <div>
            <Label htmlFor="hora-entrada">Hora de entrada</Label>
            <select
              id="hora-entrada"
              value={horaEntradaSel}
              onChange={(e) => setHoraEntradaSel(e.target.value)}
              className="mt-1 w-full h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary"
            >
              <option value="">Selecciona...</option>
              {entradasDisponibles.map((h) => (
                <option key={h} value={h}>{h.slice(0, 5)}</option>
              ))}
            </select>
            {entradasDisponibles.length === 0 && (
              <p className="text-xs text-warning mt-1">
                No hay tarifas por hora cargadas para este tipo de habitación.
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="hora-salida">Hora de salida</Label>
            <select
              id="hora-salida"
              value={salidaSel ? `${salidaSel.hora_salida}_${salidaSel.cruza_dia}` : ''}
              onChange={(e) => {
                const encontrada = salidasDisponibles.find(
                  (s) => `${s.hora_salida}_${s.cruza_dia}` === e.target.value
                );
                setSalidaSel(encontrada ?? null);
              }}
              disabled={!horaEntradaSel}
              className="mt-1 w-full h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary disabled:opacity-50"
            >
              <option value="">Selecciona...</option>
              {salidasDisponibles.map((s) => (
                <option key={`${s.hora_salida}_${s.cruza_dia}`} value={`${s.hora_salida}_${s.cruza_dia}`}>
                  {s.hora_salida.slice(0, 5)}{s.cruza_dia ? ' (día siguiente)' : ''} — S/ {Number(s.precio).toFixed(2)}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
    </div>
  );
}

// ============================================================================
// PASO 4: Resumen
// ============================================================================

function PasoResumen({
  cliente,
  habitacion,
  tipoEstancia,
  fechaCheckIn,
  fechaCheckOut,
  noches,
  horas,
  precio,
  metodoPago,
  setMetodoPago,
  montoPagado,
  setMontoPagado,
  notas,
  setNotas,
  acompanantes,
  setAcompanantes,
}: {
  cliente: Cliente;
  habitacion: Habitacion;
  tipoEstancia: TipoEstancia;
  fechaCheckIn: string;
  fechaCheckOut: string;
  noches: number;
  horas: number;
  precio: ReturnType<typeof calcularPrecio>;
  metodoPago: MetodoPago;
  setMetodoPago: (m: MetodoPago) => void;
  montoPagado: number;
  setMontoPagado: (n: number) => void;
  notas: string;
  setNotas: (s: string) => void;
  acompanantes: Acompanante[];
  setAcompanantes: Dispatch<SetStateAction<Acompanante[]>>;
}) {
  const [nuevoNombres, setNuevoNombres] = useState('');
  const [nuevoApellidos, setNuevoApellidos] = useState('');
  const [nuevoEsMenor, setNuevoEsMenor] = useState(false);
  const [nuevoEdad, setNuevoEdad] = useState('');

  function agregarAcompanante() {
    if (!nuevoNombres.trim() || !nuevoApellidos.trim()) {
      toast.error('Falta el nombre o apellido del acompañante'); return;
    }
    if (nuevoEsMenor && !nuevoEdad.trim()) {
      toast.error('La edad es obligatoria para un menor de edad'); return;
    }
    setAcompanantes((prev) => [
      ...prev,
      {
        nombres: nuevoNombres.trim(),
        apellidos: nuevoApellidos.trim(),
        es_menor_edad: nuevoEsMenor,
        edad: nuevoEdad.trim() ? Number(nuevoEdad) : null,
      },
    ]);
    setNuevoNombres(''); setNuevoApellidos(''); setNuevoEsMenor(false); setNuevoEdad('');
  }

  function quitarAcompanante(index: number) {
    setAcompanantes((prev) => prev.filter((_, i) => i !== index));
  }

  return (
    <div className="space-y-4">
      <h3 className="text-base font-medium text-text-primary">
        Confirma los datos de la reserva
      </h3>

      {/* Resumen */}
      <div className="bg-bg-elevated rounded-md p-4 space-y-2 border border-border-color">
        <SummaryRow
          label="Cliente"
          value={`${cliente.nombres} ${cliente.apellidos}`}
        />
        <SummaryRow
          label="Documento"
          value={`${cliente.tipo_documento}: ${cliente.numero_documento}`}
        />
        <SummaryRow
          label="Habitación"
          value={`${habitacion.numero} · ${TIPO_HABITACION_LABEL[habitacion.tipo]}`}
        />
        <SummaryRow
          label="Tipo"
          value={
            tipoEstancia === 'por_noche'
              ? `${noches} noche${noches !== 1 ? 's' : ''}`
              : tipoEstancia === 'por_horas'
              ? `${horas} hora${horas !== 1 ? 's' : ''}`
              : 'Fecha abierta'
          }
        />
        <SummaryRow label="Check-in" value={formatDateTime(fechaCheckIn)} />
        {(tipoEstancia === 'por_noche' || tipoEstancia === 'por_horas') && (
          <SummaryRow
            label="Check-out"
            value={fechaCheckOut ? formatDateTime(fechaCheckOut) : 'Selecciona hora de salida'}
          />
        )}
      </div>

      {/* Acompañantes (opcional para adultos, obligatorio nombre+edad si es menor) */}
      <div>
        <h4 className="text-sm font-semibold text-text-primary mb-2 flex items-center gap-1.5">
          <Users className="size-4 text-accent" />
          Acompañantes <span className="text-xs font-normal text-text-muted">(opcional; obligatorio si hay menores de edad)</span>
        </h4>

        {acompanantes.length > 0 && (
          <div className="space-y-1.5 mb-2">
            {acompanantes.map((a, i) => (
              <div key={i} className="flex items-center justify-between gap-2 px-3 py-2 rounded-md bg-bg-elevated border border-border-color">
                <div className="flex items-center gap-2 min-w-0">
                  {a.es_menor_edad && <Baby className="size-3.5 text-accent shrink-0" />}
                  <span className="text-sm text-text-primary truncate">{a.nombres} {a.apellidos}</span>
                  {a.es_menor_edad && <span className="text-xs text-accent shrink-0">Menor · {a.edad} años</span>}
                  {!a.es_menor_edad && a.edad !== null && <span className="text-xs text-text-muted shrink-0">{a.edad} años</span>}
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
            <Input value={nuevoNombres} onChange={(e) => setNuevoNombres(e.target.value)} placeholder="Nombres" className="h-9" />
            <Input value={nuevoApellidos} onChange={(e) => setNuevoApellidos(e.target.value)} placeholder="Apellidos" className="h-9" />
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={nuevoEsMenor}
                onChange={(e) => setNuevoEsMenor(e.target.checked)}
                className="size-4 rounded border-border-color bg-bg-surface text-accent" />
              <span className="text-sm text-text-primary">Es menor de edad</span>
            </label>
            <Input type="number" min={0} max={120} value={nuevoEdad}
              onChange={(e) => setNuevoEdad(e.target.value)}
              placeholder={nuevoEsMenor ? 'Edad *' : 'Edad (opcional)'}
              className="h-9 w-32" />
            <Button type="button" variant="outline" size="sm" onClick={agregarAcompanante}>
              <UserPlus className="size-3.5" />Agregar
            </Button>
          </div>
        </div>
      </div>

      {/* Cálculo de precio */}
      <div className="bg-accent/5 border border-accent/30 rounded-md p-4 space-y-1">
        <p className="text-xs text-text-muted">{precio.detalle}</p>
        <div className="flex justify-between text-sm pt-1">
          <span className="text-text-secondary">Subtotal</span>
          <span className="text-text-primary">S/ {precio.subtotal.toFixed(2)}</span>
        </div>
        {precio.descuento > 0 && (
          <div className="flex justify-between text-sm">
            <span className="text-text-secondary">Descuento cliente frecuente</span>
            <span className="text-success">- S/ {precio.descuento.toFixed(2)}</span>
          </div>
        )}
        <div className="flex justify-between text-base font-semibold pt-2 border-t border-accent/20">
          <span className="text-text-primary">Total</span>
          <span className="text-accent">S/ {precio.total.toFixed(2)}</span>
        </div>
      </div>

      {/* Pago */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="metodo">Método de pago</Label>
          <select
            id="metodo"
            value={metodoPago}
            onChange={(e) => setMetodoPago(e.target.value as MetodoPago)}
            className="w-full h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary mt-1"
          >
            <option value="efectivo">Efectivo</option>
            <option value="tarjeta">Tarjeta</option>
            <option value="yape">Yape</option>
            <option value="plin">Plin</option>
            <option value="transferencia">Transferencia</option>
            <option value="online">Online</option>
          </select>
        </div>
        <div>
          <Label htmlFor="pagado">Monto pagado ahora</Label>
          <Input
            id="pagado"
            type="number"
            min={0}
            step="0.01"
            value={montoPagado}
            onChange={(e) => setMontoPagado(Number(e.target.value))}
            className="mt-1"
          />
        </div>
      </div>

      {/* Notas */}
      <div>
        <Label htmlFor="notas">Notas (opcional)</Label>
        <textarea
          id="notas"
          value={notas}
          onChange={(e) => setNotas(e.target.value)}
          rows={2}
          placeholder="Ej: Cliente pidió toallas extra, prefiere check-out tarde..."
          className="w-full mt-1 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none"
        />
      </div>
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between text-sm gap-2">
      <span className="text-text-secondary shrink-0">{label}</span>
      <span className="text-text-primary text-right">{value}</span>
    </div>
  );
}

// ============================================================================
// Helpers
// ============================================================================

function getDefaultCheckIn(): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0); // 12pm hoy
  return toLocalDateTimeString(d);
}

function getDefaultCheckOut(): string {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(11, 0, 0, 0); // 11am mañana
  return toLocalDateTimeString(d);
}

function sumarDias(fechaISO: string, dias: number): string {
  const d = new Date(`${fechaISO}T00:00:00`);
  d.setDate(d.getDate() + dias);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toLocalDateTimeString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDateTime(s: string): string {
  if (!s) return '';
  return new Date(s).toLocaleString('es-PE', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
