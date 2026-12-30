import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PillLink } from '@okjt/site';
import { useAuth } from '@okjt/dashboard';
import api from '../services/api';
import { AppPage, Frost, PageTop, PanelTitle, Pill, Row, Section } from '../components/Parts.jsx';
import { P } from '../photos.js';
import { day } from '../format';

const n = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/**
 * Mkreativity at a glance (/admin), for the people who run it
 * (superadmins): jobs, licences and signatures, renewals coming up,
 * requests to delete someone's details and when they're due, reports of
 * misuse, texts and WhatsApp. Counts, job names and dates only.
 */
export default function AdminOverview() {
  const { user } = useAuth();
  const allowed = !!user?.is_superadmin;
  const { data: o, isError } = useQuery({ queryKey: ['admin-overview'], enabled: allowed, queryFn: () => api.get('/admin/overview').then((res) => res.data) });
  if (user && !allowed) return <Navigate to="/jobs" replace />;

  return (
    <AppPage image={P('billboard')}>
      <PageTop
        eyebrow="Mkreativity"
        title="At a glance."
        lead={isError ? 'This didn’t load. Try again in a moment.' : 'How Mkreativity stands today: the jobs on it, the licences in force, and what needs you. No one’s personal details are shown here.'}
        actions={<>
          <PillLink to="/privacy/requests" variant="glass" size="lg">Requests to delete</PillLink>
          <PillLink to="/admin/plans" variant="glass" size="lg">Plans</PillLink>
          <PillLink to="/admin/health" variant="glass" size="lg">System health</PillLink>
          <PillLink to="/jobs" variant="glass" size="lg">Your work</PillLink>
        </>}
        stats={o && [
          [o.jobs.active, '', o.jobs.active === 1 ? 'job active' : 'jobs active'],
          [o.licences.in_force, '', o.licences.in_force === 1 ? 'licence in force' : 'licences in force'],
          [o.renewals.length, '', o.renewals.length === 1 ? 'renewal due' : 'renewals due'],
          [o.requests.open, '', o.requests.open === 1 ? 'request to delete' : 'requests to delete'],
        ]}
      />
      {o && (
        <Section>
          <div className="mx-3 grid gap-5 sm:mx-6 lg:grid-cols-2">
            <Frost>
              <div className="mb-3 flex items-center justify-between gap-3">
                <PanelTitle>Requests to delete</PanelTitle>
                {o.requests.overdue > 0 && <Pill tone="risk">{n(o.requests.overdue, 'overdue', 'overdue')}</Pill>}
              </div>
              {o.requests.open === 0 ? (
                <p className="text-sm leading-relaxed text-body">None waiting. Each one is dealt with within 14 days of asking.</p>
              ) : (
                <>
                  {o.requests.due.slice(0, 5).map((r, i) => (
                    <Row key={i} k={`Asked ${day(r.received_at)}`} v={r.overdue ? `Overdue since ${day(r.due_at)}` : `Due by ${day(r.due_at)}`} />
                  ))}
                  {o.requests.open > 5 && <p className="mt-3 text-sm text-soft">And {o.requests.open - 5} more, due later.</p>}
                </>
              )}
            </Frost>

            <Frost>
              <PanelTitle className="mb-3">Renewals due</PanelTitle>
              {o.renewals.length === 0 ? (
                <p className="text-sm leading-relaxed text-body">No licence in force ends in the next 30 days.</p>
              ) : o.renewals.map((r) => (
                <Row key={r.job} k={r.job} v={`Ends ${day(r.ends_on)}, in ${n(r.days_left, 'day', 'days')}. ${r.reminded ? 'Everyone has been reminded.' : 'Reminders go 30 days before.'}`} />
              ))}
            </Frost>

            <Frost>
              <PanelTitle className="mb-3">Jobs and licences</PanelTitle>
              <Row k="Jobs" v={`${o.jobs.active} active${o.jobs.not_active ? `, ${o.jobs.not_active} suspended or archived` : ''}. ${n(o.jobs.started_this_month, 'started', 'started')} this month.`} />
              <Row k="In force" v={n(o.licences.in_force, 'licence signed by everyone and within its dates', 'licences signed by everyone and within their dates')} />
              <Row k="Waiting" v={n(o.licences.waiting, 'licence still waiting on signatures', 'licences still waiting on signatures')} />
              <Row k="Signed" v={`${n(o.licences.signatures_this_month, 'signature', 'signatures')} this month`} />
            </Frost>

            <Frost>
              <PanelTitle className="mb-3">Reports and messages</PanelTitle>
              <Row k="Misuse" v={`${n(o.reports_this_month, 'report', 'reports')} from the licence check this month. Each goes to the job’s owners.`} />
              <Row k="Texts" v={o.texts.ready ? `On. ${n(o.texts.sent_this_month, 'signing code', 'signing codes')} texted this month.` : 'Off. Signing codes go by email until texts are set up and switched on.'} />
              <Row k="WhatsApp" v={o.whatsapp?.ready ? `On. ${n(o.whatsapp.sent_this_month, 'reminder', 'reminders')} sent this month.` : 'Off. Reminders go by email until WhatsApp is set up and switched on.'} />
            </Frost>
          </div>
        </Section>
      )}
    </AppPage>
  );
}
