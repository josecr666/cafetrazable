// Ejecuta en orden los archivos .sql de la carpeta migrations que aún no se han aplicado.
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './pool.js';

const carpeta = path.join(path.dirname(fileURLToPath(import.meta.url)), 'migrations');

export async function migrar({ silencioso = false } = {}) {
  await pool.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
    nombre VARCHAR(200) PRIMARY KEY, aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now())`);
  const { rows } = await pool.query('SELECT nombre FROM schema_migrations');
  const aplicadas = new Set(rows.map((r) => r.nombre));
  const archivos = (await readdir(carpeta)).filter((f) => f.endsWith('.sql')).sort();
  for (const archivo of archivos) {
    if (aplicadas.has(archivo)) continue;
    const sql = await readFile(path.join(carpeta, archivo), 'utf8');
    const cliente = await pool.connect();
    try {
      await cliente.query('BEGIN');
      await cliente.query(sql);
      await cliente.query('INSERT INTO schema_migrations (nombre) VALUES ($1)', [archivo]);
      await cliente.query('COMMIT');
      if (!silencioso) console.log(`Migración aplicada: ${archivo}`);
    } catch (error) {
      await cliente.query('ROLLBACK');
      throw new Error(`Falló la migración ${archivo}: ${error.message}`);
    } finally {
      cliente.release();
    }
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  migrar()
    .then(() => pool.end())
    .catch((error) => {
      console.error(error.message);
      process.exit(1);
    });
}
