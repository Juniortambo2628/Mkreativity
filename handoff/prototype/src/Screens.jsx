import { Routes, Route, Link, useLocation } from 'react-router-dom';
import { useState, useEffect, useRef } from 'react';
import {
  Briefcase, FileSignature, Scale, Users, Bell, Clock, Wallet, AlertTriangle, CheckCircle2, FileText, Music,
  Calendar, Camera, ShieldCheck, MessageSquareText, Plus, Send, RefreshCw, Eye, Upload, BadgeCheck, Settings, Home,
  LayoutGrid, X, Sparkles, Mic,
} from 'lucide-react';
import { StepFlow } from '@okjt/ui';
import { SiteProvider, SiteLayout, PhotoHero, ImageCard, PillLink, Container, Eyebrow, SectionHeading, RollingWord, useRolling } from '@okjt/site';
import { LiveHero, BlurWords, CountUp, Reveal, Stagger, StaggerItem, useStill, CardDeck, CardRail, FlyThrough, ExpandCard, StackCards, TallPairs, HugeCard } from './motion.jsx';
import { TITLE_XL, LEAD, RADIUS, GUTTER, PANEL_TITLE, TAG, BTN, STAT_NUM, STAT_LABEL } from './ui.js';
import { CompanionPage, NowNext, TaskList, Notices } from '@okjt/companion';
import studio from './art/studio.svg';
import beach from './art/beach.svg';
import creator from './art/creator.svg';
import music from './art/music.svg';
import sign from './art/sign.svg';
import paid from './art/paid.svg';
import renew from './art/renew.svg';
import verify from './art/verify.svg';
import practice from './art/practice.svg';
import venue from './art/venue.svg';
import day from './art/day.svg';
import logoLight from './static/mkreativity-logo-light.png';
import okjLogo from './static/okj-logo-white.png';

const ART = { studio, beach, creator, music, sign, paid, renew, verify, practice, venue, day };
/* Canva photos, when present in src/photos, replace the drawn placeholders. */
const PHOTOS = Object.fromEntries(Object.entries(import.meta.glob('./photos/*.jpg', { eager: true, import: 'default' }))
  .map(([k, v]) => [k.split('/').pop().replace('.jpg', ''), v]));
const FALLBACK = { hero: 'studio', rooftop: 'venue', billboard: 'renew' };
const P = (k) => PHOTOS[k] || ART[k] || ART[FALLBACK[k]] || ART.studio;
for (const k of Object.keys(PHOTOS)) if (ART[k]) ART[k] = PHOTOS[k];
if (PHOTOS.hero) ART.studio = PHOTOS.hero;
const ALT = {
  studio: 'A model on set under a softbox', beach: 'A shoot on a beach terrace at golden hour', creator: 'A phone filming under a ring light',
  music: 'A sound wave and a record', sign: 'A signed page with a tick', paid: 'A phone showing a payment beside a stack of coins',
  renew: 'A clock counting down', verify: 'A shield over a wall of photos', practice: 'The scales of justice', venue: 'A crowd under stage lights', day: 'The day’s schedule at sunrise',
};

/* ---------- site settings (the kit's SiteProvider) ---------- */

const site = {
  brand: { name: 'Mkreativity', logo: { light: logoLight, dark: logoLight } },
  nav: [
    { to: '/', label: 'How it works' },
    { to: '/verify', label: 'Check a licence' },
    { to: '/app/practice', label: 'For advocates' },
  ],
  linkHover: 'dot',
  useAccount: () => ({ signedIn: false }),
  accountLinks: { signIn: { to: '/app', label: 'Sign in' }, signUp: { to: '/app', label: 'Start a job' }, home: { to: '/app', label: 'Your work' } },
  usePhotos: () => ({ url: (key) => ART[key] || ART.studio, alt: (key) => ALT[key] || '' }),
  usePlaces: () => (place) => ({ footer: 'venue' })[place],
  media: {},
  footer: {
    about: 'Mkreativity gives every shoot and brand deal one link and one signed licence: who is in the work, where it may run, for how long and for what pay.',
    columns: [
      { title: 'Mkreativity', links: [{ to: '/', label: 'How it works' }, { to: '/verify', label: 'Check a licence' }] },
      { title: 'For you', links: [{ to: '/sign', label: 'Models' }, { to: '/check', label: 'Creators' }, { to: '/app', label: 'Organisers and brands' }] },
    ],
    promises: [{ icon: ShieldCheck, text: 'Mkreativity never holds your money' }, { icon: FileSignature, text: 'Wording approved by an advocate' }],
    cta: {
      place: 'footer', eyebrow: 'Already on a job?', title: 'Open it, sign it, or check it first.', text: 'Find a licence someone sent you, or read a brand contract in plain words before you agree.',
      primary: { to: '/app', label: 'Your work' }, secondary: { to: '/check', label: 'Check a brand contract' },
    },
    watermark: 'mkreativity.',
    copyright: 'Mkreativity',
    madeBy: { label: 'Built by', name: 'OKJ Technologies', href: 'https://okjtech.co.ke', logo: okjLogo },
  },
  legal: { documents: [], contact: '', lastUpdated: '2026-12-16', seeAlso: [] },
  seo: { origin: 'https://example.com', siteName: 'Mkreativity', locale: 'en_KE', defaultTitle: 'Mkreativity', defaultDescription: '', pages: {}, resolve: () => undefined },
};

