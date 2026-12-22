import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BellRing, FilePen, FileSignature, History, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { AdminInput, AdminModal, AdminRecordTable, EmptyState, useAdminAction, useRowSelection, useSection } from '@okjt/dashboard';
import { Badge } from '@okjt/ui';
import api from '../../services/api';
import { Facts, JobPage, Note, TEXT_LINK } from '../../components/AdminParts';
import { day, dayTime, partLabel } from '../../format';

/**
 * The job's licence: freeze the plan as a version, see who has signed it
 * from the job's link, and open each signature's proof record.
 * TODO(legal review): the licence wording, and how the signed licence is issued.
 */
export default function Signing() {
  const { data, isLoading } = useQuery({ queryKey: ['licence'], queryFn: () => api.get('/licence').then((res) => res.data) });
  // Its sections depend on the licence: once it's here the page starts afresh, on the one the address asks for.
  return <SigningPage key={data ? 'ready' : 'loading'} data={data} isLoading={isLoading} />;
}

function SigningPage({ data, isLoading }) {
  const [proofId, setProofId] = useState(null);
  const current = data?.current;
  const people = data?.people || [];
  const signers = people.filter((p) => p.in_version);
  const signed = signers.filter((p) => p.signature).length;
  const waiting = signers.filter((p) => !p.signature && p.has_email).length;

  const make = useAdminAction(() => api.post('/licence'), {
    confirm: current
      ? `Make version ${current.number + 1}? Everyone signs the new one. The signatures on version ${current.number} stay on record.`
      : 'Freeze the plan as version 1 of the licence? After that, a change to the plan needs a new version.',
    success: 'Ready to sign. Send everyone the job’s link.',
    invalidate: [['licence']],
  });

  // Everyone still to sign gets the job's link by email; once a day each (the server keeps count).
  const remind = useAdminAction(() => api.post('/licence/remind').then((res) => res.data), {
    confirm: 'Email the job’s link to everyone who hasn’t signed yet? Anyone reminded in the last day is left for now.',
    success: (r) => [
      r?.sent ? `Reminded ${r.sent === 1 ? '1 person' : `${r.sent} people`}.` : 'Nobody to remind just now.',
      r?.later ? `${r.later === 1 ? '1 was' : `${r.later} were`} reminded in the last day.` : '',
      r?.no_email ? `${r.no_email === 1 ? '1 has' : `${r.no_email} have`} no email.` : '',
    ].filter(Boolean).join(' '),
    invalidate: [['licence']],
  });

  const renewal = data?.renewal;
  const renew = useRenewal(renewal);
  const canRenew = !!data?.can_make && renewal?.percent != null && renewal?.all_signed;
  const earlier = data?.versions?.slice(1) || [];
  const [section, setSection] = useSection(['people', ...(current ? ['version'] : []), ...(renewal ? ['renewal'] : []), ...(earlier.length ? ['earlier'] : [])]);
  const pick = useRowSelection(section === 'people' && data?.can_make ? people : [], (p) => ({
    label: p.name,
    actions: [{ id: 'proof', label: 'Open the Proof Record', icon: ShieldCheck, variant: 'secondary', hidden: !p.signature, onClick: () => setProofId(p.signature.id) }],
  }));
  const standing = (p) => (p.signature ? ['ok', 'Signed'] : !p.in_version ? ['neutral', 'Added later'] : !p.has_email ? ['risk', 'No email'] : ['wait', 'Waiting']);

  // What stands between the plan and the next version, above everything else.
  const notice = data?.waiting_on && (current || data.extras_open > 0) ? (
    <Note>
      {current ? `The plan has changed since version ${current.number}, but a new version can’t be made yet. ` : ''}{data.waiting_on}
      {data.extras_open > 0 && <> <Link to="/dashboard/extras" className={TEXT_LINK}>Open the extras</Link></>}
    </Note>
  ) : current?.out_of_date && <Note>The plan has changed since version {current.number}. Make a new version so everyone signs what’s agreed now.</Note>;

  return (
    <JobPage
      title="Signing"
      description="Freeze the plan as a version of the licence. Everyone signs their part from the job’s link."
      stats={[
        { label: 'Version', value: current ? current.number : 'None yet' },
        { label: 'Signed', value: current ? `${signed} of ${signers.length}` : '–' },
        { label: 'Made', value: current ? day(current.made_at) : '–' },
      ]}
      actions={section === 'renewal' && canRenew
        ? [{ id: 'renew', label: 'Renew Usage Licence', icon: RefreshCw, variant: 'secondary', onClick: renew.submit, disabled: renew.pending || !renew.ends }]
        : [
          { id: 'remind', label: 'Remind Who Hasn’t Signed', icon: BellRing, hidden: !data?.can_make || !current || waiting === 0, disabled: remind.pending, onClick: () => remind.run() },
          { id: 'make-version', label: current ? 'Make a New Version' : 'Make Version 1', icon: FilePen, variant: 'secondary', hidden: !data?.can_make, disabled: make.pending, onClick: () => make.run() },
        ]}
      selection={pick.selection}
      onSection={setSection}
      sections={[
        {
          id: 'people', label: 'Who Signs', icon: Users, count: current ? people.length : undefined, flush: true,
          description: current ? (waiting ? `${waiting === 1 ? '1 person still has' : `${waiting} people still have`} to sign. A reminder emails them the job’s link.` : 'Pick someone who has signed to open their proof record.') : undefined,
          render: () => (<>
            {notice}
            <AdminRecordTable label="Who signs" rows={current ? people : []} detailTitle={(p) => p.name} {...(data?.can_make ? pick.table : {})}
              columns={[
                { id: 'name', label: 'Name', primary: true },
                { id: 'part', label: 'Part', width: '8rem', render: (p) => partLabel(p.part) },
                { id: 'status', label: 'Status', width: '9rem', phone: true, render: (p) => <Badge tone={standing(p)[0]}>{standing(p)[1]}</Badge> },
                { id: 'signed', label: 'Signed On', width: '10rem', render: (p) => p.signature && day(p.signature.signed_at) },
                { id: 'role', label: 'What They Do', detailOnly: true },
                { id: 'ai', label: 'AI Copies', detailOnly: true, render: (p) => p.signature?.ai_copies != null && (p.signature.ai_copies ? 'Yes' : 'No') },
                { id: 'reminded', label: 'Reminded', detailOnly: true, render: (p) => p.reminded_at && day(p.reminded_at) },
                { id: 'why', label: 'What’s Needed', detailOnly: true, render: (p) => !p.signature && (!p.in_version ? 'They joined after this version: make a new one for them to sign.' : !p.has_email && 'An email on People and Fees, to sign with.') },
              ]}
              empty={<EmptyState icon={FileSignature} loading={isLoading} message="No version yet. When the brief, the usage and the people are ready, make version 1 and send everyone the job’s link." />} />
          </>),
        },
        ...(current ? [{
          id: 'version', label: 'The Version', icon: FileSignature, description: 'Anyone about to run the work can check it by its licence number.',
          render: () => (<>
            <Facts rows={[
              ['Licence Number', <>{current.licence_number} · <Link to={`/verify/${current.licence_number}`} className={TEXT_LINK}>See what they see</Link></>],
              ['Version', current.number],
              ['Made', `${dayTime(current.made_at)}${current.made_by ? ` by ${current.made_by}` : ''}`],
              ['Fingerprint', <code key="f" className="break-all text-xs">{current.sha256}</code>],
            ]} />
            {current.placeholder_wording && <p className="mt-4 text-sm text-soft">The licence wording is a draft until the legal review. Each version still records the plan everyone agrees to: the work, the usage and each person’s fee.</p>}
          </>),
        }] : []),
        ...(renewal ? [{
          id: 'renewal', label: 'Renewal', icon: RefreshCw, description: `Version ${current.number} of the licence ends on ${day(renewal.ends_on)}.`,
          render: () => (<>
            <p className="text-sm text-soft">
              {renewal.reminded_at
                ? `Everyone on the job was reminded on ${day(renewal.reminded_at)}.`
                : `Everyone on the job is reminded on ${day(renewal.remind_on)}, 30 days before.`}
              {' '}
              {renewal.percent != null
                ? `Renewing pays each person ${renewal.percent}% of their whole fee, as agreed.`
                : 'No renewal fee was agreed: set one on the brief, then make a new version.'}
            </p>
            {data.can_make && renewal.percent != null && (renewal.all_signed
              ? renew.form
              : <p className="mt-4 text-sm text-soft">You can renew it here once everyone has signed this version.</p>)}
          </>),
        }] : []),
        ...(earlier.length ? [{
          id: 'earlier', label: 'Earlier Versions', icon: History, count: earlier.length, flush: true, description: 'Signatures on earlier versions stay on record.',
          render: () => (
            <AdminRecordTable label="Earlier versions" rows={earlier} rowId={(v) => v.number} detailTitle={(v) => `Version ${v.number}`}
              columns={[
                { id: 'number', label: 'Version', primary: true, render: (v) => `Version ${v.number}` },
                { id: 'made', label: 'Made', width: '10rem', render: (v) => day(v.made_at) },
                { id: 'signatures', label: 'Signatures', width: '8rem', align: 'right', phone: true, render: (v) => v.signatures },
                { id: 'sha256', label: 'Fingerprint', detailOnly: true, render: (v) => <code className="break-all text-xs">{v.sha256}</code> },
              ]} />
          ),
        }] : []),
      ]}
    >
      <AdminModal isOpen={!!proofId} onClose={() => setProofId(null)} title="Proof Record" size="2xl">
        {proofId && <Proof id={proofId} />}
      </AdminModal>
    </JobPage>
  );
}

