// ============================================================================
// ImportarProductosModal.tsx — Importar productos desde Excel (solo administrador)
//   1) Descargas la plantilla (o el catálogo actual), la llenas y la subes.
//   2) El sistema muestra una VISTA PREVIA: qué crea, qué actualiza y qué filas tienen error.
//   3) Recién cuando confirmas se guarda; si hay errores no se guarda nada.
// ============================================================================

import { useEffect, useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import { FileSpreadsheet, Upload, Download, CheckCircle2, PlusCircle, RefreshCw, MinusCircle, XCircle, Loader2 } from 'lucide-react';
import { Modal } from '../dialogs/Modal';
import { Button } from '../ui/Button';
import { api, ApiError } from '../../services/api';
import { cn } from '../../lib/cn';
import { leerArchivoProductos, descargarPlantilla, descargarCatalogo, type FilaImportar } from '../../lib/importarProductos';
import type { Producto } from '../../types';

type Accion = 'crear' | 'actualizar' | 'sin_cambios' | 'error';

interface FilaVista {
  fila: number;
  nombre: string;
  contenido: string | null;
  accion: Accion;
  detalle: string[];
  errores: string[];
}
interface Vista {
  aplicado: boolean;
  resumen: { total: number; crear: number; actualizar: number; sin_cambios: number; errores: number };
  filas: FilaVista[];
}

interface Props {
  open: boolean;
  productos: Producto[];
  categorias: { value: string; label: string }[];
  onClose: () => void;
  onSaved: () => void;
}

const ESTILO: Record<Accion, { etiqueta: string; icono: typeof PlusCircle; pastilla: string; caja: string }> = {
  crear: { etiqueta: 'Crear', icono: PlusCircle, pastilla: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300', caja: 'bg-emerald-500/10 border-emerald-500/25' },
  actualizar: { etiqueta: 'Actualizar', icono: RefreshCw, pastilla: 'bg-blue-500/15 text-blue-700 dark:text-blue-300', caja: 'bg-blue-500/10 border-blue-500/25' },
  sin_cambios: { etiqueta: 'Sin cambios', icono: MinusCircle, pastilla: 'bg-slate-500/15 text-slate-700 dark:text-slate-300', caja: 'bg-slate-500/10 border-slate-500/25' },
  error: { etiqueta: 'Error', icono: XCircle, pastilla: 'bg-red-500/15 text-red-700 dark:text-red-300', caja: 'bg-red-500/10 border-red-500/25' },
};

export function ImportarProductosModal({ open, productos, categorias, onClose, onSaved }: Props) {
  const entrada = useRef<HTMLInputElement>(null);
  const [archivo, setArchivo] = useState<string | null>(null);
  const [filas, setFilas] = useState<FilaImportar[]>([]);
  const [vista, setVista] = useState<Vista | null>(null);
  const [leyendo, setLeyendo] = useState(false);
  const [aplicando, setAplicando] = useState(false);
  const [problema, setProblema] = useState<string | null>(null);
  const [filtro, setFiltro] = useState<Accion | 'todas'>('todas');

  useEffect(() => {
    if (open) { setArchivo(null); setFilas([]); setVista(null); setProblema(null); setFiltro('todas'); }
  }, [open]);

  async function elegirArchivo(f: File | undefined) {
    if (!f) return;
    setLeyendo(true);
    setProblema(null);
    setVista(null);
    setArchivo(f.name);
    try {
      const leidas = await leerArchivoProductos(f);
      setFilas(leidas);
      const r = await api.post<Vista>('/productos/importar', { confirmar: false, filas: leidas });
      setVista(r);
      // Si hay errores se muestran primero; si no, todo lo que va a cambiar
      setFiltro(r.resumen.errores > 0 ? 'error' : 'todas');
    } catch (e) {
      setFilas([]);
      setProblema(e instanceof ApiError ? e.message : e instanceof Error ? e.message : 'No se pudo leer el archivo');
    } finally {
      setLeyendo(false);
      if (entrada.current) entrada.current.value = '';
    }
  }

  async function aplicar() {
    if (!vista) return;
    setAplicando(true);
    try {
      const r = await api.post<Vista>('/productos/importar', { confirmar: true, filas });
      toast.success(`✓ Importación lista: ${r.resumen.crear} creado${r.resumen.crear !== 1 ? 's' : ''} · ${r.resumen.actualizar} actualizado${r.resumen.actualizar !== 1 ? 's' : ''}`);
      onSaved();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo importar');
    } finally {
      setAplicando(false);
    }
  }

  const visibles = useMemo(
    () => (vista?.filas ?? []).filter((f) => filtro === 'todas' || f.accion === filtro),
    [vista, filtro]
  );
  const cambios = (vista?.resumen.crear ?? 0) + (vista?.resumen.actualizar ?? 0);
  const hayErrores = (vista?.resumen.errores ?? 0) > 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Importar productos desde Excel"
      description="Sube un Excel con tus productos. Antes de guardar nada verás una vista previa."
      size="xl"
    >
      <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
        {/* Paso 1: archivo */}
        <div className="grid gap-3 sm:grid-cols-[1fr_auto] items-stretch">
          <button
            type="button"
            onClick={() => entrada.current?.click()}
            disabled={leyendo || aplicando}
            className="rounded-2xl border-2 border-dashed border-accent/50 bg-accent/5 hover:bg-accent/10 transition p-5 text-left flex items-center gap-4 disabled:opacity-60"
          >
            <span className="size-12 rounded-xl bg-accent/15 text-accent flex items-center justify-center shrink-0">
              {leyendo ? <Loader2 className="size-6 animate-spin" aria-hidden /> : <Upload className="size-6" aria-hidden />}
            </span>
            <span className="min-w-0">
              <span className="block font-semibold text-text-primary">{archivo ? 'Elegir otro archivo' : 'Elegir el archivo Excel'}</span>
              <span className="block text-sm text-text-secondary truncate">
                {leyendo ? 'Leyendo y revisando…' : archivo ?? 'Acepta .xlsx, .xls o .csv · hasta 500 productos'}
              </span>
            </span>
          </button>
          <input
            ref={entrada}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={(e) => void elegirArchivo(e.target.files?.[0])}
            aria-label="Archivo de productos"
          />
          <div className="flex sm:flex-col gap-2">
            <Button variant="outline" onClick={() => descargarPlantilla(categorias)} className="flex-1">
              <Download className="size-4" />Plantilla vacía
            </Button>
            <Button variant="outline" onClick={() => descargarCatalogo(productos, categorias)} className="flex-1" disabled={productos.length === 0}>
              <FileSpreadsheet className="size-4" />Catálogo actual
            </Button>
          </div>
        </div>
        <p className="text-xs text-text-muted">
          Tip: baja el <strong>catálogo actual</strong>, cambia precios o stock en el Excel y vuélvelo a subir: así actualizas todo de golpe.
          Un producto se reconoce por su <strong>nombre + contenido</strong>; lo que dejes vacío no se modifica.
        </p>

        {problema && (
          <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">{problema}</div>
        )}

        {/* Paso 2: vista previa */}
        {vista && (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2" role="group" aria-label="Filtrar la vista previa">
              {(['crear', 'actualizar', 'sin_cambios', 'error'] as Accion[]).map((a) => {
                const e = ESTILO[a];
                const Icono = e.icono;
                const n = vista.resumen[a === 'error' ? 'errores' : a];
                const activo = filtro === a;
                return (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setFiltro(activo ? 'todas' : a)}
                    aria-pressed={activo}
                    className={cn('rounded-2xl border p-3 text-left transition', e.caja, activo ? 'ring-2 ring-accent shadow-md' : 'hover:shadow-md')}
                  >
                    <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold rounded-full px-2 py-0.5', e.pastilla)}>
                      <Icono className="size-3.5" aria-hidden />{e.etiqueta}
                    </span>
                    <span className="block mt-2 text-2xl font-bold tabular-nums text-text-primary leading-none">{n}</span>
                  </button>
                );
              })}
            </div>

            <div className="max-h-[20rem] overflow-auto rounded-xl border border-border-color">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-bg-surface-2 text-xs uppercase text-text-muted">
                  <tr>
                    <th className="text-left px-3 py-2 w-14">Fila</th>
                    <th className="text-left px-3 py-2">Producto</th>
                    <th className="text-left px-3 py-2 w-36">Qué pasará</th>
                    <th className="text-left px-3 py-2">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((f) => {
                    const e = ESTILO[f.accion];
                    const Icono = e.icono;
                    return (
                      <tr key={f.fila} className="border-t border-border-color/60 align-top">
                        <td className="px-3 py-2 text-text-muted tabular-nums">{f.fila}</td>
                        <td className="px-3 py-2">
                          <span className="font-medium text-text-primary">{f.nombre}</span>
                          {f.contenido && <span className="text-text-secondary"> · {f.contenido}</span>}
                        </td>
                        <td className="px-3 py-2">
                          <span className={cn('inline-flex items-center gap-1.5 text-xs font-semibold rounded-full px-2 py-0.5', e.pastilla)}>
                            <Icono className="size-3.5" aria-hidden />{e.etiqueta}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {f.errores.length > 0
                            ? f.errores.map((m, i) => <p key={i} className="text-red-700 dark:text-red-300 font-medium">{m}</p>)
                            : f.detalle.map((m, i) => <p key={i} className="text-text-secondary">{m}</p>)}
                        </td>
                      </tr>
                    );
                  })}
                  {visibles.length === 0 && (
                    <tr><td colSpan={4} className="py-8 text-center text-text-muted">No hay filas en este filtro.</td></tr>
                  )}
                </tbody>
              </table>
            </div>

            {hayErrores && (
              <p role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-300">
                Hay {vista.resumen.errores} fila{vista.resumen.errores !== 1 ? 's' : ''} con error. Corrígelas en el Excel y vuelve a subirlo.
                Mientras tanto <strong>no se guardará nada</strong>, ni siquiera lo que está bien.
              </p>
            )}
          </>
        )}

        {/* Paso 3: confirmar */}
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <p className="text-sm text-text-secondary flex-1">
            {vista
              ? hayErrores
                ? 'Corrige los errores para poder guardar.'
                : cambios === 0
                  ? 'Todo ya está igual: no hay nada que guardar.'
                  : <>Se <strong className="text-text-primary">crearán {vista.resumen.crear}</strong> y se <strong className="text-text-primary">actualizarán {vista.resumen.actualizar}</strong> productos.</>
              : 'Elige un archivo para ver la vista previa.'}
          </p>
          <Button variant="outline" onClick={onClose} disabled={aplicando}>Cancelar</Button>
          <Button size="lg" onClick={aplicar} isLoading={aplicando} disabled={!vista || hayErrores || cambios === 0}>
            <CheckCircle2 className="size-5" />{cambios > 0 && !hayErrores ? `Guardar ${cambios} cambio${cambios !== 1 ? 's' : ''}` : 'Guardar cambios'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
