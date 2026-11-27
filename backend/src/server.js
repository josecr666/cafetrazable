// Punto de entrada: verifica la base de datos, aplica migraciones (opcional) e inicia el servidor HTTP.
import { crearApp } from './app.js';
import config from './config.js';
import { migrar } from './db/migrate.js';
import { pool } from './db/pool.js';
import { sembrar } from './db/seed.js';

async function iniciar() {
  await pool.query('SELECT 1'); // falla rápido si la base de datos no está disponible
  if (config.migrarAlIniciar) await migrar();
  if (config.datosDemo) await sembrar({ siVacia: true });
  const servidor = crearApp().listen(config.puerto, () => {
    console.log(`CaféTrazable API escuchando en http://localhost:${config.puerto} (${config.entorno})`);
    console.log(`Documentación: http://localhost:${config.puerto}/api/docs`);
  });
  const cerrar = () => servidor.close(() => pool.end().then(() => process.exit(0)));
  process.on('SIGTERM', cerrar);
  process.on('SIGINT', cerrar);
}

iniciar().catch((error) => {
  console.error('No fue posible iniciar el servidor:', error.message);
  process.exit(1);
});
