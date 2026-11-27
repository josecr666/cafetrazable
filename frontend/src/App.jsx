import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Cargando } from './components/comunes.jsx';
import Layout from './components/Layout.jsx';
import RutaProtegida from './components/RutaProtegida.jsx';

// Carga diferida: cada página se descarga solo cuando el usuario la visita (mejor tiempo de carga inicial)
const Login = lazy(() => import('./pages/Login.jsx'));
const Inicio = lazy(() => import('./pages/Inicio.jsx'));
const Recepcion = lazy(() => import('./pages/Recepcion.jsx'));
const Entregas = lazy(() => import('./pages/Entregas.jsx'));
const Lotes = lazy(() => import('./pages/Lotes.jsx'));
const LoteDetalle = lazy(() => import('./pages/LoteDetalle.jsx'));
const Asociados = lazy(() => import('./pages/Asociados.jsx'));
const AsociadoDetalle = lazy(() => import('./pages/AsociadoDetalle.jsx'));
const Precios = lazy(() => import('./pages/Precios.jsx'));
const MiCuenta = lazy(() => import('./pages/MiCuenta.jsx'));
const NoEncontrada = lazy(() => import('./pages/NoEncontrada.jsx'));

export default function App() {
  return (
    <Suspense fallback={<Cargando />}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route element={<RutaProtegida />}>
          <Route element={<Layout />}>
            <Route element={<RutaProtegida roles={['admin', 'recepcion']} />}>
              <Route index element={<Inicio />} />
              <Route path="recepcion" element={<Recepcion />} />
              <Route path="entregas" element={<Entregas />} />
              <Route path="lotes" element={<Lotes />} />
              <Route path="lotes/:id" element={<LoteDetalle />} />
              <Route path="asociados" element={<Asociados />} />
              <Route path="asociados/:id" element={<AsociadoDetalle />} />
            </Route>
            <Route element={<RutaProtegida roles={['admin']} />}>
              <Route path="precios" element={<Precios />} />
            </Route>
            <Route element={<RutaProtegida roles={['asociado']} />}>
              <Route path="mi-cuenta" element={<MiCuenta />} />
            </Route>
            <Route path="*" element={<NoEncontrada />} />
          </Route>
        </Route>
      </Routes>
    </Suspense>
  );
}
