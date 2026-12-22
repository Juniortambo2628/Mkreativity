import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import { StepFlow } from '@okjt/ui';
import { Btn, Field, Frost, PanelTitle, Phone, Pill, Row, Tick } from '../components/Parts.jsx';
import { P } from '../photos.js';
import api from '../services/api';
import { day, dayTime, kes, list, taxOn } from '../format';
import { EXTRA_STATUS, PAYERS, asksAiCopies, chosenBy, extraKind, releaseLines, renewalFee, usageLines } from '../licence';

/**
 * Signing your part of a job's licence from its link (/j/:token/sign):
 * your email, the code sent to it (or texted to the phone the job has for
 * you, once texts are on), then what you're agreeing to and your fee, and
 * the signature. Signing quietly makes you an account.
 * TODO(legal review): the licence wording, who issues the signed licence,
 * and Lu (the plain-language assistant).
 */
const errorOf = (err, field) => err?.response?.data?.errors?.[field]?.[0] || (!field && err?.response?.data?.message) || null;

export default function JobSign() {
  const { token } = useParams();
  const [stage, setStage] = useState('email');
  const [email, setEmail] = useState('');
  const [by, setBy] = useState('email');
  // Texts are offered once they're switched on and set up (signing.texts).
  const { data: link } = useQuery({ queryKey: ['link', token], retry: false, queryFn: () => api.get(`/link/${token}`).then((res) => res.data) });
  const texts = !!link?.signing?.texts;
  const [code, setCode] = useState('');
  const [agree, setAgree] = useState(false);
  const [aiCopies, setAiCopies] = useState(false);
  const [opened, setOpened] = useState(null);
  const [signed, setSigned] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  const run = (fn) => async (e) => {
    e?.preventDefault();
    setBusy(true); setErr(null);
    try { await fn(); } catch (error) { setErr(error); } finally { setBusy(false); }
  };
  const sendCode = (how) => run(async () => {
    await api.post(`/link/${token}/sign/code`, { email, by: how });
    setBy(how); setStage('code');
  });
  const openPart = run(async () => {
    const { data } = await api.post(`/link/${token}/sign/open`, { email, code });
    setOpened(data); setStage('read');
  });
  const sign = run(async () => {
    const { data } = await api.post(`/link/${token}/sign`, { ticket: opened.ticket, document_sha256: opened.document_sha256, agree, ...(asksAiCopies(opened.document) ? { ai_copies: aiCopies } : {}) });
    setSigned(data); setStage('done');
  });
  const startAgain = () => { setStage('email'); setCode(''); setAgree(false); setAiCopies(false); setOpened(null); setErr(null); };

  const doc = opened?.document;
  const title = doc ? `${doc.licence.job}.` : 'Sign your part.';
  const eyebrow = doc ? `Licence · version ${doc.licence.version}` : 'Mkreativity · signing';
  const cursor = { email: 0, code: 0, read: 2, done: 3 }[stage];
  const general = errorOf(err) && !errorOf(err, 'email') && !errorOf(err, 'code') && !errorOf(err, 'agree') ? errorOf(err) : null;
  const status = err?.response?.status;

  const signing = stage === 'read' && (opened.signed_at ? (
      <Frost>
        <PanelTitle className="mb-2">You’ve signed this.</PanelTitle>
        <p className="text-sm leading-relaxed text-body">You signed this version on {dayTime(opened.signed_at)}. There’s nothing more to do.</p>
      </Frost>
    ) : (
      <form onSubmit={sign} noValidate>
        <Frost>
          <PanelTitle className="mb-4">Sign</PanelTitle>
          {asksAiCopies(doc) && (
            <div className="mb-4">
              <Tick id="sign-ai-copies" checked={aiCopies} onChange={(e) => setAiCopies(e.target.checked)}
                label="Yes, AI copies of my face or voice may be made for this work." />
              <p className="mt-2 text-xs leading-relaxed text-muted">Your choice. Leave it unticked and the answer is no; you can still sign.</p>
            </div>
          )}
          <Tick id="sign-agree" checked={agree} onChange={(e) => setAgree(e.target.checked)} error={errorOf(err, 'agree')}
            label="I’ve read this, and I agree to it." />
          <Btn type="submit" className="mt-5 w-full !py-3.5" disabled={busy}>{doc.you.part === 'model' || doc.you.part === 'creator' ? 'Sign my release' : 'Sign'}</Btn>
          <p className="mt-3 text-xs leading-relaxed text-muted">We keep a record of your signature: when, the device and address it came from, and the fingerprint above. You get an email with it.</p>
        </Frost>
      </form>
    ));
  // Everything agreed to stays on the page: the links jump to a part, they never hide one.
  const parts = doc && stage === 'read' ? [...documentParts({ doc, sha: opened.document_sha256, answer: opened.signed_at ? opened.ai_copies : null }), { id: 'sign', label: opened.signed_at ? 'Signed' : 'Sign', content: signing }] : [];

  return (
    <Phone image={P('hero')} eyebrow={eyebrow} title={title} brand={link?.brand} step="Signing" parts={parts}>
      <Frost><StepFlow steps={['Read', 'Check your fee', 'Sign']} cursor={cursor} /></Frost>

      {general && (
        <Frost className="border border-[#f6b8a8]/40">
          <p role="alert" className="text-sm leading-relaxed text-body">{general}</p>
          {[409, 419].includes(status) && <Btn variant="glass" className="mt-4 w-full" onClick={startAgain}>Start again</Btn>}
        </Frost>
      )}

      {stage === 'email' && (
        <form onSubmit={sendCode('email')} noValidate>
          <Frost>
            <Field id="sign-email" type="email" autoComplete="email" label="Your email address" value={email}
              onChange={(e) => setEmail(e.target.value)} error={errorOf(err, 'email')}
              hint={texts ? 'Use the address the job’s owner has for you. We’ll send a six-digit code to it, or text it to the phone the job has for you.' : 'Use the address the job’s owner has for you. We’ll send a six-digit code to it.'} />
            <Btn type="submit" className="mt-5 w-full !py-3.5" disabled={busy || !email}>Send me a code</Btn>
            {texts && <Btn variant="glass" className="mt-2 w-full !py-3.5" disabled={busy || !email} onClick={sendCode('sms')}>Text me the code instead</Btn>}
          </Frost>
        </form>
      )}

      {stage === 'code' && (
        <form onSubmit={openPart} noValidate>
          <Frost>
            <Field id="sign-code" inputMode="numeric" autoComplete="one-time-code" label={by === 'sms' ? 'The code we texted you' : `The code sent to ${email}`} className="tracking-widest"
              value={code} onChange={(e) => setCode(e.target.value)} error={errorOf(err, 'code')}
              hint={by === 'sms' ? 'If that address is on the job with a phone number, the text arrives within a minute.' : 'If that address is on the job, it arrives within a minute. Check your spam folder too.'} />
            <div className="mt-5 flex flex-col gap-2">
              <Btn type="submit" className="w-full !py-3.5" disabled={busy || !code}>Open my part</Btn>
              {by === 'sms' && <Btn variant="glass" className="w-full !py-3.5" disabled={busy} onClick={sendCode('email')}>No text? Email it to me</Btn>}
              <Btn variant="glass" className="w-full !py-3.5" onClick={startAgain}>Use another address</Btn>
            </div>
          </Frost>
        </form>
      )}

      {stage === 'done' && (
        <Frost>
          <div className="flex gap-3">
            <CheckCircle2 className="mt-1 h-6 w-6 shrink-0 text-accent" aria-hidden="true" />
            <div>
              <PanelTitle>Signed.</PanelTitle>
              <p className="mt-2 text-sm leading-relaxed text-body">You signed version {signed.version} on {dayTime(signed.signed_at)}. We’ve emailed you a note of it, with its fingerprint.</p>
              {signed.ai_copies != null && <p className="mt-2 text-sm leading-relaxed text-body">{signed.ai_copies ? 'You said yes to AI copies of your face or voice.' : 'You said no to AI copies of your face or voice.'}</p>}
              <p className="mt-3 break-all font-mono text-xs text-muted">{signed.document_sha256}</p>
              <p className="mt-3 text-sm leading-relaxed text-body">You now have a Mkreativity account with this address. <Link to="/sign-in" className="text-accent underline underline-offset-4">Sign in</Link> any time with a code sent to it.</p>
            </div>
          </div>
        </Frost>
      )}
    </Phone>
  );
}