/* ---------- shared bits ---------- */

const tones = {
  ok: 'bg-[#1f3a2c]/85 text-[#b9e2c6]',
  wait: 'bg-[#3a2c12]/85 text-[#f3d9a0]',
  risk: 'bg-[#401c14]/85 text-[#f6b8a8]',
  info: 'bg-surface text-ink',
};
/* A status tag: the kit Chip's shape, coloured by what it means. */
function Pill({ tone = 'info', children }) {
  return <span className={`${TAG} backdrop-blur ${tones[tone]}`}>{children}</span>;
}
function Frost({ className = '', children }) {
  return <div className={`frost ${RADIUS} p-5 sm:p-7 ${className}`}>{children}</div>;
}
function PanelTitle({ children, className = '' }) {
  return <p className={`${PANEL_TITLE} ${className}`}>{children}</p>;
}
function Btn({ variant = 'light', className = '', children, ...rest }) {
  return <button type="button" className={`${BTN} okjt-pill-${variant} ${className}`} {...rest}>{children}</button>;
}
function Row({ k, v }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-4 border-b border-white/10 py-3 text-sm last:border-0">
      <span className="text-muted">{k}</span><span className="text-ink">{v}</span>
    </div>
  );
}
/* The row of big numbers under a title: the home page hero uses the same one. */
function StatRow({ stats }) {
  return (
    <div className="flex flex-wrap divide-x divide-white/15">
      {stats.map(([n, pre, l, suf = '']) => (
        <div key={l} className="px-5 py-1 first:pl-0 sm:px-7">
          <p className={STAT_NUM}>{typeof n === 'number' ? <CountUp to={n} prefix={pre} suffix={suf} /> : n}</p>
          <p className={STAT_LABEL}>{l}</p>
        </div>
      ))}
    </div>
  );
}

/* ---------- signed-in pages: the home page's layout, with the account's menu ---------- */

function appSite(user) {
  return {
    ...site,
    nav: [
      { to: '/app', label: 'Your work' },
      { to: '/app/jobs/coastal-linen', label: 'Coastal Linen' },
      { to: '/check', label: 'Check a contract' },
      { to: '/app/practice', label: 'Practice review' },
    ],
    useAccount: () => ({ signedIn: true }),
    accountLinks: { ...site.accountLinks, home: { to: '/app', label: user } },
  };
}
function AppPage({ image, user = 'Zawadi T.', children }) {
  return (
    <SiteProvider site={appSite(user)}>
      <SiteLayout overlay cta={false}>
        <div className="buni-bg" style={{ backgroundImage: `url(${image})` }} />
        <div className="relative">{children}</div>
      </SiteLayout>
    </SiteProvider>
  );
}
/* Top of every signed-in page: eyebrow, the one big title, a line, actions and the numbers. */
function PageTop({ eyebrow, title, lead, actions, stats }) {
  return (
    <Container as="section" className="pb-14 pt-36 sm:pt-40">
      <Reveal now y={10}><Eyebrow>{eyebrow}</Eyebrow></Reveal>
      <h1 className={`mt-5 max-w-6xl ${TITLE_XL} text-ink`}><BlurWords text={title} /></h1>
      <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
        <Reveal now delay={0.4}>
          {lead && <p className="max-w-xl text-lg leading-relaxed text-body">{lead}</p>}
          {actions && <div className="mt-7 flex flex-wrap gap-3">{actions}</div>}
        </Reveal>
        {stats && <Reveal now delay={0.6}><StatRow stats={stats} /></Reveal>}
      </div>
    </Container>
  );
}
function Section({ eyebrow, children, className = '' }) {
  return (
    <section className={`px-3 pb-20 sm:px-4 ${className}`}>
      {eyebrow && <div className="mb-6 px-3 sm:px-6"><Eyebrow>{eyebrow}</Eyebrow></div>}
      {children}
    </section>
  );
}

/* ---------- 1. Landing for creatives ---------- */

