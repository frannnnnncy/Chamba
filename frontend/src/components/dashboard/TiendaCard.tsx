import { useNavigate } from 'react-router-dom';
import { ShoppingBag, ArrowRight, TrendingUp } from 'lucide-react';
import { useApi } from '../../hooks/useApi';
import { api } from '../../services/api';
import { Card, CardContent } from '../ui/Card';
import { Button } from '../ui/Button';

// ============================================================================
// TiendaCard.tsx — Tarjeta de acceso rápido a la Tiendita, estilo CobroRapidoCard
// UBICACIÓN: src/components/dashboard/TiendaCard.tsx
// ============================================================================
// A diferencia de Cobro Rápido (que abre un modal), esta tarjeta navega a la
// página completa /tiendita, porque el POS necesita más espacio (grid de
// categorías + productos + carrito) del que entra en un modal.
//
// El resumen "Hoy" de abajo espera un endpoint análogo al de cobros:
//   GET /api/productos/ventas/resumen/hoy
//   -> { total_monto: number, total_ventas: number }
// Si aún no existe ese endpoint en tu backend, bórralo (marcado abajo) y
// deja solo el header con el botón — no bloquea el resto de la tarjeta.
// ============================================================================

interface VentasResumenHoy {
  total_monto: number;
  total_ventas: number;
}

export function TiendaCard() {
  const navigate = useNavigate();
  const resumen = useApi<VentasResumenHoy>(() =>
    api.get('/productos/ventas/resumen/hoy')
  );

  const total = resumen.data?.total_monto ?? 0;
  const numVentas = resumen.data?.total_ventas ?? 0;

  return (
    <Card className="h-full rounded-2xl border-accent/25 bg-gradient-to-br from-accent/5 to-transparent">
      <CardContent className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="size-12 rounded-xl bg-accent/15 border border-accent/40 flex items-center justify-center">
              <ShoppingBag className="size-6 text-accent" />
            </div>
            <div>
              <h3 className="font-semibold text-text-primary">Tiendita</h3>
              <p className="text-xs text-text-secondary">
                Vender productos o cargar a la cuenta de un huésped
              </p>
            </div>
          </div>
          <Button onClick={() => navigate('/tiendita')} size="md">
            Ir a la tienda
            <ArrowRight className="size-4" />
          </Button>
        </div>

        {/* Resumen de hoy — bórralo si aún no tienes el endpoint (ver comentario arriba) */}
        <div className="border-t border-border-color pt-4">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs text-text-muted uppercase tracking-wide">
              Hoy
            </p>
            <TrendingUp className="size-4 text-accent" />
          </div>
          <div className="flex items-baseline gap-2 mb-1">
            <p className="text-2xl font-semibold text-accent tabular-nums">
              S/ {total.toFixed(2)}
            </p>
            <p className="text-xs text-text-secondary">
              · {numVentas} venta{numVentas !== 1 ? 's' : ''}
            </p>
          </div>
          {numVentas === 0 && (
            <p className="text-xs text-text-muted">
              Aún no hay ventas registradas hoy
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
