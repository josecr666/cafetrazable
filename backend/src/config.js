// Configuración centralizada. Lee las variables de entorno (archivo .env opcional) y valida las críticas.
try {
  process.loadEnvFile?.();
} catch {
  // sin archivo .env: se usan las variables del entorno
}

const entorno = process.env.NODE_ENV ?? 'development';
const produccion = entorno === 'production';

const config = {
  entorno,
  produccion,
  puerto: Number(process.env.PORT ?? 3000),
  databaseUrl: process.env.DATABASE_URL ?? 'postgres://cafetrazable:cafetrazable@localhost:5432/cafetrazable',
  jwtSecret: process.env.JWT_SECRET ?? (produccion ? '' : 'solo-para-desarrollo-cambiar'),
  jwtExpira: process.env.JWT_EXPIRES_IN ?? '8h',
  origenesPermitidos: (process.env.CORS_ORIGINS ?? 'http://localhost:5173').split(',').map((o) => o.trim()),
  migrarAlIniciar: process.env.MIGRATE_ON_START === 'true',
  // Solo debe activarse cuando la app está detrás de un proxy inverso que agrega X-Forwarded-For (p. ej., TRUST_PROXY=1).
  // Sin proxy, aceptar esa cabecera permitiría falsificar la IP y evadir el límite de intentos de inicio de sesión.
  proxyConfiable: process.env.TRUST_PROXY ? (/^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY) : false,
  // La documentación Swagger es pública por defecto; en producción puede ocultarse con API_DOCS=false
  docsPublicas: process.env.API_DOCS !== 'false',
  // máximo de peticiones por minuto y por IP a la API
  limitePorMinuto: Number(process.env.RATE_LIMIT_PER_MIN ?? 100),
  datosDemo: process.env.SEED_DEMO === 'true',
  // porcentaje máximo de cada liquidación que se descuenta para abonar a créditos de insumos
  porcentajeDescuentoCredito: Number(process.env.CREDIT_DISCOUNT_PCT ?? 30),
};

if (produccion && config.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET debe tener al menos 32 caracteres en producción');
}

export default config;
