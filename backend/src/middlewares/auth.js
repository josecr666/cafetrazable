// Autenticación con JWT y autorización por rol.
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import config from '../config.js';
import { query } from '../db/pool.js';
import { AppError } from '../errors.js';

export function firmarToken(usuario) {
  return jwt.sign(
    { sub: String(usuario.id), rol: usuario.rol, asociadoId: usuario.asociado_id ?? null, nombre: usuario.nombre },
    config.jwtSecret,
    { expiresIn: config.jwtExpira, algorithm: 'HS256', jwtid: randomUUID() },
  );
}

/**
 * Exige un token válido en la cabecera Authorization: Bearer <token> y deja el usuario en req.usuario.
 * Además rechaza los tokens revocados al cerrar sesión (lista de revocación por identificador jti).
 */
export async function autenticar(req, _res, next) {
  const cabecera = req.get('authorization') ?? '';
  const [tipo, token] = cabecera.split(' ');
  if (tipo !== 'Bearer' || !token) {
    throw new AppError(401, 'NO_AUTENTICADO', 'Debe iniciar sesión');
  }
  let datos;
  try {
    datos = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new AppError(401, 'TOKEN_INVALIDO', 'La sesión expiró o no es válida');
  }
  const { rowCount } = await query('SELECT 1 FROM tokens_revocados WHERE jti = $1', [datos.jti]);
  if (rowCount > 0) throw new AppError(401, 'SESION_CERRADA', 'La sesión fue cerrada; inicie sesión de nuevo');
  req.usuario = { id: Number(datos.sub), rol: datos.rol, asociadoId: datos.asociadoId, nombre: datos.nombre };
  req.token = { jti: datos.jti, expira: new Date(datos.exp * 1000) };
  return next();
}

/** Revoca el token actual hasta su expiración y depura los registros vencidos. */
export async function revocarToken({ jti, expira }) {
  await query('INSERT INTO tokens_revocados (jti, expira) VALUES ($1, $2) ON CONFLICT DO NOTHING', [jti, expira]);
  await query('DELETE FROM tokens_revocados WHERE expira < now()');
}

/** Permite el acceso solo a los roles indicados. */
export const permitir = (...roles) => (req, _res, next) => {
  if (!req.usuario || !roles.includes(req.usuario.rol)) {
    return next(new AppError(403, 'SIN_PERMISO', 'No tiene permiso para esta operación'));
  }
  return next();
};
