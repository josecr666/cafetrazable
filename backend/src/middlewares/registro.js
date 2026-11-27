// Asigna un identificador a cada solicitud y registra método, ruta, estado y duración.
import { randomUUID } from 'node:crypto';
import config from '../config.js';

export function registro(req, res, next) {
  req.id = randomUUID();
  res.set('X-Request-Id', req.id);
  const inicio = process.hrtime.bigint();
  res.on('finish', () => {
    if (config.entorno === 'test') return;
    const ms = Number(process.hrtime.bigint() - inicio) / 1e6;
    console.log(`${new Date().toISOString()} ${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)} ms`);
  });
  next();
}
