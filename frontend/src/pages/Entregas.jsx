import { useState } from 'react';
import { entregasApi } from '../api/servicios.js';
import { Cargando, ErrorApi, Estado, Paginacion } from '../components/comunes.jsx';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatoFechaHora, formatoKilos, formatoPesos } from '../utils/formato.js';

export default function Entregas() {
  const { usuario } = useAuth();
  const [filtros, setFiltros] = useState({ estado: '', pagina: 1 });
  const [accion, setAccion] = useState({ error: null, mensaje: null });
  const [anulando, setAnulando] = useState(null);
  const lista = useApi(
    (signal) => entregasApi.listar({ estado: filtros.estado || undefined, pagina: filtros.pagina, tamano: 20 }, signal),
    [filtros.estado, filtros.pagina],
  );

  async function ejecutar(promesa, mensaje) {
    setAccion({ error: null, mensaje: null });
    try {
      await promesa;
      setAccion({ error: null, mensaje });
      lista.recargar();
    } catch (error) {
      setAccion({ error, mensaje: null });
    }
  }

  return (
    <>
      <div className="encabezado">
        <h1>Entregas</h1>
        <label className="filtro">
          Estado
          <select value={filtros.estado} onChange={(e) => setFiltros({ estado: e.target.value, pagina: 1 })}>
            <option value="">Todos</option>
            <option value="liquidada">Liquidadas (por pagar)</option>
            <option value="pagada">Pagadas</option>
            <option value="anulada">Anuladas</option>
          </select>
        </label>
      </div>
      <ErrorApi error={accion.error} />
      {accion.mensaje && <div className="aviso aviso-exito" role="status">{accion.mensaje}</div>}
      {lista.cargando && <Cargando />}
      <ErrorApi error={lista.error} alReintentar={lista.recargar} />
      {lista.datos && (
        <div className="tabla-contenedor">
          <table className="tabla">
            <thead>
              <tr><th>N.º</th><th>Fecha</th><th>Asociado / finca</th><th className="num">Kilos corr.</th>
                <th className="num">Neto</th><th>Estado</th><th>Lote</th><th aria-label="Acciones" /></tr>
            </thead>
            <tbody>
              {lista.datos.datos.map((e) => (
                <tr key={e.id}>
                  <td>{e.id}</td>
                  <td>{formatoFechaHora(e.fecha)}</td>
                  <td>{e.asociado}<br /><small className="sutil">{e.finca}</small></td>
                  <td className="num">{formatoKilos(e.kilos_corregidos)}</td>
                  <td className="num">{formatoPesos(e.valor_neto)}</td>
                  <td><Estado valor={e.estado} /></td>
                  <td>{e.lote ?? '—'}</td>
                  <td className="acciones-fila">
                    {e.estado === 'liquidada' && (
                      <>
                        <button type="button" className="boton pequeno"
                          onClick={() => ejecutar(entregasApi.pagar(e.id, 'efectivo'), `Entrega ${e.id} pagada en efectivo`)}>
                          Pagar
                        </button>
                        {usuario.rol === 'admin' && !e.lote_id && (
                          <button type="button" className="boton secundario pequeno" onClick={() => setAnulando(e)}>Anular</button>
                        )}
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {lista.datos.datos.length === 0 && <p className="sutil">No hay entregas con este filtro.</p>}
          <Paginacion pagina={filtros.pagina} tamano={20} total={lista.datos.total}
            alCambiar={(pagina) => setFiltros((f) => ({ ...f, pagina }))} />
        </div>
      )}
      {anulando && (
        <DialogoAnular entrega={anulando} alCerrar={() => setAnulando(null)}
          alConfirmar={(motivo) => { setAnulando(null); ejecutar(entregasApi.anular(anulando.id, motivo), `Entrega ${anulando.id} anulada`); }} />
      )}
    </>
  );
}

function DialogoAnular({ entrega, alCerrar, alConfirmar }) {
  const [motivo, setMotivo] = useState('');
  return (
    <div className="fondo-dialogo" role="dialog" aria-modal="true" aria-labelledby="titulo-anular">
      <form className="tarjeta dialogo" onSubmit={(e) => { e.preventDefault(); alConfirmar(motivo.trim()); }}>
        <h2 id="titulo-anular">Anular la entrega n.º {entrega.id}</h2>
        <p className="sutil">La liquidación queda registrada como anulada y los abonos vuelven a los créditos del asociado.</p>
        <label>
          Motivo (mínimo 10 caracteres)
          <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} autoFocus />
        </label>
        <div className="acciones">
          <button type="button" className="boton secundario" onClick={alCerrar}>Cancelar</button>
          <button type="submit" className="boton peligro" disabled={motivo.trim().length < 10}>Anular</button>
        </div>
      </form>
    </div>
  );
}
