import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/common/BrandLogo.jsx';

export function NotFoundPage() {
  return (
    <main className="glu-page-bg flex min-h-screen items-center justify-center p-6">
      <section className="glu-card w-full max-w-md p-8 text-center">
        <div className="mb-6 flex justify-center">
          <BrandLogo />
        </div>
        <h1 className="glu-text-primary text-4xl font-bold tracking-tight">404</h1>
        <p className="glu-text-muted mt-2 text-sm">
          The page you are looking for could not be found.
        </p>
        <Link
          to="/"
          className="glu-btn-primary mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold"
        >
          Return to GluSync
        </Link>
      </section>
    </main>
  );
}
