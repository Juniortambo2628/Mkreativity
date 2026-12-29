import { useState } from 'react';
import { labelCase } from '@okjt/ui';
import { DetailDialog, FolderCard, PillLink } from '@okjt/site';
import { Banknote, CalendarClock, FileSignature, FolderOpen, Images, Music, RefreshCw, ShieldCheck, Users } from 'lucide-react';
import { P } from '../photos.js';
import { Btn, Frost, PanelTitle, Pill, Tick } from './Parts.jsx';

/*
 * A short tour of what the app does, on a phone you can tap, for people
 * without an account (Kevin, 22 December 2026). Every screen is an example
 * with invented details: nothing is sent, signed or saved. It shows only
 * what the app does today, with the words its own buttons use.
 */

/* One screen: the photo top, the panels, then the button to try and what it does. */
function Screen({ image, title, children, act, done }) {
  return (
    <div className="min-h-full bg-[#140f09] text-body [zoom:0.8]">
      <div className="relative -mt-10 flex h-40 items-end bg-cover bg-center p-4" style={{ backgroundImage: `linear-gradient(rgb(7 5 4 / .35), rgb(20 15 9)), url(${image})` }}>
        <div>
          <Pill>Example</Pill>
          <p className="mt-2 font-display text-3xl font-light tracking-[-0.04em] text-ink">{title}</p>
        </div>
      </div>
      <div className="space-y-3 p-3">
        {children}
      </div>
      {/* Always in view, so what the tap did is too. */}
      <div className="sticky bottom-0 space-y-2 bg-gradient-to-t from-[#140f09] from-80% to-transparent p-3 pt-6">
        {act}
        <p role="status" className="min-h-[3.75rem] px-1 text-sm leading-snug text-ink">{done}</p>
      </div>
    </div>
  );
}
const Panel = ({ title, tag, children }) => (
  <Frost className="!p-4">
    {title && <div className="mb-2 flex items-center justify-between gap-2"><PanelTitle className="!text-xl">{title}</PanelTitle>{tag}</div>}
    {children}
  </Frost>
);
/* A fact: Parts' Row is wider than this small phone. */
const Row = ({ k, v }) => <div className="flex justify-between gap-3 border-b border-white/10 py-2.5 text-sm last:border-0"><span className="whitespace-nowrap text-soft">{k}</span><span className="text-right text-ink">{v}</span></div>;
/* A name with its status beside it, for lists narrower than a Row. */
const Line = ({ name, note, tag }) => (
  <div className="flex items-center justify-between gap-2 border-b border-white/10 py-2.5 text-sm last:border-0">
    <span className="min-w-0"><span className="block text-ink">{name}</span>{note && <span className="block text-xs text-soft">{note}</span>}</span>{tag}
  </div>
);
/* The one button on a screen; once tapped, it has done its job. */
const Act = ({ children, done, onClick, disabled }) => <Btn className="w-full" disabled={done || disabled} onClick={onClick}>{children}</Btn>;

