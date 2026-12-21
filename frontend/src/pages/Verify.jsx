import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { AlertTriangle, ShieldCheck, Upload } from 'lucide-react';
import { Container, Eyebrow, SiteLayout } from '@okjt/site';
import { LiveHero, BlurWords, Reveal } from '../motion.jsx';
import { TITLE_XL } from '../ui.js';
import { Btn, Field, Frost, PanelTitle, Row, Section } from '../components/Parts.jsx';
import { P } from '../photos.js';
import api from '../services/api';
import { day, headCount, list } from '../format';

/*
 * The public licence check (/verify, /verify/:number): a media house,
 * platform or printer types the licence's number and sees whether the work
 * may run, where and until when. No personal details: only the parties
 * (brand, agency), how many people and how many have signed.
 * TODO(legal review): who issues the documents, and how that's named here.
 * Anyone who saw the work running where it may not can report it: the job's
 * owners get it by email (backend LicenceCheckController::report).
 * TODO: "Check a photo or video" (shown on the example).
 */

// What a check shows, on an invented licence (as the prototype has it).
const EXAMPLE = {
  number: 'MKR-27-0412',
  rows: [
    ['Work', '24 photos from the summer lookbook shoot, 3 January 2027'],
    ['Allowed', 'Instagram, TikTok and coastallinen.co.ke, including paid adverts'],
    ['Not allowed', 'Billboards, print and TV'],
    ['People', '2 models, both signed. No AI copies.'],
  ],
};

/** The headline and what it means, by how the licence stands. */
const STANDING = {
  valid: (l) => ({ ok: true, lead: 'Valid until', date: `${day(l.work.usage_ends_on)}.`, panel: `${brand(l)} may publish this work` }),
  not_started: (l) => ({ ok: true, lead: 'Valid from', date: `${day(l.work.usage_starts_on)}.`, panel: `${brand(l)} may publish this work from ${day(l.work.usage_starts_on)}` }),
  ended: (l) => ({ ok: false, lead: 'Ended on', date: `${day(l.work.usage_ends_on)}.`, panel: 'Don’t run this work on this licence', why: 'The time to use the work has run out. The brand renews the licence, or the work comes down.' }),
  unsigned: () => ({ ok: false, lead: 'Not signed', date: 'by everyone yet.', panel: 'Don’t run this work on this licence yet', why: 'Everyone on the licence signs before the work may run.' }),
  replaced: () => ({ ok: false, lead: 'Replaced by', date: 'a newer version.', panel: 'Ask the brand for the current licence', why: 'The plan changed after this version, so everyone signs the newer one. Its number is different.' }),
};
const brand = (l) => list(l.parties.filter((p) => p.part === 'brand').map((p) => p.name)) || 'The brand';

function rowsFor(l) {
  const w = l.work;
  const { parts, total, signed } = l.people;
  return [
    ['Work', [w.kind, w.shoot_on && `shot on ${day(w.shoot_on)}`].filter(Boolean).join(', ')],
    ['Allowed', `${list(w.platforms || [])}${w.paid_promotion ? ', including paid adverts' : ''}`],
    ['Where', list(w.countries || [])],
    ['When', `${day(w.usage_starts_on)} to ${day(w.usage_ends_on)}${w.exclusive ? ', exclusive to the brand' : ''}`],
    ['People', `${headCount(parts)}. ${signed === total ? `All ${total} have signed.` : `${signed} of ${total} have signed.`}`],
    ['AI copies', l.ai_copies.asked ? `Asked for. ${l.ai_copies.yes === 0 ? 'Nobody said yes.' : `${l.ai_copies.yes} said yes.`}` : 'None. The brief didn’t ask for them.'],
    l.extras > 0 && ['Extras', `${l.extras} ${l.extras === 1 ? 'track, place or artwork' : 'tracks, places or artworks'}, each cleared with proof before signing`],
    ['Version', `Version ${l.version}, made on ${day(l.made_at)}`],
    ['Fingerprint', <code key="f" className="break-all text-xs">{l.fingerprint}</code>],
    l.draft_wording && ['Wording', 'A draft, until the legal review'],
  ].filter(Boolean);
}

function Lookup({ number = '', label = 'Check it' }) {
  const [typed, setTyped] = useState(number);
  const go = useNavigate();
  const submit = (e) => { e.preventDefault(); if (typed.trim()) go(`/verify/${encodeURIComponent(typed.trim().toUpperCase())}`); };
  return (
    <form onSubmit={submit} noValidate className="mt-8 flex max-w-xl flex-col gap-3 sm:flex-row sm:items-end">
      <div className="flex-1">
        <Field id="licence-number" label="The licence number" value={typed} onChange={(e) => setTyped(e.target.value)}
          autoComplete="off" spellCheck={false} placeholder="MKR-3FA9C-01B2E" className="uppercase tracking-wider" />
      </div>
      <Btn type="submit" className="!py-3.5" disabled={!typed.trim()}>{label}</Btn>
    </form>
  );
}

function Hero({ eyebrow, lead, date, children }) {
  return (
    <LiveHero image={P('billboard')}>
      <Container><div className="flex min-h-[100svh] flex-col justify-end pb-16 pt-36">
        <Reveal now y={10}><Eyebrow>{eyebrow}</Eyebrow></Reveal>
        <h1 className={`mt-5 max-w-6xl ${TITLE_XL} text-ink`}><BlurWords text={lead} /><br /><span className="text-accent"><BlurWords text={date} delay={0.3} /></span></h1>
        {children}
      </div></Container>
    </LiveHero>
  );
}