function Proof({ id }) {
  const { data: p, isLoading, isError } = useQuery({ queryKey: ['licence', 'proof', id], queryFn: () => api.get(`/licence/signatures/${id}`).then((res) => res.data) });
  if (isLoading) return <p className="text-sm text-soft">Opening the record…</p>;
  if (isError || !p) return <p className="text-sm text-soft">This record couldn’t be opened.</p>;
  const rows = [
    ['Who', `${p.name} (${partLabel(p.part)})`],
    ['Email', p.email],
    ['Signed', dayTime(p.signed_at)],
    ['How they proved it was them', `${p.method_detail}, entered ${dayTime(p.verified_at)}`],
    ['Device', p.device],
    ['Address (IP)', p.ip],
    [`Version ${p.version} fingerprint`, <code key="v" className="break-all text-xs">{p.version_sha256}</code>],
    ['What they were shown', <code key="d" className="break-all text-xs">{p.document_sha256}</code>],
  ];
  return (
    <div>
      <Facts rows={rows} />
      <p className="mt-4 text-sm">
        {p.intact
          ? <Badge tone="ok">The stored document matches its fingerprint</Badge>
          : <Badge tone="risk">The stored document doesn’t match its fingerprint</Badge>}
      </p>
      <p className="mt-3 break-all text-xs text-muted">Browser: {p.user_agent || 'Not given'}</p>
    </div>
  );
}

