import { useState } from 'react';
import { toast } from 'sonner';
import {
  UserPlus,
  Search,
  Shield,
  UserCheck,
  UserX,
  Pencil,
  KeyRound,
  Loader2,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
} from 'lucide-react';
import { usePolling } from '../hooks/usePolling';
import { useApi } from '../hooks/useApi';
import { api, ApiError } from '../services/api';
import { Header } from '../components/layout/Header';
import { Card, CardContent } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Label } from '../components/ui/Label';
import { Modal } from '../components/dialogs/Modal';
import { cn } from '../lib/cn';
import { confirmar } from '../components/dialogs/ConfirmDialog';

interface Usuario {
  id: number;
  username: string;
  nombres: string;
  apellidos: string;
  rol: 'admin' | 'recepcionista' | 'limpieza' | 'lavanderia';
  rol_secundario: 'recepcionista' | 'limpieza' | null;
  activo: boolean;
  email: string | null;
  telefono: string | null;
  turno: string | null;
  dni: string | null;
  creado_en: string;
}

const ROL_LABEL = { admin: 'Admin', recepcionista: 'Recepcionista', limpieza: 'Limpieza', lavanderia: 'Lavandería' };
const ROL_COLOR = {
  admin: 'bg-accent/15 text-accent border-accent/30',
  recepcionista: 'bg-info/15 text-info border-info/30',
  limpieza: 'bg-success/15 text-success border-success/30',
  lavanderia: 'bg-info/15 text-info border-info/30',
};

interface SolicitudPassword {
  id: number;
  usuario_id: number;
  solicitado_en: string;
  username: string;
  nombres: string;
  apellidos: string;
}

type ModalTipo = 'crear' | 'editar' | 'password' | null;

