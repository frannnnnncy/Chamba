import { useEffect, useState } from 'react';
import { Megaphone } from 'lucide-react';
import { api } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import type { ComunicadoActivo } from '../../types';
import { usePolling } from '../../hooks/usePolling';

function formatFecha(iso: string): string {
  return new Date(iso).toLocaleDateString('es-PE', { day: 'numeric', month: 'long' });
}

export function ComunicadosPanel() {
  const [comunicados, setComunicados] = useState<ComunicadoActivo[]>([]);

  useEffect(() => {
    function cargar() {
      api.get<ComunicadoActivo[]>('/comunicados/activos')
        .then(setComunicados)
        .catch(() => {});
    }
    cargar();
  }, []);
  usePolling(() => {
    api.get<ComunicadoActivo[]>('/comunicados/activos').then(setComunicados).catch(() => {});
  }, 60000);

  if (comunicados.length === 0) return null;

  return (
    <div className="space-y-3">
      {comunicados.map((c) => (
        <Card key={c.id} className="border-accent/40 bg-accent/5">
          <CardContent className="p-4 flex items-start gap-3">
            <div className="size-9 rounded-full bg-accent/15 flex items-center justify-center shrink-0">
              <Megaphone className="size-4 text-accent" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-text-primary">{c.titulo}</p>
              <p className="text-sm text-text-secondary whitespace-pre-wrap mt-0.5">{c.mensaje}</p>
              {c.fecha_hasta && (
                <p className="text-xs text-text-muted mt-1.5">Vigente hasta el {formatFecha(c.fecha_hasta)}</p>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
