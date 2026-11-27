// Construcción de la aplicación Express: seguridad, rutas de la API, documentación Swagger y frontend compilado.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import helmet from 'helmet';
import swaggerUi from 'swagger-ui-express';
import YAML from 'yaml';
import config from './config.js';
import { autenticar } from './middlewares/auth.js';
import { AppError } from './errors.js';
import { manejarErrores, noEncontradoRuta } from './middlewares/errores.js';
import { registro } from './middlewares/registro.js';
import asociados from './modules/asociados.js';
import auth from './modules/auth.js';
import entregas from './modules/entregas.js';
import lotes from './modules/lotes.js';
import portal from './modules/portal.js';
import precios from './modules/precios.js';
import reportes from './modules/reportes.js';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const especificacion = YAML.parse(readFileSync(path.join(aqui, 'docs', 'openapi.yaml'), 'utf8'));
const carpetaFrontend = path.join(aqui, '..', 'public');

export function crearApp() {
  const app = express();
  // Solo detrás de un proxy inverso real se confía en X-Forwarded-For (variable TRUST_PROXY)
  if (config.proxyConfiable) app.set('trust proxy', config.proxyConfiable);
  app.disable('x-powered-by');

  app.use(registro);
  app.use(helmet());
  app.use(cors({ origin: config.origenesPermitidos }));
  app.use(express.json({ limit: '100kb' }));

  // Límite general de peticiones por IP: protege la API frente a abuso o denegación de servicio
  app.use('/api', rateLimit({
    windowMs: 60 * 1000,
    limit: config.limitePorMinuto,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => next(new AppError(429, 'DEMASIADAS_SOLICITUDES', 'Demasiadas solicitudes; espere un minuto')),
  }));

  // Documentación interactiva de la API (OpenAPI 3 con Swagger UI); se puede ocultar con API_DOCS=false
  if (config.docsPublicas) {
    app.get('/api/openapi.json', (_req, res) => res.json(especificacion));
    app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(especificacion, { customSiteTitle: 'CaféTrazable API' }));
  }

  app.get('/api/salud', (_req, res) => res.json({ estado: 'ok', hora: new Date().toISOString() }));
  app.use('/api/auth', auth);

  // A partir de aquí todas las rutas exigen sesión iniciada
  app.use('/api', autenticar);
  app.use('/api/asociados', asociados);
  app.use('/api/precios', precios);
  app.use('/api/entregas', entregas);
  app.use('/api/lotes', lotes);
  app.use('/api/portal', portal);
  app.use('/api/reportes', reportes);
  app.use('/api', noEncontradoRuta);

  // En producción el mismo servidor entrega la aplicación React compilada
  if (existsSync(path.join(carpetaFrontend, 'index.html'))) {
    app.use(express.static(carpetaFrontend, { maxAge: '7d', index: false }));
    app.get('/{*ruta}', (_req, res) => res.sendFile(path.join(carpetaFrontend, 'index.html')));
  }

  app.use(noEncontradoRuta);
  app.use(manejarErrores);
  return app;
}
