// Reglas de negocio de la liquidación de una entrega de café pergamino seco (CPS).
// Funciones puras: no dependen de la base de datos, por lo que se prueban de forma aislada.
import { AppError } from '../errors.js';

export const KG_POR_CARGA = 125; // el precio de referencia se publica por carga de 125 kg de CPS
export const HUMEDAD_REFERENCIA = 12; // % de humedad máximo sin descuento de peso
export const HUMEDAD_MAXIMA = 20; // por encima de este valor el café no se recibe
export const FACTOR_BASE = 94; // factor de rendimiento de referencia

const redondear2 = (n) => Math.round(n * 100) / 100;

/**
 * Corrige el peso por exceso de humedad: lleva los kilos recibidos a su equivalente con la humedad de referencia.
 * kilosCorregidos = kilos × (100 − humedad) / (100 − humedadReferencia), solo si la humedad supera la referencia.
 */
export function corregirPorHumedad(kilos, humedad) {
  if (humedad <= HUMEDAD_REFERENCIA) return redondear2(kilos);
  return redondear2((kilos * (100 - humedad)) / (100 - HUMEDAD_REFERENCIA));
}

/**
 * Precio por kilogramo ajustado por calidad. Un factor de rendimiento menor significa que se necesita menos CPS para
 * obtener un saco de 70 kg de excelso; por eso el precio es proporcional a factorBase / factorRendimiento.
 */
export function precioPorKilo(precioCarga, factorRendimiento, factorBase = FACTOR_BASE) {
  return (precioCarga / KG_POR_CARGA) * (factorBase / factorRendimiento);
}

/**
 * Calcula la liquidación completa de una entrega.
 * @param {object} p
 * @param {number} p.kilos peso recibido en kg
 * @param {number} p.humedad humedad medida (%)
 * @param {number} p.factorRendimiento factor de rendimiento del análisis físico
 * @param {number} p.precioCarga precio del día por carga de 125 kg
 * @param {number} [p.factorBase] factor de referencia del precio
 * @param {number} [p.saldoCredito] saldo de créditos de insumos del asociado
 * @param {number} [p.porcentajeDescuento] % máximo del valor bruto que se abona a créditos
 */
export function calcularLiquidacion({
  kilos, humedad, factorRendimiento, precioCarga, factorBase = FACTOR_BASE, saldoCredito = 0, porcentajeDescuento = 0,
}) {
  if (!(kilos > 0)) throw new AppError(422, 'KILOS_INVALIDOS', 'Los kilos deben ser mayores que cero');
  if (humedad > HUMEDAD_MAXIMA) {
    throw new AppError(422, 'HUMEDAD_EXCESIVA', `El café con humedad superior al ${HUMEDAD_MAXIMA} % no se recibe`);
  }
  if (!(factorRendimiento > 0) || !(precioCarga > 0)) {
    throw new AppError(422, 'PARAMETROS_INVALIDOS', 'El factor de rendimiento y el precio deben ser positivos');
  }
  const kilosCorregidos = corregirPorHumedad(kilos, humedad);
  const precioKg = precioPorKilo(precioCarga, factorRendimiento, factorBase);
  const valorBruto = Math.round(kilosCorregidos * precioKg);
  const tope = Math.floor((valorBruto * porcentajeDescuento) / 100);
  const descuentoCredito = Math.max(0, Math.min(Math.round(saldoCredito), tope));
  return {
    kilosCorregidos,
    precioKg: Math.round(precioKg),
    valorBruto,
    descuentoCredito,
    valorNeto: valorBruto - descuentoCredito,
  };
}

/**
 * Reparte un descuento entre los créditos del asociado, del más antiguo al más reciente (FIFO).
 * Recorre la lista una sola vez: O(n) en el número de créditos con saldo.
 * @returns {{creditoId: number, valor: number}[]} abonos a registrar
 */
export function distribuirAbonos(creditos, descuento) {
  const abonos = [];
  let restante = descuento;
  for (const credito of creditos) {
    if (restante <= 0) break;
    const valor = Math.min(Number(credito.saldo), restante);
    if (valor > 0) {
      abonos.push({ creditoId: credito.id, valor });
      restante -= valor;
    }
  }
  return abonos;
}
