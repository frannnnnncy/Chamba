// ============================================================================
// ComunicadoFormModal.tsx — Crear/editar un comunicado programable
// UBICACIÓN: frontend/src/components/dashboard/ComunicadoFormModal.tsx
// ============================================================================

import { useState } from 'react';
import { toast } from 'sonner';
import { X, Check, Megaphone } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';
import { Label } from '../ui/Label';
import { Input } from '../ui/Input';
import type { Comunicado, RolDestinoComunicado } from '../../types';
import { datetimeLocalInput } from '../../lib/fecha';

const ROLES_OPCIONES: { value: RolDestinoComunicado; label: string }[] = [
  { value: 'todos', label: 'Todos' },
  { value: 'recepcionista', label: 'Recepción' },
  { value: 'limpieza', label: 'Limpieza' },
  { value: 'lavanderia', label: 'Lavandería' },
];

interface Props {
  comunicado?: Comunicado | null;
  onClose: () => void;
  onGuardado: () => void;
}

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return '';
  return iso.slice(0, 16);
}

export function ComunicadoFormModal({ comunicado, onClose, onGuardado }: Props) {
  const [titulo, setTitulo] = useState(comunicado?.titulo ?? '');
  const [mensaje, setMensaje] = useState(comunicado?.mensaje ?? '');
  const [fechaDesde, setFechaDesde] = useState(
    comunicado ? toDatetimeLocal(comunicado.fecha_desde) : datetimeLocalInput()
  );
  const [fechaHasta, setFechaHasta] = useState(toDatetimeLocal(comunicado?.fecha_hasta ?? null));
  const [roles, setRoles] = useState<RolDestinoComunicado[]>(comunicado?.roles ?? []);
  const [busy, setBusy] = useState(false);

  function toggleRol(rol: RolDestinoComunicado) {
    setRoles((prev) => (prev.includes(rol) ? prev.filter((r) => r !== rol) : [...prev, rol]));
  }

  async function guardar() {
    if (titulo.trim().length < 3) {
      toast.error('Escribe un título (mínimo 3 caracteres)');
      return;
    }
    if (mensaje.trim().length < 3) {
      toast.error('Escribe un mensaje');
      return;
    }
    if (roles.length === 0) {
      toast.error('Selecciona al menos un destinatario');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        titulo: titulo.trim(),
        mensaje: mensaje.trim(),
        fecha_desde: fechaDesde,
        fecha_hasta: fechaHasta || null,
        roles,
      };
      if (comunicado) {
        await api.put(`/comunicados/${comunicado.id}`, payload);
        toast.success('Comunicado actualizado');
      } else {
        await api.post('/comunicados', payload);
        toast.success('Comunicado programado');
      }
      onGuardado();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'No se pudo guardar');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
      <Card className="w-full max-w-md">
        <CardContent className="p-5">
          <div className="flex items-start justify-between mb-4">
            <h3 className="text-base font-semibold text-text-primary flex items-center gap-2">
              <Megaphone className="size-4 text-accent" />
              {comunicado ? 'Editar comunicado' : 'Nuevo comunicado'}
            </h3>
            <button onClick={onClose} className="text-text-muted hover:text-text-primary">
              <X className="size-4" />
            </button>
          </div>

          <div className="grid gap-3 mb-4">
            <div>
              <Label htmlFor="comunicado-titulo">Título</Label>
              <Input
                id="comunicado-titulo"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder="Ej. Corte de agua mañana"
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="comunicado-mensaje">Mensaje</Label>
              <textarea
                id="comunicado-mensaje"
                value={mensaje}
                onChange={(e) => setMensaje(e.target.value)}
                rows={4}
                placeholder="Detalle del comunicado..."
                className="mt-1 w-full px-3 py-2 rounded-md border border-border-color bg-bg-elevated text-sm text-text-primary resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="comunicado-desde">Mostrar desde</Label>
                <Input
                  id="comunicado-desde"
                  type="datetime-local"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                  className="mt-1"
                />
              </div>
              <div>
                <Label htmlFor="comunicado-hasta">Ocultar después de (opcional)</Label>
                <Input
                  id="comunicado-hasta"
                  type="datetime-local"
                  value={fechaHasta}
                  onChange={(e) => setFechaHasta(e.target.value)}
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <Label>Destinatarios</Label>
              <div className="grid grid-cols-2 gap-2 mt-1">
                {ROLES_OPCIONES.map((r) => (
                  <button
                    key={r.value}
                    type="button"
                    onClick={() => toggleRol(r.value)}
                    className={`py-2 rounded-md border text-sm font-medium transition-colors ${
                      roles.includes(r.value)
                        ? 'border-accent bg-accent/10 text-accent'
                        : 'border-border-color text-text-secondary hover:border-accent/50'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={onClose} disabled={busy}>
              Cancelar
            </Button>
            <Button onClick={guardar} isLoading={busy}>
              <Check className="size-4" />
              Guardar
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
