import { useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { SignInPage, useAuth } from '@okjt/dashboard';
import AuthLayout from '../components/AuthLayout';

/** Only paths on this site (never "//elsewhere.example"). */
const safeNext = (next) => typeof next === 'string' && next.startsWith('/') && !next.startsWith('//');

/**
 * Signing in (the kit's page), with a password or a code by email (how
 * people whose account came from signing a licence get in), then on to where
 * you were going, or your jobs.
 */
export default function SignIn() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next')) ? params.get('next') : '/jobs';
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated) navigate(next, { replace: true });
  }, [isAuthenticated, navigate, next]);

  return (
    <SignInPage
      layout={AuthLayout}
      onSignedIn={() => navigate(next, { replace: true })}
      emailCode
      subtitle="Sign in to Mkreativity."
      footer={<>New here? <Link to="/sign-up" className="font-medium text-accent-strong hover:underline">Create an account</Link></>}
      forgotHint="Forgot it? Ask an owner to invite you again."
    />
  );
}
