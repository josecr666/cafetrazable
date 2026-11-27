import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { ETIQUETA_ROL } from '../utils/formato.js';

// Menú según el rol: cada usuario ve solo las opciones que puede usar
const MENU = [
  { a: '/', texto: 'Inicio', roles: ['admin', 'recepcion'] },
  { a: '/recepcion', texto: 'Recepción', roles: ['admin', 'recepcion'] },
  { a: '/entregas', texto: 'Entregas', roles: ['admin', 'recepcion'] },
  { a: '/lotes', texto: 'Lotes', roles: ['admin', 'recepcion'] },
  { a: '/asociados', texto: 'Asociados', roles: ['admin', 'recepcion'] },
  { a: '/precios', texto: 'Precio del día', roles: ['admin'] },
  { a: '/mi-cuenta', texto: 'Mi cuenta', roles: ['asociado'] },
];

export default function Layout() {
  const { usuario, cerrarSesion } = useAuth();
  const opciones = MENU.filter((m) => m.roles.includes(usuario.rol));
  return (
    <div className="app">
      <header className="barra">
        <div className="marca">
          <img src="/favicon.svg" alt="" width="32" height="32" />
          <span>CaféTrazable</span>
        </div>
        <div className="usuario">
          <span>
            {usuario.nombre}
            <small>{ETIQUETA_ROL[usuario.rol]}</small>
          </span>
          <button type="button" className="boton secundario pequeno" onClick={() => cerrarSesion()}>Salir</button>
        </div>
      </header>
      <nav className="menu" aria-label="Menú principal">
        {opciones.map((m) => (
          <NavLink key={m.a} to={m.a} end={m.a === '/'}>{m.texto}</NavLink>
        ))}
      </nav>
      <main className="contenido">
        <Outlet />
      </main>
    </div>
  );
}
