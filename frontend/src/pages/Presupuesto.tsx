// ============================================================================
// Presupuesto.tsx — Presupuesto / Gastos mensuales
// UBICACIÓN: frontend/src/pages/Presupuesto.tsx
// ============================================================================

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  LayoutGrid,
  ListChecks,
  Target,
  Plus,
  Trash2,
  AlertTriangle,
  Loader2,
  Download,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Label } from '../components/ui/Label';
import { Input } from '../components/ui/Input';
import { cn } from '../lib/cn';
import { formatFechaLocal } from '../lib/fecha';

// ----------------------------------------------------------------------------
// Tipos
// ----------------------------------------------------------------------------

interface CategoriaPresupuesto {
  id: number;
  nombre: string;
  orden: number;
  activo: 0 | 1;
}

interface ResumenCategoria {
  categoria_id: number;
  nombre: string;
  orden: number;
  presupuestado: number;
  gastado: number;
  disponible: number;
}

interface Gasto {
  id: number;
  categoria_id: number;
  categoria_nombre: string;
  concepto: string;
  monto: number;
  fecha: string;
  registrado_por: number | null;
}

// ----------------------------------------------------------------------------
// Utilidades
// ----------------------------------------------------------------------------

function formatSoles(n: number) {
  return `S/ ${n.toFixed(2)}`;
}

function mesActualISO() {
  return formatFechaLocal(new Date()).slice(0, 7);
}

function mesLegible(mesAnio: string) {
  const [anio, mes] = mesAnio.split('-').map(Number);
  return new Date(anio, mes - 1, 1).toLocaleDateString('es-PE', { month: 'long', year: 'numeric' });
}

type Nivel = 'success' | 'warning' | 'danger' | 'neutral';

function nivelPorUso(presupuestado: number, gastado: number): Nivel {
  if (presupuestado <= 0) return 'neutral';
  const pct = gastado / presupuestado;
  if (pct >= 1) return 'danger';
  if (pct >= 0.8) return 'warning';
  return 'success';
}

const BARRA_COLOR: Record<Nivel, string> = {
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  neutral: 'bg-bg-elevated',
};

const TEXTO_COLOR: Record<Nivel, string> = {
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-danger',
  neutral: 'text-text-muted',
};

