// Manejo centralizado de errores: convierte cualquier error en una respuesta JSON coherente
// y nunca expone detalles internos (trazas, SQL) al cliente.
import config from '../config.js';
import { AppError } from '../errors.js';

// Códigos de error de PostgreSQL que se traducen a respuestas comprensibles
const ERRORES_PG = {
  23505: [409, 'DUPLICADO', 'Ya existe un registro con esos datos'],
  23503: [409, 'REFERENCIA_INVALIDA', 'El registro relacionado no existe o está en uso'],
  23514: [422, 'REGLA_INCUMPLIDA', 'Los datos no cumplen una regla de negocio'],
  '22P02': [400, 'FORMATO_INVALIDO', 'Un valor no tiene el formato esperado'],
  P0001: [409, 'OPERACION_NO_PERMITIDA', null],
};

export function noEncontradoRuta(req, _res, next) {
  next(new AppError(404, 'RUTA_NO_ENCONTRADA', `No existe la ruta ${req.method} ${req.originalUrl}`));
}

// eslint-disable-next-line no-unused-vars
export function manejarErrores(error, req, res, _next) {
  let status = 500;
  let cuerpo = { codigo: 'ERROR_INTERNO', mensaje: 'Ocurrió un error inesperado. Intente de nuevo.' };

  if (error instanceof AppError) {
    status = error.status;
    cuerpo = { codigo: error.codigo, mensaje: error.message, detalles: error.detalles };
  } else if (error.type === 'entity.parse.failed') {
    status = 400;
    cuerpo = { codigo: 'JSON_INVALIDO', mensaje: 'El cuerpo de la solicitud no es un JSON válido' };
  } else if (error.type === 'entity.too.large') {
    status = 413;
    cuerpo = { codigo: 'SOLICITUD_GRANDE', mensaje: 'La solicitud supera el tamaño permitido' };
  } else if (ERRORES_PG[error.code]) {
    const [s, codigo, mensaje] = ERRORES_PG[error.code];
    status = s;
    cuerpo = { codigo, mensaje: mensaje ?? error.message };
  }

  if (status >= 500) {
    console.error(`[${req.id}] ${req.method} ${req.originalUrl}:`, error);
  }
  if (!config.produccion && status >= 500) cuerpo.depuracion = error.message;
  res.status(status).json({ error: { ...cuerpo, solicitud: req.id } });
}
