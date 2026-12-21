import { Navigate } from 'react-router-dom';
import { AdminPrivacy, DashboardProvider, useAuth } from '@okjt/dashboard';
import { dashboard } from '../dashboard.config';
import { AppPage, Frost, PageTop, Section } from '../components/Parts.jsx';
import { P } from '../photos.js';
import { rawApi } from '../services/api';

/**
 * Requests to delete someone's details, for the people who run Mkreativity
 * (superadmins): the kit's AdminPrivacy. Deleting runs the kit's erasers and
 * Mkreativity's PeopleEraser, and says what was done and what was kept.
 */
export default function PrivacyRequests() {
  const { user } = useAuth();
  if (user && !user.is_superadmin) return <Navigate to="/jobs" replace />;
  return (
    <AppPage image={P('rooftop')}>
      <PageTop eyebrow="Your details" title="Requests to delete."
        lead="People who asked for their details to be deleted. Deal with each by its date: delete, or decline with the reason they’ll be given." />
      <Section>
        <Frost className="mx-3 sm:mx-6">
          <DashboardProvider dashboard={{ ...dashboard, api: rawApi }}><AdminPrivacy /></DashboardProvider>
        </Frost>
      </Section>
    </AppPage>
  );
}
