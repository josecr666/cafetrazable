import { useParams, Link } from 'react-router-dom';
import { lotesApi } from '../api/servicios.js';
import { Cargando, ErrorApi, Estado, Indicador } from '../components/comunes.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatoFecha, formatoKilos, formatoNumero } from '../utils/formato.js';

/** Genera un CSV con el origen del lote (finca, ubicación y kilos) para entregarlo al comprador. */
function descargarCsv(lote, fincas) {
  const filas = [['lote', 'finca', 'asociado', 'vereda', 'latitud', 'longitud', 'kilos']];
  for (const f of fincas) filas.push([lote.codigo, f.nombre, f.asociado, f.vereda, f.latitud, f.longitud, f.kilos]);
  const csv = filas.map((fila) => fila.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(',')).join('\n');
  const url = URL.createObjectURL(new Blob([`﻿${csv}`], { type: 'text/csv;charset=utf-8' }));
  const enlace = Object.assign(document.createElement('a'), { href: url, download: `${lote.codigo}-origen.csv` });
  enlace.click();
  URL.revokeObjectURL(url);
}

export default function LoteDetalle() {
  const { id } = useParams();
  const { datos, error, cargando, recargar } = useApi((signal) => lotesApi.trazabilidad(id, signal), [id]);

  if (cargando) return <Cargando />;
  if (error) return <ErrorApi error={error} alReintentar={recargar} />;
  const { lote, fincas } = datos;

  return (
    <>
      <div className="encabezado">
        <div>
          <Link to="/lotes" className="sutil">← Lotes</Link>
          <h1>Trazabilidad del lote {lote.codigo}</h1>
        </div>
        <button type="button" className="boton secundario" onClick={() => descargarCsv(lote, fincas)}>Descargar origen (CSV)</button>
      </div>
      <section className="indicadores">
        <Indicador titulo="Estado" valor={<Estado valor={lote.estado} />} detalle={lote.comprador ?? 'Sin comprador'} />
        <Indicador titulo="Kilos" valor={formatoKilos(lote.kilos)} detalle={`${lote.entregas} entregas`} />
        <Indicador titulo="Factor ponderado" valor={formatoNumero(lote.factor_ponderado ?? 0)} />
        <Indicador titulo="Fincas de origen" valor={lote.fincas} detalle={`Creado el ${formatoFecha(lote.creado_en)}`} />
      </section>
      <div className="rejilla-fincas">
        {fincas.map((f) => (
          <article className="tarjeta finca" key={f.id}>
            <h2>{f.nombre}</h2>
            <p className="sutil">{f.asociado} · Vereda {f.vereda} · {formatoNumero(f.hectareasCafe)} ha de café</p>
            <p>
              Ubicación (lat, lon): {Number(f.latitud).toFixed(6)}, {Number(f.longitud).toFixed(6)}{' '}
              <a href={`https://www.openstreetmap.org/?mlat=${f.latitud}&mlon=${f.longitud}#map=15/${f.latitud}/${f.longitud}`}
                target="_blank" rel="noopener noreferrer">ver en el mapa</a>
            </p>
            <p><strong>{formatoKilos(f.kilos)}</strong> aportados al lote</p>
            <ul className="entregas-finca">
              {f.entregas.map((e) => (
                <li key={e.id}>Entrega n.º {e.id} · {formatoFecha(e.fecha)} · {formatoKilos(e.kilos)} · factor {e.factorRendimiento}</li>
              ))}
            </ul>
          </article>
        ))}
      </div>
    </>
  );
}