function Brief() {
  const [on, set] = useState(false);
  return (
    <Screen image={P('rooftop')} title="Coastal Linen" act={<Act done={on} onClick={() => set(true)}>Copy job link</Act>} done={on && 'Link copied. Send it once, and everyone opens the same plan.'}>
      <Panel title="The work"><Row k="What it’s for" v="The summer lookbook" /><Row k="Where" v="Diani" /><Row k="Shoot day" v="3 January 2027" /></Panel>
      <Panel title="Where it may run"><Row k="Platforms" v="Instagram, website" /><Row k="Countries" v="Kenya" /><Row k="Until" v="30 June 2027" /></Panel>
    </Screen>
  );
}
function People() {
  const [on, set] = useState(false);
  return (
    <Screen image={P('hero')} title="The people" act={<Act done={on} onClick={() => set(true)}>See Achieng’s fee</Act>} done={on && 'Achieng sees this too, and nobody else’s.'}>
      {on && <Panel title="Achieng’s fee"><Row k="Day rate" v="KES 15,000" /><Row k="Usage fee" v="KES 10,000" /><Row k="Tax (5%)" v="KES 1,250" /><Row k="Reaches Achieng" v="KES 23,750" /></Panel>}
      <Panel title="On the job"><Line name="Achieng O." note="Model" /><Line name="Brian K." note="Photographer" /><Line name="Coastal Linen" note="Brand" /></Panel>
    </Screen>
  );
}
function Before() {
  const [on, set] = useState(false);
  return (
    <Screen image={P('beach')} title="Shortlist" act={<Act done={on} onClick={() => set(true)}>Choose the beach house</Act>} done={on && 'Chosen, and added to the brief, with who chose it and when.'}>
      <Panel title="Places">
        <Line name="Beach house, Diani" note="Good evening light" tag={<Pill tone={on ? 'ok' : 'info'}>{on ? 'Chosen' : 'Option'}</Pill>} />
        <Line name="Rooftop, Nyali" note="Free on the 3rd" tag={<Pill>Option</Pill>} />
      </Panel>
      <Panel title="Mood board"><div className="grid grid-cols-3 gap-2">{['beach', 'hero', 'rooftop'].map((k) => <div key={k} className="aspect-square rounded-xl bg-cover bg-center" style={{ backgroundImage: `url(${P(k)})` }} />)}</div>
        <div className="mt-2 flex h-9 overflow-hidden rounded-xl">{['#F4EDE1', '#D9B88F', '#C98B5A', '#6E8F92', '#24414A'].map((c) => <span key={c} className="flex-1" style={{ backgroundColor: c }} />)}</div>
        <p className="mt-2 text-xs text-soft">Sea, sand and linen</p></Panel>
    </Screen>
  );
}
function Extras() {
  const [on, set] = useState(false);
  return (
    <Screen image={P('music')} title="The extras" act={<Act done={on} onClick={() => set(true)}>Add the proof</Act>} done={on ? 'Everything is clear. Now the licence can go out to sign.' : 'One thing is still open, so nobody can sign yet.'}>
      <Panel title="In the work">
        <Line name="Evening Tide" note="A track" tag={<Pill tone={on ? 'ok' : 'wait'}>{on ? 'Clear' : 'Ask'}</Pill>} />
        <Line name="Beach house" note="A place" tag={<Pill tone="ok">Clear</Pill>} />
        <Line name="Wall mural" note="Artwork" tag={<Pill tone="ok">Clear</Pill>} />
      </Panel>
    </Screen>
  );
}
function Sign() {
  const [agree, setAgree] = useState(false);
  const [on, set] = useState(false);
  return (
    <Screen image={P('sign')} title="Your release" act={<Act done={on} disabled={!agree} onClick={() => set(true)}>Sign my release</Act>} done={on && 'Signed. You’d get an email with a fingerprint of exactly what you read.'}>
      <Panel title="What you’re agreeing to" >
        <ul className="list-disc space-y-1.5 pl-4 text-sm"><li>Your photos on Instagram and the brand’s website.</li><li>In Kenya, until 30 June 2027.</li><li>No AI copies of your face or voice.</li></ul>
      </Panel>
      <Panel title="Your fee"><Row k="You receive" v="KES 23,750 by 10 January" /></Panel>
      <Panel><Tick id="tour-agree" checked={agree} disabled={on} onChange={(e) => setAgree(e.target.checked)} label="I’ve read this, and I agree to it." /></Panel>
    </Screen>
  );
}
function Day() {
  const [on, set] = useState(false);
  return (
    <Screen image={P('beach')} title="Shoot day" act={<Act done={on} onClick={() => set(true)}>Show the number</Act>} done={on && 'Only people on the job can see it, so you can call from the gate.'}>
      <Panel title="Call sheet"><Row k="07:30" v="Hair and make-up" /><Row k="09:00" v="Look 1: linen shirts" /><Row k="16:30" v="Look 2: evening wear" /></Panel>
      <Panel title="Contact on set"><Line name="Nia W." note={on ? '0700 000 000' : '07** *** 000'} /></Panel>
    </Screen>
  );
}
function Pay() {
  const [on, set] = useState(false);
  return (
    <Screen image={P('creator')} title="Payments" act={<Act done={on} onClick={() => set(true)}>Record payment</Act>} done={on ? 'On record for both of you. The money went from the brand to Achieng, never through Mkreativity.' : 'You’re both reminded three days before the date.'}>
      <Panel title="Achieng O." tag={<Pill tone={on ? 'ok' : 'wait'}>{on ? 'Paid' : 'Due 10 January'}</Pill>}><Row k="Fee" v="KES 25,000" /><Row k="Tax (5%)" v="KES 1,250" /><Row k="To pay" v="KES 23,750" /></Panel>
    </Screen>
  );
}
function Renew() {
  const [on, set] = useState(false);
  return (
    <Screen image={P('billboard')} title="30 days left" act={<Act done={on} onClick={() => set(true)}>Renew usage licence</Act>} done={on ? 'A new version is out for everyone to sign.' : 'Not renewing? Then the work comes down on the end date.'}>
      <Panel title="The licence" tag={<Pill tone={on ? 'info' : 'wait'}>{on ? 'To sign' : 'Ending'}</Pill>}>
        <Row k="Runs until" v={on ? '31 December 2027' : '30 June 2027'} /><Row k="Renewal fee" v="110%, agreed at the start" /><Row k="To Achieng" v="KES 27,500 before tax" />
      </Panel>
    </Screen>
  );
}
function Check() {
  const [on, set] = useState(false);
  return (
    <Screen image={P('billboard')} title="May it run?" act={<Act done={on} onClick={() => set(true)}>Check it</Act>} done={on && 'No names of the models, no contacts and no fees.'}>
      <Panel title="Licence number"><p className="text-sm text-ink">MKR-00000-EXAMP</p></Panel>
      {on && <Panel title="Yes, it may run" tag={<Pill tone="ok">In force</Pill>}><Row k="Where" v="Instagram, website" /><Row k="Until" v="30 June 2027" /><Row k="Signed" v="4 of 4" /></Panel>}
    </Screen>
  );
}

