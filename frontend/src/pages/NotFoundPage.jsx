import { Link } from 'react-router-dom';

export function NotFoundPage() {
  return (
    <main className="page-container">
      <section className="hero-card">
        <h1>404</h1>
        <p className="tagline">Page not found.</p>
        <Link className="primary-link" to="/">
          Return to GluSync Home
        </Link>
      </section>
    </main>
  );
}
