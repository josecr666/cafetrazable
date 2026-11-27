// Pruebas de integración de la API contra una base de datos PostgreSQL de pruebas.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { api, pool, reiniciarBase, tokenDe } from './ayudantes.js';

let admin;
let recepcion;
let asociada;

before(async () => {
  await reiniciarBase();
  admin = await tokenDe('admin@cafetrazable.co', 'Admin*2027');
  recepcion = await tokenDe('recepcion@cafetrazable.co', 'Recepcion*2027');
  asociada = await tokenDe('maria@cafetrazable.co', 'Asociada*2027');
});

after(() => pool.end());

describe('Autenticación y autorización', () => {
  it('rechaza credenciales incorrectas con el mismo mensaje para correo o contraseña', async () => {
    const r1 = await api().post('/api/auth/login').send({ email: 'admin@cafetrazable.co', password: 'otra' });
    const r2 = await api().post('/api/auth/login').send({ email: 'nadie@cafetrazable.co', password: 'otra' });
    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
    assert.equal(r1.body.error.mensaje, r2.body.error.mensaje);
  });

  it('exige token en las rutas protegidas', async () => {
    const res = await api().get('/api/asociados');
    assert.equal(res.status, 401);
  });

  it('un asociado no puede listar a los demás asociados (control por rol)', async () => {
    const res = await api().get('/api/asociados').set('Authorization', `Bearer ${asociada}`);
    assert.equal(res.status, 403);
  });

  it('cerrar sesión revoca el token en el servidor', async () => {
    const token = await tokenDe('recepcion@cafetrazable.co', 'Recepcion*2027');
    const salir = await api().post('/api/auth/logout').set('Authorization', `Bearer ${token}`);
    assert.equal(salir.status, 204);
    const despues = await api().get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    assert.equal(despues.status, 401);
    assert.equal(despues.body.error.codigo, 'SESION_CERRADA');
  });

  it('el portal solo devuelve la información del asociado autenticado', async () => {
    const res = await api().get('/api/portal/resumen').set('Authorization', `Bearer ${asociada}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.asociado.nombre, 'María Elena Rojas');
    assert.ok(res.body.entregas.every((e) => ['El Mirador', 'La Esperanza'].includes(e.finca)));
  });
});

describe('Asociados', () => {
  it('no registra un asociado sin autorización de tratamiento de datos', async () => {
    const res = await api().post('/api/asociados').set('Authorization', `Bearer ${recepcion}`)
      .send({ documento: '1083000099', nombre: 'Prueba Sin Autorización', vereda: 'Centro', autorizaDatos: false });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.codigo, 'DATOS_INVALIDOS');
  });

  it('responde 409 si el documento ya existe', async () => {
    const res = await api().post('/api/asociados').set('Authorization', `Bearer ${recepcion}`)
      .send({ documento: '1083000001', nombre: 'Duplicado', vereda: 'Centro', autorizaDatos: true });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.codigo, 'DUPLICADO');
  });
});

describe('Recepción, liquidación y pagos', () => {
  let entregaId;

  it('liquida una entrega y abona al crédito en la misma transacción', async () => {
    const res = await api().post('/api/entregas').set('Authorization', `Bearer ${recepcion}`)
      .send({ fincaId: 1, kilos: 250, humedad: 13.5, factorRendimiento: 92 });
    assert.equal(res.status, 201);
    entregaId = res.body.id;
    assert.equal(res.body.valor_neto, res.body.valor_bruto - res.body.descuento_credito);
    assert.equal(res.body.descuento_credito, 1_200_000); // saldo completo del crédito (menor que el 30 %)
    const { rows } = await pool.query('SELECT saldo FROM creditos WHERE asociado_id = 1');
    assert.equal(rows[0].saldo, 0);
  });

  it('valida los datos de la entrega', async () => {
    const res = await api().post('/api/entregas').set('Authorization', `Bearer ${recepcion}`)
      .send({ fincaId: 1, kilos: -5, humedad: 30, factorRendimiento: 92 });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.detalles.length, 2);
  });

  it('la base de datos impide modificar los valores de una liquidación emitida', async () => {
    await assert.rejects(pool.query('UPDATE entregas SET valor_neto = 1 WHERE id = $1', [entregaId]),
      /no se puede modificar/);
  });

  it('anular una liquidación devuelve el abono al crédito', async () => {
    const res = await api().post(`/api/entregas/${entregaId}/anular`).set('Authorization', `Bearer ${admin}`)
      .send({ motivo: 'Error en la digitación de los kilos' });
    assert.equal(res.status, 200);
    assert.equal(res.body.estado, 'anulada');
    const { rows } = await pool.query('SELECT saldo FROM creditos WHERE asociado_id = 1');
    assert.equal(rows[0].saldo, 1_200_000);
  });

  it('paga una entrega liquidada una sola vez', async () => {
    const primero = await api().post('/api/entregas/2/pago').set('Authorization', `Bearer ${recepcion}`)
      .send({ medio: 'efectivo' });
    const segundo = await api().post('/api/entregas/2/pago').set('Authorization', `Bearer ${recepcion}`)
      .send({ medio: 'efectivo' });
    assert.equal(primero.status, 201);
    assert.equal(segundo.status, 409);
  });
});

describe('Lotes y trazabilidad', () => {
  it('conforma un lote y lo rastrea hasta las fincas de origen', async () => {
    const lote = await api().post('/api/lotes').set('Authorization', `Bearer ${recepcion}`).send({ entregaIds: [1, 2, 3] });
    assert.equal(lote.status, 201);
    assert.match(lote.body.codigo, /^L-\d{4}-\d{4}$/);
    const traza = await api().get(`/api/lotes/${lote.body.id}/trazabilidad`).set('Authorization', `Bearer ${recepcion}`);
    assert.equal(traza.status, 200);
    assert.equal(traza.body.fincas.length, 3);
    const kilos = traza.body.fincas.reduce((s, f) => s + f.kilos, 0);
    assert.ok(Math.abs(kilos - lote.body.kilos) < 0.01);
    assert.ok(traza.body.fincas.every((f) => f.latitud && f.longitud));
  });

  it('no permite asignar una entrega a dos lotes', async () => {
    const res = await api().post('/api/lotes').set('Authorization', `Bearer ${recepcion}`).send({ entregaIds: [1] });
    assert.equal(res.status, 409);
  });
});
