import { useState } from 'react';
import { preciosApi } from '../api/servicios.js';
import { Cargando, ErrorApi } from '../components/comunes.jsx';
import { useApi } from '../hooks/useApi.js';
import { formatoFecha, formatoNumero, formatoPesos } from '../utils/formato.js';

export default function Precios() {
  const historial = useApi((signal) => preciosApi.historial(signal));
  const [form, setForm] = useState({ precioCarga: '', factorBase: '94' });
  const [estado, setEstado] = useState({ error: null, ok: null });

  async function publicar(evento) {
    evento.preventDefault();
    setEstado({ error: null, ok: null });
    try {
      const p = await preciosApi.publicar({ precioCarga: Number(form.precioCarga), factorBase: Number(form.factorBase) });
      setEstado({ error: null, ok: `Precio del ${formatoFecha(p.fecha)} publicado: ${formatoPesos(p.precio_carga)}` });
      historial.recargar();
    } catch (error) {
      setEstado({ error, ok: null });
    }
  }

  return (
    <>
      <h1>Precio del día</h1>
      <form className="tarjeta" onSubmit={publicar}>
        <p className="sutil">Precio interno de referencia del café pergamino seco por carga de 125 kg.</p>
        <div className="tres-campos">
          <label>Precio por carga (COP)
            <input inputMode="numeric" required value={form.precioCarga} onChange={(e) => setForm({ ...form, precioCarga: e.target.value })} />
          </label>
          <label>Factor base
            <input inputMode="decimal" required value={form.factorBase} onChange={(e) => setForm({ ...form, factorBase: e.target.value })} />
          </label>
        </div>
        <ErrorApi error={estado.error} />
        {estado.ok && <div className="aviso aviso-exito" role="status">{estado.ok}</div>}
        <button className="boton" type="submit">Publicar precio de hoy</button>
      </form>
      <section className="tarjeta">
        <h2>Historial</h2>
        {historial.cargando && <Cargando />}
        <ErrorApi error={historial.error} />
        {historial.datos && (
          <table className="tabla">
            <thead><tr><th>Fecha</th><th className="num">Precio por carga</th><th className="num">Factor base</th></tr></thead>
            <tbody>
              {historial.datos.map((p) => (
                <tr key={p.fecha}><td>{formatoFecha(p.fecha)}</td><td className="num">{formatoPesos(p.precio_carga)}</td>
                  <td className="num">{formatoNumero(p.factor_base)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
