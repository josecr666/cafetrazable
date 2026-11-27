// Valida body, query y params con esquemas de Zod. Los datos validados quedan en req.datos.
import { z } from 'zod';
import { AppError } from '../errors.js';

// Mensajes de validación en español
z.config(z.locales.es());

export const validar = (esquemas) => (req, _res, next) => {
  req.datos = {};
  for (const parte of ['params', 'query', 'body']) {
    if (!esquemas[parte]) continue;
    const resultado = esquemas[parte].safeParse(req[parte] ?? {});
    if (!resultado.success) {
      const detalles = resultado.error.issues.map((i) => ({ campo: i.path.join('.') || parte, mensaje: i.message }));
      return next(new AppError(400, 'DATOS_INVALIDOS', 'Hay datos inválidos en la solicitud', detalles));
    }
    req.datos[parte] = resultado.data;
  }
  return next();
};
