// Recepción de café: simulación y registro de la liquidación, pagos y anulaciones.
import { Router } from 'express';
import { z } from 'zod';
import config from '../config.js';
import { auditar, enTransaccion, query } from '../db/pool.js';
import { calcularLiquidacion, distribuirAbonos } from '../domain/liquidacion.js';
import { AppError, conflicto, noEncontrado } from '../errors.js';
import { permitir } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';
import { precioVigente } from './precios.js';

const router = Router();
const id = z.object({ id: z.coerce.number().int().positive() });

const esquemaEntrega = z.object({
  fincaId: z.number().int().positive(),
  kilos: z.number().positive().max(5000),
  humedad: z.number().min(8).max(20),
  factorRendimiento: z.number().min(80).max(120),
  descontarCredito: z.boolean().default(true),
});

const esquemaLista = z.object({
  desde: z.iso.date().optional(),
  hasta: z.iso.date().optional(),
  asociadoId: z.coerce.number().int().positive().optional(),
  estado: z.enum(['liquidada', 'pagada', 'anulada']).optional(),
  sinLote: z.enum(['true', 'false']).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(200).default(50),
});

/** Busca la finca y su asociado; falla si no existen o si el asociado está inactivo. */
async function fincaActiva(cliente, fincaId) {
  const { rows } = await cliente.query(
    `SELECT f.id, f.nombre, a.id AS asociado_id, a.nombre AS asociado, a.activo
       FROM fincas f JOIN asociados a ON a.id = f.asociado_id WHERE f.id = $1`,
    [fincaId],
  );
  if (!rows[0]) throw noEncontrado('La finca');
  if (!rows[0].activo) throw conflicto('El asociado está inactivo');
  return rows[0];
}

async function precioObligatorio(cliente) {
  const precio = await precioVigente(cliente);
  if (!precio) throw new AppError(409, 'SIN_PRECIO', 'No hay precio del día publicado; regístrelo antes de recibir café');
  return precio;
}

// POST /api/entregas/simular: calcula la liquidación sin guardarla (vista previa en la recepción)
router.post('/simular', permitir('admin', 'recepcion'), validar({ body: esquemaEntrega }), async (req, res) => {
  const e = req.datos.body;
  const finca = await fincaActiva({ query }, e.fincaId);
  const precio = await precioObligatorio({ query });
  const { rows } = await query('SELECT saldo FROM v_saldo_asociado WHERE asociado_id = $1', [finca.asociado_id]);
  const liquidacion = calcularLiquidacion({
    ...e,
    precioCarga: precio.precio_carga,
    factorBase: precio.factor_base,
    saldoCredito: e.descontarCredito ? rows[0].saldo : 0,
    porcentajeDescuento: config.porcentajeDescuentoCredito,
  });
  res.json({ finca: finca.nombre, asociado: finca.asociado, precio, liquidacion, saldoCredito: rows[0].saldo });
});

// POST /api/entregas: registra la entrega, la liquida y abona a los créditos en una sola transacción
router.post('/', permitir('admin', 'recepcion'), validar({ body: esquemaEntrega }), async (req, res) => {
  const e = req.datos.body;
  const resultado = await enTransaccion(async (cliente) => {
    const finca = await fincaActiva(cliente, e.fincaId);
    const precio = await precioObligatorio(cliente);
    // Bloquea los créditos con saldo para que dos liquidaciones simultáneas no descuenten el mismo saldo
    const { rows: creditos } = await cliente.query(
      `SELECT id, saldo FROM creditos WHERE asociado_id = $1 AND saldo > 0 ORDER BY fecha, id FOR UPDATE`,
      [finca.asociado_id],
    );
    const saldo = creditos.reduce((s, c) => s + c.saldo, 0);
    const liq = calcularLiquidacion({
      ...e,
      precioCarga: precio.precio_carga,
      factorBase: precio.factor_base,
      saldoCredito: e.descontarCredito ? saldo : 0,
      porcentajeDescuento: config.porcentajeDescuentoCredito,
    });
    const { rows } = await cliente.query(
      `INSERT INTO entregas (finca_id, kilos, humedad, factor_rendimiento, precio_carga, factor_base, kilos_corregidos,
                             valor_bruto, descuento_credito, valor_neto, registrado_por)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING *`,
      [e.fincaId, e.kilos, e.humedad, e.factorRendimiento, precio.precio_carga, precio.factor_base, liq.kilosCorregidos,
        liq.valorBruto, liq.descuentoCredito, liq.valorNeto, req.usuario.id],
    );
    const entrega = rows[0];
    const abonos = distribuirAbonos(creditos, liq.descuentoCredito);
    for (const abono of abonos) {
      await cliente.query('UPDATE creditos SET saldo = saldo - $2 WHERE id = $1', [abono.creditoId, abono.valor]);
      await cliente.query('INSERT INTO abonos_credito (credito_id, entrega_id, valor) VALUES ($1, $2, $3)', [
        abono.creditoId, entrega.id, abono.valor]);
    }
    await auditar(cliente, { entidad: 'entrega', entidadId: entrega.id, accion: 'liquidar', usuarioId: req.usuario.id,
      detalle: { valorNeto: liq.valorNeto, abonos } });
    return { ...entrega, asociado: finca.asociado, finca: finca.nombre, precio_kg: liq.precioKg, abonos };
  });
  res.status(201).json(resultado);
});