export default function CuentasPage() {
  const { data, loading, error, refetch } = useApi<Usuario[]>(() => api.get('/personal'));
  const [busqueda, setBusqueda] = useState('');
  const [filtroRol, setFiltroRol] = useState('');
  const [filtroActivo, setFiltroActivo] = useState('');
  const [modalTipo, setModalTipo] = useState<ModalTipo>(null);
  const [usuarioSel, setUsuarioSel] = useState<Usuario | null>(null);
  const [aperturaModal, setAperturaModal] = useState(0); // +1 en cada apertura → formulario nuevo
  const [claveTemporal, setClaveTemporal] = useState<{ usuario: string; nombre: string; clave: string } | null>(null);
  const solicitudes = useApi<SolicitudPassword[]>(() => api.get('/personal/solicitudes-password'));
  usePolling(solicitudes.refetch, 60000);

  // Genera una clave temporal (la persona deberá cambiarla al entrar). Se muestra UNA sola vez.
  const restablecer = async (id: number, nombre: string) => {
    if (!(await confirmar(`¿Generar una clave temporal para ${nombre}? Su contraseña actual dejará de funcionar.`))) return;
    try {
      const r = await api.post<{ password_temporal: string; usuario: string }>(`/personal/${id}/restablecer-password`, {});
      setClaveTemporal({ usuario: r.usuario, nombre, clave: r.password_temporal });
      solicitudes.refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo generar la clave');
    }
  };

  const descartarSolicitud = async (id: number) => {
    try {
      await api.post(`/personal/${id}/descartar-solicitud-password`, {});
      solicitudes.refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'No se pudo descartar');
    }
  };

  const usuarios = (data ?? []).filter((u) => {
    const nombre = `${u.nombres} ${u.apellidos} ${u.username}`.toLowerCase();
    if (busqueda && !nombre.includes(busqueda.toLowerCase())) return false;
    if (filtroRol && u.rol !== filtroRol) return false;
    if (filtroActivo === 'activo' && !u.activo) return false;
    if (filtroActivo === 'inactivo' && u.activo) return false;
    return true;
  });

  const activos = (data ?? []).filter((u) => u.activo).length;
  const inactivos = (data ?? []).filter((u) => !u.activo).length;

  const handleDesactivar = async (u: Usuario) => {
    if (!(await confirmar(`¿Deshabilitar la cuenta de ${u.nombres} ${u.apellidos}?`))) return;
    try {
      await api.post(`/personal/${u.id}/desactivar`, {});
      toast.success(`Cuenta de ${u.nombres} deshabilitada`);
      refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    }
  };

  const handleActivar = async (u: Usuario) => {
    try {
      await api.post(`/personal/${u.id}/activar`, {});
      toast.success(`Cuenta de ${u.nombres} reactivada`);
      refetch();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    }
  };

  return (
    <>
      <Header title="Gestión de Cuentas" description="Administra los accesos al sistema" />

      <div className="flex-1 p-4 md:p-8 space-y-6">
        {(solicitudes.data ?? []).length > 0 && (
          <div className="rounded-xl border border-warning/40 bg-warning/10 p-4" role="region" aria-label="Solicitudes de contraseña">
            <p className="flex items-center gap-2 font-semibold text-text-primary">
              <KeyRound className="size-4 text-warning" /> Piden restablecer su contraseña ({(solicitudes.data ?? []).length})
            </p>
            <p className="mt-0.5 text-xs text-text-secondary">Verificaron su usuario y DNI. Genera una clave temporal y entrégasela en persona: al ingresar deberán crear la suya.</p>
            <ul className="mt-3 space-y-2">
              {(solicitudes.data ?? []).map((sol) => (
                <li key={sol.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-bg-surface px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-text-primary">{sol.nombres} {sol.apellidos} <span className="font-normal text-text-muted">· {sol.username}</span></p>
                    <p className="text-xs text-text-muted">Pidió el {new Date(sol.solicitado_en.replace(' ', 'T')).toLocaleString('es-PE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                  <div className="flex gap-2">
                    <Button size="sm" variant="outline" onClick={() => descartarSolicitud(sol.usuario_id)}>Descartar</Button>
                    <Button size="sm" onClick={() => restablecer(sol.usuario_id, `${sol.nombres} ${sol.apellidos}`)}><KeyRound className="size-4" />Generar clave temporal</Button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}

        {(data ?? []).filter((u) => u.rol === 'admin' && u.activo).length === 1 && (
          <p className="flex items-start gap-2 rounded-lg border border-info/30 bg-info/10 px-3 py-2 text-xs text-text-secondary">
            <Shield className="mt-0.5 size-4 shrink-0 text-info" />
            <span>Solo hay <strong className="text-text-primary">un administrador</strong>. Si olvida su contraseña nadie podrá restablecérsela desde aquí. Conviene crear una segunda cuenta de administrador de confianza o dejar configurado el correo de respaldo (ver guía de despliegue).</span>
          </p>
        )}

        {/* Stats */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-text-muted uppercase">Total</p>
              <p className="text-2xl font-bold text-text-primary tabular-nums">{(data ?? []).length}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-text-muted uppercase">Activos</p>
              <p className="text-2xl font-bold text-success tabular-nums">{activos}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <p className="text-xs text-text-muted uppercase">Inactivos</p>
              <p className="text-2xl font-bold text-danger tabular-nums">{inactivos}</p>
            </CardContent>
          </Card>
        </div>

        {/* Filtros + Crear */}
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-48">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-text-muted" />
              <Input
                placeholder="Buscar usuario..."
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <select
            value={filtroRol}
            onChange={(e) => setFiltroRol(e.target.value)}
            className="h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary text-sm"
          >
            <option value="">Todos los roles</option>
            <option value="admin">Admin</option>
            <option value="recepcionista">Recepcionista</option>
            <option value="limpieza">Limpieza</option>
            <option value="lavanderia">Lavandería</option>
          </select>
          <select
            value={filtroActivo}
            onChange={(e) => setFiltroActivo(e.target.value)}
            className="h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary text-sm"
          >
            <option value="">Todos</option>
            <option value="activo">Activos</option>
            <option value="inactivo">Inactivos</option>
          </select>
          <Button onClick={() => { setUsuarioSel(null); setAperturaModal(n => n + 1); setModalTipo('crear'); }}>
            <UserPlus className="size-4" />Nueva cuenta
          </Button>
        </div>

        {/* Lista */}
        {loading && <div className="flex justify-center py-12"><Loader2 className="size-6 text-accent animate-spin" /></div>}
        {error && <div className="p-4 rounded-md bg-danger/10 border border-danger/30 text-danger text-sm">{error}</div>}

        {!loading && usuarios.length === 0 && (
          <Card>
            <CardContent className="p-12 text-center text-text-secondary">No hay usuarios que coincidan.</CardContent>
          </Card>
        )}

        {!loading && usuarios.length > 0 && (
          <div className="space-y-2">
            {usuarios.map((u) => (
              <UsuarioCard
                key={u.id}
                usuario={u}
                onEditar={() => { setUsuarioSel(u); setAperturaModal(n => n + 1); setModalTipo('editar'); }}
                onPassword={() => { setUsuarioSel(u); setModalTipo('password'); }}
                onDesactivar={() => handleDesactivar(u)}
                onActivar={() => handleActivar(u)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Modal Crear/Editar */}
      {/* Se monta solo mientras está abierto y con una key nueva en cada apertura:
          así el formulario nunca arrastra los datos de la cuenta anterior. */}
      {(modalTipo === 'crear' || modalTipo === 'editar') && (
        <ModalUsuario
          key={`${modalTipo}-${modalTipo === 'editar' ? usuarioSel?.id : 'nuevo'}-${aperturaModal}`}
          tipo={modalTipo}
          usuario={usuarioSel}
          onClose={() => setModalTipo(null)}
          onDone={() => { setModalTipo(null); refetch(); }}
        />
      )}

      {/* Modal Cambiar Contraseña */}
      <ModalPassword
        usuario={modalTipo === 'password' ? usuarioSel : null}
        onClose={() => setModalTipo(null)}
        onDone={() => { setModalTipo(null); toast.success('Contraseña actualizada'); }}
        onTemporal={(u) => { setModalTipo(null); restablecer(u.id, `${u.nombres} ${u.apellidos}`); }}
      />

      <ClaveTemporalModal dato={claveTemporal} onClose={() => setClaveTemporal(null)} />
    </>
  );
}

// ============================================================================
// UsuarioCard
// ============================================================================
function UsuarioCard({ usuario: u, onEditar, onPassword, onDesactivar, onActivar }: {
  usuario: Usuario;
  onEditar: () => void;
  onPassword: () => void;
  onDesactivar: () => void;
  onActivar: () => void;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className={cn('border', u.activo ? 'border-border-color' : 'border-danger/20 opacity-70')}>
      <CardContent className="p-4">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Avatar */}
          <div className={cn('size-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0',
            u.activo ? 'bg-accent/15 text-accent' : 'bg-bg-elevated text-text-muted'
          )}>
            {u.nombres[0]?.toUpperCase()}{u.apellidos[0]?.toUpperCase()}
          </div>

          {/* Info */}
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-medium text-text-primary">{u.nombres} {u.apellidos}</p>
              <span className={cn('text-xs px-2 py-0.5 rounded-full border font-medium', ROL_COLOR[u.rol])}>
                {ROL_LABEL[u.rol]}
              </span>
              {u.rol_secundario && (
                <span className="text-xs px-2 py-0.5 rounded-full border border-border-color text-text-secondary">
                  +{ROL_LABEL[u.rol_secundario]}
                </span>
              )}
              {!u.activo && (
                <span className="text-xs px-2 py-0.5 rounded-full bg-danger/10 text-danger border border-danger/20">
                  Inactivo
                </span>
              )}
            </div>
            <p className="text-xs text-text-muted mt-0.5">@{u.username}</p>
          </div>

          {/* Acciones */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button type="button" onClick={onEditar}
              className="size-8 flex items-center justify-center rounded-md hover:bg-bg-elevated text-text-secondary hover:text-text-primary transition"
              title="Editar"
            >
              <Pencil className="size-4" />
            </button>
            <button type="button" onClick={onPassword}
              className="size-8 flex items-center justify-center rounded-md hover:bg-bg-elevated text-text-secondary hover:text-warning transition"
              title="Cambiar contraseña"
            >
              <KeyRound className="size-4" />
            </button>
            {u.activo ? (
              <button type="button" onClick={onDesactivar}
                className="size-8 flex items-center justify-center rounded-md hover:bg-danger/10 text-text-secondary hover:text-danger transition"
                title="Deshabilitar"
              >
                <UserX className="size-4" />
              </button>
            ) : (
              <button type="button" onClick={onActivar}
                className="size-8 flex items-center justify-center rounded-md hover:bg-success/10 text-text-secondary hover:text-success transition"
                title="Reactivar"
              >
                <UserCheck className="size-4" />
              </button>
            )}
            <button type="button" onClick={() => setExpanded(!expanded)}
              className="size-8 flex items-center justify-center rounded-md hover:bg-bg-elevated text-text-secondary transition"
            >
              {expanded ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            </button>
          </div>
        </div>

        {/* Detalle expandido */}
        {expanded && (
          <div className="mt-3 pt-3 border-t border-border-color grid grid-cols-2 md:grid-cols-3 gap-2 text-xs">
            {u.email && <div><span className="text-text-muted">Email: </span><span className="text-text-primary">{u.email}</span></div>}
            {u.telefono && <div><span className="text-text-muted">Teléfono: </span><span className="text-text-primary">{u.telefono}</span></div>}
            {u.dni && <div><span className="text-text-muted">DNI: </span><span className="text-text-primary">{u.dni}</span></div>}
            {u.turno && <div><span className="text-text-muted">Turno: </span><span className="text-text-primary capitalize">{u.turno}</span></div>}
            <div><span className="text-text-muted">Creado: </span><span className="text-text-primary">{new Date(u.creado_en).toLocaleDateString('es-PE')}</span></div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ============================================================================
// ModalUsuario — Crear / Editar
// ============================================================================
function ModalUsuario({ tipo, usuario, onClose, onDone }: {
  tipo: 'crear' | 'editar' | null;
  usuario: Usuario | null;
  onClose: () => void;
  onDone: () => void;
}) {
  // El padre lo monta con una "key" distinta en cada apertura (ver más abajo), así que este
  // estado inicial se calcula siempre desde cero: vacío al crear, con los datos al editar.
  const [form, setForm] = useState(() => ({
    username: tipo === 'editar' && usuario ? usuario.username : '',
    password: '',
    nombres: tipo === 'editar' && usuario ? usuario.nombres : '',
    apellidos: tipo === 'editar' && usuario ? usuario.apellidos : '',
    rol: (tipo === 'editar' && usuario ? usuario.rol : 'recepcionista') as 'admin' | 'recepcionista' | 'limpieza' | 'lavanderia',
    rol_secundario: (tipo === 'editar' && usuario ? usuario.rol_secundario ?? '' : '') as '' | 'recepcionista' | 'limpieza',
    email: tipo === 'editar' && usuario ? usuario.email ?? '' : '',
    telefono: tipo === 'editar' && usuario ? usuario.telefono ?? '' : '',
    dni: tipo === 'editar' && usuario ? usuario.dni ?? '' : '',
    turno: (tipo === 'editar' && usuario ? usuario.turno ?? '' : '') as '' | 'mañana' | 'tarde' | 'noche' | 'rotativo',
  }));
  const [busy, setBusy] = useState(false);

  const set = (k: string, v: string) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async () => {
    if (!form.nombres.trim() || !form.apellidos.trim()) { toast.error('Nombres y apellidos son requeridos'); return; }
    if (tipo === 'crear' && !form.username.trim()) { toast.error('El username es requerido'); return; }
    if (tipo === 'crear' && form.password.length < 6) { toast.error('La contraseña debe tener al menos 6 caracteres'); return; }

    setBusy(true);
    try {
      const body = {
        ...(tipo === 'crear' ? { username: form.username, password: form.password } : {}),
        ...(tipo === 'editar' && form.password ? { password: form.password } : {}),
        nombres: form.nombres.trim(),
        apellidos: form.apellidos.trim(),
        rol: form.rol,
        rol_secundario: form.rol_secundario || null,
        email: form.email.trim() || null,
        telefono: form.telefono.trim() || null,
        dni: form.dni.trim() || null,
        turno: form.turno || null,
      };

      if (tipo === 'crear') {
        await api.post('/personal', body);
        toast.success('Cuenta creada correctamente');
      } else if (usuario) {
        await api.put(`/personal/${usuario.id}`, body);
        toast.success('Cuenta actualizada');
      }
      onDone();
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={!!tipo}
      onClose={onClose}
      title={tipo === 'crear' ? 'Nueva cuenta de usuario' : `Editar — ${usuario?.nombres ?? ''}`}
      size="md"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="nombres">Nombres *</Label>
            <Input id="nombres" value={form.nombres} onChange={e => set('nombres', e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="apellidos">Apellidos *</Label>
            <Input id="apellidos" value={form.apellidos} onChange={e => set('apellidos', e.target.value)} className="mt-1" />
          </div>
        </div>

        {tipo === 'crear' && (
          <div>
            <Label htmlFor="username">Username *</Label>
            <Input id="username" value={form.username} onChange={e => set('username', e.target.value)} className="mt-1" placeholder="ej: recep4" autoComplete="off" />
          </div>
        )}

        <div>
          <Label htmlFor="password">{tipo === 'crear' ? 'Contraseña *' : 'Nueva contraseña (dejar vacío para no cambiar)'}</Label>
          <Input id="password" type="password" value={form.password} onChange={e => set('password', e.target.value)} className="mt-1" autoComplete="new-password" />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="rol">Rol *</Label>
            <select id="rol" value={form.rol} onChange={e => set('rol', e.target.value)}
              className="w-full h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary mt-1 text-sm"
            >
              <option value="admin">Admin</option>
              <option value="recepcionista">Recepcionista</option>
              <option value="limpieza">Limpieza</option>
              <option value="lavanderia">Lavandería</option>
            </select>
          </div>
          <div>
            <Label htmlFor="rol_secundario">Rol secundario</Label>
            <select id="rol_secundario" value={form.rol_secundario} onChange={e => set('rol_secundario', e.target.value)}
              className="w-full h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary mt-1 text-sm"
            >
              <option value="">Ninguno</option>
              <option value="recepcionista">Recepcionista</option>
              <option value="limpieza">Limpieza</option>
              <option value="lavanderia">Lavandería</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="turno">Turno</Label>
            <select id="turno" value={form.turno} onChange={e => set('turno', e.target.value)}
              className="w-full h-10 px-3 rounded-md bg-bg-elevated border border-border-color text-text-primary mt-1 text-sm"
            >
              <option value="">Sin turno</option>
              <option value="mañana">Mañana</option>
              <option value="tarde">Tarde</option>
              <option value="noche">Noche</option>
              <option value="rotativo">Rotativo</option>
            </select>
          </div>
          <div>
            <Label htmlFor="dni">DNI</Label>
            <Input id="dni" value={form.dni} onChange={e => set('dni', e.target.value)} className="mt-1" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" value={form.email} onChange={e => set('email', e.target.value)} className="mt-1" />
          </div>
          <div>
            <Label htmlFor="telefono">Teléfono</Label>
            <Input id="telefono" value={form.telefono} onChange={e => set('telefono', e.target.value)} className="mt-1" />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button onClick={handleSubmit} isLoading={busy}>
            <Shield className="size-4" />
            {tipo === 'crear' ? 'Crear cuenta' : 'Guardar cambios'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

// ============================================================================
// ModalPassword — Cambiar contraseña
// ============================================================================
function ModalPassword({ usuario, onClose, onDone, onTemporal }: {
  usuario: Usuario | null;
  onClose: () => void;
  onDone: () => void;
  onTemporal: (u: Usuario) => void;
}) {
  const [password, setPassword] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async () => {
    if (password.length < 6) { toast.error('Mínimo 6 caracteres'); return; }
    if (password !== confirmar) { toast.error('Las contraseñas no coinciden'); return; }
    if (!usuario) return;
    setBusy(true);
    try {
      await api.put(`/personal/${usuario.id}`, { password, nombres: usuario.nombres, apellidos: usuario.apellidos, rol: usuario.rol });
      onDone();
      onClose();
      setPassword(''); setConfirmar('');
    } catch (e) {
      toast.error(e instanceof ApiError ? e.message : 'Error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={!!usuario} onClose={onClose}
      title={`Cambiar contraseña — ${usuario?.nombres ?? ''}`}
      size="sm"
    >
      <div className="space-y-4">
        <div>
          <Label htmlFor="new-pass">Nueva contraseña</Label>
          <Input id="new-pass" type="password" value={password} onChange={e => setPassword(e.target.value)} className="mt-1" />
        </div>
        <div>
          <Label htmlFor="confirm-pass">Confirmar contraseña</Label>
          <Input id="confirm-pass" type="password" value={confirmar} onChange={e => setConfirmar(e.target.value)} className="mt-1" />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancelar</Button>
          <Button onClick={handleSubmit} isLoading={busy}>
            <KeyRound className="size-4" />Cambiar contraseña
          </Button>
        </div>
        {usuario && (
          <div className="border-t border-border-color pt-3">
            <p className="text-xs text-text-muted">¿La persona no está presente o la olvidó? Genera una clave temporal al azar: la entregas en persona y ella crea la suya al ingresar.</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => onTemporal(usuario)} disabled={busy}>Generar clave temporal</Button>
          </div>
        )}
      </div>
    </Modal>
  );
}

// ============================================================================
// ClaveTemporalModal — muestra la clave una sola vez
// ============================================================================
function ClaveTemporalModal({ dato, onClose }: { dato: { usuario: string; nombre: string; clave: string } | null; onClose: () => void }) {
  const [copiada, setCopiada] = useState(false);
  const copiar = async () => {
    if (!dato) return;
    try { await navigator.clipboard.writeText(dato.clave); setCopiada(true); setTimeout(() => setCopiada(false), 2000); } catch { toast.error('No se pudo copiar; anótala a mano'); }
  };
  return (
    <Modal open={!!dato} onClose={onClose} title="Clave temporal lista" size="sm">
      {dato && (
        <div className="space-y-4">
          <p className="text-sm text-text-secondary">
            Entrégasela a <strong className="text-text-primary">{dato.nombre}</strong> (usuario <span className="font-mono">{dato.usuario}</span>). Al ingresar, el sistema le pedirá crear su propia contraseña.
          </p>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-accent/40 bg-accent/10 px-4 py-3">
            <span className="select-all font-mono text-2xl font-bold tracking-wider text-text-primary" aria-label="Clave temporal">{dato.clave}</span>
            <Button size="sm" variant="outline" onClick={copiar}>{copiada ? <Check className="size-4" /> : <Copy className="size-4" />}{copiada ? 'Copiada' : 'Copiar'}</Button>
          </div>
          <p className="text-xs text-warning">Se muestra una sola vez: no queda guardada en ninguna parte. Si la pierdes, genera otra.</p>
          <div className="flex justify-end"><Button onClick={onClose}>Listo</Button></div>
        </div>
      )}
    </Modal>
  );
}
