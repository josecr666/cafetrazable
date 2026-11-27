import { useEffect, useReducer, useState } from 'react';
import { asociadosApi, entregasApi } from '../api/servicios.js';
import { Aviso, Cargando, ErrorApi } from '../components/comunes.jsx';
import { useApi, useDebounce } from '../hooks/useApi.js';
import { formatoFechaHora, formatoKilos, formatoPesos } from '../utils/formato.js';

// El formulario de recepción tiene varios pasos y reglas: se modela con useReducer
const inicial = { asociado: null, fincaId: '', kilos: '', humedad: '', factor: '', descontar: true };

function reducer(estado, accion) {
  switch (accion.type) {
    case 'ELEGIR_ASOCIADO':
      return { ...inicial, asociado: accion.asociado, fincaId: accion.asociado.fincas[0]?.id ?? '' };
    case 'CAMPO':
      return { ...estado, [accion.campo]: accion.valor };
    case 'REINICIAR':
      return inicial;
    default:
      return estado;
  }
}

const aNumero = (v) => (v === '' ? NaN : Number(String(v).replace(',', '.')));

export default function Recepcion() {
  const [form, despachar] = useReducer(reducer, inicial);
  const [buscar, setBuscar] = useState('');
  const [simulacion, setSimulacion] = useState({ datos: null, error: null });
  const [guardando, setGuardando] = useState(false);
  const [comprobante, setComprobante] = useState(null);
  const [error, setError] = useState(null);
  const termino = useDebounce(buscar, 350);

  const resultados = useApi(
    (signal) => (termino.trim().length >= 2 ? asociadosApi.listar({ buscar: termino, tamano: 8 }, signal) : Promise.resolve(null)),
    [termino],
  );

  const entrega = {
    fincaId: Number(form.fincaId),
    kilos: aNumero(form.kilos),
    humedad: aNumero(form.humedad),
    factorRendimiento: aNumero(form.factor),
    descontarCredito: form.descontar,
  };
  const completa = entrega.fincaId > 0 && entrega.kilos > 0 && entrega.humedad > 0 && entrega.factorRendimiento > 0;
  const clave = completa ? JSON.stringify(entrega) : '';
  const claveDiferida = useDebounce(clave, 400);

  // Vista previa de la liquidación: se recalcula en el servidor cuando el usuario deja de escribir
  useEffect(() => {
    if (!claveDiferida) {
      setSimulacion({ datos: null, error: null });
      return undefined;
    }
    const controlador = new AbortController();
    entregasApi
      .simular(JSON.parse(claveDiferida), controlador.signal)
      .then((datos) => setSimulacion({ datos, error: null }))
      .catch((e) => !controlador.signal.aborted && setSimulacion({ datos: null, error: e }));
    return () => controlador.abort();
  }, [claveDiferida]);

  async function elegir(id) {
    setError(null);
    try {
      const asociado = await asociadosApi.obtener(id);
      despachar({ type: 'ELEGIR_ASOCIADO', asociado });
      setBuscar('');
    } catch (e) {
      setError(e);
    }
  }

  async function registrar(evento) {
    evento.preventDefault();
    setGuardando(true);
    setError(null);
    try {
      setComprobante(await entregasApi.crear(entrega));
      despachar({ type: 'REINICIAR' });
    } catch (e) {
      setError(e);
    } finally {
      setGuardando(false);
    }
  }

  if (comprobante) return <Comprobante datos={comprobante} alCerrar={() => setComprobante(null)} />;

  const campo = (nombre) => ({ value: form[nombre], onChange: (e) => despachar({ type: 'CAMPO', campo: nombre, valor: e.target.value }) });
  const liq = simulacion.datos?.liquidacion;

  return (
    <>
      <h1>Recepción de café</h1>
      <div className="dos-columnas">
        <form className="tarjeta" onSubmit={registrar}>
          <h2>1. Asociado y finca</h2>
          {form.asociado ? (
            <div className="elegido">
              <div>
                <strong>{form.asociado.nombre}</strong>
                <span className="sutil">Documento {form.asociado.documento} · Vereda {form.asociado.vereda}</span>
              </div>
              <button type="button" className="enlace" onClick={() => despachar({ type: 'REINICIAR' })}>Cambiar</button>
            </div>
          ) : (
            <label>
              Buscar por nombre o documento
              <input type="search" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Ej.: Rojas o 1083…" />
            </label>
          )}
          {!form.asociado && resultados.datos?.datos.length > 0 && (
            <ul className="lista-resultados">
              {resultados.datos.datos.map((a) => (
                <li key={a.id}>
                  <button type="button" onClick={() => elegir(a.id)} disabled={!a.activo || a.fincas === 0}>
                    <strong>{a.nombre}</strong> <span className="sutil">{a.documento} · {a.fincas} finca(s)</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!form.asociado && resultados.datos?.datos.length === 0 && <p className="sutil">Sin resultados.</p>}
          {form.asociado && (
            <label>
              Finca de origen
              <select {...campo('fincaId')} required>
                {form.asociado.fincas.map((f) => <option key={f.id} value={f.id}>{f.nombre} ({f.vereda})</option>)}
              </select>
            </label>
          )}
          <h2>2. Pesaje y análisis</h2>
          <div className="tres-campos">
            <label>Kilos recibidos<input inputMode="decimal" {...campo('kilos')} required placeholder="250" /></label>
            <label>Humedad (%)<input inputMode="decimal" {...campo('humedad')} required placeholder="12" /></label>
            <label>Factor de rendimiento<input inputMode="decimal" {...campo('factor')} required placeholder="92" /></label>
          </div>
          <label className="casilla">
            <input type="checkbox" checked={form.descontar}
              onChange={(e) => despachar({ type: 'CAMPO', campo: 'descontar', valor: e.target.checked })} />
            Abonar a los créditos de insumos del asociado
          </label>
          <ErrorApi error={error} />
          <button className="boton" type="submit" disabled={!completa || !liq || guardando}>
            {guardando ? 'Registrando…' : 'Registrar y liquidar'}
          </button>
        </form>
        <section className="tarjeta resumen-liquidacion" aria-live="polite">
          <h2>Liquidación</h2>
          {!completa && <p className="sutil">Complete los datos para ver la liquidación.</p>}
          {completa && !liq && !simulacion.error && <Cargando texto="Calculando…" />}
          {simulacion.error && <Aviso>{simulacion.error.message}</Aviso>}
          {liq && (
            <dl className="liquidacion">
              <dt>Kilos corregidos por humedad</dt><dd>{formatoKilos(liq.kilosCorregidos)}</dd>
              <dt>Precio por kilo (según factor)</dt><dd>{formatoPesos(liq.precioKg)}</dd>
              <dt>Valor bruto</dt><dd>{formatoPesos(liq.valorBruto)}</dd>
              <dt>Abono a créditos</dt><dd>− {formatoPesos(liq.descuentoCredito)}</dd>
              <dt className="total">Valor a pagar</dt><dd className="total">{formatoPesos(liq.valorNeto)}</dd>
            </dl>
          )}
          {simulacion.datos && (
            <p className="sutil">Saldo de créditos antes de esta entrega: {formatoPesos(simulacion.datos.saldoCredito)}</p>
          )}
        </section>
      </div>
    </>
  );
}

function Comprobante({ datos, alCerrar }) {
  return (
    <section className="tarjeta comprobante">
      <h1>Comprobante de liquidación n.º {datos.id}</h1>
      <p>{formatoFechaHora(datos.fecha)}</p>
      <dl className="liquidacion">
        <dt>Asociado</dt><dd>{datos.asociado}</dd>
        <dt>Finca</dt><dd>{datos.finca}</dd>
        <dt>Kilos recibidos</dt><dd>{formatoKilos(datos.kilos)}</dd>
        <dt>Humedad</dt><dd>{datos.humedad} %</dd>
        <dt>Factor de rendimiento</dt><dd>{datos.factor_rendimiento}</dd>
        <dt>Kilos corregidos</dt><dd>{formatoKilos(datos.kilos_corregidos)}</dd>
        <dt>Valor bruto</dt><dd>{formatoPesos(datos.valor_bruto)}</dd>
        <dt>Abono a créditos</dt><dd>− {formatoPesos(datos.descuento_credito)}</dd>
        <dt className="total">Valor a pagar</dt><dd className="total">{formatoPesos(datos.valor_neto)}</dd>
      </dl>
      <div className="acciones no-imprimir">
        <button type="button" className="boton secundario" onClick={() => window.print()}>Imprimir</button>
        <button type="button" className="boton" onClick={alCerrar}>Registrar otra entrega</button>
      </div>
    </section>
  );
}
