import { Link, useOutletContext } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'react-hot-toast';
import { Copy, Link2, ListChecks, RefreshCw } from 'lucide-react';
import { useAdminAction } from '@okjt/dashboard';
import { Badge } from '@okjt/ui';
import api from '../../services/api';
import { day, kes, list } from '../../format';
import { JobPage } from '../../components/AdminParts';
import { useFeeAccess } from '../../feeAccess';

const n = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/** What the job needs before the shoot, in order, and how each stands: [path, label, words, done]. */
export function steps({ brief, people = [], items = [], extras, licence }) {
  const usage = brief?.platforms?.length ? `Runs on ${list(brief.platforms)}${brief.usage_ends_on ? ` until ${day(brief.usage_ends_on)}` : ''}` : 'Where the work may run, and for how long';
  const open = extras ? extras.counts.ask + extras.counts.replace : 0;
  const signers = (licence?.people || []).filter((p) => p.in_version);
  const signed = signers.filter((p) => p.signature).length;
  return [
    ['/dashboard/brief', 'Brief and Usage', usage, !!(brief?.purpose && brief?.platforms?.length && brief?.usage_ends_on)],
    ['/dashboard/people', 'People and Fees', people.length ? `${n(people.length, 'person', 'people')} on the job` : 'Nobody on the job yet', people.length > 0],
    ['/dashboard/call-sheet', 'Call Sheet', items.length ? `${n(items.length, 'item', 'items')} on the day` : 'Nothing on it yet', items.length > 0],
    ['/dashboard/extras', 'Extras', open ? `${n(open, 'extra', 'extras')} still open` : extras?.extras?.length ? 'Every extra is clear' : 'No extras to clear', !!extras && open === 0],
    ['/dashboard/signing', 'Signing', !licence?.current ? 'No version to sign yet' : licence.current.out_of_date ? `The plan has changed since version ${licence.current.number}` : `${signed} of ${signers.length} signed`,
      !!licence?.current && !licence.current.out_of_date && signers.length > 0 && signed === signers.length],
  ];
}

/** The job's front page: the numbers that matter, what's left to do, and the job's link. */
export default function Overview() {
  const { workspace } = useOutletContext();
  const isOwner = workspace.role === 'owner';
  const { data: brief } = useQuery({ queryKey: ['brief'], queryFn: () => api.get('/brief').then((res) => res.data) });
  const { data: people = [] } = useQuery({ queryKey: ['people'], queryFn: () => api.get('/people').then((res) => res.data) });
  const { data: items = [] } = useQuery({ queryKey: ['call-sheet'], queryFn: () => api.get('/call-sheet').then((res) => res.data) });
  const { data: extras } = useQuery({ queryKey: ['extras'], queryFn: () => api.get('/extras').then((res) => res.data) });
  const { data: licence } = useQuery({ queryKey: ['licence'], queryFn: () => api.get('/licence').then((res) => res.data) });
  const { data: access } = useFeeAccess();
  const { data: link } = useQuery({ queryKey: ['job-link'], enabled: isOwner, queryFn: () => api.get('/job-link').then((res) => res.data) });
  const url = link?.token ? `${window.location.origin}/j/${link.token}` : '';

  const reset = useAdminAction(() => api.post('/job-link/reset'), {
    role: 'owner', confirm: 'Make a new link? The old one will stop working, so send the new one to everyone on the job.',
    success: 'New link made. The old one no longer works.', invalidate: [['job-link']],
  });
  const copy = () => navigator.clipboard?.writeText(url).then(() => toast.success('Link copied'), () => toast.error('Copy the link by hand: your browser didn’t allow it.'));
  const fees = people.reduce((sum, p) => sum + (p.day_rate || 0) + (p.usage_fee || 0) + (p.renewal_fees || 0), 0);

  return (
    <JobPage
      title={workspace.name}
      description={[brief?.kind, brief?.shoot_on && day(brief.shoot_on), brief?.location].filter(Boolean).join(' · ') || 'Everything in this job, at a glance.'}
      stats={[
        { label: 'People', value: people.length },
        { label: 'Fees in Total', value: access?.can_see ? kes(fees) : 'Hidden' },
        { label: 'On the Call Sheet', value: items.length },
      ]}
      actions={isOwner ? [
        { id: 'copy-link', label: 'Copy the Job’s Link', icon: Copy, variant: 'secondary', onClick: copy, disabled: !url },
        { id: 'new-link', label: 'Make a New Link', icon: RefreshCw, onClick: () => reset.run(), disabled: reset.pending },
      ] : []}
      sections={[
        {
          id: 'progress', label: 'Where It Stands', icon: ListChecks, flush: true, description: 'What the job needs before the shoot. Every change is kept in the version history.',
          render: () => (
            <ul className="divide-y divide-line">
              {steps({ brief, people, items, extras, licence }).map(([path, label, words, done]) => (
                <li key={path}>
                  <Link to={path} className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-contrast/[0.03]">
                    <span className="min-w-0"><span className="block text-sm font-semibold text-ink">{label}</span><span className="block truncate text-sm text-soft">{words}</span></span>
                    <Badge tone={done ? 'ok' : 'wait'}>{done ? 'Ready' : 'To do'}</Badge>
                  </Link>
                </li>
              ))}
            </ul>
          ),
        },
        {
          id: 'link', label: 'The Job’s Link', icon: Link2, description: 'One link for everyone on the job: the brief, where the work may run, and the call sheet. Names, contacts and fees stay in here.',
          render: () => (isOwner
            ? <code className="block break-all rounded-2xl border border-line px-4 py-3 text-sm text-ink">{url || '…'}</code>
            : <p className="text-sm text-soft">The job’s owner shares the link. Ask them if you need it.</p>),
        },
      ]}
    />
  );
}
