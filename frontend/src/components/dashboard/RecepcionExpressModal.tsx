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
} from 'lucide-react';
import { Modal } from '../dialogs/Modal';
import { Input } from '../ui/Input';
import { Label } from '../ui/Label';
import { Button } from '../ui/Button';
import { useDebounce } from '../../hooks/useDebounce';
import { useAuth } from '../../context/AuthContext';
import { api, ApiError } from '../../services/api';
import {
  MetodoPagoFields,
  validarMetodoPago,
  type MetodoPagoExt,
} from '../cobros/MetodoPagoFields';
import { TIPO_HABITACION_LABEL } from '../../types';
import type { Habitacion, Cliente, TipoDocumento } from '../../types';
import { cn } from '../../lib/cn';

interface RecepcionExpressModalProps {
  open: boolean;
  habitacion: Habitacion | null;
  onClose: () => void;
  onSaved: () => void;
}

type TipoEstancia = 'por_noche' | 'por_horas';

export function RecepcionExpressModal({
  open,
  habitacion,
  onClose,
  onSaved,
}: RecepcionExpressModalProps) {
  // Cliente
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const debounced = useDebounce(busqueda, 300);
  const [resultados, setResultados] = useState<Cliente[]>([]);
  const [modoNuevo, setModoNuevo] = useState(false);

  // Cliente nuevo
  const [nuevoTipoDoc, setNuevoTipoDoc] = useState<TipoDocumento>('DNI');
  const [nuevoNumeroDoc, setNuevoNumeroDoc] = useState('');
  const [nuevoNombres, setNuevoNombres] = useState('');
  const [nuevoApellidos, setNuevoApellidos] = useState('');
  const [nuevaNacionalidad, setNuevaNacionalidad] = useState('Peruana');
  const [nuevaProcedencia, setNuevaProcedencia] = useState('');
  const [nuevoTelefono, setNuevoTelefono] = useState('');

  // Estancia
  const [tipoEstancia, setTipoEstancia] = useState<TipoEstancia>('por_noche');
  const [noches, setNoches] = useState(1);
  const [horas, setHoras] = useState(6);
  const [precioTotal, setPrecioTotal] = useState(0);
  const [notas, setNotas] = useState('');

  // Pago
  const [metodoPago, setMetodoPago] = useState<MetodoPagoExt>('efectivo');
  const [numeroOperacion, setNumeroOperacion] = useState('');
  const [telefonoPago, setTelefonoPago] = useState('');
  const [pagoConfirmado, setPagoConfirmado] = useState(false); // ← NUEVO

  const [busy, setBusy] = useState(false);

  // Resetear al abrir
  useEffect(() => {
    if (!open) return;
    setCliente(null);
    setBusqueda('');
    setResultados([]);
    setModoNuevo(false);
    setNuevoTipoDoc('DNI');
    setNuevoNumeroDoc('');
    setNuevoNombres('');
    setNuevoApellidos('');
    setNuevaNacionalidad('Peruana');
    setNuevaProcedencia('');
    setNuevoTelefono('');
    setTipoEstancia('por_noche');
    setNoches(1);
    setHoras(6);
    setNotas('');
    setMetodoPago('efectivo');
    setNumeroOperacion('');
    setTelefonoPago('');
    setPagoConfirmado(false); // ← NUEVO

    // Precio inicial = precio_base * 1 noche
    if (habitacion) {
      setPrecioTotal(Number(habitacion.precio_base_noche) || 0);
    }
  }, [open, habitacion]);

  // Recalcular precio al cambiar tipo/cantidad
  useEffect(() => {
    if (!habitacion) return;
    const base = Number(habitacion.precio_base_noche) || 0;
    if (tipoEstancia === 'por_noche') {
      setPrecioTotal(base * noches);
    } else {
      // Por horas: estimación ~50% del precio noche para 6h, ajustable
      const factorHoras = horas / 24;
      setPrecioTotal(Math.round(base * factorHoras * 100) / 100);
    }
  }, [tipoEstancia, noches, horas, habitacion]);

  // Buscar clientes
  useEffect(() => {
    if (!debounced.trim()) {
      setResultados([]);
      return;
    }
    api
      .get<Cliente[]>(`/clientes/buscar?q=${encodeURIComponent(debounced)}`)
      .then((data) => setResultados(data.slice(0, 5)))
      .catch(() => setResultados([]));
  }, [debounced]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!habitacion) return;

    // Validar cliente
    if (!cliente && !modoNuevo) {
      toast.error('Selecciona o registra un cliente');
      return;
    }
    if (modoNuevo) {
      if (!nuevoNumeroDoc.trim() || !nuevoNombres.trim() || !nuevoApellidos.trim()) {
        toast.error('Llena documento, nombres y apellidos del cliente');
        return;
      }
    }
    if (precioTotal <= 0) {
      toast.error('El precio total debe ser mayor a 0');
      return;
    }

    // ← MODIFICADO: ahora pasa confirmado y montoTotal
    const errorMP = validarMetodoPago(metodoPago, numeroOperacion, {
      confirmado: pagoConfirmado,
      montoTotal: precioTotal,
    });
    if (errorMP) {
      toast.error(errorMP);
      return;
    }
    if (metodoPago === 'online') {
      toast.error('Método "online" no aplica para recepción presencial');
      return;
    }

    setBusy(true);
    try {
      const payload: Record<string, unknown> = {
        habitacion_id: habitacion.id,
        tipo_estancia: tipoEstancia,
        noches: tipoEstancia === 'por_noche' ? noches : null,
        horas: tipoEstancia === 'por_horas' ? horas : null,
        precio_total: precioTotal,
        notas: notas.trim() || null,
        metodo_pago: metodoPago,
        numero_operacion: numeroOperacion.trim() || null,
        telefono_pago: telefonoPago.trim() || null,
      };
      if (cliente) {
        payload.cliente_id = cliente.id;
      } else {
        payload.cliente_nuevo = {
          tipo_documento: nuevoTipoDoc,
          numero_documento: nuevoNumeroDoc.trim(),
          nombres: nuevoNombres.trim(),
          apellidos: nuevoApellidos.trim(),
          nacionalidad: nuevaNacionalidad.trim() || 'Peruana',
          procedencia: nuevaProcedencia.trim() || null,
          telefono: nuevoTelefono.trim() || null,
        };
      }

      const resp = await api.post<{ codigo: string; habitacion_numero: string; precio_total: number }>(
        '/reservas/recepcion-express',
        payload
      );

      toast.success(
        `✓ Recepción ${resp.codigo} · Hab. ${resp.habitacion_numero} · S/ ${Number(resp.precio_total).toFixed(2)} cobrado`
      );
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Error');
    } finally {
      setBusy(false);
    }
  }

  if (!habitacion) return null;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`Recepción express - Habitación ${habitacion.numero}`}
      description={`${TIPO_HABITACION_LABEL[habitacion.tipo]} · Piso ${habitacion.piso}`}
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* CLIENTE */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2">
            1. Cliente
          </h3>

          {cliente ? (
            <div className="p-3 bg-success/10 border border-success/40 rounded-md flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CheckCircle className="size-4 text-success" />
                <div>
                  <p className="text-sm font-medium text-text-primary">
                    {cliente.nombres} {cliente.apellidos}
                  </p>
                  <p className="text-xs text-text-secondary">
                    {cliente.tipo_documento}: {cliente.numero_documento}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setCliente(null)}
              >
                Cambiar
              </Button>
            </div>
          ) : modoNuevo ? (
            <div className="space-y-2 p-3 bg-bg-elevated rounded-md">
              <div className="flex justify-between items-center mb-2">
                <p className="text-xs text-text-secondary">
                  Datos del cliente nuevo
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setModoNuevo(false)}
                >
                  Buscar existente
                </Button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={nuevoTipoDoc}
                  onChange={(e) => setNuevoTipoDoc(e.target.value as TipoDocumento)}
                  className="h-9 px-2 rounded-md bg-bg-surface border border-border-color text-text-primary text-sm"
                >
                  <option value="DNI">DNI</option>
                  <option value="CI">CI</option>
                  <option value="Pasaporte">Pasaporte</option>
                  <option value="Otros">Otros</option>
                </select>
                <Input
                  value={nuevoNumeroDoc}
                  onChange={(e) => setNuevoNumeroDoc(e.target.value)}
                  placeholder="N° documento *"
                  className="col-span-2 h-9"
                />
                <Input
                  value={nuevoNombres}
                  onChange={(e) => setNuevoNombres(e.target.value)}
                  placeholder="Nombres *"
                  className="h-9"
                />
                <Input
                  value={nuevoApellidos}
                  onChange={(e) => setNuevoApellidos(e.target.value)}
                  placeholder="Apellidos *"
                  className="col-span-2 h-9"
                />
                <Input
                  value={nuevaNacionalidad}
                  onChange={(e) => setNuevaNacionalidad(e.target.value)}
                  placeholder="Nacionalidad"
                  className="h-9"
                />
                <Input
                  value={nuevaProcedencia}
                  onChange={(e) => setNuevaProcedencia(e.target.value)}
                  placeholder="Procedencia (ciudad)"
                  className="h-9"
                />
                <Input
                  value={nuevoTelefono}
                  onChange={(e) => setNuevoTelefono(e.target.value)}
                  placeholder="Teléfono"
                  className="h-9"
                />
              </div>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar por DNI o nombre..."
                  className="pl-9"
                />
              </div>
              {resultados.length > 0 && (
                <div className="mt-1 bg-bg-surface border border-border-color rounded-md max-h-40 overflow-y-auto">
                  {resultados.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setCliente(c);
                        setBusqueda('');
                        setResultados([]);
                      }}
                      className="w-full text-left px-3 py-2 hover:bg-bg-elevated text-sm border-b border-border-color/40 last:border-0"
                    >
                      <span className="text-text-primary">
                        {c.nombres} {c.apellidos}
                      </span>
                      <span className="text-text-muted text-xs ml-2">
                        {c.tipo_documento} {c.numero_documento}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModoNuevo(true)}
                className="mt-2"
              >
                <UserPlus className="size-3.5" />
                Cliente nuevo (no está registrado)
              </Button>
            </>
          )}
        </div>

        {/* ESTANCIA */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2">
            2. Tipo de estancia
          </h3>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setTipoEstancia('por_noche')}
              className={cn(
                'p-3 rounded-md border text-left transition',
                tipoEstancia === 'por_noche'
                  ? 'bg-accent/10 border-accent/50'
                  : 'bg-bg-elevated border-border-color hover:border-accent/30'
              )}
            >
              <div className="flex items-center gap-2 mb-1">
                <Calendar className="size-4 text-accent" />
                <span className="text-sm font-medium text-text-primary">Por noche</span>
              </div>
              <p className="text-xs text-text-secondary">Estancia tradicional con check-out al día siguiente</p>
            </button>
            <button
              type="button"
              onClick={() => setTipoEstancia('por_horas')}
              className={cn(
                'p-3 rounded-md border text-left transition',
                tipoEstancia === 'por_horas'
                  ? 'bg-accent/10 border-accent/50'
                  : 'bg-bg-elevated border-border-color hover:border-accent/30'
              )}
            >
              <div className="flex items-center gap-2 mb-1">
                <Clock className="size-4 text-accent" />
                <span className="text-sm font-medium text-text-primary">Por horas</span>
              </div>
              <p className="text-xs text-text-secondary">Estancia corta de N horas</p>
            </button>
          </div>

          <div className="mt-3">
            {tipoEstancia === 'por_noche' ? (
              <div className="flex items-center gap-3">
                <Label htmlFor="noches" className="whitespace-nowrap">Cantidad de noches</Label>
                <Input
                  id="noches"
                  type="number"
                  min={1}
                  max={30}
                  value={noches}
                  onChange={(e) => setNoches(Math.max(1, Number(e.target.value)))}
                  className="w-24"
                />
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <Label htmlFor="horas" className="whitespace-nowrap">Cantidad de horas</Label>
                <Input
                  id="horas"
                  type="number"
                  min={1}
                  max={23}
                  value={horas}
                  onChange={(e) => setHoras(Math.max(1, Number(e.target.value)))}
                  className="w-24"
                />
              </div>
            )}
          </div>
        </div>

        {/* PRECIO */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2">
            3. Precio total
          </h3>
          <div className="flex items-center gap-3 p-3 bg-accent/5 border border-accent/30 rounded-md">
            <Label htmlFor="precio" className="whitespace-nowrap">Total S/</Label>
            <Input
              id="precio"
              type="number"
              min={0}
              step="0.01"
              value={precioTotal}
              onChange={(e) => setPrecioTotal(Number(e.target.value))}
              className="text-lg font-semibold text-accent tabular-nums"
            />
            <span className="text-xs text-text-muted whitespace-nowrap">
              base: S/ {Number(habitacion.precio_base_noche).toFixed(2)}/noche
            </span>
          </div>
        </div>

        {/* PAGO */}
        <div>
          <h3 className="text-sm font-semibold text-text-primary mb-2">
            4. Pago 100% al ingresar
          </h3>
          <MetodoPagoFields
            metodo={metodoPago}
            onMetodoChange={setMetodoPago}
            numeroOperacion={numeroOperacion}
            onNumeroOperacionChange={setNumeroOperacion}
            telefonoPago={telefonoPago}
            onTelefonoPagoChange={setTelefonoPago}
            montoTotal={precioTotal}
            onConfirmadoChange={setPagoConfirmado}
            incluirOnline={false}
            idPrefix="recep"
          />
        </div>

        {/* Notas */}
        <div>
          <Label htmlFor="notas">Notas (opcional)</Label>
          <textarea
            id="notas"
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
            rows={2}
            placeholder="Ej: Cliente pidió cama extra"
            className="w-full mt-1 px-3 py-2 rounded-md bg-bg-elevated border border-border-color text-text-primary placeholder:text-text-muted focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent resize-none"
          />
        </div>

        {/* TOTAL DESTACADO */}
        <div className="bg-accent/5 border border-accent/40 rounded-md p-3 flex justify-between items-center">
          <div>
            <p className="text-xs text-text-secondary">Total a cobrar AHORA</p>
            <p className="text-[10px] text-text-muted">vía {metodoPago}</p>
          </div>
          <span className="text-2xl font-bold text-accent tabular-nums">
            S/ {precioTotal.toFixed(2)}
          </span>
        </div>

        {/* Botones */}
        <div className="flex justify-end gap-2 pt-2 border-t border-border-color">
          <Button type="button" variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button type="submit" isLoading={busy}>
            <Receipt className="size-4" />
            Registrar y cobrar S/ {precioTotal.toFixed(2)}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
