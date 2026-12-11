import { Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { NotificacionesProvider } from './context/NotificacionesContext';
import { ConfirmHost } from './components/dialogs/ConfirmDialog';
import { AppLayout } from './components/layout/AppLayout';
import LoginPage from './pages/Login';
import { CambiarPasswordObligatorio } from './components/auth/CambiarPasswordObligatorio';
import DashboardPage from './pages/Dashboard';
import LimpiezaPage from './pages/Limpieza';
import HabitacionesPage from './pages/Habitaciones';
import ClientesPage from './pages/Clientes';
import ReservasPage from './pages/Reservas';
import TarifasPage from './pages/Tarifas';
import PersonalPage from './pages/Personal';
import ProductosPage from './pages/Productos';
import ReportesPage from './pages/Reportes';
import ConfiguracionPage from './pages/Configuracion';
import CajaPage from './pages/Caja';
import FacturacionPage from './pages/Facturacion';
import CuentasPage from './pages/Cuentas';
import TiendaPage from './pages/TiendaPOS';
import CafeteriaPage from './pages/CafeteriaPOS';
import LavanderiaPage from './pages/Lavanderia';
import AlmacenPage from './pages/Almacen';
import NotificacionesPage from './pages/Notificaciones';
import RegistrarLimpiezaPage from './pages/RegistrarLimpieza';
import MantenimientoPage from './pages/Mantenimiento';
import PresupuestoPage from './pages/Presupuesto';
import RecepcionChecklistPage from './pages/RecepcionChecklist';
import MiTurnoPage from './pages/MiTurno';
import AdministracionGeneralPage from './pages/AdministracionGeneral';
import ReportesPersonalPage from './pages/ReportesPersonal';
import { Hotel } from 'lucide-react';
import type { Rol } from './types';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Hotel className="size-8 text-accent animate-pulse" />
          <p className="text-sm text-text-secondary">Cargando...</p>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  // Entró con una clave temporal: primero debe crear la suya
  if (user.debe_cambiar_password) return <CambiarPasswordObligatorio />;
  return <>{children}</>;
}

function PublicOnlyRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (user) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

function RoleRoute({ roles, children }: { roles: Rol[]; children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.rol)) return <Navigate to="/dashboard" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <NotificacionesProvider>
          <Routes>
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />

            <Route
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/limpieza" element={<LimpiezaPage />} />

              <Route path="/habitaciones" element={<RoleRoute roles={['admin', 'recepcionista']}><HabitacionesPage /></RoleRoute>} />
              <Route path="/clientes" element={<RoleRoute roles={['admin', 'recepcionista']}><ClientesPage /></RoleRoute>} />
              <Route path="/reservas" element={<RoleRoute roles={['admin', 'recepcionista']}><ReservasPage /></RoleRoute>} />
              <Route path="/productos" element={<RoleRoute roles={['admin', 'recepcionista']}><ProductosPage /></RoleRoute>} />
              <Route path="/reportes" element={<RoleRoute roles={['admin', 'recepcionista']}><ReportesPage /></RoleRoute>} />
              <Route path="/facturacion" element={<RoleRoute roles={['admin', 'recepcionista']}><FacturacionPage /></RoleRoute>} />
              <Route path="/tarifas" element={<RoleRoute roles={['admin']}><TarifasPage /></RoleRoute>} />
              <Route path="/personal" element={<RoleRoute roles={['admin']}><PersonalPage /></RoleRoute>} />
              <Route path="/caja" element={<RoleRoute roles={['admin']}><CajaPage /></RoleRoute>} />
              <Route path="/configuracion" element={<RoleRoute roles={['admin']}><ConfiguracionPage /></RoleRoute>} />
              <Route path="/cuentas" element={<RoleRoute roles={['admin']}><CuentasPage /></RoleRoute>} />
              <Route path="/tiendita" element={<RoleRoute roles={['admin', 'recepcionista']}><TiendaPage /></RoleRoute>} />
              <Route path="/cafeteria" element={<RoleRoute roles={['admin', 'recepcionista']}><CafeteriaPage /></RoleRoute>} />
              <Route path="/lavanderia" element={<RoleRoute roles={['admin', 'lavanderia']}><LavanderiaPage /></RoleRoute>} />
              <Route path="/almacen" element={<RoleRoute roles={['admin']}><AlmacenPage /></RoleRoute>} />
              <Route path="/mantenimiento" element={<RoleRoute roles={['admin', 'limpieza']}><MantenimientoPage /></RoleRoute>} />
              <Route path="/compras-insumos" element={<Navigate to="/almacen?tab=compras" replace />} />
              <Route path="/presupuesto" element={<RoleRoute roles={['admin']}><PresupuestoPage /></RoleRoute>} />
              <Route path="/recepcion-checklist" element={<RoleRoute roles={['admin', 'recepcionista', 'lavanderia']}><RecepcionChecklistPage /></RoleRoute>} />
              <Route path="/mi-turno" element={<RoleRoute roles={['admin', 'recepcionista', 'limpieza', 'lavanderia']}><MiTurnoPage /></RoleRoute>} />
              <Route path="/registrar-limpieza" element={<RoleRoute roles={['limpieza']}><RegistrarLimpiezaPage /></RoleRoute>} />
              <Route path="/configuracion-limpieza" element={<Navigate to="/limpieza?tab=configuracion" replace />} />
              <Route path="/notificaciones" element={<RoleRoute roles={['admin']}><NotificacionesPage /></RoleRoute>} />
              <Route path="/administracion-general" element={<RoleRoute roles={['admin']}><AdministracionGeneralPage /></RoleRoute>} />
              <Route path="/reportes-personal" element={<RoleRoute roles={['admin']}><ReportesPersonalPage /></RoleRoute>} />
              <Route path="/tarifas-horas-salida" element={<Navigate to="/tarifas" replace />} />
            </Route>

            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>

          <Toaster
            position="bottom-right"
            theme="dark"
            richColors
            toastOptions={{
              style: {
                background: 'var(--color-bg-surface)',
                border: '1px solid var(--color-border-color)',
                color: 'var(--color-text-primary)',
              },
            }}
          />
          <ConfirmHost />
        </NotificacionesProvider>
      </SocketProvider>
    </AuthProvider>
  );
}
