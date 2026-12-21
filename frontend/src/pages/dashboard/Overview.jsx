import { Link, useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { CalendarClock, Copy, RefreshCw, Users } from 'lucide-react';
import { AdminCard, AdminPageHero, AdminPageLayout, AdminSectionCard, AdminSummaryCards, useAdminAction } from '@okjt/dashboard';
import api from '../../services/api';
import { day, kes, list } from '../../format';
import { OutlineButton, QuietButton } from '../../components/AdminParts';
import { useFeeAccess } from '../../feeAccess';

const linkClass = 'font-medium text-accent-strong hover:underline';

/** The job's front page: the numbers that matter, the job's link, and where to go next. */
export default function Overview() {
  const { workspace } = useOutletContext();
  const isOwner = workspace.role === 'owner';
  const { data: brief } = useQuery({ queryKey: ['brief'], queryFn: () => api.get('/brief').then((res) => res.data) });
  const { data: people = [] } = useQuery({ queryKey: ['people'], queryFn: () => api.get('/people').then((res) => res.data) });
  const { data: items = [] } = useQuery({ queryKey: ['call-sheet'], queryFn: () => api.get('/call-sheet').then((res) => res.data) });
  const { data: access } = useFeeAccess();
  const { data: link } = useQuery({ queryKey: ['job-link'], enabled: isOwner, queryFn: () => api.get('/job-link').then((res) => res.data) });
  const url = link?.token ? `${window.location.origin}/j/${link.token}` : '';

  const reset = useAdminAction(() => api.post('/job-link/reset'), {
    role: 'owner', confirm: 'Make a new link? The old one will stop working, so send the new one to everyone on the job.',
    success: 'New link made. The old one no longer works.', invalidate: [['job-link']],
  });
  const copy = () => navigator.clipboard?.writeText(url).then(() => toast.success('Link copied'), () => toast.error('Copy the link by hand: your browser didn’t allow it.'));
  const fees = people.reduce((n, p) => n + (p.day_rate || 0) + (p.usage_fee || 0) + (p.renewal_fees || 0), 0);

  return (
    <AdminPageLayout
      hero={<AdminPageHero title={workspace.name} breadcrumb="Overview" description={[brief?.kind, brief?.shoot_on && day(brief.shoot_on), brief?.location].filter(Boolean).join(' · ') || 'Everything in this job, at a glance.'} />}
      summary={<AdminSummaryCards cards={[
        { label: 'People on the job', value: people.length, icon: Users },
        { label: 'Fees in total', value: access?.can_see ? kes(fees) : 'Hidden' },
        { label: 'On the call sheet', value: items.length, icon: CalendarClock },
        { label: 'Usage until', value: brief?.usage_ends_on ? day(brief.usage_ends_on) : 'Not set' },
      ]} />}
    >
      <div className="space-y-4">
        <AdminSectionCard title="The job’s link" description="One link for everyone on the job: the brief, where the work may run, and the call sheet. Names, contacts and fees stay in here.">
          <div className="p-5">
            {isOwner ? (
              <div className="flex flex-wrap items-center gap-3">
                <code className="min-w-0 flex-1 truncate rounded-lg border border-tone-200 px-3 py-2 text-sm text-ink">{url || '…'}</code>
                <OutlineButton icon={Copy} onClick={copy} disabled={!url}>Copy link</OutlineButton>
                <QuietButton icon={RefreshCw} onClick={() => reset.run()} disabled={reset.pending}>Make a new link</QuietButton>
              </div>
            ) : (
              <p className="text-sm text-soft">The job’s owner shares the link. Ask them if you need it.</p>
            )}
          </div>
        </AdminSectionCard>

        <AdminCard>
          <p className="text-sm text-soft">
            {brief?.platforms?.length
              ? <>The work may run on {list(brief.platforms)}{brief.countries?.length ? ` in ${list(brief.countries)}` : ''}. </>
              : <>Start with <Link to="/dashboard/brief" className={linkClass}>the brief and usage</Link>: where the work may run, and for how long. </>}
            Then add <Link to="/dashboard/people" className={linkClass}>the people and their fees</Link> and <Link to="/dashboard/call-sheet" className={linkClass}>the call sheet</Link>. Every change is kept in the version history.
          </p>
        </AdminCard>
      </div>
    </AdminPageLayout>
  );
}