export const TOPICS = {
  brief: { label: 'Set up the job', icon: FolderOpen, image: 'rooftop', short: 'The brief, the dates and where the work may run, behind one link.', text: ['Write the job once: what it’s for, where the work may run and until when.', 'Everyone opens the same link. Names, contacts and fees stay inside the job.'], tap: 'Copy Job Link' },
  people: { label: 'People and fees', icon: Users, image: 'hero', short: 'Who’s on the job, and what each person is paid.', text: ['Add each person with their part, their day rate, their usage fee and the tax the brand takes off.', 'The sum is done for you, and each person sees only their own.'], tap: 'See Achieng’s Fee' },
  before: { label: 'Before the shoot', icon: Images, image: 'beach', short: 'Shortlist places and people, and share the mood board.', text: ['Keep the places and people you’re considering in one list, then choose.', 'Build the mood board together: photos, colours, notes and links, arranged how you like.', 'It’s on the job’s link, and you can see who has looked at it.'], tap: 'Choose the Beach House' },
  extras: { label: 'Music, places and art', icon: Music, image: 'music', short: 'Everything in the frame: clear, ask or replace.', text: ['Each track, place and artwork is marked clear, ask or replace.', '“Clear” needs proof, and nothing goes out to sign while something is open.'], tap: 'Add the Proof' },
  sign: { label: 'Signing', icon: FileSignature, image: 'sign', short: 'Read it in plain words, then sign on your phone.', text: ['Open the job’s link, enter your email and get a code. Then read your part: where, how long and how much.', 'It’s free to sign, and you keep a record of it.'], tap: 'the box, then Sign My Release' },
  day: { label: 'Shoot day', icon: CalendarClock, image: 'beach', short: 'Call times, the place and who to call.', text: ['The day on one screen, and in your calendar if you’d like it there.', 'Phone numbers stay hidden until someone on the job needs one.'], tap: 'Show the Number' },
  pay: { label: 'Getting paid', icon: Banknote, image: 'creator', short: 'What’s due, what’s paid and the tax, on record.', text: ['The brand pays each person directly and records it here, with the tax and its certificate number.', 'At the end of the year, you can download your earnings for your tax return.'], tap: 'Record Payment' },
  renew: { label: 'Renew usage licence', icon: RefreshCw, image: 'billboard', short: 'Before it ends, renew at the agreed fee or take it down.', text: ['Thirty days before the licence ends, both sides hear about it.', 'Renewing takes one step. Everyone is paid again at the fee agreed at the start.'], tap: 'Renew Usage Licence' },
  check: { label: 'Check a licence', icon: ShieldCheck, image: 'billboard', short: 'A media house can check before the work runs.', text: ['Every licence has a number. Anyone about to run the work can enter it at /verify.', 'They see whether it may run, where and until when.'], tap: 'Check It' },
};
const SCREENS = { brief: Brief, people: People, before: Before, extras: Extras, sign: Sign, day: Day, pay: Pay, renew: Renew, check: Check };
export const ALL = Object.keys(TOPICS);

/** The tour, in the kit's two-sided dialog, opened on `topic` (none: closed). `topics`: the ones a page is about. */
export function TourDialog({ topic, topics = ALL, onClose }) {
  if (!topic) return null;
  return (
    <DetailDialog open onClose={onClose} initial={topic} eyebrow="Try it" title="How It Works on a Phone"
      action={<PillLink to="/sign-up" variant="light">Start a job</PillLink>}
      items={topics.map((id) => {
        const t = TOPICS[id];
        const Live = SCREENS[id];
        return {
          id, label: t.label, icon: t.icon, title: `${t.label}.`,
          content: (
            <div className="max-w-md space-y-4 leading-relaxed">
              {t.text.map((p) => <p key={p}>{p}</p>)}
              <p className="border-l-2 border-accent pl-4 text-sm text-ink">Try it on the phone: tap {t.tap}.</p>
              <p className="text-sm text-soft">It’s an example with invented details. Nothing is sent or saved.</p>
            </div>
          ),
          phone: { label: `Example: ${t.label.toLowerCase()}`, content: <Live /> },
        };
      })} />
  );
}

/** The tour as numbered folder cards; each opens on its own topic. */
export function TourCards({ topics, onOpen }) {
  return (
    <ul className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4">
      {topics.map((id, i) => {
        const t = TOPICS[id];
        return <li key={id} className="w-[17rem] shrink-0 snap-center sm:w-auto"><FolderCard number={String(i + 1).padStart(2, '0')} title={labelCase(t.label)} text={t.short} image={P(t.image)} openLabel="Try It on a Phone" onOpen={() => onOpen(id)} /></li>;
      })}
    </ul>
  );
}
