import { Router } from 'express';
import { HabitacionModel } from '../models/habitacion.model.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { NotFoundError } from '../utils/errors.js';

export const habitacionesRouter = Router();

// Todas las rutas requieren auth
habitacionesRouter.use(requireAuth);

// ----------------------------------------------------------------------------
// GET /api/habitaciones - lista todas
// ----------------------------------------------------------------------------
habitacionesRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { estado_limpieza } = req.query;

    // Limpieza solo ve habitaciones que necesitan atención
    if (req.user!.rol === 'limpieza') {
      const habs = await HabitacionModel.listByEstadoLimpieza([
        'sucia',
        'en_limpieza',
        'limpieza_pendiente_validacion',
      ]);
      res.json(habs);
      return;
    }

    // Filtro opcional por estado_limpieza para admin/recepción
    if (typeof estado_limpieza === 'string') {
      const estados = estado_limpieza.split(',') as Array<
        'limpia' | 'sucia' | 'en_limpieza' | 'limpieza_pendiente_validacion'
      >;
      const habs = await HabitacionModel.listByEstadoLimpieza(estados);
      res.json(habs);
      return;
    }

    const habs = await HabitacionModel.listAll();
    res.json(habs);
  })
);

// ----------------------------------------------------------------------------
// GET /api/habitaciones/dashboard - stats del dashboard
// ----------------------------------------------------------------------------
habitacionesRouter.get(
  '/dashboard',
  requireRole('admin', 'recepcionista'),
  asyncHandler(async (_req, res) => {
    const stats = await HabitacionModel.getDashboardStats();
    if (!stats) {
      throw new NotFoundError('No se encontraron estadísticas del dashboard');
    }
    res.json(stats);
  })
);

// ----------------------------------------------------------------------------
// GET /api/habitaciones/:id - detalle (incluye camas)
// ----------------------------------------------------------------------------
habitacionesRouter.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const hab = await HabitacionModel.findById(id);
    if (!hab) {
      throw new NotFoundError('Habitación no encontrada');
    }
    const camas = await HabitacionModel.getCamas(id);
    res.json({ ...hab, camas });
  })
);
