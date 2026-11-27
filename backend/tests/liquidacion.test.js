// Pruebas unitarias de las reglas de liquidación (sin base de datos).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calcularLiquidacion, corregirPorHumedad, distribuirAbonos, precioPorKilo } from '../src/domain/liquidacion.js';

describe('corregirPorHumedad', () => {
  it('no corrige el peso si la humedad está en la referencia o por debajo', () => {
    assert.equal(corregirPorHumedad(100, 12), 100);
    assert.equal(corregirPorHumedad(100, 10.5), 100);
  });
  it('descuenta el agua en exceso por encima del 12 %', () => {
    // 100 × (100 − 14) / (100 − 12) = 97,73 kg
    assert.equal(corregirPorHumedad(100, 14), 97.73);
  });
});

describe('precioPorKilo', () => {
  it('con el factor base paga el precio de referencia por kilo', () => {
    assert.equal(precioPorKilo(2_850_000, 94, 94), 22_800);
  });
  it('un factor menor (mejor calidad) paga más y uno mayor paga menos', () => {
    assert.ok(precioPorKilo(2_850_000, 90, 94) > 22_800);
    assert.ok(precioPorKilo(2_850_000, 98, 94) < 22_800);
  });
});

describe('calcularLiquidacion', () => {
  const base = { kilos: 312.5, humedad: 11.5, factorRendimiento: 92, precioCarga: 2_850_000, factorBase: 94 };

  it('calcula el valor bruto y neto sin créditos', () => {
    const l = calcularLiquidacion(base);
    assert.equal(l.kilosCorregidos, 312.5);
    assert.equal(l.valorBruto, 7_279_891);
    assert.equal(l.descuentoCredito, 0);
    assert.equal(l.valorNeto, l.valorBruto);
  });

  it('el descuento por crédito nunca supera el porcentaje máximo del valor bruto', () => {
    const l = calcularLiquidacion({ ...base, saldoCredito: 10_000_000, porcentajeDescuento: 30 });
    assert.equal(l.descuentoCredito, Math.floor(l.valorBruto * 0.3));
    assert.equal(l.valorNeto, l.valorBruto - l.descuentoCredito);
  });

  it('el descuento nunca supera el saldo del crédito', () => {
    const l = calcularLiquidacion({ ...base, saldoCredito: 150_000, porcentajeDescuento: 30 });
    assert.equal(l.descuentoCredito, 150_000);
  });

  it('rechaza café con humedad superior al 20 %', () => {
    assert.throws(() => calcularLiquidacion({ ...base, humedad: 21 }), { codigo: 'HUMEDAD_EXCESIVA' });
  });
});

describe('distribuirAbonos', () => {
  it('abona primero al crédito más antiguo (FIFO) y no excede el descuento', () => {
    const abonos = distribuirAbonos([{ id: 1, saldo: 100 }, { id: 2, saldo: 300 }], 250);
    assert.deepEqual(abonos, [{ creditoId: 1, valor: 100 }, { creditoId: 2, valor: 150 }]);
  });
  it('sin descuento no genera abonos', () => {
    assert.deepEqual(distribuirAbonos([{ id: 1, saldo: 100 }], 0), []);
  });
});
