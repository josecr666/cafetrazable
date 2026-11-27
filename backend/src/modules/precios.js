// Precio interno de referencia del día (por carga de 125 kg de café pergamino seco).
import { Router } from 'express';
import { z } from 'zod';
import { query } from '../db/pool.js';
import { noEncontrado } from '../errors.js';
import { permitir } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';

const router = Router();

/** Devuelve el precio vigente: el de la fecha indicada o, si no existe, el último publicado antes de ella. */
export async function precioVigente(cliente, fecha = null) {
  const { rows } = await cliente.query(
    `SELECT fecha, precio_carga, factor_base FROM precios_dia
      WHERE fecha <= COALESCE($1::date, CURRENT_DATE) ORDER BY fecha DESC LIMIT 1`,
    [fecha],
  );
  return rows[0] ?? null;
}

router.get('/hoy', async (_req, res) => {
  const precio = await precioVigente({ query });
  if (!precio) throw noEncontrado('El precio del día');
  res.json(precio);
});

router.get('/', validar({ query: z.object({ limite: z.coerce.number().int().min(1).max(365).default(30) }) }), async (req, res) => {
  const { rows } = await query('SELECT * FROM precios_dia ORDER BY fecha DESC LIMIT $1', [req.datos.query.limite]);
  res.json(rows);
});

const esquemaPrecio = z.object({
  fecha: z.iso.date().optional(),
  precioCarga: z.number().int().min(100_000).max(10_000_000),
  factorBase: z.number().min(80).max(120).default(94),
});

// POST /api/precios: publica (o corrige) el precio de una fecha
router.post('/', permitir('admin'), validar({ body: esquemaPrecio }), async (req, res) => {
  const { fecha, precioCarga, factorBase } = req.datos.body;
  const { rows } = await query(
    `INSERT INTO precios_dia (fecha, precio_carga, factor_base, registrado_por)
     VALUES (COALESCE($1::date, CURRENT_DATE), $2, $3, $4)
     ON CONFLICT (fecha) DO UPDATE SET precio_carga = EXCLUDED.precio_carga, factor_base = EXCLUDED.factor_base,
       registrado_por = EXCLUDED.registrado_por, registrado_en = now()
     RETURNING *`,
    [fecha ?? null, precioCarga, factorBase, req.usuario.id],
  );
  res.status(201).json(rows[0]);
});

export default router;