// GET /api/entregas: listado con filtros y paginación
router.get('/', permitir('admin', 'recepcion'), validar({ query: esquemaLista }), async (req, res) => {
  const f = req.datos.query;
  const { rows } = await query(
    `SELECT e.id, e.fecha, e.kilos, e.humedad, e.factor_rendimiento, e.kilos_corregidos, e.valor_bruto,
            e.descuento_credito, e.valor_neto, e.estado, e.lote_id, l.codigo AS lote,
            f.id AS finca_id, f.nombre AS finca, a.id AS asociado_id, a.nombre AS asociado, COUNT(*) OVER () AS total
       FROM entregas e
       JOIN fincas f ON f.id = e.finca_id
       JOIN asociados a ON a.id = f.asociado_id
       LEFT JOIN lotes l ON l.id = e.lote_id
      WHERE ($1::date IS NULL OR e.fecha >= $1::date)
        AND ($2::date IS NULL OR e.fecha < $2::date + 1)
        AND ($3::int IS NULL OR a.id = $3)
        AND ($4::text IS NULL OR e.estado = $4)
        AND ($5::boolean IS NULL OR (e.lote_id IS NULL) = $5)
      ORDER BY e.fecha DESC, e.id DESC
      LIMIT $6 OFFSET $7`,
    [f.desde ?? null, f.hasta ?? null, f.asociadoId ?? null, f.estado ?? null,
      f.sinLote === undefined ? null : f.sinLote === 'true', f.tamano, (f.pagina - 1) * f.tamano],
  );
  res.json({ datos: rows.map(({ total, ...r }) => r), total: rows[0]?.total ?? 0, pagina: f.pagina, tamano: f.tamano });
});

// GET /api/entregas/:id: comprobante de liquidación con abonos y pago
router.get('/:id', permitir('admin', 'recepcion'), validar({ params: id }), async (req, res) => {
  const { rows } = await query(
    `SELECT e.*, f.nombre AS finca, a.id AS asociado_id, a.nombre AS asociado, a.documento, l.codigo AS lote,
            (SELECT json_agg(json_build_object('creditoId', ab.credito_id, 'valor', ab.valor))
               FROM abonos_credito ab WHERE ab.entrega_id = e.id) AS abonos,
            (SELECT row_to_json(p) FROM pagos p WHERE p.entrega_id = e.id) AS pago
       FROM entregas e JOIN fincas f ON f.id = e.finca_id JOIN asociados a ON a.id = f.asociado_id
       LEFT JOIN lotes l ON l.id = e.lote_id
      WHERE e.id = $1`,
    [req.datos.params.id],
  );
  if (!rows[0]) throw noEncontrado('La entrega');
  res.json({ ...rows[0], abonos: rows[0].abonos ?? [] });
});

/** Bloquea la entrega para modificar su estado sin carreras con otras operaciones. */
async function entregaBloqueada(cliente, entregaId) {
  const { rows } = await cliente.query('SELECT * FROM entregas WHERE id = $1 FOR UPDATE', [entregaId]);
  if (!rows[0]) throw noEncontrado('La entrega');
  return rows[0];
}

// POST /api/entregas/:id/pago: registra el pago del valor neto
router.post(
  '/:id/pago',
  permitir('admin', 'recepcion'),
  validar({ params: id, body: z.object({ medio: z.enum(['efectivo', 'transferencia']) }) }),
  async (req, res) => {
    const pago = await enTransaccion(async (cliente) => {
      const entrega = await entregaBloqueada(cliente, req.datos.params.id);
      if (entrega.estado !== 'liquidada') throw conflicto(`La entrega está ${entrega.estado}; no se puede pagar`);
      const { rows } = await cliente.query(
        'INSERT INTO pagos (entrega_id, valor, medio, registrado_por) VALUES ($1, $2, $3, $4) RETURNING *',
        [entrega.id, entrega.valor_neto, req.datos.body.medio, req.usuario.id],
      );
      await cliente.query("UPDATE entregas SET estado = 'pagada' WHERE id = $1", [entrega.id]);
      await auditar(cliente, { entidad: 'entrega', entidadId: entrega.id, accion: 'pagar', usuarioId: req.usuario.id,
        detalle: { valor: entrega.valor_neto, medio: req.datos.body.medio } });
      return rows[0];
    });
    res.status(201).json(pago);
  },
);

// POST /api/entregas/:id/anular: anula una liquidación no pagada y devuelve los abonos a los créditos
router.post(
  '/:id/anular',
  permitir('admin'),
  validar({ params: id, body: z.object({ motivo: z.string().trim().min(10).max(300) }) }),
  async (req, res) => {
    const entrega = await enTransaccion(async (cliente) => {
      const e = await entregaBloqueada(cliente, req.datos.params.id);
      if (e.estado !== 'liquidada') throw conflicto(`Solo se anulan entregas liquidadas sin pagar (estado: ${e.estado})`);
      if (e.lote_id) throw conflicto('La entrega ya forma parte de un lote; retírela del lote antes de anularla');
      const { rows: abonos } = await cliente.query(
        'DELETE FROM abonos_credito WHERE entrega_id = $1 RETURNING credito_id, valor', [e.id]);
      for (const abono of abonos) {
        await cliente.query('UPDATE creditos SET saldo = saldo + $2 WHERE id = $1', [abono.credito_id, abono.valor]);
      }
      const { rows } = await cliente.query("UPDATE entregas SET estado = 'anulada' WHERE id = $1 RETURNING *", [e.id]);
      await auditar(cliente, { entidad: 'entrega', entidadId: e.id, accion: 'anular', usuarioId: req.usuario.id,
        detalle: { motivo: req.datos.body.motivo, abonosRevertidos: abonos } });
      return rows[0];
    });
    res.json(entrega);
  },
);

export default router;