const LEAD = 'mt-8 max-w-xl text-lg leading-relaxed text-body';

export default function Verify() {
  const { number } = useParams();
  return <SiteLayout overlay cta={false}>{number ? <Result number={number} key={number} /> : <Start />}</SiteLayout>;
}

function Start() {
  return (
    <>
      <Hero eyebrow="Check a licence" lead="Check it" date="before you run it.">
        <Reveal now delay={0.5}><p className={LEAD}>A media house, platform or printer can check here before running the work. Type the number on the licence. No personal details are shown.</p></Reveal>
        <Reveal now delay={0.6}><Lookup /></Reveal>
      </Hero>
      <Section className="-mt-8">
        <Frost className="frost-strong mx-auto max-w-4xl">
          <Eyebrow>Example · Licence {EXAMPLE.number}</Eyebrow>
          <div className="mb-4 mt-3 flex items-center gap-3"><ShieldCheck className="h-7 w-7 text-[#9cd4ae]" aria-hidden="true" /><PanelTitle>Coastal Linen may publish this work</PanelTitle></div>
          {EXAMPLE.rows.map(([k, v]) => <Row key={k} k={k} v={v} />)}
          <div className="mt-6 flex flex-wrap gap-3">
            <Btn disabled><Upload className="h-4 w-4" aria-hidden="true" />Check a photo or video</Btn>
            <Btn variant="glass" disabled><AlertTriangle className="h-4 w-4" aria-hidden="true" />Report misuse</Btn>
          </div>
        </Frost>
      </Section>
    </>
  );
}

function Result({ number }) {
  const { data: l, isLoading, isError } = useQuery({
    queryKey: ['licence-check', number], retry: false,
    queryFn: () => api.get(`/licences/${encodeURIComponent(number)}`).then((res) => res.data),
  });

  if (isLoading) return <Hero eyebrow={`Licence ${number}`} lead="Checking" date="the licence…" />;
  if (isError || !l) {
    return (
      <Hero eyebrow={`Licence ${number}`} lead="No licence" date="with that number.">
        <p className={LEAD}>Check it against the one you were given, letter by letter. If it still isn’t found, ask whoever sent the work for its licence.</p>
        <Lookup number={number} label="Check again" />
      </Hero>
    );
  }

  const s = STANDING[l.status](l);
  return (
    <>
      <Hero eyebrow={`Licence ${l.number}`} lead={s.lead} date={s.date}>
        <Reveal now delay={0.5}><p className={LEAD}>{s.why || 'Checked against the licence as everyone signed it. No personal details are shown.'}</p></Reveal>
      </Hero>
      <Section className="-mt-8">
        <Frost className="frost-strong mx-auto max-w-4xl">
          <div className="mb-4 flex items-center gap-3">
            {s.ok ? <ShieldCheck className="h-7 w-7 shrink-0 text-[#9cd4ae]" aria-hidden="true" /> : <AlertTriangle className="h-7 w-7 shrink-0 text-accent" aria-hidden="true" />}
            <PanelTitle>{s.panel}</PanelTitle>
          </div>
          {rowsFor(l).map(([k, v]) => <Row key={k} k={k} v={v} />)}
          <Report number={l.number} />
          <p className="mt-6 text-sm text-soft">Another licence? <Link to="/verify" className="text-accent underline underline-offset-4">Check a different number</Link></p>
        </Frost>
      </Section>
    </>
  );
}

/** Saw the work somewhere it may not run? Tell the job's owners. */
function Report({ number }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ where: '', note: '', email: '' });
  const send = useMutation({ mutationFn: () => api.post(`/licences/${encodeURIComponent(number)}/reports`, form) });
  const errors = send.error?.response?.data?.errors || {};
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  if (send.isSuccess) {
    return <p role="status" className="mt-6 text-sm leading-relaxed text-body">Thank you. The job’s owners have it, and they’ll take it from here.</p>;
  }
  if (!open) {
    return (
      <div className="mt-6">
        <Btn variant="glass" onClick={() => setOpen(true)}><AlertTriangle className="h-4 w-4" aria-hidden="true" />Report misuse</Btn>
      </div>
    );
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); send.mutate(); }} noValidate className="mt-8 space-y-6 border-t border-white/10 pt-6">
      <p className="text-sm leading-relaxed text-body">Seen this work somewhere the licence doesn’t allow, or after it ended? Tell the job’s owners. Mkreativity passes it on as you write it.</p>
      <Field id="report-where" label="Where you saw it" placeholder="A link, or the place and the day" value={form.where} onChange={set('where')} error={errors.where?.[0]} maxLength={300} required />
      <Field id="report-note" as="textarea" rows={3} label="What you noticed (optional)" value={form.note} onChange={set('note')} error={errors.note?.[0]} maxLength={1000} />
      <Field id="report-email" type="email" label="Your email (optional)" value={form.email} onChange={set('email')} error={errors.email?.[0]}
        hint="Only the job’s owners see it, so they can answer you. Reports are deleted after a year." />
      {send.isError && !Object.keys(errors).length && <p className="text-sm text-[#f6b8a8]">{send.error?.response?.data?.message || 'That didn’t go through. Try again in a moment.'}</p>}
      <div className="flex flex-wrap gap-3">
        <Btn type="submit" disabled={send.isPending || !form.where.trim()}>Send the report</Btn>
        <Btn variant="glass" onClick={() => setOpen(false)}>Not now</Btn>
      </div>
    </form>
  );
}
