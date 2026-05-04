import { useEffect, useState } from 'react';
import {
  BarChart3,
  TrendingUp,
  Calendar,
  DollarSign,
  Loader2,
  Users,
  Star,
  CreditCard,
} from 'lucide-react';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/Card';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { Button } from '../components/ui/Button';
import { METODO_PAGO_LABEL } from '../types';
import type {
  OcupacionDia,
  ReporteIngresos,
  ClienteTop,
  MetodoPago,
} from '../types';
import { cn } from '../lib/cn';

type Periodo = 'hoy' | 'semana' | 'mes' | 'todo' | 'custom';

export default function ReportesPage() {
  const [periodo, setPeriodo] = useState<Periodo>('mes');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');

  const [ocupacion, setOcupacion] = useState<OcupacionDia[]>([]);
  const [ingresos, setIngresos] = useState<ReporteIngresos | null>(null);
  const [topClientes, setTopClientes] = useState<ClienteTop[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Calcular fechas según período
  useEffect(() => {
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().slice(0, 10);
    if (periodo === 'hoy') {
      setDesde(fmt(today));
      setHasta(fmt(today));
    } else if (periodo === 'semana') {
      const start = new Date(today);
      start.setDate(today.getDate() - 7);
      setDesde(fmt(start));
      setHasta(fmt(today));
    } else if (periodo === 'mes') {
      const start = new Date(today);
      start.setDate(today.getDate() - 30);
      setDesde(fmt(start));
      setHasta(fmt(today));
    } else if (periodo === 'todo') {
      setDesde('');
      setHasta('');
    }
  }, [periodo]);

  // Cargar todos los reportes
  useEffect(() => {
    cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desde, hasta]);

  async function cargar() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (desde) params.set('desde', desde);
      if (hasta) params.set('hasta', hasta);
      const q = params.toString() ? '?' + params.toString() : '';

      const [ocup, ing, top] = await Promise.all([
        api.get<OcupacionDia[]>('/reportes/ocupacion' + q),
        api.get<ReporteIngresos>('/reportes/ingresos' + q),
        api.get<ClienteTop[]>('/reportes/clientes-top'),
      ]);
      setOcupacion(ocup);
      setIngresos(ing);
      setTopClientes(top);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setLoading(false);
    }
  }

  // Promedio de ocupación
  const promedioOcupacion =
    ocupacion.length > 0
      ? Math.round(
          ocupacion.reduce((sum, d) => sum + d.tasa_ocupacion, 0) / ocupacion.length
        )
      : 0;

  return (
    <>
      <Header
        title="Reportes"
        description="Métricas de operación, ingresos y rendimiento"
      />

      <div className="flex-1 p-8 space-y-4">
        {/* Selector de período */}
        <Card>
          <CardContent className="p-4 space-y-3">
            <Label>Período</Label>
            <div className="flex gap-2 flex-wrap">
              {(['hoy', 'semana', 'mes', 'todo', 'custom'] as Periodo[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriodo(p)}
                  className={cn(
                    'px-3 py-1.5 rounded-md text-sm font-medium border transition',
                    periodo === p
                      ? 'bg-accent/15 text-accent border-accent/50'
                      : 'bg-bg-elevated text-text-secondary border-border-color hover:text-text-primary'
                  )}
                >
                  {p === 'hoy' && 'Hoy'}
                  {p === 'semana' && 'Última semana'}
                  {p === 'mes' && 'Último mes'}
                  {p === 'todo' && 'Todo'}
                  {p === 'custom' && 'Personalizado'}
                </button>
              ))}
            </div>

            {periodo === 'custom' && (
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div>
                  <Label htmlFor="desde">Desde</Label>
                  <Input
                    id="desde"
                    type="date"
                    value={desde}
                    onChange={(e) => setDesde(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="hasta">Hasta</Label>
                  <Input
                    id="hasta"
                    type="date"
                    value={hasta}
                    onChange={(e) => setHasta(e.target.value)}
                    className="mt-1"
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {loading && (
          <div className="flex justify-center py-12">
            <Loader2 className="size-6 text-accent animate-spin" />
          </div>
        )}

        {error && (
          <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">
            Error: {error}
          </div>
        )}

        {!loading && !error && ingresos && (
          <>
            {/* Resumen general */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <ResumenCard
                label="Ingresos totales"
                value={`S/ ${Number(ingresos.total_general).toFixed(2)}`}
                icon={DollarSign}
                tone="accent"
              />
              <ResumenCard
                label="Reservas"
                value={ingresos.reservas.num_reservas}
                icon={Calendar}
                tone="info"
              />
              <ResumenCard
                label="Ventas productos"
                value={ingresos.ventas.num_ventas}
                icon={TrendingUp}
                tone="success"
              />
              <ResumenCard
                label="Tasa ocupación"
                value={`${promedioOcupacion}%`}
                icon={BarChart3}
                tone="default"
                hint="Promedio del período"
              />
            </div>

            {/* Detalle de ingresos por método de pago */}
            {ingresos.por_metodo.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <CreditCard className="size-5 text-accent" />
                    Ingresos por método de pago
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
                    {ingresos.por_metodo
                      .filter((m) => m.metodo_pago)
                      .map((m) => (
                        <div
                          key={m.metodo_pago}
                          className="bg-bg-elevated rounded-md p-3"
                        >
                          <p className="text-xs text-text-muted">
                            {METODO_PAGO_LABEL[m.metodo_pago as MetodoPago] ??
                              m.metodo_pago}
                          </p>
                          <p className="text-lg font-semibold text-text-primary tabular-nums mt-1">
                            S/ {Number(m.total).toFixed(2)}
                          </p>
                          <p className="text-xs text-text-secondary">
                            {m.num} cobro{m.num !== 1 ? 's' : ''}
                          </p>
                        </div>
                      ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Ocupación por día */}
            {ocupacion.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <BarChart3 className="size-5 text-accent" />
                    Ocupación por día
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {ocupacion.slice(0, 15).map((d) => (
                      <div key={d.fecha} className="flex items-center gap-3">
                        <span className="text-xs text-text-secondary w-24 shrink-0 tabular-nums">
                          {formatDate(d.fecha)}
                        </span>
                        <div className="flex-1 h-6 bg-bg-elevated rounded overflow-hidden relative">
                          <div
                            className="h-full bg-accent/60 flex items-center px-2"
                            style={{ width: `${d.tasa_ocupacion}%` }}
                          >
                            <span className="text-xs text-text-primary font-medium">
                              {d.tasa_ocupacion}%
                            </span>
                          </div>
                        </div>
                        <span className="text-xs text-text-secondary w-32 text-right tabular-nums shrink-0">
                          {d.habs_ocupadas}/{d.total_habs} hab. · S/{' '}
                          {Number(d.ingresos).toFixed(0)}
                        </span>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Top clientes */}
            {topClientes.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Users className="size-5 text-accent" />
                    Top clientes (por gasto total histórico)
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border-color text-xs text-text-muted uppercase">
                          <th className="text-left py-2 px-4">#</th>
                          <th className="text-left py-2 px-4">Cliente</th>
                          <th className="text-left py-2 px-4">Documento</th>
                          <th className="text-right py-2 px-4">Estancias</th>
                          <th className="text-right py-2 px-4">Total gastado</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topClientes.slice(0, 10).map((c, idx) => (
                          <tr
                            key={c.id}
                            className="border-b border-border-color/40 text-sm"
                          >
                            <td className="py-2 px-4 text-text-muted tabular-nums">
                              {idx + 1}
                            </td>
                            <td className="py-2 px-4">
                              <div className="flex items-center gap-2">
                                {c.tipo_cliente === 'frecuente' && (
                                  <Star className="size-3 text-accent fill-current" />
                                )}
                                <span className="text-text-primary">
                                  {c.nombres} {c.apellidos}
                                </span>
                              </div>
                            </td>
                            <td className="py-2 px-4 text-text-secondary text-xs">
                              {c.tipo_documento}: {c.numero_documento}
                            </td>
                            <td className="py-2 px-4 text-right tabular-nums">
                              {c.total_estancias}
                            </td>
                            <td className="py-2 px-4 text-right text-accent font-medium tabular-nums">
                              S/ {Number(c.monto_total_gastado).toFixed(2)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="flex justify-end">
              <Button onClick={cargar} variant="outline">
                Refrescar reportes
              </Button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

function ResumenCard({
  label,
  value,
  icon: Icon,
  tone,
  hint,
}: {
  label: string;
  value: string | number;
  icon: typeof BarChart3;
  tone: 'default' | 'success' | 'info' | 'accent';
  hint?: string;
}) {
  const colors = {
    default: 'bg-bg-elevated text-text-primary',
    success: 'bg-success/10 text-success',
    info: 'bg-info/10 text-info',
    accent: 'bg-accent/10 text-accent',
  }[tone];
  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex justify-between items-start">
          <div>
            <p className="text-xs text-text-secondary">{label}</p>
            <p className="text-2xl font-semibold text-text-primary tabular-nums mt-1">
              {value}
            </p>
            {hint && <p className="text-xs text-text-muted mt-1">{hint}</p>}
          </div>
          <div
            className={cn(
              'size-9 rounded-lg flex items-center justify-center',
              colors
            )}
          >
            <Icon className="size-5" />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function formatDate(s: string): string {
  return new Date(s + 'T00:00:00').toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
  });
}
