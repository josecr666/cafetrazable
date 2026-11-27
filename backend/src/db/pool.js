// Acceso a PostgreSQL con un pool de conexiones y un ayudante para transacciones.
import pg from 'pg';
import config from '../config.js';

// NUMERIC (OID 1700) y BIGINT (OID 20) llegan como texto; se convierten a número porque los valores del sistema
// (pesos, kilos y conteos) caben sin pérdida en un número de JavaScript.
pg.types.setTypeParser(1700, (v) => (v === null ? null : Number(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : Number(v)));
// DATE (OID 1082) se deja como texto AAAA-MM-DD para evitar corrimientos por zona horaria.
pg.types.setTypeParser(1082, (v) => v);

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10, idleTimeoutMillis: 30_000 });

/** Ejecuta una consulta parametrizada ($1, $2...). Nunca se concatenan valores en el SQL. */
export function query(texto, parametros = []) {
  return pool.query(texto, parametros);
}

/**
 * Ejecuta `trabajo(cliente)` dentro de una transacción: confirma si termina bien y revierte si lanza un error.
 * Todas las operaciones que tocan varias tablas (liquidar, pagar, anular, conformar lotes) pasan por aquí.
 */
export async function enTransaccion(trabajo) {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await trabajo(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}

/** Registra una operación sensible en la tabla de auditoría usando el cliente de la transacción en curso. */
export function auditar(cliente, { entidad, entidadId, accion, usuarioId, detalle = null }) {
  return cliente.query(
    'INSERT INTO auditoria (entidad, entidad_id, accion, usuario_id, detalle) VALUES ($1, $2, $3, $4, $5)',
    [entidad, entidadId, accion, usuarioId, detalle],
  );
}
