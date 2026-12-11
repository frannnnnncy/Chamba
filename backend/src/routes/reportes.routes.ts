import { Router } from 'express';
import { db } from '../config/db.js';
import type { RowDataPacket } from 'mysql2';
import { asyncHandler } from '../utils/asyncHandler.js';
import { COBERTURA_COBROS_JOIN, SIN_COBRO_SQL, ESTADOS_CONTADOS_SQL } from '../utils/ingresos.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { hoyLocal } from '../utils/fecha.js';

export const reportesRouter = Router();

reportesRouter.use(requireAuth, requireRole('admin', 'recepcionista'));

// Recepción solo ve el movimiento de HOY (el administrador ve cualquier período)
reportesRouter.use((req, _res, next) => {
  if (req.user!.rol !== 'admin') {
    const hoy = hoyLocal();
    Object.defineProperty(req, 'query', { value: { ...req.query, desde: hoy, hasta: hoy }, writable: true, configurable: true });
  }
  next();
});

// ----------------------------------------------------------------------------
// GET /api/reportes/ocupacion
// ----------------------------------------------------------------------------
reportesRouter.get(
  '/ocupacion',
  asyncHandler(async (req, res) => {
    const desde =
      typeof req.query.desde === 'string' && req.query.desde
        ? req.query.desde
        : null;
    const hasta =
      typeof req.query.hasta === 'string' && req.query.hasta
        ? req.query.hasta
        : null;

    const where: string[] = [];
    const params: unknown[] = [];
    if (desde) {
      where.push('DATE(r.fecha_check_in) >= ?');
      params.push(desde);
    }
    if (hasta) {
      where.push('DATE(r.fecha_check_in) <= ?');
      params.push(hasta);
    }
    const whereClause = where.length > 0 ? 'WHERE ' + where.join(' AND ') : '';

    const [totalRows] = await db.query<RowDataPacket[]>(
      'SELECT COUNT(*) AS total FROM habitaciones'
    );
    const totalHabs = Number(totalRows[0]?.total) || 25;

    const [porDia] = await db.query<RowDataPacket[]>(
      `SELECT
         DATE(r.fecha_check_in) AS fecha,
         COUNT(DISTINCT r.habitacion_id) AS habs_ocupadas,
         COUNT(r.id) AS num_reservas,
         COALESCE(SUM(r.precio_total), 0) AS ingresos
       FROM reservas r
       ${whereClause}
       GROUP BY DATE(r.fecha_check_in)
       ORDER BY fecha DESC
       LIMIT 60`,
      params
    );

    const enriched = porDia.map((d) => ({
      fecha: d.fecha,
      habs_ocupadas: Number(d.habs_ocupadas) || 0,
      num_reservas: Number(d.num_reservas) || 0,
      ingresos: Number(d.ingresos) || 0,
      total_habs: totalHabs,
      tasa_ocupacion:
        totalHabs > 0
          ? Math.round((Number(d.habs_ocupadas) / totalHabs) * 100)
          : 0,
    }));

    res.json(enriched);
  })
);

