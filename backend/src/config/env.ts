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
