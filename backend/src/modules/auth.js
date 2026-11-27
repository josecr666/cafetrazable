// Inicio de sesión y datos del usuario autenticado.
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { AppError } from '../errors.js';
import { autenticar, firmarToken, revocarToken } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';

const router = Router();

// Hash de referencia: se compara aunque el correo no exista, para no revelar por el tiempo de respuesta
// qué correos están registrados.
const HASH_FICTICIO = bcrypt.hashSync('contraseña-inexistente', 10);

// Máximo 10 intentos de inicio de sesión cada 15 minutos por dirección IP (mitiga ataques de fuerza bruta)
const limiteLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: (_req, _res, next) =>
    next(new AppError(429, 'DEMASIADOS_INTENTOS', 'Demasiados intentos fallidos. Espere 15 minutos.')),
});

const esquemaLogin = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email('Correo inválido')),
  password: z.string().min(1, 'La contraseña es obligatoria').max(200),
});

router.post('/login', limiteLogin, validar({ body: esquemaLogin }), async (req, res) => {
  const { email, password } = req.datos.body;
  const { rows } = await query(
    'SELECT id, nombre, email, password_hash, rol, asociado_id, activo FROM usuarios WHERE email = $1',
    [email],
  );
  const usuario = rows[0];
  const valida = await bcrypt.compare(password, usuario?.password_hash ?? HASH_FICTICIO);
  if (!usuario || !valida || !usuario.activo) {
    throw new AppError(401, 'CREDENCIALES_INVALIDAS', 'Correo o contraseña incorrectos');
  }
  res.json({
    token: firmarToken(usuario),
    usuario: { id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol, asociadoId: usuario.asociado_id },
  });
});

router.get('/me', autenticar, async (req, res) => {
  const { rows } = await query('SELECT id, nombre, email, rol, asociado_id FROM usuarios WHERE id = $1 AND activo', [
    req.usuario.id,
  ]);
  if (!rows[0]) throw new AppError(401, 'NO_AUTENTICADO', 'El usuario ya no está activo');
  const u = rows[0];
  res.json({ id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, asociadoId: u.asociado_id });
});

// POST /api/auth/logout: invalida el token en el servidor, no solo en el navegador
router.post('/logout', autenticar, async (req, res) => {
  await revocarToken(req.token);
  res.status(204).end();
});

export default router;
