import { useEffect, useState, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { Plus, Calendar, Search, Loader2, Download, List, CalendarDays, ListChecks, ArrowRight, type LucideIcon } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useApi } from '../hooks/useApi';
import { api } from '../services/api';
import { useSocket } from '../context/SocketContext';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card, CardContent } from '../components/ui/Card';
import { NuevaReservaModal } from '../components/reservas/NuevaReservaModal';
import { ReservaDetailModal } from '../components/reservas/ReservaDetailModal';
import { ReservasCalendario } from '../components/reservas/ReservasCalendario';
import { ESTADO_PASTEL, ESTADO_ICONO } from '../components/reservas/estadoReservaUi';
import {
  ESTADO_PAGO_LABEL,
  ESTADO_RESERVA_LABEL,
  TIPO_HABITACION_LABEL,
} from '../types';
import { cn } from '../lib/cn';
import { hoyLocal } from '../lib/fecha';
import type { Reserva, EstadoReserva, EstadoPago } from '../types';

type FiltroEstado = 'todas' | 'activa' | 'fecha_abierta' | 'check_out' | 'cancelada' | 'no_show';

export default function ReservasPage() {
  const { data, loading, error, refetch } = useApi<Reserva[]>(() =>
    api.get('/reservas')
  );
  const { on } = useSocket();

  const [params] = useSearchParams();
  const ESTADOS_URL: FiltroEstado[] = ['todas', 'activa', 'fecha_abierta', 'check_out', 'cancelada', 'no_show'];
  const estadoUrl = params.get('estado') as FiltroEstado | null;
  const [filtro, setFiltro] = useState<FiltroEstado>(estadoUrl && ESTADOS_URL.includes(estadoUrl) ? estadoUrl : 'activa');
  const [busqueda, setBusqueda] = useState('');
  const [creando, setCreando] = useState(false);
  const [seleccionada, setSeleccionada] = useState<Reserva | null>(null);
  const [vista, setVista] = useState<'lista' | 'calendario'>(params.get('vista') === 'calendario' ? 'calendario' : 'lista');

  // Tiempo real: nuevas reservas
  useEffect(() => {
    const off = on('reserva:creada', () => refetch());
    return () => off();
  }, [on, refetch]);

  // Conteo por estado (para los contadores que sirven de filtro)
  const conteo = useMemo(() => {
    const c: Record<string, number> = { todas: data?.length ?? 0 };
    for (const r of data ?? []) c[r.estado] = (c[r.estado] ?? 0) + 1;
    return c;
  }, [data]);

  // Filtrado
  const reservasFiltradas = useMemo(() => {
    if (!data) return [];
    return data.filter((r) => {
      if (filtro !== 'todas' && r.estado !== filtro) return false;
      if (busqueda) {
        const b = busqueda.trim().toLowerCase();
        const match =
          r.codigo.toLowerCase().includes(b) ||
          r.cliente_nombre.toLowerCase().includes(b) ||
          r.habitacion_numero.includes(b) ||
          r.cliente_documento.toLowerCase().includes(b);
        if (!match) return false;
      }
      return true;
    });
  }, [data, filtro, busqueda]);

  function exportarPDF() {
    if (reservasFiltradas.length === 0) {
      toast.error('No hay reservas para exportar');
      return;
    }

    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const ahora = new Date().toLocaleString('es-PE');
    const filtroTexto = filtro === 'todas' ? 'Todas' : ESTADO_RESERVA_LABEL[filtro as EstadoReserva] ?? filtro;

    doc.setFillColor(30, 30, 40);
    doc.rect(0, 0, 297, 22, 'F');
    doc.setTextColor(255, 165, 0);
    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('REPORTE DE RESERVAS', 14, 12);
    doc.setFontSize(9);
    doc.setTextColor(180, 180, 180);
    doc.setFont('helvetica', 'normal');
    doc.text(`Filtro: ${filtroTexto} · Generado: ${ahora}`, 14, 18);

    doc.setTextColor(255, 165, 0);
    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text(`${reservasFiltradas.length} reserva${reservasFiltradas.length !== 1 ? 's' : ''}`, 283, 14, { align: 'right' });

    autoTable(doc, {
      startY: 28,
      head: [['Código', 'Cliente', 'Documento', 'Habitación', 'Check-in', 'Check-out', 'Tipo', 'Estado', 'Pago', 'Total S/']],
      body: reservasFiltradas.map((r) => [
        r.codigo,
        r.cliente_nombre,
        r.cliente_documento,
        `${r.habitacion_numero} · ${TIPO_HABITACION_LABEL[r.habitacion_tipo]}`,
        new Date(r.fecha_check_in).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }),
        r.fecha_check_out ? new Date(r.fecha_check_out).toLocaleString('es-PE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—',
        r.tipo_estancia === 'por_noche' ? `${r.noches ?? 0} noche(s)` : r.tipo_estancia === 'por_horas' ? `${r.horas ?? 0} hora(s)` : 'Fecha abierta',
        ESTADO_RESERVA_LABEL[r.estado],
        ESTADO_PAGO_LABEL[r.estado_pago],
        `S/ ${Number(r.precio_total).toFixed(2)}`,
      ]),
      theme: 'striped',
      headStyles: { fillColor: [30, 30, 40], textColor: [255, 165, 0], fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { fontSize: 7.5, textColor: [40, 40, 50] },
      alternateRowStyles: { fillColor: [248, 248, 252] },
      margin: { left: 14, right: 14 },
    });

    doc.save(`reservas_${filtro}_${hoyLocal()}.pdf`);
    toast.success(`${reservasFiltradas.length} reservas exportadas`);
  }

  return (
    <>
      <Header
        title="Reservas"
        description={`${data?.length ?? 0} reservas en total`}
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={exportarPDF} disabled={reservasFiltradas.length === 0}>
              <Download className="size-4" />
              Exportar PDF
            </Button>
            <Button onClick={() => setCreando(true)}>
              <Plus className="size-4" />
              Nueva reserva
            </Button>
          </div>
        }
      />

      <div className="flex-1 p-4 md:p-8 space-y-4">
        {/* Contadores por estado: también sirven de filtro */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3" role="group" aria-label="Filtrar por estado">
          <ContadorEstado
            activo={filtro === 'todas'}
            onClick={() => setFiltro('todas')}
            etiqueta="Todas"
            valor={conteo.todas}
            icono={ListChecks}
            caja="bg-accent/10 border-accent/25"
            iconoClase="bg-accent/15 text-accent"
          />
          {(['activa', 'fecha_abierta', 'check_out', 'cancelada', 'no_show'] as EstadoReserva[]).map((e) => (
            <ContadorEstado
              key={e}
              activo={filtro === e}
              onClick={() => setFiltro(e)}
              etiqueta={ESTADO_FILTRO_LABEL[e]}
              valor={conteo[e] ?? 0}
              icono={ESTADO_ICONO[e]}
              caja={ESTADO_PASTEL[e].caja}
              iconoClase={ESTADO_PASTEL[e].icono}
            />
          ))}
        </div>

        {/* Búsqueda y tipo de vista */}
        <div className="flex gap-3 flex-wrap items-center">
          <div className="relative flex-1 min-w-[260px]">
            <Search className="size-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" aria-hidden />
            <Input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar por código, cliente, habitación..."
              className="pl-9 rounded-xl"
              aria-label="Buscar reservas"
            />
          </div>
          <div className="flex gap-1 p-1 rounded-xl bg-bg-elevated border border-border-color shrink-0" role="group" aria-label="Tipo de vista">
            <button
              type="button"
              onClick={() => setVista('lista')}
              aria-pressed={vista === 'lista'}
              className={cn('flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition',
                vista === 'lista' ? 'bg-accent text-text-inverse shadow-sm' : 'text-text-secondary hover:text-text-primary')}
            >
              <List className="size-4" />Lista
            </button>
            <button
              type="button"
              onClick={() => setVista('calendario')}
              aria-pressed={vista === 'calendario'}
              className={cn('flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-sm font-medium transition',
                vista === 'calendario' ? 'bg-accent text-text-inverse shadow-sm' : 'text-text-secondary hover:text-text-primary')}
            >
              <CalendarDays className="size-4" />Calendario
            </button>
          </div>
        </div>

        {/* Loading */}
        {loading && (
          <div className="flex justify-center py-12">
            <Loader2 className="size-6 text-accent animate-spin" />
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
            Error: {error}
          </div>
        )}

        {/* Vacío */}
        {!loading && reservasFiltradas.length === 0 && !error && (
          <Card>
            <CardContent className="p-12 text-center">
              <div className="size-16 rounded-full bg-bg-elevated flex items-center justify-center mx-auto mb-3">
                <Calendar className="size-8 text-text-muted" />
              </div>
              <p className="text-text-primary font-medium">
                {data && data.length === 0
                  ? 'No hay reservas todavía'
                  : 'No se encontraron reservas'}
              </p>
              {data && data.length === 0 && (
                <Button onClick={() => setCreando(true)} className="mt-4">
                  <Plus className="size-4" />
                  Crear primera reserva
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {/* Lista */}
        {!loading && reservasFiltradas.length > 0 && vista === 'lista' && (
          <div className="grid gap-3 xl:grid-cols-2">
            {reservasFiltradas.map((r) => (
              <ReservaListItem
                key={r.id}
                reserva={r}
                onClick={() => setSeleccionada(r)}
              />
            ))}
          </div>
        )}

        {/* Calendario */}
        {!loading && reservasFiltradas.length > 0 && vista === 'calendario' && (
          <ReservasCalendario reservas={reservasFiltradas} onSeleccionar={setSeleccionada} />
        )}
      </div>

      {/* Modales */}
      <NuevaReservaModal
        open={creando}
        onClose={() => setCreando(false)}
        onCreated={() => {
          setCreando(false);
          refetch();
        }}
      />
      <ReservaDetailModal
        reserva={seleccionada}
        onClose={() => setSeleccionada(null)}
        onCheckOut={() => {
          setSeleccionada(null);
          refetch();
        }}
      />
    </>
  );
}

// ============================================================================
// ContadorEstado: tarjeta pastel con el total; al tocarla filtra la lista
// ============================================================================

const ESTADO_FILTRO_LABEL: Record<EstadoReserva, string> = {
  activa: 'Activas',
  fecha_abierta: 'Fecha abierta',
  check_out: 'Check-out',
  cancelada: 'Canceladas',
  no_show: 'No show',
};

function ContadorEstado({
  activo, onClick, etiqueta, valor, icono: Icono, caja, iconoClase,
}: {
  activo: boolean;
  onClick: () => void;
  etiqueta: string;
  valor: number;
  icono: LucideIcon;
  caja: string;
  iconoClase: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={activo}
      className={cn(
        'group text-left rounded-2xl border p-4 transition focus-visible:outline-2 focus-visible:outline-accent',
        caja,
        activo ? 'ring-2 ring-accent shadow-md' : 'hover:shadow-md hover:-translate-y-0.5'
      )}
    >
      <div className="flex items-center gap-2.5">
        <span className={cn('size-9 rounded-xl flex items-center justify-center shrink-0', iconoClase)}>
          <Icono className="size-[18px]" aria-hidden />
        </span>
        <span className="text-sm font-semibold text-text-secondary">{etiqueta}</span>
      </div>
      <p className="mt-3 text-3xl font-bold text-text-primary tabular-nums leading-none">{valor}</p>
    </button>
  );
}

// ============================================================================
// ReservaListItem
// ============================================================================

const ESTADO_PAGO_PASTEL: Record<EstadoPago, string> = {
  pagado: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
  pendiente: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
  parcial: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
  reembolsado: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
};

function textoEstancia(r: Reserva): string {
  if (r.tipo_estancia === 'por_noche') return `${r.noches ?? 0} noche${(r.noches ?? 0) !== 1 ? 's' : ''}`;
  if (r.tipo_estancia === 'por_horas') return `${r.horas ?? 0} hora${(r.horas ?? 0) !== 1 ? 's' : ''}`;
  return 'Fecha abierta';
}

function ReservaListItem({
  reserva,
  onClick,
}: {
  reserva: Reserva;
  onClick: () => void;
}) {
  const Icono = ESTADO_ICONO[reserva.estado];
  const pastel = ESTADO_PASTEL[reserva.estado];
  return (
    <button
      type="button"
      onClick={onClick}
      className="group w-full text-left bg-bg-surface border border-border-color rounded-2xl p-4 transition hover:border-accent/60 hover:shadow-md focus-visible:outline-2 focus-visible:outline-accent"
    >
      <div className="flex items-center gap-4">
        {/* Habitación: el color indica el estado */}
        <div className={cn('size-14 rounded-xl border flex flex-col items-center justify-center shrink-0', pastel.caja)}>
          <span className="text-lg font-bold leading-none text-text-primary">{reserva.habitacion_numero}</span>
          <span className="text-[9px] uppercase tracking-wide text-text-muted mt-1">Hab.</span>
        </div>

        {/* Info principal */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <p className="font-semibold text-text-primary truncate">{reserva.cliente_nombre}</p>
            <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold', pastel.etiqueta)}>
              <Icono className="size-3" aria-hidden />
              {ESTADO_RESERVA_LABEL[reserva.estado]}
            </span>
          </div>
          <div className="text-xs text-text-secondary mt-1.5 flex items-center gap-x-3 gap-y-0.5 flex-wrap">
            <span className="font-mono text-text-muted">{reserva.codigo}</span>
            <span>{TIPO_HABITACION_LABEL[reserva.habitacion_tipo]}</span>
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="size-3" aria-hidden />
              {formatShortDate(reserva.fecha_check_in)}
              {reserva.fecha_check_out && <> <ArrowRight className="size-3" aria-hidden /> {formatShortDate(reserva.fecha_check_out)}</>}
            </span>
            <span>{textoEstancia(reserva)}</span>
          </div>
        </div>

        {/* Pago */}
        <div className="text-right shrink-0 space-y-1">
          <p className="text-base font-bold text-text-primary tabular-nums">
            S/ {Number(reserva.precio_total).toFixed(2)}
          </p>
          <span className={cn('inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold', ESTADO_PAGO_PASTEL[reserva.estado_pago])}>
            {ESTADO_PAGO_LABEL[reserva.estado_pago]}
          </span>
        </div>
      </div>
    </button>
  );
}

function formatShortDate(s: string): string {
  return new Date(s).toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
  });
}