function errorMessage(err: unknown, fallback: string) {
  if (err instanceof ApiError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

// ----------------------------------------------------------------------------
// Componente principal
// ----------------------------------------------------------------------------

type Tab = 'resumen' | 'gastos';

interface ServicioPago {
  nombre: string;
  dia_del_mes: number;
  monto_estimado: number | null;
  pagado_este_mes: 0 | 1;
  monto_pagado: number | null;
}

export default function PresupuestoPage() {
  const [tab, setTab] = useState<Tab>('resumen');
  const [mes, setMes] = useState(mesActualISO());
  const [generandoPdf, setGenerandoPdf] = useState(false);

  // Reporte mensual descargable: presupuesto vs gastado, gastos del mes y
  // estado de los servicios recurrentes (luz, agua, internet...).
  async function descargarReporte() {
    setGenerandoPdf(true);
    try {
      const [resumen, gastos, servicios] = await Promise.all([
        api.get<ResumenCategoria[]>(`/presupuesto/resumen?mes=${mes}`),
        api.get<Gasto[]>(`/presupuesto/gastos?mes=${mes}`),
        api.get<ServicioPago[]>('/compras-insumos/pagos').catch(() => [] as ServicioPago[]),
      ]);

      const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      doc.setFillColor(30, 30, 40);
      doc.rect(0, 0, 210, 24, 'F');
      doc.setTextColor(255, 165, 0);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.text('REPORTE MENSUAL DE GASTOS Y PRESUPUESTO', 14, 12);
      doc.setFontSize(9);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(180, 180, 180);
      doc.text(`${mesLegible(mes)} · Generado: ${new Date().toLocaleString('es-PE')}`, 14, 19);

      const totalPresupuestado = resumen.reduce((s, r) => s + Number(r.presupuestado), 0);
      const totalGastado = resumen.reduce((s, r) => s + Number(r.gastado), 0);

      autoTable(doc, {
        startY: 30,
        head: [['Categoría', 'Presupuestado', 'Gastado', 'Disponible']],
        body: resumen.map((r) => [
          r.nombre,
          formatSoles(Number(r.presupuestado)),
          formatSoles(Number(r.gastado)),
          formatSoles(Number(r.disponible)),
        ]),
        foot: [['TOTAL', formatSoles(totalPresupuestado), formatSoles(totalGastado), formatSoles(totalPresupuestado - totalGastado)]],
        theme: 'striped',
        headStyles: { fillColor: [30, 30, 40], textColor: [255, 165, 0] },
        footStyles: { fillColor: [30, 30, 40], textColor: [255, 165, 0] },
        styles: { fontSize: 9 },
        columnStyles: { 1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' } },
      });

      const tras = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
      autoTable(doc, {
        startY: tras + 8,
        head: [['Fecha', 'Categoría', 'Concepto', 'Monto']],
        body: gastos.length > 0
          ? gastos.map((g) => [g.fecha, g.categoria_nombre, g.concepto, formatSoles(Number(g.monto))])
          : [['—', '—', 'Sin gastos registrados este mes', '—']],
        theme: 'striped',
        headStyles: { fillColor: [30, 30, 40], textColor: [255, 165, 0] },
        styles: { fontSize: 8.5 },
        columnStyles: { 3: { halign: 'right' } },
      });

      if (servicios.length > 0) {
        const tras2 = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;
        autoTable(doc, {
          startY: tras2 + 8,
          head: [['Servicio', 'Día de pago', 'Monto estimado', 'Estado (mes actual)', 'Pagado']],
          body: servicios.map((s) => [
            s.nombre,
            String(s.dia_del_mes),
            s.monto_estimado != null ? formatSoles(Number(s.monto_estimado)) : '—',
            s.pagado_este_mes ? 'Pagado' : 'Pendiente',
            s.monto_pagado != null ? formatSoles(Number(s.monto_pagado)) : '—',
          ]),
          theme: 'striped',
          headStyles: { fillColor: [30, 30, 40], textColor: [255, 165, 0] },
          styles: { fontSize: 8.5 },
        });
      }

      doc.save(`reporte_gastos_${mes}.pdf`);
      toast.success('Reporte descargado');
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo generar el reporte'));
    } finally {
      setGenerandoPdf(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      <Header
        title="Presupuesto"
        description="Metas de inversión y gastos reales por categoría"
        actions={
          <Button variant="outline" onClick={descargarReporte} isLoading={generandoPdf}>
            <Download className="size-4" />
            Reporte PDF
          </Button>
        }
      />

      <div className="p-4 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex gap-1 border-b border-border-color">
            <TabButton active={tab === 'resumen'} onClick={() => setTab('resumen')} icon={LayoutGrid}>
              Resumen
            </TabButton>
            <TabButton active={tab === 'gastos'} onClick={() => setTab('gastos')} icon={ListChecks}>
              Gastos registrados
            </TabButton>
          </div>

          <div className="flex items-center gap-2">
            <Label htmlFor="mes-selector" className="mb-0">
              Mes
            </Label>
            <input
              id="mes-selector"
              type="month"
              value={mes}
              onChange={(e) => setMes(e.target.value)}
              className="h-9 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
            />
          </div>
        </div>

        {tab === 'resumen' ? <Resumen mes={mes} /> : <GastosRegistrados mes={mes} />}
      </div>
    </div>
  );
}

function TabButton({
  active,
  onClick,
  icon: Icon,
  children,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof LayoutGrid;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors',
        active
          ? 'border-accent text-accent'
          : 'border-transparent text-text-secondary hover:text-text-primary'
      )}
    >
      <Icon className="size-4" />
      {children}
    </button>
  );
}

function Loading() {
  return (
    <div className="flex items-center justify-center py-16 text-text-secondary">
      <Loader2 className="size-6 animate-spin" />
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <Card className="border-danger/30 bg-danger/5">
      <CardContent className="flex items-center gap-2 py-4 text-sm text-danger">
        <AlertTriangle className="size-4 shrink-0" />
        {message}
      </CardContent>
    </Card>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <Card>
      <CardContent className="flex flex-col items-center gap-2 py-10 text-center">
        <AlertTriangle className="size-5 text-warning" />
        <p className="text-sm text-text-secondary">{text}</p>
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------------------
// TAB 1 — Resumen (presupuestado vs. gastado por categoría)
// ----------------------------------------------------------------------------

function Resumen({ mes }: { mes: string }) {
  const { data: resumen, loading, error, refetch } = useApi(
    () => api.get<ResumenCategoria[]>(`/presupuesto/resumen?mes=${mes}`),
    { immediate: true, deps: [mes] }
  );
  const [modalMeta, setModalMeta] = useState<ResumenCategoria | null>(null);
  const [busy, setBusy] = useState(false);

  async function guardarMeta(categoriaId: number, monto: number) {
    setBusy(true);
    try {
      await api.post('/presupuesto/metas', {
        categoria_id: categoriaId,
        mes_anio: mes,
        monto_objetivo: monto,
      });
      toast.success('Meta actualizada');
      setModalMeta(null);
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo guardar la meta'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;

  const filas = resumen ?? [];
  const totalPresupuestado = filas.reduce((s, f) => s + Number(f.presupuestado), 0);
  const totalGastado = filas.reduce((s, f) => s + Number(f.gastado), 0);

  return (
    <div>
      <Card className="mb-4">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-4">
          <div>
            <p className="text-xs text-text-muted capitalize">{mesLegible(mes)}</p>
            <p className="text-lg font-semibold text-text-primary">
              {formatSoles(totalGastado)}{' '}
              <span className="text-sm font-normal text-text-muted">de {formatSoles(totalPresupuestado)} presupuestado</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-text-muted">Disponible total</p>
            <p className={cn('text-lg font-semibold', totalPresupuestado - totalGastado < 0 ? 'text-danger' : 'text-success')}>
              {formatSoles(totalPresupuestado - totalGastado)}
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-3">
        {filas.map((f) => {
          const presupuestado = Number(f.presupuestado);
          const gastado = Number(f.gastado);
          const disponible = Number(f.disponible);
          const nivel = nivelPorUso(presupuestado, gastado);
          const pct = presupuestado > 0 ? Math.min((gastado / presupuestado) * 100, 100) : 0;

          return (
            <Card key={f.categoria_id}>
              <CardContent className="py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-2">
                  <p className="font-semibold text-text-primary truncate">{f.nombre}</p>
                  <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 min-w-0">
                    <span className={cn('text-xs font-medium', TEXTO_COLOR[nivel])}>
                      {presupuestado > 0
                        ? `${formatSoles(gastado)} / ${formatSoles(presupuestado)}`
                        : 'Sin meta este mes'}
                    </span>
                    <Button size="sm" variant="outline" onClick={() => setModalMeta(f)}>
                      <Target className="size-3.5" />
                      Meta
                    </Button>
                  </div>
                </div>

                {presupuestado > 0 && (
                  <>
                    <div className="h-2 rounded-full bg-bg-elevated overflow-hidden">
                      <div
                        className={cn('h-full rounded-full transition-all', BARRA_COLOR[nivel])}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <p className={cn('text-xs mt-1', disponible < 0 ? 'text-danger' : 'text-text-muted')}>
                      {disponible < 0
                        ? `Excedido en ${formatSoles(Math.abs(disponible))}`
                        : `Disponible: ${formatSoles(disponible)}`}
                    </p>
                  </>
                )}
              </CardContent>
            </Card>
          );
        })}

        {filas.length === 0 && <EmptyState text="No hay categorías de presupuesto activas." />}
      </div>

      {modalMeta && (
        <ModalMeta
          categoria={modalMeta}
          busy={busy}
          onCancel={() => setModalMeta(null)}
          onConfirm={(monto) => guardarMeta(modalMeta.categoria_id, monto)}
        />
      )}
    </div>
  );
}

function ModalMeta({
  categoria,
  busy,
  onCancel,
  onConfirm,
}: {
  categoria: ResumenCategoria;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (monto: number) => void;
}) {
  const [monto, setMonto] = useState(
    categoria.presupuestado > 0 ? categoria.presupuestado.toString() : ''
  );
  const valido = monto !== '' && Number(monto) >= 0;

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-5">
          <h3 className="text-base font-semibold text-text-primary mb-1">
            Meta de inversión — {categoria.nombre}
          </h3>
          <p className="text-xs text-text-muted mb-4">
            Cuánto planea invertir Gerencia en esta categoría este mes.
          </p>

          <Label htmlFor="monto-meta">Monto objetivo (S/)</Label>
          <Input
            id="monto-meta"
            type="number"
            min={0}
            step="0.01"
            value={monto}
            onChange={(e) => setMonto(e.target.value)}
            placeholder="0.00"
            className="mt-1 mb-4"
          />

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onCancel} disabled={busy}>
              Cancelar
            </Button>
            <Button disabled={!valido} isLoading={busy} onClick={() => onConfirm(Number(monto))}>
              Guardar meta
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ----------------------------------------------------------------------------
// TAB 2 — Gastos registrados
// ----------------------------------------------------------------------------

function GastosRegistrados({ mes }: { mes: string }) {
  const { data: gastos, loading, error, refetch } = useApi(
    () => api.get<Gasto[]>(`/presupuesto/gastos?mes=${mes}`),
    { immediate: true, deps: [mes] }
  );
  const { data: categorias } = useApi(() => api.get<CategoriaPresupuesto[]>('/presupuesto/categorias'));
  const [modalNuevo, setModalNuevo] = useState(false);
  const [busyDelete, setBusyDelete] = useState<number | null>(null);
  const [busyNuevo, setBusyNuevo] = useState(false);

  async function eliminarGasto(id: number) {
    setBusyDelete(id);
    try {
      await api.delete(`/presupuesto/gastos/${id}`);
      toast.success('Gasto eliminado');
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo eliminar el gasto'));
    } finally {
      setBusyDelete(null);
    }
  }

  async function crearGasto(payload: { categoria_id: number; concepto: string; monto: number; fecha: string }) {
    setBusyNuevo(true);
    try {
      await api.post('/presupuesto/gastos', payload);
      toast.success('Gasto registrado');
      setModalNuevo(false);
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, 'No se pudo registrar el gasto'));
    } finally {
      setBusyNuevo(false);
    }
  }

  if (loading) return <Loading />;
  if (error) return <ErrorState message={error} />;

  const lista = gastos ?? [];

  return (
    <div>
      <div className="flex justify-end mb-3">
        <Button size="sm" onClick={() => setModalNuevo(true)} disabled={!categorias || categorias.length === 0}>
          <Plus className="size-4" />
          Registrar gasto
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-2">
        {lista.map((g) => (
          <Card key={g.id}>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-text-primary truncate">{g.concepto}</p>
                <p className="text-xs text-text-muted">
                  {g.categoria_nombre} · {new Date(g.fecha + 'T00:00:00').toLocaleDateString('es-PE')}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-end gap-2 sm:gap-3 min-w-0">
                <span className="text-sm font-medium text-text-primary tabular-nums">{formatSoles(Number(g.monto))}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => eliminarGasto(g.id)}
                  isLoading={busyDelete === g.id}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        {lista.length === 0 && <EmptyState text="No hay gastos registrados este mes." />}
      </div>

      {modalNuevo && categorias && (
        <ModalNuevoGasto
          categorias={categorias}
          mesDefault={mes}
          busy={busyNuevo}
          onCancel={() => setModalNuevo(false)}
          onConfirm={crearGasto}
        />
      )}
    </div>
  );
}

function ModalNuevoGasto({
  categorias,
  mesDefault,
  busy,
  onCancel,
  onConfirm,
}: {
  categorias: CategoriaPresupuesto[];
  mesDefault: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: (payload: { categoria_id: number; concepto: string; monto: number; fecha: string }) => void;
}) {
  const hoy = useMemo(() => {
    const t = new Date();
    const hoyISO = formatFechaLocal(t);
    // si el mes seleccionado no es el actual, usa el día 1 de ese mes como default
    return hoyISO.slice(0, 7) === mesDefault ? hoyISO : `${mesDefault}-01`;
  }, [mesDefault]);

  const [categoriaId, setCategoriaId] = useState<number>(categorias[0]?.id ?? 0);
  const [concepto, setConcepto] = useState('');
  const [monto, setMonto] = useState('');
  const [fecha, setFecha] = useState(hoy);

  const valido = categoriaId > 0 && concepto.trim().length > 0 && Number(monto) > 0 && fecha !== '';

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-sm">
        <CardContent className="p-5">
          <h3 className="text-base font-semibold text-text-primary mb-4">Registrar gasto</h3>

          <div className="grid gap-3 mb-4">
            <div>
              <Label htmlFor="categoria-gasto">Categoría</Label>
              <select
                id="categoria-gasto"
                value={categoriaId}
                onChange={(e) => setCategoriaId(Number(e.target.value))}
                className="mt-1 w-full h-9 px-3 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary"
              >
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <Label htmlFor="concepto-gasto">Concepto</Label>
              <Input
                id="concepto-gasto"
                value={concepto}
                onChange={(e) => setConcepto(e.target.value)}
                placeholder="Ej. Recibo de luz"
                className="mt-1"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="monto-gasto">Monto (S/)</Label>
                <Input
                  id="monto-gasto"
                  type="number"
                  min={0.01}
                  step="0.01"
                  value={monto}
                  onChange={(e) => setMonto(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="fecha-gasto">Fecha</Label>
                <Input
                  id="fecha-gasto"
                  type="date"
                  value={fecha}
                  onChange={(e) => setFecha(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onCancel} disabled={busy}>
              Cancelar
            </Button>
            <Button
              disabled={!valido}
              isLoading={busy}
              onClick={() =>
                onConfirm({
                  categoria_id: categoriaId,
                  concepto: concepto.trim(),
                  monto: Number(monto),
                  fecha,
                })
              }
            >
              Guardar gasto
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
