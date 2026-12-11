import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, PackageX, Sparkles, LogOut, ClipboardList, ArrowRight } from 'lucide-react';
import { api } from '../../services/api';
import { useSocket } from '../../context/SocketContext';
import { cn } from '../../lib/cn';
import { usePolling } from '../../hooks/usePolling';

interface Aviso {
  id: string;
  tipo: 'stock' | 'limpieza' | 'salida' | 'checklist';
  prioridad: 'critica' | 'advertencia' | 'info';
  titulo: string;
  mensaje: string;
  link: string;
}

const ICONO = { stock: PackageX, limpieza: Sparkles, salida: LogOut, checklist: ClipboardList } as const;

/** Campana de avisos para recepción: solo lo que le sirve (tiendita/cafetería, limpieza, salidas, su checklist) */
export function CampanaRecepcion() {
  const { on } = useSocket();
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const cargar = useCallback(() => {
    api.get<Aviso[]>('/notificaciones/recepcion').then((d) => setAvisos(Array.isArray(d) ? d : [])).catch(() => {});
  }, []);

  useEffect(() => {
    cargar();
    const offs = ['limpieza:lista_para_validar', 'limpieza:validada', 'habitacion:estado', 'habitacion:disponible', 'cobro:nuevo']
      .map((e) => on(e, cargar));
    return () => { offs.forEach((o) => o()); };
  }, [cargar, on]);
  usePolling(cargar, 60000);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setAbierto(false); };
    document.addEventListener('mousedown', fuera);
    return () => document.removeEventListener('mousedown', fuera);
  }, [abierto]);

  const urgentes = avisos.filter((a) => a.prioridad !== 'info').length;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        aria-label={`Avisos de recepción${urgentes ? `: ${urgentes} pendientes` : ''}`}
        className="relative size-11 rounded-xl border border-border-color bg-bg-surface flex items-center justify-center hover:border-accent transition"
      >
        <Bell className="size-5 text-text-secondary" />
        {urgentes > 0 && (
          <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1 rounded-full bg-danger text-white text-[11px] font-bold flex items-center justify-center">{urgentes}</span>
        )}
      </button>
      {abierto && (
        <div className="absolute right-0 mt-2 w-[22rem] max-w-[92vw] rounded-xl border border-border-color bg-bg-surface shadow-xl z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-border-color">
            <p className="font-bold text-text-primary">Avisos de recepción</p>
            <p className="text-xs text-text-muted">Lo que necesita tu atención ahora</p>
          </div>
          <div className="max-h-[26rem] overflow-y-auto divide-y divide-border-color">
            {avisos.length === 0 && <p className="px-4 py-8 text-center text-sm text-text-muted">✓ Todo en orden, no hay avisos.</p>}
            {avisos.map((a) => {
              const Icono = ICONO[a.tipo];
              return (
                <Link key={a.id} to={a.link} onClick={() => setAbierto(false)} className="flex items-start gap-3 px-4 py-3 hover:bg-bg-elevated transition">
                  <span className={cn('size-9 rounded-lg flex items-center justify-center shrink-0 text-white',
                    a.prioridad === 'critica' ? 'bg-red-600' : a.prioridad === 'advertencia' ? 'bg-amber-500 text-slate-900' : 'bg-sky-600')}>
                    <Icono className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-text-primary">{a.titulo}</span>
                    <span className="block text-xs text-text-secondary mt-0.5">{a.mensaje}</span>
                  </span>
                  <ArrowRight className="size-4 text-text-muted mt-1 shrink-0" />
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
