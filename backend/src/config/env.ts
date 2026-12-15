import 'dotenv/config';
import { z } from 'zod';

/**
 * Esquema de validación de variables de entorno.
 * Si falta algo o es inválido, el servidor no arranca y te dice qué falta.
 */
const envSchema = z.object({
  PORT: z
    .string()
    .default('3000')
    .transform((value) => Number(value))
    .refine((value) => Number.isInteger(value) && value > 0 && value < 65536, {
      message: 'PORT debe ser un número entero entre 1 y 65535',
    }),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  DB_HOST: z.string().default('localhost'),
  DB_PORT: z
    .string()
    .default('3306')
    .transform((value) => Number(value))
    .refine((value) => Number.isInteger(value) && value > 0 && value < 65536, {
      message: 'DB_PORT debe ser un número entero entre 1 y 65535',
    }),
  DB_USER: z.string().default('root'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().default('hotel_system'),
  /** Zona horaria de la sesión MySQL (Perú no tiene horario de verano: -05:00 fijo) */
  DB_TIMEZONE: z.string().default('-05:00'),
  /** Opcional: fuerza el modo SQL de cada conexión (ej. el de un hosting estricto) para probar o igualar entornos */
  DB_SQL_MODE: z.string().optional(),

  /** Conexiones simultáneas a MySQL. Cuidado: el hosting compartido suele limitar las conexiones por usuario. */
  DB_POOL_SIZE: z.string().default('15').transform(Number).refine((v) => Number.isInteger(v) && v >= 2 && v <= 100, { message: 'DB_POOL_SIZE entre 2 y 100' }),
  /** Peticiones que pueden esperar una conexión libre antes de responder "servidor ocupado" (en vez de colgarse) */
  DB_QUEUE_LIMIT: z.string().default('200').transform(Number).refine((v) => Number.isInteger(v) && v >= 0, { message: 'DB_QUEUE_LIMIT inválido' }),
  /** Segundos máximos de una petición antes de cortarla con aviso (evita pantallas colgadas) */
  REQUEST_TIMEOUT_SECONDS: z.string().default('30').transform(Number).refine((v) => Number.isInteger(v) && v >= 5 && v <= 300, { message: 'REQUEST_TIMEOUT_SECONDS entre 5 y 300' }),
  /** Peticiones por minuto permitidas a la API por dirección IP (todo el personal de un hotel comparte la misma) */
  API_RATE_LIMIT_PER_MINUTE: z.string().default('1200').transform(Number).refine((v) => Number.isInteger(v) && v >= 60, { message: 'API_RATE_LIMIT_PER_MINUTE mínimo 60' }),

  /** Intentos de "olvidé mi contraseña" por IP cada 15 minutos (el código del admin permite el doble) */
  RECOVERY_RATE_LIMIT: z.string().default('5').transform(Number).refine((v) => Number.isInteger(v) && v >= 1, { message: 'RECOVERY_RATE_LIMIT inválido' }),
  /** Correo de respaldo del ADMINISTRADOR: recibe el código para recuperar su contraseña */
  ADMIN_RECOVERY_EMAIL: z.string().trim().email().optional().or(z.literal('').transform(() => undefined)),
  /** Clave que permite a la tarea programada del servidor (Plesk) pedir el resumen diario por correo. Sin ella, esa ruta no existe. */
  CRON_TOKEN: z.string().trim().min(24, 'CRON_TOKEN debe tener al menos 24 caracteres').optional().or(z.literal('').transform(() => undefined)),
  /** ID de cliente de Google (Cloud Console → Credenciales). Sin él, el botón "Continuar con Google" no aparece. */
  GOOGLE_CLIENT_ID: z.string().trim().optional().transform((v) => v || undefined),
  /** Servidor de correo (SMTP). Sin SMTP_HOST el correo no está configurado y el sistema funciona igual. */
  SMTP_HOST: z.string().trim().optional().transform((v) => v || undefined),
  SMTP_PORT: z.string().default('587').transform(Number),
  SMTP_USER: z.string().trim().optional().transform((v) => v || undefined),
  SMTP_PASS: z.string().optional().transform((v) => v || undefined),
  SMTP_FROM: z.string().trim().optional().transform((v) => v || undefined),

  JWT_SECRET: z.string().min(16, 'JWT_SECRET debe tener al menos 16 caracteres'),
  JWT_REFRESH_SECRET: z.string().min(16, 'JWT_REFRESH_SECRET debe tener al menos 16 caracteres'),
  JWT_ACCESS_EXPIRES: z.string().default('15m'),
  JWT_REFRESH_EXPIRES: z.string().default('7d'),

  BCRYPT_ROUNDS: z
    .string()
    .default('10')
    .transform((value) => Number(value))
    .refine((value) => Number.isInteger(value) && value > 0, {
      message: 'BCRYPT_ROUNDS debe ser un número entero mayor a 0',
    }),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Variables de entorno inválidas:');
  console.error(parsed.error.flatten().fieldErrors);
  console.error('\n💡 Asegúrate de tener un archivo .env basado en .env.example');
  process.exit(1);
}

export const env = parsed.data;

// En producción no se aceptan los secretos de ejemplo del .env.example
if (env.NODE_ENV === 'production') {
  const ejemplo = (v: string) => /cambiar_esto|changeme|secret|ejemplo/i.test(v);
  if (ejemplo(env.JWT_SECRET) || ejemplo(env.JWT_REFRESH_SECRET)) {
    console.error('❌ En producción JWT_SECRET y JWT_REFRESH_SECRET deben ser valores aleatorios propios, no los del ejemplo.');
    console.error('   Genera uno con: node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"');
    process.exit(1);
  }
  if (env.JWT_SECRET === env.JWT_REFRESH_SECRET) {
    console.error('❌ JWT_SECRET y JWT_REFRESH_SECRET deben ser distintos.');
    process.exit(1);
  }
}
