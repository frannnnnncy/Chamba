// Atajo "Reponer stock" de Tiendita y Cafetería: lleva al catálogo mostrando primero lo agotado o con poco stock.
// Solo lo ve el administrador (es quien repone el inventario).
import { Link } from 'react-router-dom';
import { PackagePlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

export function BotonReponerStock() {
  const { user } = useAuth();
  if (user?.rol !== 'admin') return null;
  return (
    <Link
      to="/productos?tab=catalogo&reponer=1"
      className="inline-flex items-center gap-2 rounded-lg border-2 border-accent px-3.5 py-1.5 text-sm font-semibold text-accent hover:bg-accent hover:text-text-inverse transition"
      title="Abre el catálogo mostrando primero lo agotado o con poco stock, para reponerlo"
    >
      <PackagePlus className="h-4 w-4" />
      Reponer stock
    </Link>
  );
}
