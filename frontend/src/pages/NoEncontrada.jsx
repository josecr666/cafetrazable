import { Link } from 'react-router-dom';

export default function NoEncontrada() {
  return (
    <section className="tarjeta">
      <h1>Página no encontrada</h1>
      <p>La dirección no existe o no tiene permiso para verla.</p>
      <Link className="boton" to="/">Volver al inicio</Link>
    </section>
  );
}
