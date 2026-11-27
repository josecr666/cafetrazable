import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Aviso } from '../components/comunes.jsx';
import { useAuth } from '../hooks/useAuth.js';

export default function Login() {
  const { usuario, estado, error, iniciarSesion } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const navegar = useNavigate();
  const ubicacion = useLocation();

  if (usuario) return <Navigate to={usuario.rol === 'asociado' ? '/mi-cuenta' : '/'} replace />;

  async function enviar(evento) {
    evento.preventDefault();
    const u = await iniciarSesion(email.trim(), password);
    if (u) navegar(ubicacion.state?.desde ?? (u.rol === 'asociado' ? '/mi-cuenta' : '/'), { replace: true });
  }

  const enviando = estado === 'iniciando';
  return (
    <div className="pantalla-login">
      <form className="tarjeta login" onSubmit={enviar} noValidate>
        <div className="marca grande">
          <img src="/favicon.svg" alt="" width="44" height="44" />
          <span>CaféTrazable</span>
        </div>
        <p className="sutil">Compras de café, liquidación y trazabilidad de lotes</p>
        <label>
          Correo electrónico
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label>
          Contraseña
          <input type="password" autoComplete="current-password" required value={password}
            onChange={(e) => setPassword(e.target.value)} />
        </label>
        <Aviso>{error}</Aviso>
        <button className="boton" type="submit" disabled={enviando || !email || !password}>
          {enviando ? 'Ingresando…' : 'Ingresar'}
        </button>
      </form>
    </div>
  );
}
