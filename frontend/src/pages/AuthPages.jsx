import { useNavigate } from 'react-router-dom';
import { AcceptInvitePage, VerifyEmailPage } from '@okjt/dashboard';
import api from '../services/api';
import AuthLayout from '../components/AuthLayout';

/** Where emailed links land (the kit's pages), then on to your jobs. */
export default function AuthPages({ page }) {
  const navigate = useNavigate();
  const home = () => navigate('/jobs', { replace: true });

  if (page === 'verify') return <VerifyEmailPage layout={AuthLayout} next="/jobs" />;
  return (
    <AcceptInvitePage
      layout={AuthLayout}
      accept={(payload) => api.post('/collaborators/accept', payload).then((res) => res.data)}
      onSignedIn={home}
    />
  );
}
