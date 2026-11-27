import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { asociadosApi } from '../api/servicios.js';
import { Cargando, ErrorApi, Paginacion } from '../components/comunes.jsx';
import { useApi, useDebounce } from '../hooks/useApi.js';
import { formatoPesos } from '../utils/formato.js';

const vacio = { documento: '', nombre: '', telefono: '', vereda: '', autorizaDatos: false };

export default function Asociados() {
  const [buscar, setBuscar] = useState('');
  const [pagina, setPagina] = useState(1);
  const termino = useDebounce(buscar, 350);
  const lista = useApi((signal) => asociadosApi.listar({ buscar: termino || undefined, pagina, tamano: 15 }, signal), [termino, pagina]);
  const [nuevo, setNuevo] = useState(vacio);
  const [error, setError] = useState(null);
  const [abierto, setAbierto] = useState(false);
  const navegar = useNavigate();

  async function crear(evento) {
    evento.preventDefault();
    setError(null);
    try {
      const { telefono, ...resto } = nuevo;
      const creado = await asociadosApi.crear(telefono ? nuevo : resto);
      navegar(`/asociados/${creado.id}`);
    } catch (e) {
      setError(e);
    }
  }

  const campo = (nombre) => ({ value: nuevo[nombre], onChange: (e) => setNuevo({ ...nuevo, [nombre]: e.target.value }) });

  return (
    <>
      <div className="encabezado">
        <h1>Asociados</h1>
        <button type="button" className="boton" onClick={() => setAbierto((v) => !v)}>{abierto ? 'Cerrar' : 'Nuevo asociado'}</button>
      </div>
      {abierto && (
        <form className="tarjeta" onSubmit={crear}>
          <h2>Registrar asociado</h2>
          <div className="tres-campos">
            <label>Documento<input inputMode="numeric" required {...campo('documento')} /></label>
            <label>Nombre completo<input required {...campo('nombre')} /></label>
            <label>Teléfono<input inputMode="tel" {...campo('telefono')} /></label>
            <label>Vereda<input required {...campo('vereda')} /></label>
          </div>
          <label className="casilla">
            <input type="checkbox" checked={nuevo.autorizaDatos} onChange={(e) => setNuevo({ ...nuevo, autorizaDatos: e.target.checked })} />
            El asociado autorizó el tratamiento de sus datos personales (Ley 1581 de 2012)
          </label>
          <ErrorApi error={error} />
          <button className="boton" type="submit" disabled={!nuevo.autorizaDatos}>Guardar</button>
        </form>
      )}
      <section className="tarjeta">
        <label>
          Buscar
          <input type="search" value={buscar} placeholder="Nombre o documento"
            onChange={(e) => { setBuscar(e.target.value); setPagina(1); }} />
        </label>
        {lista.cargando && <Cargando />}
        <ErrorApi error={lista.error} alReintentar={lista.recargar} />
        {lista.datos && (
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead><tr><th>Nombre</th><th>Documento</th><th>Vereda</th><th className="num">Fincas</th><th className="num">Saldo créditos</th></tr></thead>
              <tbody>
                {lista.datos.datos.map((a) => (
                  <tr key={a.id}>
                    <td><Link to={`/asociados/${a.id}`}>{a.nombre}</Link>{!a.activo && <small className="sutil"> (inactivo)</small>}</td>
                    <td>{a.documento}</td>
                    <td>{a.vereda}</td>
                    <td className="num">{a.fincas}</td>
                    <td className="num">{formatoPesos(a.saldo_credito)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <Paginacion pagina={pagina} tamano={15} total={lista.datos.total} alCambiar={setPagina} />
          </div>
        )}
      </section>
    </>
  );
}
