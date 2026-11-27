import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { asociadosApi } from '../api/servicios.js';
import { Cargando, ErrorApi, Indicador } from '../components/comunes.jsx';
import { useApi } from '../hooks/useApi.js';
import { useAuth } from '../hooks/useAuth.js';
import { formatoFecha, formatoNumero, formatoPesos } from '../utils/formato.js';

const fincaVacia = { nombre: '', vereda: '', latitud: '', longitud: '', hectareasCafe: '' };

export default function AsociadoDetalle() {
  const { id } = useParams();
  const { usuario } = useAuth();
  const detalle = useApi((signal) => asociadosApi.obtener(id, signal), [id]);
  const [finca, setFinca] = useState(fincaVacia);
  const [credito, setCredito] = useState({ concepto: '', valor: '' });
  const [error, setError] = useState(null);

  async function guardar(promesa, reiniciar) {
    setError(null);
    try {
      await promesa;
      reiniciar();
      detalle.recargar();
    } catch (e) {
      setError(e);
    }
  }

  if (detalle.cargando) return <Cargando />;
  if (detalle.error) return <ErrorApi error={detalle.error} alReintentar={detalle.recargar} />;
  const a = detalle.datos;
  const num = (v) => Number(String(v).replace(',', '.'));

  return (
    <>
      <Link to="/asociados" className="sutil">← Asociados</Link>
      <h1>{a.nombre}</h1>
      <section className="indicadores">
        <Indicador titulo="Documento" valor={a.documento} detalle={`Vereda ${a.vereda}`} />
        <Indicador titulo="Teléfono" valor={a.telefono ?? '—'} detalle={a.activo ? 'Activo' : 'Inactivo'} />
        <Indicador titulo="Saldo de créditos" valor={formatoPesos(a.saldo_credito)} />
        <Indicador titulo="Autorización de datos" valor="Otorgada" detalle={formatoFecha(a.fecha_autorizacion)} />
      </section>
      <ErrorApi error={error} />
      <div className="dos-columnas">
        <section className="tarjeta">
          <h2>Fincas</h2>
          <ul className="lista-simple">
            {a.fincas.map((f) => (
              <li key={f.id}>
                <strong>{f.nombre}</strong> · {f.vereda} · {formatoNumero(f.hectareas_cafe)} ha
                <small className="sutil"> ({Number(f.latitud).toFixed(6)}, {Number(f.longitud).toFixed(6)})</small>
              </li>
            ))}
            {a.fincas.length === 0 && <li className="sutil">Sin fincas registradas.</li>}
          </ul>
          <form onSubmit={(e) => {
            e.preventDefault();
            guardar(asociadosApi.crearFinca(id, { nombre: finca.nombre, vereda: finca.vereda, latitud: num(finca.latitud),
              longitud: num(finca.longitud), hectareasCafe: num(finca.hectareasCafe) }), () => setFinca(fincaVacia));
          }}>
            <h3>Agregar finca</h3>
            <div className="tres-campos">
              {Object.entries({ nombre: 'Nombre', vereda: 'Vereda', latitud: 'Latitud', longitud: 'Longitud', hectareasCafe: 'Hectáreas en café' })
                .map(([k, etiqueta]) => (
                  <label key={k}>{etiqueta}
                    <input required value={finca[k]} inputMode={['nombre', 'vereda'].includes(k) ? 'text' : 'decimal'}
                      onChange={(e) => setFinca({ ...finca, [k]: e.target.value })} />
                  </label>
                ))}
            </div>
            <button className="boton" type="submit">Guardar finca</button>
          </form>
        </section>
        <section className="tarjeta">
          <h2>Créditos de insumos</h2>
          <ul className="lista-simple">
            {a.creditos.map((c) => (
              <li key={c.id}>
                {c.concepto} · {formatoFecha(c.fecha)}
                <small className="sutil"> Valor {formatoPesos(c.valor)} · saldo {formatoPesos(c.saldo)}</small>
              </li>
            ))}
            {a.creditos.length === 0 && <li className="sutil">Sin créditos.</li>}
          </ul>
          {usuario.rol === 'admin' && (
            <form onSubmit={(e) => {
              e.preventDefault();
              guardar(asociadosApi.crearCredito(id, { concepto: credito.concepto, valor: Math.round(num(credito.valor)) }),
                () => setCredito({ concepto: '', valor: '' }));
            }}>
              <h3>Registrar crédito</h3>
              <div className="tres-campos">
                <label>Insumo entregado<input required value={credito.concepto} onChange={(e) => setCredito({ ...credito, concepto: e.target.value })} /></label>
                <label>Valor (COP)<input required inputMode="numeric" value={credito.valor} onChange={(e) => setCredito({ ...credito, valor: e.target.value })} /></label>
              </div>
              <button className="boton" type="submit">Guardar crédito</button>
            </form>
          )}
        </section>
      </div>
    </>
  );
}
