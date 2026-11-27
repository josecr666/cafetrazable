import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { entregasApi, lotesApi } from '../api/servicios.js';
import { Cargando, ErrorApi, Estado } from '../components/comunes.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatoFecha, formatoKilos, formatoNumero } from '../utils/formato.js';

export default function Lotes() {
  const lotes = useApi((signal) => lotesApi.listar(signal));
  const disponibles = useApi((signal) => entregasApi.listar({ sinLote: 'true', tamano: 200 }, signal));
  const [seleccion, setSeleccion] = useState(() => new Set());
  const [error, setError] = useState(null);
  const navegar = useNavigate();

  const candidatas = useMemo(
    () => (disponibles.datos?.datos ?? []).filter((e) => e.estado !== 'anulada'),
    [disponibles.datos],
  );

  // Totales del lote en preparación; useMemo evita recalcular en cada renderizado
  const totales = useMemo(() => {
    const elegidas = candidatas.filter((e) => seleccion.has(e.id));
    const kilos = elegidas.reduce((s, e) => s + e.kilos_corregidos, 0);
    const factor = kilos ? elegidas.reduce((s, e) => s + e.factor_rendimiento * e.kilos_corregidos, 0) / kilos : 0;
    return { entregas: elegidas.length, kilos, factor, fincas: new Set(elegidas.map((e) => e.finca_id)).size };
  }, [candidatas, seleccion]);

  function alternar(id) {
    setSeleccion((actual) => {
      const nueva = new Set(actual);
      if (nueva.has(id)) nueva.delete(id); else nueva.add(id);
      return nueva;
    });
  }

  async function conformar() {
    setError(null);
    try {
      const lote = await lotesApi.crear({ entregaIds: [...seleccion] });
      navegar(`/lotes/${lote.id}`);
    } catch (e) {
      setError(e);
    }
  }

  return (
    <>
      <h1>Lotes de venta</h1>
      <section className="tarjeta">
        <h2>Conformar un lote</h2>
        {disponibles.cargando && <Cargando />}
        <ErrorApi error={disponibles.error} />
        {candidatas.length === 0 && !disponibles.cargando && <p className="sutil">No hay entregas sin lote.</p>}
        {candidatas.length > 0 && (
          <>
            <ul className="lista-seleccion">
              {candidatas.map((e) => (
                <li key={e.id}>
                  <label className="casilla">
                    <input type="checkbox" checked={seleccion.has(e.id)} onChange={() => alternar(e.id)} />
                    <span>
                      <strong>N.º {e.id}</strong> · {e.asociado} · {e.finca}
                      <small className="sutil"> {formatoFecha(e.fecha)} · {formatoKilos(e.kilos_corregidos)} · factor {e.factor_rendimiento}</small>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
            <div className="pie-seleccion">
              <span>
                {totales.entregas} entregas · {formatoKilos(totales.kilos)} · {totales.fincas} fincas · factor ponderado{' '}
                {formatoNumero(totales.factor)}
              </span>
              <button type="button" className="boton" disabled={totales.entregas === 0} onClick={conformar}>Conformar lote</button>
            </div>
            <ErrorApi error={error} />
          </>
        )}
      </section>
      <section className="tarjeta">
        <h2>Lotes registrados</h2>
        {lotes.cargando && <Cargando />}
        <ErrorApi error={lotes.error} alReintentar={lotes.recargar} />
        {lotes.datos?.length === 0 && <p className="sutil">Todavía no hay lotes.</p>}
        {lotes.datos?.length > 0 && (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead><tr><th>Código</th><th>Fecha</th><th className="num">Kilos</th><th className="num">Factor</th><th className="num">Fincas</th><th>Estado</th><th /></tr></thead>
              <tbody>
                {lotes.datos.map((l) => (
                  <tr key={l.id}>
                    <td><strong>{l.codigo}</strong></td>
                    <td>{formatoFecha(l.creado_en)}</td>
                    <td className="num">{formatoKilos(l.kilos)}</td>
                    <td className="num">{formatoNumero(l.factor_ponderado ?? 0)}</td>
                    <td className="num">{l.fincas}</td>
                    <td><Estado valor={l.estado} /></td>
                    <td><Link to={`/lotes/${l.id}`}>Trazabilidad</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
