import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { isSafeInternalPath } from '../../utils/navigation.js';
import { ErrorState, FullPageLoader } from '../common/States.jsx';

export function ProtectedRoute() {
  const { isAuthenticated, isInitializing, sessionNetworkError, retrySessionVerification } =
    useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <FullPageLoader label="Verifying your session..." />;
  }

  if (sessionNetworkError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="w-full max-w-md">
          <ErrorState
            title="Unable to verify session"
            message={sessionNetworkError}
            onRetry={retrySessionVerification}
          />
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    const intended = `${location.pathname}${location.search}`;
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: isSafeInternalPath(intended) ? intended : '/dashboard' }}
      />
    );
  }

  return <Outlet />;
}

export function PublicRoute() {
  const { isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return <FullPageLoader label="Loading GluSync..." />;
  }

  if (isAuthenticated) {
    const rawFrom = location.state?.from;
    const destination = isSafeInternalPath(rawFrom) ? rawFrom : '/dashboard';
    return <Navigate to={destination} replace />;
  }

  return <Outlet />;
}