const pains = [
  ['The shoot was paid. The billboard wasn’t.', 'Your face ran for two years on a fee for one day. Mkreativity puts where, how long and the renewal fee in writing before anyone shoots.'],
  ['The agency was paid. You weren’t.', 'Mkreativity names who pays you and by when, and lets you ask the brand to confirm the deal.'],
  ['The song was “fine”. Then came the letter.', 'Every track is marked clear, ask or replace before the post goes live.'],
  ['Nobody said “usage”.', 'Day rate and usage fee are always shown apart, so you are paid for both.'],
];
const kinds = ['Lookbooks', 'Reels', 'Podcasts', 'Billboards', 'Brand deals', 'Music videos', 'Campaigns', 'Event shoots'];
const kinds2 = ['Models', 'Photographers', 'Creators', 'Stylists', 'Makeup artists', 'Videographers', 'Brands', 'Organisers'];
const rolling = [{ phrase: 'billboard.' }, { phrase: 'timeline.' }, { phrase: 'lookbook.' }, { phrase: 'reel.' }];

function SpotFrost({ children, className = '' }) {
  function move(e) {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
  }
  return <div onPointerMove={move} className={`frost frost-spot ${RADIUS} p-5 sm:p-6 transition-transform duration-500 hover:-translate-y-1 ${className}`}>{children}</div>;
}

