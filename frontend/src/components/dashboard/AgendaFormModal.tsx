// ============================================================================
// AgendaFormModal.tsx — Programar (o editar) una fecha propia en el calendario del administrador
// Ej.: "Llega el proveedor de bebidas", con aviso opcional por correo.
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { Check, Mail } from 'lucide-react';
import { Modal } from '../dialogs/Modal';
import { Button } from '../ui/Button';
import { Label } from '../ui/Label';
import { Input } from '../ui/Input';
import { api, ApiError } from '../../services/api';

export interface FechaAgenda {
  id: number;
  titulo: string;
  fecha: string;
  hora?: string | null;
  nota?: string | null;
  avisar_dias?: number | null;
}

const AVISOS: { value: string; label: string }[] = [
  { value: '', label: 'No avisarme por correo' },
  { value: '0', label: 'El mismo día' },
  { value: '1', label: 'Desde 1 día antes' },
  { value: '2', label: 'Desde 2 días antes' },
  { value: '3', label: 'Desde 3 días antes' },
  { value: '7', label: 'Desde 1 semana antes' },
];

interface Props {
  /** null = fecha nueva; con datos = editar */
  editar?: FechaAgenda | null;
  /** fecha sugerida (AAAA-MM-DD) cuando se agrega desde un día del calendario */
  fechaInicial?: string;
  onClose: () => void;
  onGuardado: () => void;
}

export function AgendaFormModal({ editar, fechaInicial, onClose, onGuardado }: Props) {
  const [titulo, setTitulo] = useState(editar?.titulo ?? '');
  const [fecha, setFecha] = useState(editar?.fecha ?? fechaInicial ?? '');
  const [hora, setHora] = useState(editar?.hora ?? '');
  const [nota, setNota] = useState(editar?.nota ?? '');
  // Una fecha nueva avisa por correo desde 1 día antes (es para lo que se programa); se puede apagar
  const [aviso, setAviso] = useState<string>(editar ? (editar.avisar_dias == null ? '' : String(editar.avisar_dias)) : '1');
  const [busy, setBusy] = useState(false);

  async function guardar() {
    if (!titulo.trim()) { toast.error('Escribe qué quieres recordar'); return; }
    if (!fecha) { toast.error('Elige la fecha'); return; }
    setBusy(true);
    try {
      const cuerpo = {
        titulo: titulo.trim(),
        fecha,
        hora: hora || null,
        nota: nota.trim() || null,
        avisar_dias: aviso === '' ? null : Number(aviso),
      };
      if (editar) await api.put(`/calendario/agenda/${editar.id}`, cuerpo);
      else await api.post('/calendario/agenda', cuerpo);
      toast.success(editar ? 'Fecha actualizada' : 'Fecha guardada en tu calendario');
      onGuardado();
      onClose();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={editar ? 'Editar fecha' : 'Nueva fecha en el calendario'} description="Para no olvidarte: la llegada de un proveedor, una reunión, un trámite…" size="md">
      <div className="p-5 sm:p-6 space-y-4 overflow-y-auto">
        <div>
          <Label htmlFor="ag-titulo">¿Qué quieres recordar? *</Label>
          <Input id="ag-titulo" value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={120} placeholder="Ej. Llega el proveedor de bebidas" className="mt-1" autoFocus />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="ag-fecha">Fecha *</Label>
            <Input id="ag-fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="ag-hora">Hora (opcional)</Label>
            <Input id="ag-hora" type="time" value={hora} onChange={(e) => setHora(e.target.value)} className="mt-1" />
          </div>
        </div>
        <div>
          <Label htmlFor="ag-nota">Nota (opcional)</Label>
          <Input id="ag-nota" value={nota} onChange={(e) => setNota(e.target.value)} maxLength={500} placeholder="Ej. Pedir factura y revisar las cajas" className="mt-1" />
        </div>
        <div>
          <Label htmlFor="ag-aviso" className="flex items-center gap-1.5"><Mail className="size-3.5" aria-hidden />Avisarme por correo</Label>
          <select
            id="ag-aviso"
            value={aviso}
            onChange={(e) => setAviso(e.target.value)}
            className="mt-1 w-full h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary text-sm focus:outline-none focus:border-accent"
          >
            {AVISOS.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
          </select>
          <p className="text-xs text-text-muted mt-1">El correo llega en el resumen de la mañana, desde el día que elijas hasta que la marques como hecha.</p>
        </div>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button onClick={guardar} isLoading={busy}><Check className="size-4" />Guardar</Button>
        </div>
      </div>
    </Modal>
  );
}