// ----------------------------------------------------------------------------
// GET /api/reportes/ingresos
// ----------------------------------------------------------------------------
reportesRouter.get(
  '/ingresos',
  asyncHandler(async (req, res) => {
    const desde =
      typeof req.query.desde === 'string' && req.query.desde
        ? req.query.desde
        : null;
    const hasta =
      typeof req.query.hasta === 'string' && req.query.hasta
        ? req.query.hasta
        : null;

    const buildReservasWhere = (): { sql: string; params: unknown[] } => {
      const w: string[] = [];
      const p: unknown[] = [];
      if (desde) {
        w.push('DATE(fecha_check_in) >= ?');
        p.push(desde);
      }
      if (hasta) {
        w.push('DATE(fecha_check_in) <= ?');
        p.push(hasta);
      }
      return { sql: w.length > 0 ? 'WHERE ' + w.join(' AND ') : '', params: p };
    };

    // FIX: fecha_venta (no fecha)
    const buildVentasWhere = (): { sql: string; params: unknown[] } => {
      // Solo ventas ya cobradas (las cargadas a una habitación entran al liquidarse)
      const w: string[] = ['pagado = 1'];
      const p: unknown[] = [];
      if (desde) {
        w.push('DATE(fecha_venta) >= ?');
        p.push(desde);
      }
      if (hasta) {
        w.push('DATE(fecha_venta) <= ?');
        p.push(hasta);
      }
      return { sql: w.length > 0 ? 'WHERE ' + w.join(' AND ') : '', params: p };
    };

    // Fechas sobre un campo cualquiera (cobros por fecha de pago, reservas por check-in)
    const filtroFechas = (campo: string): { sql: string; params: unknown[] } => {
      const w: string[] = [];
      const p: unknown[] = [];
      if (desde) { w.push(`DATE(${campo}) >= ?`); p.push(desde); }
      if (hasta) { w.push(`DATE(${campo}) <= ?`); p.push(hasta); }
      return { sql: w.length > 0 ? ' AND ' + w.join(' AND ') : '', params: p };
    };

    // Reservas del período (conteo; el dinero sale de los cobros, ver más abajo)
    const wR1 = buildReservasWhere();
    const [reservas] = await db.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS num_reservas FROM reservas ${wR1.sql}`,
      wR1.params
    );

    // 1) Cobros (fuente de verdad): pagos de reserva, tiempo extra, cobros directos y devoluciones (negativas)
    const fC = filtroFechas('c.fecha');
    const [cobrosPorMetodo] = await db.query<RowDataPacket[]>(
      `SELECT c.metodo_pago, c.tipo_cobro, COUNT(*) AS num, COALESCE(SUM(c.monto), 0) AS total
       FROM cobros c
       WHERE c.anulado = FALSE${fC.sql}
       GROUP BY c.metodo_pago, c.tipo_cobro`,
      fC.params
    );

    // 2) Pagos de reservas anteriores que no tienen cobro registrado
    const fR = filtroFechas('r.fecha_check_in');
    const [historicas] = await db.query<RowDataPacket[]>(
      `SELECT r.metodo_pago, COUNT(*) AS num, COALESCE(SUM(${SIN_COBRO_SQL}), 0) AS total
       FROM reservas r
       ${COBERTURA_COBROS_JOIN}
       WHERE ${ESTADOS_CONTADOS_SQL} AND ${SIN_COBRO_SQL} > 0 AND r.metodo_pago IS NOT NULL${fR.sql}
       GROUP BY r.metodo_pago`,
      fR.params
    );

    const wV = buildVentasWhere();
    const [ventas] = await db.query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS num_ventas,
         COALESCE(SUM(subtotal), 0) AS ingresos_ventas
       FROM ventas_productos ${wV.sql}`,
      wV.params
    );

    // Hospedaje = pagos de reserva + tiempo extra/extensiones + devoluciones + reservas anteriores
    // Cobros directos = cobros rápidos sin reserva
    const esDirecto = (t: unknown) => t === 'venta_directa';
    const hospedajeCobros = cobrosPorMetodo
      .filter((r) => !esDirecto(r.tipo_cobro))
      .reduce((s, r) => s + Number(r.total || 0), 0);
    const directos = cobrosPorMetodo
      .filter((r) => esDirecto(r.tipo_cobro))
      .reduce((s, r) => s + Number(r.total || 0), 0);
    const numDirectos = cobrosPorMetodo
      .filter((r) => esDirecto(r.tipo_cobro))
      .reduce((s, r) => s + Number(r.num || 0), 0);
    const hospedajeHistorico = historicas.reduce((s, r) => s + Number(r.total || 0), 0);
    const hospedaje = hospedajeCobros + hospedajeHistorico;

    const metodos = new Map<string, { num: number; total: number }>();
    for (const r of [...cobrosPorMetodo, ...historicas]) {
      const m = r.metodo_pago as string;
      const acc = metodos.get(m) ?? { num: 0, total: 0 };
      acc.num += Number(r.num) || 0;
      acc.total += Number(r.total) || 0;
      metodos.set(m, acc);
    }
    const porMetodo = Array.from(metodos.entries())
      .map(([metodo_pago, v]) => ({ metodo_pago, num: v.num, total: v.total }))
      .sort((a, b) => b.total - a.total);

    const totalGeneral = hospedaje + directos + Number(ventas[0]?.ingresos_ventas || 0);

    res.json({
      reservas: {
        num_reservas: Number(reservas[0]?.num_reservas) || 0,
        // Cobrado por hospedaje (pagos de reserva, tiempo extra y devoluciones); ya no es el precio de lista
        ingresos_reservas: hospedaje,
        pagado_reservas: hospedaje,
      },
      cobros_directos: {
        num_cobros: numDirectos,
        ingresos_cobros: directos,
      },
      ventas: {
        num_ventas: Number(ventas[0]?.num_ventas) || 0,
        ingresos_ventas: Number(ventas[0]?.ingresos_ventas) || 0,
      },
      por_metodo: porMetodo,
      total_general: totalGeneral,
    });
  })
);

