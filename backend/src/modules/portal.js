// Portal del asociado: cada asociado consulta únicamente su propia información.
import { Router } from 'express';
import { query } from '../db/pool.js';
import { noEncontrado } from '../errors.js';
import { permitir } from '../middlewares/auth.js';

const router = Router();

router.get('/resumen', permitir('asociado'), async (req, res) => {
  // El identificador sale del token firmado, nunca de un parámetro: así un asociado no puede consultar a otro.
  const asociadoId = req.usuario.asociadoId;
  const [asociado, fincas, entregas, creditos, anio] = await Promise.all([
    query(
      `SELECT a.id, a.nombre, a.vereda, s.saldo AS saldo_credito
         FROM asociados a JOIN v_saldo_asociado s ON s.asociado_id = a.id WHERE a.id = $1`,
      [asociadoId],
    ),
    query('SELECT id, nombre, vereda, hectareas_cafe FROM fincas WHERE asociado_id = $1 ORDER BY nombre', [asociadoId]),
    query(
      `SELECT e.id, e.fecha, f.nombre AS finca, e.kilos, e.humedad, e.factor_rendimiento, e.kilos_corregidos,
              e.precio_carga, e.valor_bruto, e.descuento_credito, e.valor_neto, e.estado
         FROM entregas e JOIN fincas f ON f.id = e.finca_id
        WHERE f.asociado_id = $1 ORDER BY e.fecha DESC LIMIT 20`,
      [asociadoId],
    ),
    query('SELECT id, concepto, valor, saldo, fecha FROM creditos WHERE asociado_id = $1 ORDER BY fecha DESC', [asociadoId]),
    query(
      `SELECT COALESCE(SUM(e.kilos_corregidos), 0) AS kilos, COALESCE(SUM(e.valor_neto), 0) AS valor_neto,
              COUNT(*) AS entregas
         FROM entregas e JOIN fincas f ON f.id = e.finca_id
        WHERE f.asociado_id = $1 AND e.estado <> 'anulada' AND e.fecha >= date_trunc('year', now())`,
      [asociadoId],
    ),
  ]);
  if (!asociado.rows[0]) throw noEncontrado('El asociado');
  res.json({ asociado: asociado.rows[0], fincas: fincas.rows, entregas: entregas.rows, creditos: creditos.rows,
    anio: anio.rows[0] });
});

export default router;
