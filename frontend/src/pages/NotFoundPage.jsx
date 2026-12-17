import { Link } from 'react-router-dom';
import { BrandLogo } from '../components/common/BrandLogo.jsx';

export function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <section className="glu-card w-full max-w-md p-8 text-center">
        <div className="mb-6 flex justify-center">
          <BrandLogo />
        </div>
        <h1 className="text-4xl font-bold tracking-tight text-slate-900">404</h1>
        <p className="mt-2 text-sm text-slate-600">
          The page you are looking for could not be found.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
        >
          Return to GluSync
        </Link>
      </section>
    </main>
  );
}