// ----------------------------------------------------------------------------
// GET /api/reportes/clientes-top
// ----------------------------------------------------------------------------
reportesRouter.get(
  '/clientes-top',
  requireRole('admin'),
  asyncHandler(async (_req, res) => {
    const [rows] = await db.query<RowDataPacket[]>(
      `SELECT id, nombres, apellidos, tipo_documento, numero_documento,
              tipo_cliente, total_estancias, monto_total_gastado, fecha_ultima_estancia
       FROM clientes
       WHERE activo = TRUE
       ORDER BY monto_total_gastado DESC
       LIMIT 20`
    );
    res.json(rows);
  })
);

// ----------------------------------------------------------------------------
// GET /api/reportes/turnos
// ----------------------------------------------------------------------------
reportesRouter.get(
  '/turnos',
  asyncHandler(async (req, res) => {
    const desde = typeof req.query.desde === 'string' && req.query.desde ? req.query.desde : null;
    const hasta = typeof req.query.hasta === 'string' && req.query.hasta ? req.query.hasta : null;

    const [filasTurnos] = await db.query<RowDataPacket[]>(
      "SELECT nombre, hora_inicio AS inicio, hora_fin AS fin FROM turnos WHERE area = 'recepcion' ORDER BY orden, id"
    );
    const turnos: Array<{ nombre: string; inicio: string; fin: string }> = filasTurnos.map((t) => ({
      nombre: String(t.nombre), inicio: String(t.inicio).slice(0, 8), fin: String(t.fin).slice(0, 8),
    }));

    const dateFilter: string[] = [];
    const dateParams: unknown[] = [];
    if (desde) { dateFilter.push('DATE(r.fecha_check_in) >= ?'); dateParams.push(desde); }
    if (hasta) { dateFilter.push('DATE(r.fecha_check_in) <= ?'); dateParams.push(hasta); }
    const dateWhere = dateFilter.length > 0 ? 'AND ' + dateFilter.join(' AND ') : '';

    const resultados = await Promise.all(turnos.map(async (t) => {
      let timeFilter: string;
      if (t.inicio < t.fin) {
        timeFilter = `TIME(r.fecha_check_in) >= '${t.inicio}' AND TIME(r.fecha_check_in) < '${t.fin}'`;
      } else {
        timeFilter = `(TIME(r.fecha_check_in) >= '${t.inicio}' OR TIME(r.fecha_check_in) < '${t.fin}')`;
      }

      // Dinero de hospedaje = cobros de pago de reserva (por hora del cobro) + lo que las
      // reservas anteriores pagaron sin cobro registrado (por hora de check-in)
      // Solo cuentan reservas no canceladas (igual que Caja)
      const SIN_COBRO_CONTADO = `(CASE WHEN ${ESTADOS_CONTADOS_SQL} THEN ${SIN_COBRO_SQL} ELSE 0 END)`;
      const timeFilterC = timeFilter.replace(/r\.fecha_check_in/g, 'c.fecha');
      const dateWhereC = dateWhere.replace(/r\./g, 'c.').replace(/fecha_check_in/g, 'fecha');

      const [reservas] = await db.query<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS num_reservas,
           COALESCE(SUM(${SIN_COBRO_CONTADO}), 0) AS ingresos,
           COALESCE(SUM(CASE WHEN r.tipo_estancia = 'por_noche' THEN ${SIN_COBRO_CONTADO} ELSE 0 END), 0) AS ingresos_noches,
           COALESCE(SUM(CASE WHEN r.tipo_estancia = 'por_horas' THEN ${SIN_COBRO_CONTADO} ELSE 0 END), 0) AS ingresos_horas,
           COUNT(DISTINCT r.recepcionista_id) AS num_recepcionistas
         FROM reservas r
         ${COBERTURA_COBROS_JOIN}
         WHERE ${timeFilter} ${dateWhere}`,
        dateParams
      );

      const [anticipos] = await db.query<RowDataPacket[]>(
        `SELECT
           COALESCE(SUM(c.monto), 0) AS ingresos,
           COALESCE(SUM(CASE WHEN r.tipo_estancia = 'por_noche' THEN c.monto ELSE 0 END), 0) AS ingresos_noches,
           COALESCE(SUM(CASE WHEN r.tipo_estancia = 'por_horas' THEN c.monto ELSE 0 END), 0) AS ingresos_horas
         FROM cobros c
         LEFT JOIN reservas r ON r.id = c.reserva_id
         WHERE c.anulado = FALSE AND c.tipo_cobro = 'anticipo_reserva'
           AND ${timeFilterC} ${dateWhereC}`,
        dateParams
      );

      const [cobros] = await db.query<RowDataPacket[]>(
        `SELECT
           COUNT(*) AS num_cobros,
           COALESCE(SUM(c.monto), 0) AS ingresos_cobros
         FROM cobros c
         WHERE c.anulado = FALSE AND (c.tipo_cobro IS NULL OR c.tipo_cobro <> 'anticipo_reserva')
           AND ${timeFilterC} ${dateWhereC}`,
         dateParams
      );

      const [personal] = await db.query<RowDataPacket[]>(
        `SELECT
           CONCAT(u.nombres, ' ', u.apellidos) AS nombre,
           COUNT(r.id) AS reservas_atendidas,
           COALESCE(SUM(r.monto_pagado), 0) AS monto_gestionado
         FROM reservas r
         JOIN usuarios u ON u.id = r.recepcionista_id
         WHERE ${timeFilter} ${dateWhere}
         GROUP BY r.recepcionista_id, u.nombres, u.apellidos
         ORDER BY monto_gestionado DESC`,
        dateParams
      );

      return {
        turno: t.nombre,
        horario: `${t.inicio.slice(0,5)} - ${t.fin.slice(0,5)}`,
        num_reservas: Number(reservas[0]?.num_reservas) || 0,
        ingresos: (Number(reservas[0]?.ingresos) || 0) + (Number(anticipos[0]?.ingresos) || 0),
        ingresos_noches: (Number(reservas[0]?.ingresos_noches) || 0) + (Number(anticipos[0]?.ingresos_noches) || 0),
        ingresos_horas: (Number(reservas[0]?.ingresos_horas) || 0) + (Number(anticipos[0]?.ingresos_horas) || 0),
        ingresos_cobros: Number(cobros[0]?.ingresos_cobros) || 0,
        total:
          (Number(reservas[0]?.ingresos) || 0) +
          (Number(anticipos[0]?.ingresos) || 0) +
          (Number(cobros[0]?.ingresos_cobros) || 0),
        personal: personal.map(p => ({
          nombre: p.nombre,
          reservas_atendidas: Number(p.reservas_atendidas) || 0,
          monto_gestionado: Number(p.monto_gestionado) || 0,
        })),
      };
    }));

    res.json(resultados);
  })
);
