import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock, User, IdCard, ArrowRight, ArrowLeft, MailCheck, Loader2, Check, Circle, ShieldAlert, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { api, ApiError } from '../services/api';
import { AuthShell, COLOR, TITULO } from '../components/auth/AuthShell';
import { BotonGoogle } from '../components/auth/BotonGoogle';

type Vista = 'ingresar' | 'olvide' | 'enviado' | 'codigo';

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, loginGoogle } = useAuth();

  const [vista, setVista] = useState<Vista>('ingresar');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [dni, setDni] = useState('');
  const [verClave, setVerClave] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [respuesta, setRespuesta] = useState('');
  const [via, setVia] = useState<'administrador' | 'correo' | 'servidor'>('administrador');
  const [codigo, setCodigo] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [exito, setExito] = useState<string | null>(null);

  const reglas = [
    { ok: nueva.length >= 8, texto: 'Al menos 8 caracteres' },
    { ok: /[A-Za-z]/.test(nueva) && /\d/.test(nueva), texto: 'Letras y al menos un número' },
    { ok: nueva.length > 0 && nueva === repetir, texto: 'Las dos coinciden' },
  ];

  function cambiarVista(v: Vista) {
    setError(null);
    if (v !== 'ingresar') setExito(null);
    setVista(v);
  }

  async function ingresar(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await login(username.trim(), password);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  }

  async function ingresarConGoogle(credential: string) {
    setError(null);
    setEnviando(true);
    try {
      await loginGoogle(credential);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  }

  async function pedirRestablecer(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      const r = await api.post<{ mensaje: string; via: 'administrador' | 'correo' | 'servidor' }>('/auth/olvide-password', { username: username.trim(), dni }, { auth: false });
      setRespuesta(r.mensaje);
      setVia(r.via);
      setCodigo(''); setNueva(''); setRepetir('');
      setVista(r.via === 'correo' ? 'codigo' : 'enviado');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No hay conexión con el servidor. Inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  }

  async function crearConCodigo(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setEnviando(true);
    try {
      await api.post('/auth/restablecer-con-codigo', { username: username.trim(), codigo, nueva }, { auth: false });
      setPassword('');
      setCodigo(''); setNueva(''); setRepetir(''); setDni('');
      setExito('Contraseña actualizada. Ya puedes ingresar con la nueva.');
      setVista('ingresar');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'No hay conexión con el servidor. Inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <AuthShell>
      {vista === 'ingresar' && (
        <>
          <h1 className="text-center text-[28px] font-semibold leading-tight" style={{ ...TITULO, color: COLOR.azul }}>Bienvenido</h1>
          <p className="mt-1 text-center text-sm" style={{ color: COLOR.texto }}>Ingresa para continuar con tu turno</p>

          {exito && (
            <div role="status" className="mt-5 flex items-center gap-2 rounded-xl border border-[#1f6b3a]/25 bg-[#1f6b3a]/8 px-3.5 py-2.5 text-sm text-[#1f6b3a]">
              <Check className="size-4 shrink-0" /> {exito}
            </div>
          )}

          <form onSubmit={ingresar} className="mt-7 space-y-4" noValidate>
            <Campo id="username" etiqueta="Usuario" icono={<User className="size-[18px]" />}>
              <input id="username" className="auth-campo" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false}
                value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Tu usuario" required disabled={enviando} />
            </Campo>

            <Campo id="password" etiqueta="Contraseña" icono={<Lock className="size-[18px]" />}
              derecha={
                <button type="button" onClick={() => setVerClave((v) => !v)} aria-label={verClave ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="grid size-8 place-items-center rounded-lg text-[#5b6680] hover:bg-[#0B2250]/5 hover:text-[#0B2250]">
                  {verClave ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                </button>
              }>
              <input id="password" className="auth-campo" type={verClave ? 'text' : 'password'} autoComplete="current-password"
                value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tu contraseña" required disabled={enviando} />
            </Campo>

            <div className="flex justify-end">
              <button type="button" onClick={() => cambiarVista('olvide')} className="text-sm font-medium underline-offset-4 hover:underline" style={{ color: '#9a6b00' }}>
                ¿Olvidaste tu contraseña?
              </button>
            </div>

            <MensajeError texto={error} />

            <BotonPrincipal cargando={enviando} deshabilitado={!username.trim() || !password}>
              {enviando ? 'Ingresando…' : <>Ingresar <ArrowRight className="size-[18px]" /></>}
            </BotonPrincipal>
          </form>

          <BotonGoogle deshabilitado={enviando} onCredencial={ingresarConGoogle} />

          {import.meta.env.DEV && (
            <div className="mt-6 border-t border-[#0B2250]/10 pt-4 text-center">
              <p className="mb-2 text-[11px] uppercase tracking-wide text-[#8a94a8]">Solo en desarrollo</p>
              <div className="flex flex-wrap justify-center gap-2">
                {[['admin', 'admin123'], ['recep1', 'recep123'], ['limpieza1', 'limp123']].map(([u, p]) => (
                  <button key={u} type="button" onClick={() => { setUsername(u); setPassword(p); }}
                    className="rounded-full border border-[#0B2250]/15 bg-white/70 px-3 py-1 text-xs text-[#0B2250] hover:bg-white">{u}</button>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {vista === 'olvide' && (
        <>
          <h1 className="text-center text-[26px] font-semibold leading-tight" style={{ ...TITULO, color: COLOR.azul }}>Recuperar contraseña</h1>
          <p className="mt-1 text-center text-sm" style={{ color: COLOR.texto }}>
            Escribe tu usuario y tu DNI. El administrador recibirá el aviso y te dará una clave temporal.
          </p>

          <form onSubmit={pedirRestablecer} className="mt-7 space-y-4" noValidate>
            <Campo id="rec-username" etiqueta="Usuario" icono={<User className="size-[18px]" />}>
              <input id="rec-username" className="auth-campo" type="text" autoComplete="username" autoCapitalize="none" spellCheck={false}
                value={username} onChange={(e) => setUsername(e.target.value)} placeholder="Tu usuario" required disabled={enviando} />
            </Campo>
            <Campo id="rec-dni" etiqueta="DNI" icono={<IdCard className="size-[18px]" />}>
              <input id="rec-dni" className="auth-campo" type="text" inputMode="numeric" autoComplete="off" maxLength={8}
                value={dni} onChange={(e) => setDni(e.target.value.replace(/\D/g, '').slice(0, 8))} placeholder="8 dígitos" required disabled={enviando} />
            </Campo>

            <MensajeError texto={error} />

            <BotonPrincipal cargando={enviando} deshabilitado={!username.trim() || dni.length !== 8}>
              {enviando ? 'Enviando…' : 'Pedir restablecimiento'}
            </BotonPrincipal>
          </form>

          <p className="mt-4 text-center text-xs leading-relaxed" style={{ color: COLOR.texto }}>
            ¿No recuerdas tu usuario o no tienes DNI registrado? Pídele al administrador que te restablezca la clave. Si eres el administrador, el código llegará a tu correo de respaldo.
          </p>
          <VolverAlLogin onClick={() => cambiarVista('ingresar')} />
        </>
      )}

      {vista === 'codigo' && (
        <>
          <div className="mx-auto mt-1 grid size-12 place-items-center rounded-full bg-[#E5A50A]/15 text-[#9a6b00]"><MailCheck className="size-6" /></div>
          <h1 className="mt-3 text-center text-[26px] font-semibold leading-tight" style={{ ...TITULO, color: COLOR.azul }}>Revisa tu correo</h1>
          <p className="mt-1 text-center text-sm leading-relaxed" style={{ color: COLOR.texto }}>{respuesta}</p>

          <form onSubmit={crearConCodigo} className="mt-6 space-y-3.5" noValidate>
            <Campo id="rec-codigo" etiqueta="Código de 6 dígitos" icono={<KeyRound className="size-[18px]" />}>
              <input id="rec-codigo" className="auth-campo tracking-[0.3em]" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                value={codigo} onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" required disabled={enviando} />
            </Campo>
            <Campo id="rec-nueva" etiqueta="Contraseña nueva" icono={<Lock className="size-[18px]" />}>
              <input id="rec-nueva" className="auth-campo" type={verClave ? 'text' : 'password'} autoComplete="new-password"
                value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder="Mínimo 8 caracteres" required disabled={enviando} />
            </Campo>
            <Campo id="rec-repetir" etiqueta="Repite la contraseña" icono={<Lock className="size-[18px]" />}
              derecha={
                <button type="button" onClick={() => setVerClave((v) => !v)} aria-label={verClave ? 'Ocultar contraseñas' : 'Mostrar contraseñas'}
                  className="grid size-8 place-items-center rounded-lg text-[#5b6680] hover:bg-[#0B2250]/5 hover:text-[#0B2250]">
                  {verClave ? <EyeOff className="size-[18px]" /> : <Eye className="size-[18px]" />}
                </button>
              }>
              <input id="rec-repetir" className="auth-campo" type={verClave ? 'text' : 'password'} autoComplete="new-password"
                value={repetir} onChange={(e) => setRepetir(e.target.value)} placeholder="Escríbela otra vez" required disabled={enviando} />
            </Campo>

            <ul className="space-y-1 rounded-xl bg-white/60 px-3.5 py-3 text-[13px]" aria-label="Requisitos de la contraseña">
              {reglas.map((r) => (
                <li key={r.texto} className="flex items-center gap-2" style={{ color: r.ok ? '#1f6b3a' : COLOR.texto }}>
                  {r.ok ? <Check className="size-4" /> : <Circle className="size-4 opacity-50" />} {r.texto}
                </li>
              ))}
            </ul>

            <MensajeError texto={error} />

            <BotonPrincipal cargando={enviando} deshabilitado={codigo.length !== 6 || !reglas.every((r) => r.ok)}>
              {enviando ? 'Guardando…' : 'Crear contraseña'}
            </BotonPrincipal>
          </form>

          <p className="mt-3 text-center text-xs leading-relaxed" style={{ color: COLOR.texto }}>
            ¿No llegó? Revisa la carpeta de spam o <button type="button" onClick={() => cambiarVista('olvide')} className="font-medium underline" style={{ color: '#9a6b00' }}>pide otro código</button>.
          </p>
          <VolverAlLogin onClick={() => cambiarVista('ingresar')} />
        </>
      )}

      {vista === 'enviado' && (
        <div className="text-center" role="status">
          <div className="mx-auto mt-3 grid size-14 place-items-center rounded-full bg-[#E5A50A]/15 text-[#9a6b00]">
            {via === 'servidor' ? <ShieldAlert className="size-7" /> : <MailCheck className="size-7" />}
          </div>
          <h1 className="mt-4 text-[26px] font-semibold leading-tight" style={{ ...TITULO, color: COLOR.azul }}>
            {via === 'servidor' ? 'No se pudo enviar el código' : 'Aviso enviado al administrador'}
          </h1>
          <p className="mt-2 text-sm leading-relaxed" style={{ color: COLOR.texto }}>{respuesta}</p>
          {via !== 'servidor' && (
            <p className="mt-3 text-sm leading-relaxed" style={{ color: COLOR.texto }}>
              Cuando te la entregue, ingresa con esa clave temporal y el sistema te pedirá crear la tuya. Tu contraseña actual sigue funcionando hasta entonces.
            </p>
          )}
          <VolverAlLogin onClick={() => { setPassword(''); setDni(''); cambiarVista('ingresar'); }} />
        </div>
      )}
    </AuthShell>
  );
}

function Campo({ id, etiqueta, icono, derecha, children }: { id: string; etiqueta: string; icono: React.ReactNode; derecha?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-[#0B2250]">{etiqueta}</label>
      <div className="relative">
        <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#5b6680]">{icono}</span>
        {children}
        {derecha && <span className="absolute right-1.5 top-1/2 -translate-y-1/2">{derecha}</span>}
      </div>
    </div>
  );
}

function MensajeError({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <div role="alert" className="rounded-xl border border-[#c0392b]/25 bg-[#c0392b]/8 px-3.5 py-2.5 text-sm text-[#9b2c20]">
      {texto}
    </div>
  );
}

function BotonPrincipal({ children, cargando, deshabilitado }: { children: React.ReactNode; cargando: boolean; deshabilitado: boolean }) {
  return (
    <button type="submit" disabled={cargando || deshabilitado}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#0B2250] text-[15px] font-medium text-white shadow-[0_10px_24px_-10px_rgba(11,34,80,0.7)] transition hover:bg-[#10306d] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A50A]">
      {cargando && <Loader2 className="size-[18px] animate-spin" />}
      {children}
    </button>
  );
}

function VolverAlLogin({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="mx-auto mt-5 flex items-center gap-1.5 text-sm font-medium text-[#0B2250] underline-offset-4 hover:underline">
      <ArrowLeft className="size-4" /> Volver a ingresar
    </button>
  );
}