/**
 * Renewing the licence in one step: a new end date. The usage runs on from
 * the day after it ends, each person is owed their renewal fee from that
 * day, and a new version is made for everyone to sign. Offered once everyone
 * has signed the current one.
 */
function useRenewal(renewal) {
  const [ends, setEnds] = useState('');
  const [error, setError] = useState(null);
  const renew = useAdminAction(() => api.post('/licence/renew', { ends_on: ends }), {
    confirm: `Renew the licence from ${day(renewal?.starts_on)} to ${day(ends)}? Each person is owed ${renewal?.percent}% of their fee, by ${day(renewal?.starts_on)}, and everyone signs the new version.`,
    success: () => `Renewed until ${day(ends)}. Send everyone the job’s link to sign the new version.`,
    invalidate: [['licence'], ['people'], ['payments'], ['brief']],
    onSuccess: () => { setEnds(''); setError(null); },
    onError: (err) => setError(err.response?.data?.errors?.ends_on?.[0] || null),
  });
  const submit = () => { if (ends) renew.run(); };
  return {
    ends, submit, pending: renew.pending,
    form: renewal && (
      <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="mt-4 max-w-sm">
        <AdminInput id="renew-ends-on" type="date" label="Renew it until" min={renewal.starts_on} value={ends}
          onChange={(e) => setEnds(e.target.value)} error={error} />
        <p className="mt-1.5 text-sm text-soft">The renewal starts on {day(renewal.starts_on)}, the day after this version ends.</p>
      </form>
    ),
  };
}
