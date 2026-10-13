// ============================================================================
// zonaHoraria.ts — fija la zona horaria de la aplicación.
//
// IMPORTANTE: este archivo debe importarse PRIMERO en index.ts, antes de
// cualquier otro módulo. El sistema usa "hoy", los turnos y las horas de
// check-in/check-out de Perú; si el servidor está en otra zona (lo normal en un
// hosting), sin esto las fechas, los turnos y los cobros del día salen corridos.
// ============================================================================

import 'dotenv/config';

export const ZONA_HORARIA = process.env.APP_TZ || 'America/Lima';
process.env.TZ = ZONA_HORARIA;
