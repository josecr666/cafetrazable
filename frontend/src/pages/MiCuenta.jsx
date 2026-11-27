import { portalApi } from '../api/servicios.js';
import { Cargando, ErrorApi, Estado, Indicador } from '../components/comunes.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatoFecha, formatoKilos, formatoPesos } from '../utils/formato.js';

/** Portal del asociado: pensado para consultarse desde el celular. */
export default function MiCuenta() {
  const { datos, error, cargando, recargar } = useApi((signal) => portalApi.resumen(signal));
  if (cargando) return <Cargando />;
  if (error) return <ErrorApi error={error} alReintentar={recargar} />;
  const { asociado, fincas, entregas, creditos, anio } = datos;

  return (
    <>
      <h1>Hola, {asociado.nombre.split(' ')[0]}</h1>
      <section className="indicadores">
        <Indicador titulo="Café entregado este año" valor={formatoKilos(anio.kilos)} detalle={`${anio.entregas} entregas`} />
        <Indicador titulo="Valor neto liquidado" valor={formatoPesos(anio.valor_neto)} />
        <Indicador titulo="Saldo de créditos" valor={formatoPesos(asociado.saldo_credito)} />
      </section>
      <section className="tarjeta">
        <h2>Mis últimas entregas</h2>
        {entregas.length === 0 && <p className="sutil">Aún no tiene entregas registradas.</p>}
        <ul className="tarjetas-entrega">
          {entregas.map((e) => (
            <li key={e.id}>
              <div className="fila-entre">
                <strong>{formatoFecha(e.fecha)} · {e.finca}</strong>
                <Estado valor={e.estado} />
              </div>
              <span>{formatoKilos(e.kilos)} · humedad {e.humedad} % · factor {e.factor_rendimiento}</span>
              <span>Bruto {formatoPesos(e.valor_bruto)} − abono {formatoPesos(e.descuento_credito)}</span>
              <strong className="neto">Neto {formatoPesos(e.valor_neto)}</strong>
            </li>
          ))}
        </ul>
      </section>
      <div className="dos-columnas">
        <section className="tarjeta">
          <h2>Mis fincas</h2>
          <ul className="lista-simple">{fincas.map((f) => <li key={f.id}>{f.nombre} · {f.vereda} · {f.hectareas_cafe} ha</li>)}</ul>
        </section>
        <section className="tarjeta">
          <h2>Mis créditos</h2>
          <ul className="lista-simple">
            {creditos.map((c) => <li key={c.id}>{c.concepto}: saldo {formatoPesos(c.saldo)} de {formatoPesos(c.valor)}</li>)}
            {creditos.length === 0 && <li className="sutil">Sin créditos.</li>}
          </ul>
        </section>
      </div>
    </>
  );
}
