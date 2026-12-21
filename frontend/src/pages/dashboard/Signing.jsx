import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { BellRing, FilePen, FileSignature, History, ShieldCheck } from 'lucide-react';
import {
  AdminCard, AdminInput, AdminListPanel, AdminModal, AdminPageHero, AdminPageLayout, AdminSectionCard, AdminSummaryCards, EmptyState, useAdminAction,
} from '@okjt/dashboard';
import api from '../../services/api';
import { Pill } from '../../components/Parts.jsx';
import { OutlineButton, SaveButton } from '../../components/AdminParts';
import { day, dayTime, partLabel } from '../../format';

const short = (sha) => (sha ? `${sha.slice(0, 12)}…` : '');

/**
 * The job's licence: freeze the plan as a version, see who has signed it
 * from the job's link, and open each signature's proof record.
 * TODO(legal review): the licence wording, and how the signed licence is issued.
 */
export default function Signing() {
  const { data, isLoading } = useQuery({ queryKey: ['licence'], queryFn: () => api.get('/licence').then((res) => res.data) });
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

  return (
    <AdminPageLayout
      hero={<AdminPageHero title="Signing" breadcrumb="Signing" description="Freeze the plan as a version of the licence. Everyone on the job then signs their part from the job’s link, with a code sent to their email." />}
      summary={<AdminSummaryCards cards={[
        { label: 'Version', value: current ? current.number : 'None yet', icon: FileSignature },
        { label: 'Signed', value: current ? `${signed} of ${signers.length}` : '–', icon: ShieldCheck },
        { label: 'Made', value: current ? day(current.made_at) : '–' },
      ]} />}
      actions={data?.can_make ? [{ id: 'make-version', label: current ? 'Make a new version' : 'Make version 1', icon: FilePen, onClick: () => make.run() }] : []}
    >
      <div className="space-y-4">
        {data?.waiting_on && (current || data.extras_open > 0) ? (
          <AdminCard>
            <p className="text-sm text-soft">
              {current ? `The plan has changed since version ${current.number}, but a new version can’t be made yet. ` : ''}{data.waiting_on}
              {data.extras_open > 0 && <> <Link to="/dashboard/extras" className="font-medium text-accent-strong hover:underline">Open the extras</Link></>}
            </p>
          </AdminCard>
        ) : current?.out_of_date && (
          <AdminCard>
            <p className="text-sm text-soft">The plan has changed since version {current.number}. Make a new version so everyone signs what’s agreed now.</p>
          </AdminCard>
        )}

        {!current ? (
          <AdminListPanel>
            <EmptyState icon={FileSignature} loading={isLoading} message="No version yet. When the brief, the usage and the people are ready, make version 1 and send everyone the job’s link." />
          </AdminListPanel>
        ) : (
          <AdminSectionCard
            title={`Version ${current.number}`}
            description={`Made ${current.made_by ? `by ${current.made_by} ` : ''}on ${dayTime(current.made_at)}. Fingerprint ${short(current.sha256)}`}
          >
            <p className="border-b border-line px-5 py-3 text-sm text-soft">
              Licence number <span className="font-semibold text-ink">{current.licence_number}</span>. Anyone about to run the work can check it.{' '}
              <Link to={`/verify/${current.licence_number}`} className="text-accent underline underline-offset-4">See what they see</Link>
            </p>
            {current.placeholder_wording && (
              <p className="border-b border-line px-5 py-3 text-sm text-soft">The licence wording is a draft until the legal review. Each version still records the plan everyone agrees to: the work, the usage and each person’s fee.</p>
            )}
            <ul className="divide-y divide-line">
              {people.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <span className="min-w-0 text-sm">
                    <span className="font-semibold text-ink">{p.name}</span>
                    <span className="text-soft"> · {partLabel(p.part)}{p.role ? `, ${p.role}` : ''}</span>
                  </span>
                  {p.signature ? (<span className="flex flex-wrap items-center gap-2">
                    {p.signature.ai_copies != null && <Pill>{p.signature.ai_copies ? 'AI copies: yes' : 'AI copies: no'}</Pill>}
                    {data.can_make
                      ? <button type="button" onClick={() => setProofId(p.signature.id)} className="rounded-full focus-visible:outline-2" aria-label={`Proof record for ${p.name}`}><Pill tone="ok">Signed {day(p.signature.signed_at)}</Pill></button>
                      : <Pill tone="ok">Signed {day(p.signature.signed_at)}</Pill>}
                  </span>) : !p.in_version ? <Pill>Added after this version</Pill>
                    : !p.has_email ? <Pill tone="risk">No email to sign with</Pill>
                      : <Pill tone="wait">{p.reminded_at ? `Waiting · reminded ${day(p.reminded_at)}` : 'Waiting'}</Pill>}
                </li>
              ))}
            </ul>
            {data.can_make && waiting > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3">
                <p className="text-sm text-soft">{waiting === 1 ? '1 person still has' : `${waiting} people still have`} to sign. A reminder emails them the job’s link.</p>
                <OutlineButton icon={BellRing} onClick={() => remind.run()} disabled={remind.pending}>Remind who hasn’t signed</OutlineButton>
              </div>
            )}
          </AdminSectionCard>
        )}

        {data?.renewal && (
          <AdminSectionCard title="Renewal" description={`Version ${current.number} of the licence ends on ${day(data.renewal.ends_on)}.`}>
            <p className="px-5 py-4 text-sm text-soft">
              {data.renewal.reminded_at
                ? `Everyone on the job was reminded on ${day(data.renewal.reminded_at)}.`
                : `Everyone on the job is reminded on ${day(data.renewal.remind_on)}, 30 days before.`}
              {' '}
              {data.renewal.percent != null
                ? `Renewing pays each person ${data.renewal.percent}% of their whole fee again, as agreed.`
                : 'No renewal fee was agreed: set one on the brief, then make a new version.'}
            </p>
            {data.can_make && data.renewal.percent != null && <Renew renewal={data.renewal} />}
          </AdminSectionCard>
        )}

        {data?.versions?.length > 1 && (
          <AdminSectionCard title="Earlier versions" description="Signatures on earlier versions stay on record.">
            <ul className="divide-y divide-line">
              {data.versions.slice(1).map((v) => (
                <li key={v.number} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span className="inline-flex items-center gap-2 text-ink"><History className="h-4 w-4 text-soft" aria-hidden="true" />Version {v.number}<span className="text-soft">· {day(v.made_at)} · {short(v.sha256)}</span></span>
                  <span className="text-soft">{v.signatures === 1 ? '1 signature' : `${v.signatures} signatures`}</span>
                </li>
              ))}
            </ul>
          </AdminSectionCard>
        )}
      </div>

      <AdminModal isOpen={!!proofId} onClose={() => setProofId(null)} title="Proof record">
        {proofId && <Proof id={proofId} />}
      </AdminModal>
    </AdminPageLayout>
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
      <dl className="divide-y divide-line">
        {rows.map(([k, v]) => (
          <div key={k} className="grid gap-1 py-2.5 text-sm sm:grid-cols-[12rem_1fr] sm:gap-4">
            <dt className="text-soft">{k}</dt><dd className="min-w-0 text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-sm">
        {p.intact
          ? <Pill tone="ok">The stored document matches its fingerprint</Pill>
          : <Pill tone="risk">The stored document doesn’t match its fingerprint</Pill>}
      </p>
      <p className="mt-3 break-all text-xs text-muted">Browser: {p.user_agent || 'Not given'}</p>
    </div>
  );
}

/**
 * Renew the licence in one step: a new end date. The usage runs on from the
 * day after it ends, each person is owed their renewal fee from that day,
 * and a new version is made for everyone to sign. Offered once everyone has
 * signed the current one.
 */
function Renew({ renewal }) {
  const [ends, setEnds] = useState('');
  const [error, setError] = useState(null);
  const renew = useAdminAction(() => api.post('/licence/renew', { ends_on: ends }), {
    confirm: `Renew the licence from ${day(renewal.starts_on)} to ${day(ends)}? Each person is owed ${renewal.percent}% of their fee again, by ${day(renewal.starts_on)}, and everyone signs the new version.`,
    success: () => `Renewed until ${day(ends)}. Send everyone the job’s link to sign the new version.`,
    invalidate: [['licence'], ['people'], ['payments'], ['brief']],
    onSuccess: () => { setEnds(''); setError(null); },
    onError: (err) => setError(err.response?.data?.errors?.ends_on?.[0] || null),
  });
  if (!renewal.all_signed) {
    return <p className="border-t border-line px-5 py-4 text-sm text-soft">You can renew it here once everyone has signed this version.</p>;
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (ends) renew.run(); }} className="flex flex-wrap items-end gap-3 border-t border-line px-5 py-4">
      <div className="min-w-[14rem] flex-1">
        <AdminInput id="renew-ends-on" type="date" label="Renew it until" min={renewal.starts_on} value={ends}
          onChange={(e) => setEnds(e.target.value)} error={error} />
      </div>
      <SaveButton pending={renew.pending}>Renew</SaveButton>
      <p className="w-full text-xs text-soft">The renewal starts on {day(renewal.starts_on)}, the day after this version ends.</p>
    </form>
  );
}
