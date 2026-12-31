import { Navigate } from 'react-router-dom';
import { PillLink } from '@okjt/site';
import { useAuth, useHealthCheck } from '@okjt/dashboard';
import api from '../services/api';
import { AppPage, Btn, Frost, PageTop, PanelTitle, Pill, Section } from '../components/Parts.jsx';
import { P } from '../photos.js';
import { time } from '../format';

const STATUS = { ok: ['ok', 'Working'], warning: ['wait', 'Needs a Look'], error: ['risk', 'Not Working'] };

/**
 * Whether Mkreativity is well (/admin/health), for the people who run it
 * (superadmins): the database, email, the scheduler and last night's backup.
 * The kit's checks (useHealthCheck), drawn with our own panels: the kit's
 * AdminHealthPanel is for light pages.
 */
export default function AdminHealth() {
  const { user } = useAuth();
  if (user && !user.is_superadmin) return <Navigate to="/jobs" replace />;
  return user ? <Health /> : null;
}

function Health() {
  const { report, loading, error, run } = useHealthCheck(() => api.get('/admin/health'));
  const checks = Object.entries(report?.checks ?? {});
  const look = checks.filter(([, c]) => c.status !== 'ok').length;

  return (
    <AppPage image={P('billboard')}>
      <PageTop
        eyebrow="Mkreativity"
        title="System health."
        lead="Whether everything Mkreativity runs on is working, and when the last backup was made."
        actions={<>
          <Btn onClick={run} disabled={loading}>{loading ? 'Checking…' : 'Check again'}</Btn>
          <PillLink to="/admin" variant="glass" size="lg">At a glance</PillLink>
        </>}
        stats={report && [[checks.length - look, '', 'working'], [look, '', look === 1 ? 'needs a look' : 'need a look']]}
      />
      <Section>
        <div className="mx-3 max-w-4xl sm:mx-6" role="status">
          <Frost>
            <PanelTitle className="mb-3">{report ? `Checked at ${time(report.timestamp)}` : 'Checks'}</PanelTitle>
            {error && <p className="text-sm leading-relaxed text-body">The checks didn’t answer. Try again in a moment.</p>}
            {!report && !error && <p className="text-sm text-body">Checking…</p>}
            <ul>
              {checks.map(([name, c]) => (
                <li key={name} data-check={name} className="flex items-start justify-between gap-4 border-b border-contrast/10 py-3 text-sm last:border-0">
                  <span className="grid min-w-0 gap-1 sm:grid-cols-[10rem_1fr] sm:gap-4">
                    <span className="text-muted">{c.label}</span>
                    <span className="break-words text-ink">{c.message}</span>
                  </span>
                  <Pill tone={STATUS[c.status]?.[0]}>{STATUS[c.status]?.[1] ?? c.status}</Pill>
                </li>
              ))}
            </ul>
          </Frost>
        </div>
      </Section>
    </AppPage>
  );
}
