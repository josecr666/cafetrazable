import { Link } from 'react-router-dom';
import { Cargando, ErrorApi, Indicador } from '../components/comunes.jsx';
import { preciosApi, reportesApi } from '../api/servicios.js';
import { useApi } from '../hooks/useApi.js';
import { formatoFecha, formatoKilos, formatoNumero, formatoPesos } from '../utils/formato.js';

export default function Inicio() {
  const reporte = useApi((signal) => reportesApi.resumen({}, signal));
  const precio = useApi((signal) => preciosApi.hoy(signal).catch((e) => (e.status === 404 ? null : Promise.reject(e))));

  if (reporte.cargando) return <Cargando />;
  if (reporte.error) return <ErrorApi error={reporte.error} alReintentar={reporte.recargar} />;
  const { totales, semanas, pendientesPago, lotes } = reporte.datos;
  const maximo = Math.max(1, ...semanas.map((s) => s.kilos));

  return (
    <>
      <div className="encabezado">
        <h1>Resumen de compras</h1>
        <Link className="boton" to="/recepcion">Registrar entrega</Link>
      </div>
      <section className="tarjeta precio-dia" aria-label="Precio del día">
        {precio.cargando ? <Cargando /> : precio.datos ? (
          <>
            <span>Precio de referencia vigente ({formatoFecha(precio.datos.fecha)})</span>
            <strong>{formatoPesos(precio.datos.precio_carga)} por carga de 125 kg</strong>
            <small>Factor base {formatoNumero(precio.datos.factor_base)}</small>
          </>
        ) : <span>No hay precio publicado. La administración debe registrarlo antes de recibir café.</span>}
      </section>
      <section className="indicadores">
        <Indicador titulo="Café comprado" valor={formatoKilos(totales.kilos)} detalle={`${totales.entregas} entregas`} />
        <Indicador titulo="Valor neto liquidado" valor={formatoPesos(totales.valor_neto)}
          detalle={`Abonos a créditos: ${formatoPesos(totales.abonos_credito)}`} />
        <Indicador titulo="Factor ponderado" valor={formatoNumero(totales.factor_ponderado ?? 0)} detalle="Menor es mejor" />
        <Indicador titulo="Pendiente de pago" valor={formatoPesos(pendientesPago.valor)} detalle={`${pendientesPago.entregas} entregas`} />
        <Indicador titulo="Lotes" valor={`${lotes.abiertos} abiertos`} detalle={`${lotes.vendidos} vendidos`} />
      </section>
      <section className="tarjeta">
        <h2>Kilos comprados por semana</h2>
        {semanas.length === 0 ? <p className="sutil">Aún no hay compras registradas.</p> : (
          <ul className="barras">
            {semanas.map((s) => (
              <li key={s.semana}>
                <span className="barras-etiqueta">Semana del {formatoFecha(s.semana)}</span>
                <span className="barras-pista" aria-hidden="true">
                  <span className="barras-relleno" style={{ width: `${(s.kilos / maximo) * 100}%` }} />
                </span>
                <span className="barras-valor">{formatoKilos(s.kilos)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
