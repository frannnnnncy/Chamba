// ============================================================================
// generarAdminSql.ts — crea la sentencia SQL del usuario administrador
//
// Se ejecuta en TU computadora (no en el servidor). Imprime un INSERT con la
// contraseña ya cifrada, para pegarlo en phpMyAdmin (Plesk) después de importar
// la base de datos. La contraseña en texto no se guarda en ningún archivo.
//
// Uso:
//   npm run admin:sql -- "MiContraseñaLarga123"
//   npm run admin:sql -- "MiContraseñaLarga123" miusuario
// ============================================================================

import bcrypt from 'bcryptjs';

const [, , password, usuario = 'admin'] = process.argv;

if (!password || password.length < 8) {
  console.error('Uso: npm run admin:sql -- "<contraseña de al menos 8 caracteres>" [usuario]');
  process.exit(1);
}
if (!/^[a-zA-Z0-9._-]{3,50}$/.test(usuario)) {
  console.error('El usuario solo puede tener letras, números, punto, guion y guion bajo (3 a 50 caracteres).');
  process.exit(1);
}

const hash = bcrypt.hashSync(password, 10);

console.log('-- Pega esto en phpMyAdmin (pestaña SQL) con la base de datos del hotel seleccionada:');
console.log('');
console.log(
  `INSERT INTO usuarios (username, password_hash, nombres, apellidos, rol, activo)\n` +
    `VALUES ('${usuario}', '${hash}', 'Administrador', 'del Sistema', 'admin', 1);`
);
console.log('');
console.log('-- Después entra con ese usuario y crea al resto del personal desde la pantalla "Personal".');
