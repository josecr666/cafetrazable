// Datos de demostración (ficticios) para probar el sistema: usuarios por rol, asociados, fincas, precio y entregas.
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { calcularLiquidacion } from '../domain/liquidacion.js';
import { enTransaccion, pool } from './pool.js';

export const USUARIOS_DEMO = [
  { nombre: 'Administración CaféTrazable', email: 'admin@cafetrazable.co', password: 'Admin*2027', rol: 'admin' },
  { nombre: 'Recepción de café', email: 'recepcion@cafetrazable.co', password: 'Recepcion*2027', rol: 'recepcion' },
  { nombre: 'María Elena Rojas', email: 'maria@cafetrazable.co', password: 'Asociada*2027', rol: 'asociado', documento: '1083000001' },
];

const ASOCIADOS = [
  { documento: '1083000001', nombre: 'María Elena Rojas', telefono: '3100000001', vereda: 'Santa Bárbara',
    fincas: [{ nombre: 'El Mirador', latitud: 1.968512, longitud: -75.932870, hectareas: 2.5 },
      { nombre: 'La Esperanza', latitud: 1.961204, longitud: -75.941533, hectareas: 1.2 }] },
  { documento: '1083000002', nombre: 'Jorge Iván Muñoz', telefono: '3100000002', vereda: 'Cosanza',
    fincas: [{ nombre: 'Buenavista', latitud: 1.987345, longitud: -75.912488, hectareas: 3.0 }] },
  { documento: '1083000003', nombre: 'Luz Dary Cerquera', telefono: '3100000003', vereda: 'Aguas Claras',
    fincas: [{ nombre: 'El Guamo', latitud: 1.944870, longitud: -75.958102, hectareas: 1.8 }] },
];

export async function sembrar({ siVacia = false } = {}) {
  const { rows } = await pool.query('SELECT COUNT(*) AS n FROM usuarios');
  if (siVacia && rows[0].n > 0) return false;
  await enTransaccion(async (c) => {
    const ids = {};
    for (const a of ASOCIADOS) {
      const r = await c.query(
        'INSERT INTO asociados (documento, nombre, telefono, vereda, autoriza_datos) VALUES ($1, $2, $3, $4, TRUE) RETURNING id',
        [a.documento, a.nombre, a.telefono, a.vereda]);
      ids[a.documento] = { asociado: r.rows[0].id, fincas: [] };
      for (const f of a.fincas) {
        const rf = await c.query(
          `INSERT INTO fincas (asociado_id, nombre, vereda, latitud, longitud, hectareas_cafe)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [r.rows[0].id, f.nombre, a.vereda, f.latitud, f.longitud, f.hectareas]);
        ids[a.documento].fincas.push(rf.rows[0].id);
      }
    }
    let adminId;
    for (const u of USUARIOS_DEMO) {
      const r = await c.query(
        'INSERT INTO usuarios (nombre, email, password_hash, rol, asociado_id) VALUES ($1, $2, $3, $4, $5) RETURNING id',
        [u.nombre, u.email, await bcrypt.hash(u.password, 12), u.rol, u.documento ? ids[u.documento].asociado : null]);
      if (u.rol === 'admin') adminId = r.rows[0].id;
    }
    await c.query('INSERT INTO precios_dia (fecha, precio_carga, factor_base, registrado_por) VALUES (CURRENT_DATE, 2850000, 94, $1)',
      [adminId]);
    await c.query(
      "INSERT INTO creditos (asociado_id, concepto, valor, saldo, fecha) VALUES ($1, 'Fertilizante 10 bultos', 1200000, 1200000, CURRENT_DATE - 30)",
      [ids['1083000001'].asociado]);
    // Entregas de ejemplo de los últimos días (sin descuento de crédito, para dejar saldo visible)
    const ejemplos = [
      ['1083000001', 0, 312.5, 11.5, 92.0, 4], ['1083000002', 0, 250.0, 12.8, 95.5, 3],
      ['1083000003', 0, 187.5, 11.0, 90.5, 2], ['1083000001', 1, 125.0, 12.0, 93.0, 1],
    ];
    for (const [doc, finca, kilos, humedad, factor, dias] of ejemplos) {
      const l = calcularLiquidacion({ kilos, humedad, factorRendimiento: factor, precioCarga: 2850000, factorBase: 94 });
      await c.query(
        `INSERT INTO entregas (finca_id, fecha, kilos, humedad, factor_rendimiento, precio_carga, factor_base,
                               kilos_corregidos, valor_bruto, descuento_credito, valor_neto, registrado_por)
         VALUES ($1, now() - ($2 || ' days')::interval, $3, $4, $5, 2850000, 94, $6, $7, 0, $7, $8)`,
        [ids[doc].fincas[finca], dias, kilos, humedad, factor, l.kilosCorregidos, l.valorBruto, adminId]);
    }
  });
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  sembrar({ siVacia: true })
    .then((hecho) => {
      console.log(hecho ? 'Datos de demostración cargados' : 'La base ya tenía datos; no se cargó nada');
      return pool.end();
    })
    .catch((error) => {
      console.error(error.message);
      process.exit(1);
    });
}
