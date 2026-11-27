// Prepara una base de datos de pruebas limpia y entrega la app con un agente de supertest.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ?? 'postgres://cafetrazable:cafetrazable@localhost:5432/cafetrazable_test';
process.env.JWT_SECRET = 'clave-de-pruebas-con-longitud-suficiente-123';
process.env.RATE_LIMIT_PER_MIN = '10000';

const { pool } = await import('../src/db/pool.js');
const { migrar } = await import('../src/db/migrate.js');
const { sembrar } = await import('../src/db/seed.js');
const { crearApp } = await import('../src/app.js');
const { default: request } = await import('supertest');

export { pool };

export async function reiniciarBase() {
  await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrar({ silencioso: true });
  await sembrar();
}

export const app = crearApp();
export const api = () => request(app);

export async function tokenDe(email, password) {
  const res = await api().post('/api/auth/login').send({ email, password });
  if (res.status !== 200) throw new Error(`login falló para ${email}: ${res.status}`);
  return res.body.token;
}
