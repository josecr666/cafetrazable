// Conformación de lotes de venta y trazabilidad hasta las fincas de origen.
import { Router } from 'express';
import { z } from 'zod';
import { auditar, enTransaccion, query } from '../db/pool.js';
import { conflicto, noEncontrado } from '../errors.js';
import { permitir } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';

const router = Router();
const id = z.object({ id: z.coerce.number().int().positive() });

const esquemaLote = z.object({
  entregaIds: z.array(z.number().int().positive()).min(1).max(500)
    .refine((ids) => new Set(ids).size === ids.length, 'Hay entregas repetidas'),
  comprador: z.string().trim().min(3).max(120).optional(),
});

// Resumen de un lote: kilos y factor de rendimiento ponderado por kilos
const RESUMEN = `
  SELECT l.id, l.codigo, l.comprador, l.estado, l.creado_en,
         COUNT(e.id) AS entregas, COALESCE(SUM(e.kilos_corregidos), 0) AS kilos,
         ROUND(SUM(e.factor_rendimiento * e.kilos_corregidos) / NULLIF(SUM(e.kilos_corregidos), 0), 2) AS factor_ponderado,
         COUNT(DISTINCT e.finca_id) AS fincas
    FROM lotes l LEFT JOIN entregas e ON e.lote_id = l.id AND e.estado <> 'anulada'`;

router.get('/', permitir('admin', 'recepcion'), async (_req, res) => {
  const { rows } = await query(`${RESUMEN} GROUP BY l.id ORDER BY l.creado_en DESC`);
  res.json(rows);
});

// POST /api/lotes: agrupa entregas liquidadas o pagadas que aún no tienen lote
router.post('/', permitir('admin', 'recepcion'), validar({ body: esquemaLote }), async (req, res) => {
  const { entregaIds, comprador } = req.datos.body;
  const lote = await enTransaccion(async (cliente) => {
    const { rows: entregas } = await cliente.query(
      'SELECT id, estado, lote_id FROM entregas WHERE id = ANY($1::int[]) FOR UPDATE', [entregaIds]);
    if (entregas.length !== entregaIds.length) throw noEncontrado('Una o más entregas');
    const invalidas = entregas.filter((e) => e.estado === 'anulada' || e.lote_id !== null).map((e) => e.id);
    if (invalidas.length) throw conflicto(`Entregas anuladas o ya asignadas a otro lote: ${invalidas.join(', ')}`);
    const { rows } = await cliente.query(
      `INSERT INTO lotes (codigo, comprador, creado_por)
       VALUES ('L-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('lotes_codigo_seq')::text, 4, '0'), $1, $2)
       RETURNING id, codigo`,
      [comprador ?? null, req.usuario.id],
    );
    await cliente.query('UPDATE entregas SET lote_id = $1 WHERE id = ANY($2::int[])', [rows[0].id, entregaIds]);
    await auditar(cliente, { entidad: 'lote', entidadId: rows[0].id, accion: 'conformar', usuarioId: req.usuario.id,
      detalle: { entregaIds } });
    const { rows: resumen } = await cliente.query(`${RESUMEN} WHERE l.id = $1 GROUP BY l.id`, [rows[0].id]);
    return resumen[0];
  });
  res.status(201).json(lote);
});

// GET /api/lotes/:id/trazabilidad: lote → entregas → fincas (con ubicación) → asociados
router.get('/:id/trazabilidad', permitir('admin', 'recepcion'), validar({ params: id }), async (req, res) => {
  const loteId = req.datos.params.id;
  const [resumen, detalle] = await Promise.all([
    query(`${RESUMEN} WHERE l.id = $1 GROUP BY l.id`, [loteId]),
    query(
      `SELECT e.id AS entrega_id, e.fecha, e.kilos_corregidos, e.factor_rendimiento, e.humedad,
              f.id AS finca_id, f.nombre AS finca, f.vereda, f.latitud, f.longitud, f.hectareas_cafe,
              a.id AS asociado_id, a.nombre AS asociado
         FROM entregas e JOIN fincas f ON f.id = e.finca_id JOIN asociados a ON a.id = f.asociado_id
        WHERE e.lote_id = $1 AND e.estado <> 'anulada'
        ORDER BY f.id, e.fecha`,
      [loteId],
    ),
  ]);
  if (!resumen.rows[0]) throw noEncontrado('El lote');
  // Agrupa las entregas por finca en una sola pasada (las filas ya vienen ordenadas por finca)
  const fincas = [];
  for (const fila of detalle.rows) {
    let finca = fincas.at(-1);
    if (!finca || finca.id !== fila.finca_id) {
      finca = { id: fila.finca_id, nombre: fila.finca, vereda: fila.vereda, latitud: fila.latitud,
        longitud: fila.longitud, hectareasCafe: fila.hectareas_cafe, asociado: fila.asociado, kilos: 0, entregas: [] };
      fincas.push(finca);
    }
    finca.kilos = Math.round((finca.kilos + fila.kilos_corregidos) * 100) / 100;
    finca.entregas.push({ id: fila.entrega_id, fecha: fila.fecha, kilos: fila.kilos_corregidos,
      factorRendimiento: fila.factor_rendimiento, humedad: fila.humedad });
  }
  res.json({ lote: resumen.rows[0], fincas });
});

// PATCH /api/lotes/:id/venta: registra la venta del lote a un comprador
router.patch(
  '/:id/venta',
  permitir('admin'),
  validar({ params: id, body: z.object({ comprador: z.string().trim().min(3).max(120) }) }),
  async (req, res) => {
    const lote = await enTransaccion(async (cliente) => {
      const { rows } = await cliente.query(
        `UPDATE lotes SET estado = 'vendido', comprador = $2 WHERE id = $1 AND estado = 'abierto' RETURNING *`,
        [req.datos.params.id, req.datos.body.comprador],
      );
      if (!rows[0]) throw conflicto('El lote no existe o ya fue vendido');
      await auditar(cliente, { entidad: 'lote', entidadId: rows[0].id, accion: 'vender', usuarioId: req.usuario.id,
        detalle: { comprador: req.datos.body.comprador } });
      return rows[0];
    });
    res.json(lote);
  },
);

export default router;
