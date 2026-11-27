// Reportes para la junta directiva.
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { permitir } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';

const router = Router();

const esquema = z.object({ desde: z.iso.date().optional(), hasta: z.iso.date().optional() });

router.get('/resumen', permitir('admin', 'recepcion'), validar({ query: esquema }), async (req, res) => {
  const { desde, hasta } = req.datos.query;
  const rango = [desde ?? null, hasta ?? null];
  const filtro = `e.estado <> 'anulada' AND ($1::date IS NULL OR e.fecha >= $1::date)
                  AND ($2::date IS NULL OR e.fecha < $2::date + 1)`;
  const [totales, semanas, pendientes, lotes] = await Promise.all([
    query(
      `SELECT COUNT(*) AS entregas, COALESCE(SUM(kilos_corregidos), 0) AS kilos,
              COALESCE(SUM(valor_bruto), 0) AS valor_bruto, COALESCE(SUM(descuento_credito), 0) AS abonos_credito,
              COALESCE(SUM(valor_neto), 0) AS valor_neto,
              ROUND(SUM(factor_rendimiento * kilos_corregidos) / NULLIF(SUM(kilos_corregidos), 0), 2) AS factor_ponderado
         FROM entregas e WHERE ${filtro}`,
      rango,
    ),
    query(
      `SELECT to_char(date_trunc('week', e.fecha), 'YYYY-MM-DD') AS semana, SUM(e.kilos_corregidos) AS kilos,
              SUM(e.valor_neto) AS valor_neto, COUNT(*) AS entregas
         FROM entregas e WHERE ${filtro}
        GROUP BY 1 ORDER BY 1`,
      rango,
    ),
    query(`SELECT COUNT(*) AS entregas, COALESCE(SUM(valor_neto), 0) AS valor FROM entregas WHERE estado = 'liquidada'`),
    query(`SELECT COUNT(*) FILTER (WHERE estado = 'abierto') AS abiertos, COUNT(*) FILTER (WHERE estado = 'vendido') AS vendidos
             FROM lotes`),
  ]);
  res.json({ totales: totales.rows[0], semanas: semanas.rows, pendientesPago: pendientes.rows[0], lotes: lotes.rows[0] });
});

export default router;