/** What someone signs, in parts: what they agree to, the extras, their fee and the wording. */
function documentParts({ doc, sha, answer }) {
  const payer = PAYERS.includes(doc.you.part);
  const base = doc.you.day_rate + doc.you.usage_fee;
  const renewals = doc.you.renewal_fees || 0;
  const total = base + renewals;
  const tax = taxOn(total, doc.you.tax_percent);
  const parties = doc.parties.filter((p) => p.name !== doc.you.name || p.part !== doc.you.part);
  return [
    { id: 'agree', label: 'What you agree to', content: (
      <Frost>
        <PanelTitle className="mb-4">What you’re agreeing to</PanelTitle>
        <ul className="space-y-3 text-sm text-body">
          {[...releaseLines(doc.work, doc.you, answer), ...usageLines(doc.work)].map((t) => <li key={t} className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />{t}</li>)}
        </ul>
        {parties.length > 0 && <p className="mt-4 text-sm text-soft">The licence is with {list(parties.map((p) => p.name))}.</p>}
      </Frost>
    ) },
    ...(doc.extras?.length > 0 ? [{ id: 'extras', label: 'The extras', content: (
        <Frost>
          <PanelTitle className="mb-2">The extras</PanelTitle>
          <p className="mb-3 text-sm text-soft">The music, places and artwork in the work. Each one is cleared, with proof kept on the job.</p>
          {doc.extras.map((e) => (
            <div key={`${e.kind}${e.name}`} className="border-b border-white/10 py-3 text-sm last:border-0">
              <div className="flex items-center justify-between gap-3">
                <span className="min-w-0 text-ink">{e.name}<span className="text-muted"> · {extraKind(e.kind)}</span></span>
                <Pill tone={EXTRA_STATUS[e.status]?.tone}>{EXTRA_STATUS[e.status]?.label}</Pill>
              </div>
              <p className="mt-1 text-muted">{[e.detail, chosenBy(e.chosen_by), e.cleared_at && `cleared ${day(e.cleared_at)}`].filter(Boolean).join(' · ')}</p>
            </div>
          ))}
        </Frost>
    ) }] : []),
    { id: 'fee', label: payer && !total ? 'The fees' : 'Your fee', content: payer && !total ? (
        <Frost>
          <PanelTitle className="mb-2">The fees</PanelTitle>
          <p className="text-sm leading-relaxed text-body">Each person sees and signs their own fee. You pay each of them directly; Mkreativity never holds money.</p>
        </Frost>
      ) : (
        <Frost>
          <PanelTitle className="mb-2">Your fee</PanelTitle>
          <Row k="Day rate" v={kes(doc.you.day_rate)} /><Row k="Usage fee" v={kes(doc.you.usage_fee)} />
          {renewals > 0 && <Row k="Renewals" v={kes(renewals)} />}
          {doc.you.tax_percent > 0 && <Row k={`Tax deducted (${doc.you.tax_percent}%)`} v={kes(tax)} />}
          <div className="grid grid-cols-[8.5rem_1fr] gap-4 pt-3 text-base font-semibold text-ink"><span>You receive</span><span className="text-accent">{kes(total - tax)}{doc.you.pay_by ? ` by ${day(doc.you.pay_by)}` : ''}</span></div>
          {doc.work.renewal_percent != null && <p className="mt-3 text-sm text-body">If the brand renews, you’re paid {kes(renewalFee(base, doc.work.renewal_percent))} again ({doc.work.renewal_percent}% of your whole fee).</p>}
          <p className="mt-3 text-xs text-muted">The brand pays you directly. Mkreativity never holds money.</p>
        </Frost>
      ) },
    { id: 'wording', label: 'The wording', content: (
      <Frost>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <PanelTitle>The wording</PanelTitle>
          {doc.wording.status === 'placeholder' && <Pill tone="wait">Draft</Pill>}
        </div>
        <p className="text-sm leading-relaxed text-body">{doc.wording.text}</p>
        <p className="mt-4 text-xs text-muted">Fingerprint (SHA-256) of exactly what you’re reading:</p>
        <p className="mt-1 break-all font-mono text-xs text-soft">{sha}</p>
      </Frost>
    ) },
  ];
}
