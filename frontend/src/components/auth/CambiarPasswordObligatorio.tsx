// Se muestra cuando alguien entra con una clave temporal (el administrador se la restableció):
// no puede usar el sistema hasta crear su propia contraseña.
import { useState, type FormEvent } from 'react';
import { Check, Circle, Eye, EyeOff, KeyRound, Loader2, LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { api, ApiError } from '../../services/api';
import { AuthShell, COLOR, TITULO } from './AuthShell';

export function CambiarPasswordObligatorio() {
  const { user, logout, refrescarUsuario } = useAuth();
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [ver, setVer] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  const reglas = [
    { ok: nueva.length >= 8, texto: 'Al menos 8 caracteres' },
    { ok: /[A-Za-z]/.test(nueva) && /\d/.test(nueva), texto: 'Letras y al menos un número' },
    { ok: nueva.length > 0 && nueva === repetir, texto: 'Las dos coinciden' },
    { ok: nueva.length > 0 && nueva !== actual, texto: 'Distinta de la clave temporal' },
  ];
  const listo = actual.length > 0 && reglas.every((r) => r.ok);

  async function guardar(e: FormEvent) {
    e.preventDefault();
    if (!listo) return;
    setError(null);
    setEnviando(true);
    try {
      await api.post('/auth/cambiar-password', { actual, nueva });
      toast.success('Contraseña creada. Ya puedes trabajar.');
      await refrescarUsuario();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No se pudo guardar. Inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AuthShell>
      <h1 className="text-center text-[26px] font-semibold leading-tight" style={{ ...TITULO, color: COLOR.azul }}>Crea tu contraseña</h1>
      <p className="mt-1 text-center text-sm" style={{ color: COLOR.texto }}>
        Hola{user ? `, ${user.nombres}` : ''}. Entraste con una clave temporal: crea una propia para continuar.
      </p>

      <form onSubmit={guardar} className="mt-6 space-y-3.5" noValidate>
        <Fila id="cp-actual" etiqueta="Clave temporal" valor={actual} onChange={setActual} ver={ver} auto="current-password" />
        <Fila id="cp-nueva" etiqueta="Contraseña nueva" valor={nueva} onChange={setNueva} ver={ver} auto="new-password" />
        <Fila id="cp-repetir" etiqueta="Repite la contraseña nueva" valor={repetir} onChange={setRepetir} ver={ver} auto="new-password" />

        <button type="button" onClick={() => setVer((v) => !v)} className="flex items-center gap-1.5 text-xs font-medium text-[#5b6680] hover:text-[#0B2250]">
          {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />} {ver ? 'Ocultar' : 'Mostrar'} contraseñas
        </button>

        <ul className="space-y-1 rounded-xl bg-white/60 px-3.5 py-3 text-[13px]" aria-label="Requisitos de la contraseña">
          {reglas.map((r) => (
            <li key={r.texto} className="flex items-center gap-2" style={{ color: r.ok ? '#1f6b3a' : COLOR.texto }}>
              {r.ok ? <Check className="size-4" /> : <Circle className="size-4 opacity-50" />} {r.texto}
            </li>
          ))}
        </ul>

        {error && <div role="alert" className="rounded-xl border border-[#c0392b]/25 bg-[#c0392b]/8 px-3.5 py-2.5 text-sm text-[#9b2c20]">{error}</div>}

        <button type="submit" disabled={!listo || enviando}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0B2250] text-[15px] font-medium text-white shadow-[0_10px_24px_-10px_rgba(11,34,80,0.7)] transition hover:bg-[#10306d] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A50A]">
          {enviando ? <Loader2 className="size-[18px] animate-spin" /> : <KeyRound className="size-[18px]" />} Guardar contraseña
        </button>
      </form>

      <button type="button" onClick={logout} className="mx-auto mt-5 flex items-center gap-1.5 text-sm font-medium text-[#5b6680] hover:text-[#0B2250]">
        <LogOut className="size-4" /> Salir
      </button>
    </AuthShell>
  );
}

function Fila({ id, etiqueta, valor, onChange, ver, auto }: { id: string; etiqueta: string; valor: string; onChange: (v: string) => void; ver: boolean; auto: string }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-[#0B2250]">{etiqueta}</label>
      <input id={id} className="auth-campo !px-4" type={ver ? 'text' : 'password'} autoComplete={auto} value={valor} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}