function CursorLight() {
  const ref = useRef(null);
  const still = useStill();
  useEffect(() => {
    if (still) return undefined;
    const m = (e) => { if (ref.current) ref.current.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`; };
    window.addEventListener('pointermove', m);
    return () => window.removeEventListener('pointermove', m);
  }, [still]);
  return still ? null : <div ref={ref} className="buni-cursor" aria-hidden="true" />;
}

function Landing() {
  const roll = useRolling(rolling, { interval: 2400 });
  return (
    <SiteLayout overlay>
      <CursorLight />
      <LiveHero image={P('hero')}>
        <Container>
          <div className="flex min-h-[100svh] flex-col justify-end pb-16 pt-36">
            <Reveal now y={10}><Eyebrow>For models, creators and the people who book them</Eyebrow></Reveal>
            <h1 className={`mt-5 max-w-6xl ${TITLE_XL} text-ink`}>
              <BlurWords text="From the booking" />
              <span className="flex flex-wrap items-end gap-x-[0.25em] text-ink/60">
                <span className="block h-[1.15em] leading-[1.15]"><BlurWords text="to the" delay={0.35} /></span>
                <RollingWord item={roll.item} className="min-w-[5.5em] leading-[1.15] text-accent" {...roll.hold} />
              </span>
              <span className="sr-only">From the booking to the billboard, the timeline, the lookbook and the reel.</span>
            </h1>
            <div className="mt-10 grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
              <Reveal now delay={0.6}>
                <p className="max-w-xl text-lg leading-relaxed text-body">Mkreativity crosses your T’s and dots your I’s. Every shoot or brand deal gets one link: everyone on the job sees the same plan and signs the same licence, so the work goes where it was agreed, for as long as it was agreed.</p>
                <div className="mt-7 flex flex-wrap gap-3">
                  <PillLink to="/app" variant="light" size="lg" arrow>Start a job</PillLink>
                  <PillLink to="/sign" variant="glass" size="lg">See it on a phone</PillLink>
                </div>
              </Reveal>
              <Reveal now delay={0.8}><StatRow stats={[[1, '', 'link per job'], [3, '', 'parts, one signature'], [0, 'KES ', 'held by Mkreativity']]} /></Reveal>
            </div>
          </div>
        </Container>
      </LiveHero>

      <StackCards eyebrow="Who’s on the job" title={<>Everyone on<br />the job.</>} cards={[
        { title: 'Models', who: 'In front of the camera', image: P('hero'), text: 'You bring the face, the pose and the day. Before you arrive, you can see where the pictures will run, for how long, and what each part pays.', kinds: ['Lookbooks', 'Campaigns', 'Billboards', 'Runway', 'E-commerce'] },
        { title: 'Creators', who: 'Your voice, your audience', image: P('creator'), text: 'You bring the idea and the people who follow you. Brand deals arrive in plain words, so you can read them properly before you sign.', kinds: ['Reels', 'TikToks', 'YouTube', 'Podcasts', 'Brand deals'] },
        { title: 'Photographers & crew', who: 'Behind the camera', image: P('rooftop'), text: 'You make the work. Your name is on the job and travels with the files, and the whole crew works from the same call sheet.', kinds: ['Photographers', 'Videographers', 'Stylists', 'Make-up artists', 'Producers'] },
        { title: 'Brands & organisers', who: 'The people who book', image: P('billboard'), text: 'You bring everyone together. One link carries the brief, the call sheet and the licence, and every yes stays in one place.', kinds: ['Agencies', 'Event organisers', 'Media houses', 'Small brands'] },
      ]} />

      <FlyThrough images={[P('rooftop'), P('creator'), P('beach'), P('music'), P('billboard'), P('sign'), P('hero'), P('creator'), P('beach')]}>
        <Eyebrow>Who made it</Eyebrow>
        <h2 className={`mt-4 ${TITLE_XL} text-ink`}>Made from<br />this side of<br />the camera.</h2>
      </FlyThrough>

      <TallPairs
        intro={<>
          <Eyebrow>Where it started</Eyebrow>
          <p className={`mt-4 ${LEAD} text-ink`}>Kevin has modelled and run a YouTube channel. Mkreativity grew out of the questions that came up on every job.</p>
        </>}
        cards={[
          { a: 'Where will these run?', b: 'Agreed before the shoot.', tag: 'Usage', image: P('billboard'), fix: 'Platforms, countries and dates go into the licence, so nobody has to guess later.' },
          { a: 'Who pays, and when?', b: 'It’s on the job.', tag: 'Payment', image: P('creator'), fix: 'The fee, the date and the 5% tax are written down, and the brand can confirm them.' },
          { a: 'Can we use this song?', b: 'Checked first.', tag: 'Music', image: P('music'), fix: 'Each track, location and artwork is marked clear, ask or replace before anything goes live.' },
          { a: 'Day rate or usage?', b: 'Both, shown apart.', tag: 'Fees', image: P('beach'), fix: 'Time on set and use of the work are separate fees, so each one is easy to see.' },
        ]} />

      <CardDeck eyebrow="Where the answers live · one licence" line="Your face · your work · your music · your pay ·" cards={[
        { title: 'The people', tag: 'Faces, voices, names', image: P('hero'), text: 'Who appears, where, for how long and for what fee. AI copies only if you say yes.' },
        { title: 'The work', tag: 'Photos, video, words', image: P('billboard'), text: 'Who made it, who owns it, and where it can run: which platforms, which countries, until when.' },
        { title: 'The extras', tag: 'Music, places, art', image: P('music'), text: 'The tracks, places and artwork in the frame, each marked clear, ask or replace.' },
        { title: 'Paid again', tag: 'Renewals', image: P('sign'), text: 'Before it ends, both sides get a reminder. The brand renews at the agreed fee, or the work comes down.' },
      ]} />

      <CardRail title={['From start to finish', 'How a job runs.']} items={[
        { title: 'The brief', who: 'Brand or organiser', when: 'First message', text: 'One link with the job, the call sheet, the usage and the fee.', image: P('rooftop') },
        { title: 'Everyone signs', who: 'Models and crew', when: 'Before the shoot', text: 'On their phones, with a one-time code.', image: P('sign') },
        { title: 'The shoot', who: 'Everyone', when: 'Shoot day', text: 'The schedule, contacts and releases, all in one place.', image: P('beach') },
        { title: 'Paid', who: 'Brand pays each person', when: 'Date agreed', text: 'The fee, the 5% tax and what reaches you, on record. Mkreativity never holds the money.', image: P('creator') },
        { title: 'Before it ends', who: 'Both sides', when: '30 days out', text: 'A reminder, with the renewal fee already agreed.', image: P('billboard') },
        { title: 'Next season', who: 'Brand and team', when: 'Renewal', text: 'The brand renews and pays again, or the work comes down. Either way, it was agreed.', image: P('hero') },
      ]} />

      <ExpandCard image={P('rooftop')}>
        <div>
          <Eyebrow>Got a shoot coming up?</Eyebrow>
          <h2 className={`mt-4 ${TITLE_XL} text-ink`}>Start it with<br /><span className="text-accent">one link.</span></h2>
          <div className="mt-8 flex flex-wrap gap-3">
            <PillLink to="/app" variant="light" size="lg" arrow>Start a job</PillLink>
            <PillLink to="/sign" variant="glass" size="lg">See it on a phone</PillLink>
          </div>
        </div>
      </ExpandCard>
    </SiteLayout>
  );
}

/* ---------- 2. Your work (signed in) ---------- */

const work = [
  { to: '/app/jobs/coastal-linen', image: 'beach', title: 'Coastal Linen', kind: 'Summer lookbook', text: 'Photo shoot in Diani · licence until 30 June 2027', tag: ['ok', 'Licence active'] },
  { to: '/check', image: 'creator', title: 'Mwangaza Juice', kind: 'TikTok launch', text: 'Creator deal · two clauses to change before you sign', tag: ['risk', 'Check the contract'] },
  { to: '/renew', image: 'billboard', title: 'Tamu Bakery', kind: 'Instagram reels', text: 'Ends 14 January 2027 · renewal offered at KES 22,000', tag: ['wait', 'Ends in 14 days'] },
  { to: '/day', image: 'rooftop', title: 'Ngong Road Studio', kind: 'Rooftop lookbook', text: 'Tomorrow, 07:30 · the call sheet is ready', tag: ['info', 'Shoot tomorrow'] },
  { to: '/app', image: 'music', title: 'Mtaa Sessions', kind: 'Podcast guest', text: 'Guest release signed · clips allowed for 12 months', tag: ['ok', 'Signed'] },
  { to: '/sign', image: 'hero', title: 'Savanna Sneakers', kind: 'Campaign', text: 'Your release is ready to read and sign', tag: ['wait', 'Your signature'] },
];

function HomeScreen() {
  return (
    <AppPage image={P('hero')}>
      <PageTop eyebrow="Your work" title="Karibu, Zawadi." lead="Six jobs on the go. One is waiting for your signature, and one licence ends in two weeks."
        actions={<><PillLink to="/app/jobs/coastal-linen" variant="light" size="lg" arrow>Start a job</PillLink><PillLink to="/check" variant="glass" size="lg">Check a contract</PillLink></>}
        stats={[[412, 'KES ', 'earned this year', 'K'], [6, '', 'licences active'], [1, '', 'renewal due'], [2, '', 'to sign or check']]} />
      <Section eyebrow="On the go">
        <Stagger className="grid gap-4 lg:grid-cols-2">
          {work.map((w, i) => (
            <StaggerItem key={w.title}>
              <Link to={w.to} className="block focus-visible:outline-none">
                <HugeCard image={P(w.image)} n={i + 1} meta={[w.kind]} title={w.title} text={w.text} top={<Pill tone={w.tag[0]}>{w.tag[1]}</Pill>} />
              </Link>
            </StaggerItem>
          ))}
        </Stagger>
      </Section>
    </AppPage>
  );
}

/* ---------- 3. One job: the licence ---------- */

function JobScreen() {
  return (
    <AppPage image={P('beach')}>
      <PageTop eyebrow="Photo shoot · 3 January 2027 · Diani" title="Coastal Linen." lead="The summer lookbook. One link for everyone on the job: the plan, the licence and the payments."
        actions={<><Btn><Send className="h-4 w-4" aria-hidden="true" />Copy job link</Btn><PillLink to="/day" variant="glass" size="lg">Open shoot day</PillLink></>}
        stats={[['3 of 3', '', 'signed'], [24, '', 'photos'], [6, '', 'months licensed'], ['1 Jun', '', 'reminder']]} />
      <Section eyebrow="What the licence covers">
        <div className="grid gap-4 lg:grid-cols-2">
          <HugeCard image={P('hero')} n={1} meta={['Faces, voices, names']} title="The people" text="Two models. Faces and names only. No AI copies." top={<Pill tone="ok">2 of 2 signed</Pill>} />
          <HugeCard image={P('beach')} n={2} meta={['Photos, video, words']} title="The work" text="24 photos by Nia W. She owns them; Coastal Linen may publish them." top={<Pill tone="ok">Signed</Pill>} />
          <HugeCard image={P('music')} n={3} meta={['Music, places, art']} title="The extras" text="No music. A private beach house, with the owner’s permission attached." top={<Pill tone="ok">Cleared</Pill>} />
          <HugeCard image={P('billboard')} n={4} meta={['Renewals']} title="Paid again" text="Both sides are reminded on 1 June. Renewal at 110%: KES 11,000 per model." top={<Pill tone="info">Reminder set</Pill>} />
        </div>
      </Section>
      <Section eyebrow="The details">
        <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <Frost>
            <PanelTitle className="mb-3">What the licence allows</PanelTitle>
            <Row k="Where" v="Coastal Linen's Instagram, TikTok and website. Paid promotion allowed. No billboards or TV." />
            <Row k="How long" v="6 months: 1 January to 30 June 2027" />
            <Row k="Exclusivity" v="None. The models may work for other linen brands." />
            <Row k="Fees" v="Day rate KES 15,000 and usage KES 10,000 per model, paid directly by the brand less 5% tax." />
            <Row k="Renewal" v="Reminder to both sides on 1 June. Renewal at 110%: KES 11,000 per model." />
          </Frost>
          <div className="grid gap-4">
            <Frost>
              <div className="flex items-start gap-3">
                <Scale className="mt-1 h-6 w-6 shrink-0 text-accent" aria-hidden="true" />
                <div>
                  <PanelTitle>Issued by [Advocate's practice]</PanelTitle>
                  <p className="mt-2 text-sm leading-relaxed text-soft">Model release and image licence, template 1.2, approved 12 December 2026. Each copy holds the time, the device and a fingerprint of the document.</p>
                </div>
              </div>
            </Frost>
            <Frost>
              <PanelTitle className="mb-3">Payments</PanelTitle>
              {[['Achieng O.', 'ok', 'KES 23,750 paid 8 Jan'], ['Brian K.', 'wait', 'Due 10 Jan'], ['Nia W.', 'ok', 'KES 38,000 paid 6 Jan']].map(([who, t, v]) => (
                <div key={who} className="flex items-center justify-between border-b border-white/10 py-3 text-sm last:border-0"><span className="text-body">{who}</span><Pill tone={t}>{v}</Pill></div>
              ))}
            </Frost>
          </div>
        </div>
      </Section>
    </AppPage>
  );
}

/* ---------- 4. Practice review ---------- */

const reviews = [
  { image: 'sign', title: 'New wording', what: 'Creator brand-deal licence, version 0.9', detail: 'New: paid promotion, music and approval clauses.', tone: ['wait', 'Needs approval'], cta: 'Read and approve' },
  { image: 'billboard', title: 'Exclusive licence', what: 'Savanna Sneakers', detail: 'Exclusive, 12 months, billboards. Needs an advanced e-signature.', tone: ['risk', 'Your signature'], cta: 'Sign' },
  { image: 'hero', title: 'Old photos, new campaign?', what: 'From a model · passed on by Lu · today', detail: '“The brand wants my old photos for a new campaign. Must they pay again?”', tone: ['info', 'Needs judgement'], cta: 'Reply' },
  { image: 'creator', title: 'Agency hasn’t paid', what: 'From a creator · passed on by Lu · today', detail: '“My agency hasn’t paid in 60 days. Can I ask the brand to take the video down?”', tone: ['info', 'Needs judgement'], cta: 'Reply' },
];

function PracticeScreen() {
  return (
    <AppPage image={P('rooftop')} user="[Advocate's practice]">
      <PageTop eyebrow="Practice review · [Advocate's practice]" title="Four things need you." lead="Wording to approve, an exclusive licence to sign, and two questions Lu passed on."
        stats={[[2, '', 'templates to approve'], [1, '', 'licence to sign'], [2, '', 'questions from Lu'], [38, '', 'issued this month']]} />
      <Section eyebrow="Waiting for you">
        <div className="grid gap-4 lg:grid-cols-2">
          {reviews.map((r, i) => (
            <HugeCard key={r.title} image={P(r.image)} n={i + 1} meta={[r.what]} title={r.title} text={r.detail} top={<Pill tone={r.tone[0]}>{r.tone[1]}</Pill>}>
              <div className="mt-5"><Btn>{r.cta}</Btn></div>
            </HugeCard>
          ))}
        </div>
      </Section>
    </AppPage>
  );
}

/* ---------- phone pages: a huge photo card, then glass panels ---------- */

function Phone({ image, eyebrow, title, step, children }) {
  return (
    <div className="okjt-site min-h-screen text-body">
      <div className="buni-bg" style={{ backgroundImage: `url(${image})` }} />
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between px-4">
        <Link to="/"><img src={logoLight} alt="Mkreativity" className="h-5" /></Link>
        <span className="frost rounded-full px-4 py-1.5 text-xs text-ink">{step}</span>
      </header>
      <main className="mx-auto max-w-md space-y-3 px-3 pb-10">
        <HugeCard image={image} meta={[eyebrow]} title={title} as="h1" className="!h-[62svh]" />
        {children}
      </main>
    </div>
  );
}

function SignScreen() {
  return (
    <Phone image={P('hero')} eyebrow="Coastal Linen · your release" title="Your release." step="Secure link">
      <Frost><StepFlow steps={['Read', 'Check your fee', 'Sign']} cursor={3} /></Frost>
      <Frost>
        <PanelTitle className="mb-4">What you’re agreeing to</PanelTitle>
        <ul className="space-y-3 text-sm text-body">
          {['Your photos on Coastal Linen’s Instagram, TikTok and website, including paid adverts.', 'For 6 months, until 30 June 2027. Not on billboards or TV.', 'No AI copies of your face or voice.', 'You may work for other brands.', 'Before it ends, you and the brand are reminded. A renewal pays you again.']
            .map((t) => <li key={t} className="flex gap-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden="true" />{t}</li>)}
        </ul>
      </Frost>
      <Frost>
        <PanelTitle className="mb-2">Your fee</PanelTitle>
        <Row k="Day rate" v="KES 15,000" /><Row k="Usage fee" v="KES 10,000" /><Row k="Tax deducted (5%)" v="KES 1,250" />
        <div className="grid grid-cols-[8.5rem_1fr] gap-4 pt-3 text-base font-semibold text-ink"><span>You receive</span><span className="text-accent">KES 23,750 by 10 Jan</span></div>
      </Frost>
      <Frost>
        <label htmlFor="code" className={`block ${PANEL_TITLE}`}>Sign with the code sent to 07** *** 418</label>
        <input id="code" inputMode="numeric" defaultValue="4 8 2 9 1 6" className="mt-4 w-full rounded-2xl border border-white/20 bg-black/30 px-4 py-3 text-lg tracking-widest text-ink" />
        <p className="mt-2 text-xs text-muted">Issued by [Advocate's practice] from wording approved 12 December 2026. You and the brand each get a signed copy.</p>
        <div className="mt-5 flex flex-col gap-2">
          <Btn className="w-full !py-3.5">Sign my release</Btn>
          <Btn variant="glass" className="w-full !py-3.5">Ask Lu what a clause means</Btn>
        </div>
      </Frost>
    </Phone>
  );
}

const flags = [
  ['risk', AlertTriangle, 'They may use your video forever, anywhere', 'Clause 7: worldwide, no end date, and they can pass it on. Ask for 6 or 12 months with a renewal fee.'],
  ['risk', AlertTriangle, 'No payment date', 'Clause 4 says "after the campaign". Ask for half before posting and the rest within 14 days.'],
  ['wait', Music, 'Nobody clears the music', 'Ask the brand to pick from TikTok’s Commercial Music Library, or clear the song in writing.'],
  ['wait', Users, 'You sign with the agency, not the brand', 'If the agency doesn’t pay, you may only claim from the agency. Ask the brand to confirm the deal in Mkreativity.'],
  ['ok', CheckCircle2, 'Paid-post label included', 'Clause 9 asks you to label the post as an advert, as TikTok requires.'],
];

function CheckScreen() {
  return (
    <Phone image={P('creator')} eyebrow="Mwangaza Juice · TikTok launch" title="Before you sign." step="Contract check">
      <Frost>
        <div className="flex items-center gap-3"><FileText className="h-8 w-8 text-accent" aria-hidden="true" /><div className="min-w-0"><p className="truncate font-medium text-ink">Influencer agreement (agency).pdf</p><p className="text-xs text-muted">6 pages, uploaded today</p></div></div>
        <div className="mt-4 flex flex-wrap gap-2"><Pill tone="risk">2 to change</Pill><Pill tone="wait">2 to ask about</Pill><Pill tone="ok">1 fine</Pill></div>
      </Frost>
      {flags.map(([tone, Icon, t, d]) => (
        <Frost key={t}>
          <div className="flex gap-3"><Icon className={`mt-1 h-5 w-5 shrink-0 ${tone === 'risk' ? 'text-[#f6a08b]' : tone === 'wait' ? 'text-accent' : 'text-[#9cd4ae]'}`} aria-hidden="true" />
            <div><PanelTitle className="!text-xl">{t}</PanelTitle><p className="mt-2 text-sm leading-relaxed text-soft">{d}</p></div></div>
        </Frost>
      ))}
      <div className="flex flex-col gap-2 pt-2">
        <Btn className="w-full !py-3.5">Send my changes to the agency</Btn>
        <Link to="/app/practice" className={`${BTN} okjt-pill-glass w-full !py-3.5`}>Ask an advocate (KES 1,000)</Link>
        <p className="text-center text-xs text-muted">This check is information, not legal advice.</p>
      </div>
    </Phone>
  );
}

function RenewScreen() {
  return (
    <Phone image={P('billboard')} eyebrow="Tamu Bakery · Instagram reels" title="14 days left." step="Reminder">
      <Frost>
        <p className="text-sm leading-relaxed text-body">Your licence to use two creators’ reels ends on <b className="text-ink">14 January 2027</b>. After that the reels come down, or you renew.</p>
        <div className="mt-3"><Row k="Reels" v="3 on Instagram, 1 paid advert" /><Row k="Creators" v="Zawadi T. and Kevo M." /><Row k="Last fee" v="KES 20,000 each" /></div>
      </Frost>
      <Frost className="border border-accent/40">
        <PanelTitle>Renew for 6 more months</PanelTitle>
        <p className="mt-2 text-sm leading-relaxed text-soft">KES 22,000 each, 110% of the last fee. Both creators sign; you pay them directly.</p>
        <Btn className="mt-5 w-full !py-3.5">Ask both creators to renew</Btn>
      </Frost>
      <Frost>
        <PanelTitle>Or take the reels down</PanelTitle>
        <p className="mt-2 text-sm leading-relaxed text-soft">Confirm by 14 January and the creators are told.</p>
        <Btn variant="glass" className="mt-5 w-full !py-3.5">Confirm they have come down</Btn>
      </Frost>
    </Phone>
  );
}

function DayScreen() {
  const m = (n) => new Date(Date.now() + n * 60000);
  return (
    <Phone image={P('beach')} eyebrow="Saturday 3 January · Diani" title="Shoot day." step="Coastal Linen">
      <div className="buni-companion">
        <CompanionPage
          nowNext={<NowNext items={[{ title: 'Hair and make-up', start: m(-120), end: m(-60), location: 'Villa 2' }, { title: 'Look 2: linen shirts', start: m(-20), end: m(40), location: 'Beach terrace' }, { title: 'Look 3: evening wear', start: m(55), end: m(115), location: 'Pool deck' }]} notice="Light is best before 11:30" />}
          tasks={<TaskList tasks={[{ id: 1, label: 'Sign your release', done: true }, { id: 2, label: 'Confirm your M-Pesa number', description: 'The brand pays you directly', steps: 1, onClick: () => {} }, { id: 3, label: 'Rate this job', description: 'After the shoot', steps: 1, onClick: () => {} }]} />}
          notices={<Notices notices={[{ id: 'n1', title: 'Contact on set: the photographer, 07** *** 902', at: 'Today, 08:00' }, { id: 'n2', title: 'Lunch at 13:00 by the pool', at: 'Today, 08:05' }]} />}
        />
      </div>
    </Phone>
  );
}

/* ---------- public licence check ---------- */

function VerifyScreen() {
  return (
    <SiteLayout overlay cta={false}>
      <LiveHero image={P('billboard')}>
        <Container><div className="flex min-h-[100svh] flex-col justify-end pb-16 pt-36">
          <Reveal now y={10}><Eyebrow>Licence MKR-27-0412</Eyebrow></Reveal>
          <h1 className={`mt-5 max-w-6xl ${TITLE_XL} text-ink`}><BlurWords text="Valid until" /><br /><span className="text-accent"><BlurWords text="30 June 2027." delay={0.3} /></span></h1>
          <Reveal now delay={0.5}><p className="mt-8 max-w-xl text-lg leading-relaxed text-body">A media house, platform or printer can check here before running the work. No personal details are shown.</p></Reveal>
        </div></Container>
      </LiveHero>
      <Section className="-mt-8">
        <Frost className="frost-strong mx-auto max-w-4xl">
          <div className="mb-4 flex items-center gap-3"><ShieldCheck className="h-7 w-7 text-[#9cd4ae]" aria-hidden="true" /><PanelTitle>Coastal Linen may publish this work</PanelTitle></div>
          <Row k="Work" v="24 photos from the summer lookbook shoot, 3 January 2027" />
          <Row k="Allowed" v="Instagram, TikTok and coastallinen.co.ke, including paid adverts" />
          <Row k="Not allowed" v="Billboards, print and TV" />
          <Row k="People" v="2 models, both signed. No AI copies." />
          <Row k="Issued by" v="[Advocate's practice], template 1.2" />
          <div className="mt-6 flex flex-wrap gap-3">
            <Btn><Upload className="h-4 w-4" aria-hidden="true" />Check a photo or video</Btn>
            <Btn variant="glass"><AlertTriangle className="h-4 w-4" aria-hidden="true" />Report misuse</Btn>
          </div>
        </Frost>
      </Section>
    </SiteLayout>
  );
}

/* ---------- prototype menu ---------- */

const SCREENS = [
  ['/', 'Home page for creatives'], ['/app', 'Your work (signed in)'], ['/app/jobs/coastal-linen', 'One job, one licence'],
  ['/sign', 'Signing on a phone'], ['/check', 'Checking a brand contract'], ['/renew', 'Renew or take down'], ['/day', 'Shoot day'],
  ['/app/practice', 'Practice review'], ['/verify', 'Checking a licence'],
];
function ProtoMenu() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  if (new URLSearchParams(window.location.search).get('shot')) return null;
  return (
    <div className="fixed left-4 bottom-4 z-[80]">
      {open && (
        <nav aria-label="Prototype screens" className="frost frost-strong mb-2 w-72 rounded-2xl p-2">
          {SCREENS.map(([to, label], i) => (
            <Link key={to} to={to} onClick={() => setOpen(false)} className={`flex gap-3 rounded-xl px-3 py-2 text-sm ${pathname === to ? 'bg-white/15 text-ink' : 'text-body hover:bg-white/10'}`}>
              <span className="text-accent font-semibold w-5">{String(i + 1).padStart(2, '0')}</span>{label}
            </Link>
          ))}
        </nav>
      )}
      <button type="button" onClick={() => setOpen(!open)} className="okjt-pill okjt-pill-light inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold">
        {open ? <X className="w-4 h-4" aria-hidden="true" /> : <LayoutGrid className="w-4 h-4" aria-hidden="true" />}Prototype screens
      </button>
    </div>
  );
}

export default function Screens() {
  return (
    <SiteProvider site={site}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/app" element={<HomeScreen />} />
        <Route path="/app/jobs/coastal-linen" element={<JobScreen />} />
        <Route path="/app/practice" element={<PracticeScreen />} />
        <Route path="/app/*" element={<HomeScreen />} />
        <Route path="/sign" element={<SignScreen />} />
        <Route path="/check" element={<CheckScreen />} />
        <Route path="/renew" element={<RenewScreen />} />
        <Route path="/day" element={<DayScreen />} />
        <Route path="/verify" element={<VerifyScreen />} />
      </Routes>
      <ProtoMenu />
    </SiteProvider>
  );
}
