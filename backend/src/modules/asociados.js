// Asociados, fincas y créditos de insumos.
import { Router } from 'express';
import { z } from 'zod';
import { auditar, enTransaccion, query } from '../db/pool.js';
import { noEncontrado } from '../errors.js';
import { permitir } from '../middlewares/auth.js';
import { validar } from '../middlewares/validar.js';

const router = Router();
const id = z.object({ id: z.coerce.number().int().positive() });

const esquemaLista = z.object({
  buscar: z.string().trim().max(60).optional(),
  pagina: z.coerce.number().int().min(1).default(1),
  tamano: z.coerce.number().int().min(1).max(100).default(20),
});

const esquemaAsociado = z.object({
  documento: z.string().trim().regex(/^\d{5,15}$/, 'El documento debe tener entre 5 y 15 dígitos'),
  nombre: z.string().trim().min(3).max(120),
  telefono: z.string().trim().regex(/^\+?\d{7,15}$/, 'Teléfono inválido').optional(),
  vereda: z.string().trim().min(2).max(80),
  autorizaDatos: z.literal(true, { error: 'Se requiere la autorización de tratamiento de datos (Ley 1581 de 2012)' }),
});

const esquemaActualizar = esquemaAsociado
  .pick({ nombre: true, telefono: true, vereda: true })
  .extend({ activo: z.boolean() })
  .partial();

const esquemaFinca = z.object({
  nombre: z.string().trim().min(2).max(120),
  vereda: z.string().trim().min(2).max(80),
  latitud: z.number().min(-90).max(90),
  longitud: z.number().min(-180).max(180),
  hectareasCafe: z.number().positive().max(1000),
});

const esquemaCredito = z.object({
  concepto: z.string().trim().min(3).max(160),
  valor: z.number().int().positive().max(100_000_000),
});

// GET /api/asociados: lista paginada con búsqueda por nombre o documento
router.get('/', permitir('admin', 'recepcion'), validar({ query: esquemaLista }), async (req, res) => {
  const { buscar, pagina, tamano } = req.datos.query;
  const filtro = buscar ? `%${buscar}%` : null;
  const { rows } = await query(
    `SELECT a.id, a.documento, a.nombre, a.telefono, a.vereda, a.activo, s.saldo AS saldo_credito,
            (SELECT COUNT(*) FROM fincas f WHERE f.asociado_id = a.id) AS fincas,
            COUNT(*) OVER () AS total
       FROM asociados a JOIN v_saldo_asociado s ON s.asociado_id = a.id
      WHERE $1::text IS NULL OR a.nombre ILIKE $1 OR a.documento LIKE $1
      ORDER BY a.nombre
      LIMIT $2 OFFSET $3`,
    [filtro, tamano, (pagina - 1) * tamano],
  );
  res.json({ datos: rows.map(({ total, ...r }) => r), total: rows[0]?.total ?? 0, pagina, tamano });
});

// GET /api/asociados/:id: detalle con fincas y créditos
router.get('/:id', permitir('admin', 'recepcion'), validar({ params: id }), async (req, res) => {
  const { id: asociadoId } = req.datos.params;
  const [asociado, fincas, creditos] = await Promise.all([
    query(
      `SELECT a.*, s.saldo AS saldo_credito FROM asociados a JOIN v_saldo_asociado s ON s.asociado_id = a.id
        WHERE a.id = $1`,
      [asociadoId],
    ),
    query('SELECT * FROM fincas WHERE asociado_id = $1 ORDER BY nombre', [asociadoId]),
    query('SELECT * FROM creditos WHERE asociado_id = $1 ORDER BY fecha DESC, id DESC', [asociadoId]),
  ]);
  if (!asociado.rows[0]) throw noEncontrado('El asociado');
  res.json({ ...asociado.rows[0], fincas: fincas.rows, creditos: creditos.rows });
});

// POST /api/asociados
router.post('/', permitir('admin', 'recepcion'), validar({ body: esquemaAsociado }), async (req, res) => {
  const a = req.datos.body;
  const { rows } = await query(
    `INSERT INTO asociados (documento, nombre, telefono, vereda, autoriza_datos)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [a.documento, a.nombre, a.telefono ?? null, a.vereda, a.autorizaDatos],
  );
  res.status(201).json(rows[0]);
});

// PUT /api/asociados/:id
router.put('/:id', permitir('admin'), validar({ params: id, body: esquemaActualizar }), async (req, res) => {
  const { id: asociadoId } = req.datos.params;
  const c = req.datos.body;
  const { rows } = await query(
    `UPDATE asociados SET nombre = COALESCE($2, nombre), telefono = COALESCE($3, telefono),
            vereda = COALESCE($4, vereda), activo = COALESCE($5, activo)
      WHERE id = $1 RETURNING *`,
    [asociadoId, c.nombre ?? null, c.telefono ?? null, c.vereda ?? null, c.activo ?? null],
  );
  if (!rows[0]) throw noEncontrado('El asociado');
  res.json(rows[0]);
});

// POST /api/asociados/:id/fincas
router.post('/:id/fincas', permitir('admin', 'recepcion'), validar({ params: id, body: esquemaFinca }), async (req, res) => {
  const f = req.datos.body;
  const { rows } = await query(
    `INSERT INTO fincas (asociado_id, nombre, vereda, latitud, longitud, hectareas_cafe)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [req.datos.params.id, f.nombre, f.vereda, f.latitud, f.longitud, f.hectareasCafe],
  );
  res.status(201).json(rows[0]);
});

// POST /api/asociados/:id/creditos: registra un crédito de insumos (su saldo inicial es el valor)
router.post('/:id/creditos', permitir('admin'), validar({ params: id, body: esquemaCredito }), async (req, res) => {
  const { concepto, valor } = req.datos.body;
  const credito = await enTransaccion(async (cliente) => {
    const { rows } = await cliente.query(
      'INSERT INTO creditos (asociado_id, concepto, valor, saldo) VALUES ($1, $2, $3, $3) RETURNING *',
      [req.datos.params.id, concepto, valor],
    );
    await auditar(cliente, { entidad: 'credito', entidadId: rows[0].id, accion: 'crear', usuarioId: req.usuario.id, detalle: { valor } });
    return rows[0];
  });
  res.status(201).json(credito);
});

export default router;
