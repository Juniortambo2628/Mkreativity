import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@okjt/dashboard';

/** Signed-in pages: everyone else goes to sign in, and comes back after. */
export default function RequireAuth({ children }) {
  const { isAuthenticated, loading } = useAuth();
  const location = useLocation();
  if (loading) return null;
  if (!isAuthenticated) return <Navigate to={`/sign-in?next=${encodeURIComponent(location.pathname)}`} replace />;
  return children;
}
