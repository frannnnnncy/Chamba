// ============================================================================
// restablecerAdminSql.ts — "Olvidé la contraseña del administrador"
//
// Se ejecuta en TU computadora (no en el servidor) y NO necesita conectarse a la base de datos.
// Imprime una sentencia UPDATE con la contraseña nueva ya cifrada, para pegarla en phpMyAdmin
// (Plesk, pestaña SQL, con la base del hotel seleccionada). La contraseña no se guarda en ningún archivo.
// También reactiva la cuenta si estuviera deshabilitada y borra la exigencia de cambio de clave.
//
// Uso:
//   npm run admin:restablecer -- "NuevaContraseñaLarga123"
//   npm run admin:restablecer -- "NuevaContraseñaLarga123" miusuario
// ============================================================================

import bcrypt from 'bcryptjs';

const [, , password, usuario = 'admin'] = process.argv;

if (!password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
  console.error('Uso: npm run admin:restablecer -- "<contraseña de al menos 8 caracteres, con letras y un número>" [usuario]');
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
  `UPDATE usuarios SET password_hash = '${hash}', debe_cambiar_password = 0, activo = 1\n` +
    `WHERE username = '${usuario}' AND rol = 'admin';`
);
console.log('');
console.log('-- Debe decir "1 fila afectada". Si dice 0 filas, el usuario no existe o no es administrador: revisa el nombre.');
console.log('-- Después entra con esa contraseña y cámbiala por otra desde el sistema si quieres.');
