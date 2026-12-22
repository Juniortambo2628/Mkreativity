/**
 * The pieces every Mkreativity page is built from, as in the approved
 * prototype (handoff/prototype/src/Screens.jsx). Styles come from ui.js.
 */
import { labelCase } from '@okjt/ui';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Container, Eyebrow, SiteLayout, SiteProvider } from '@okjt/site';
import { useAuth } from '@okjt/dashboard';
import { site } from '../site.config';
import { BlurWords, CountUp, HugeCard, LiveHero, Reveal, useStill } from '../motion.jsx';
import { TITLE_XL, HERO_BOX, HERO_LEAD, RADIUS, PANEL_TITLE, TAG, BTN, STAT_NUM, STAT_LABEL, PHONE_TITLE } from '../ui.js';

const tones = {
  ok: 'bg-[#1f3a2c]/85 text-[#b9e2c6]',
  wait: 'bg-[#3a2c12]/85 text-[#f3d9a0]',
  risk: 'bg-[#401c14]/85 text-[#f6b8a8]',
  info: 'bg-surface text-ink',
};

/* A status tag: the kit Chip's shape, coloured by what it means. */
export function Pill({ tone = 'info', children }) {
  return <span className={`${TAG} backdrop-blur ${tones[tone]}`}>{children}</span>;
}

export function Frost({ className = '', children }) {
  return <div className={`frost ${RADIUS} p-5 sm:p-7 ${className}`}>{children}</div>;
}

export function PanelTitle({ children, className = '' }) {
  return <p className={`${PANEL_TITLE} ${className}`}>{children}</p>;
}

export function Btn({ variant = 'light', className = '', children, ...rest }) {
  return <button type="button" className={`${BTN} okjt-pill-${variant} ${className}`} {...rest}>{typeof children === 'string' ? labelCase(children) : children}</button>;
}

/* A field on a phone page: the prototype's code box, with its label and any error (as="textarea" for a longer answer). */
export function Field({ id, label, error, hint, as: Tag = 'input', className = '', ...rest }) {
  return (
    <div>
      <label htmlFor={id} className={`block ${PANEL_TITLE}`}>{label}</label>
      <Tag id={id} aria-invalid={error ? 'true' : undefined} aria-describedby={error ? `${id}-error` : undefined}
        className={`mt-4 w-full rounded-2xl border border-white/20 bg-black/30 px-4 py-3 text-lg text-ink ${className}`} {...rest} />
      {error && <p id={`${id}-error`} className="mt-2 text-sm text-[#f6b8a8]">{error}</p>}
      {hint && <p className="mt-2 text-xs text-muted">{hint}</p>}
    </div>
  );
}

/* A tick box on a phone page. */
export function Tick({ id, label, error, ...rest }) {
  return (
    <div>
      <label htmlFor={id} className="flex items-start gap-3 text-sm leading-relaxed text-body">
        <input id={id} type="checkbox" className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-accent)]" aria-invalid={error ? 'true' : undefined} {...rest} />
        <span>{label}</span>
      </label>
      {error && <p className="mt-2 text-sm text-[#f6b8a8]">{error}</p>}
    </div>
  );
}

export function Row({ k, v }) {
  return (
    <div className="grid grid-cols-[8.5rem_1fr] gap-4 border-b border-white/10 py-3 text-sm last:border-0">
      <span className="text-muted">{k}</span><span className="text-ink">{v}</span>
    </div>
  );
}

/* The row of big numbers under a title: the home page hero uses the same one. */
export function StatRow({ stats }) {
  // Up to three numbers share one row on a phone, their words wrapping under them.
  const row = stats.length <= 3 ? 'grid grid-flow-col auto-cols-fr sm:flex' : 'flex';
  return (
    <div className={`${row} flex-wrap divide-x divide-white/15`}>
      {stats.map(([n, pre, l, suf = '']) => (
        <div key={l} className="px-4 py-1 first:pl-0 sm:px-7">
          <p className={STAT_NUM}>{typeof n === 'number' ? <CountUp to={n} prefix={pre} suffix={suf} /> : n}</p>
          <p className={STAT_LABEL}>{l}</p>
        </div>
      ))}
    </div>
  );
}

/* The photo hero of a landing page (how it works, models, creators,
   organisers and brands): the home page's hero, with its own title. */
export function LandingHero({ image, eyebrow, title, accent, lead, actions, stats }) {
  return (
    <LiveHero image={image}>
      <Container>
        <div className={HERO_BOX}>
          <Reveal now y={10}><Eyebrow>{eyebrow}</Eyebrow></Reveal>
          <h1 className={`mt-3 max-w-6xl sm:mt-5 ${TITLE_XL} text-ink`}>
            <BlurWords text={title} />
            {accent && <span className="block text-accent"><BlurWords text={accent} delay={0.35} /></span>}
          </h1>
          <div className="mt-5 grid gap-5 sm:mt-10 sm:gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
            <Reveal now delay={0.6}>
              <p className={HERO_LEAD}>{lead}</p>
              <div className="mt-5 flex flex-wrap gap-3 sm:mt-7">{actions}</div>
            </Reveal>
            {stats && <Reveal now delay={0.8}><StatRow stats={stats} /></Reveal>}
          </div>
        </div>
      </Container>
    </LiveHero>
  );
}

/* Top of a page: eyebrow, the one big title, a line, actions and the numbers. */
export function PageTop({ eyebrow, title, lead, actions, stats }) {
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

export function Section({ eyebrow, children, className = '' }) {
  return (
    <section className={`px-3 pb-20 sm:px-4 ${className}`}>
      {eyebrow && <div className="mb-6 px-3 sm:px-6"><Eyebrow>{eyebrow}</Eyebrow></div>}
      {children}
    </section>
  );
}

/* The signed-in pages (your work, one job): the site's layout, with your own links and your name. */
export function AppPage({ image, children }) {
  const { user } = useAuth();
  const app = {
    ...site,
    nav: [{ to: '/', label: 'Home' }, { to: '/jobs', label: 'Your Work' }, { to: '/check', label: 'Check a Contract' }],
    useAccount: () => ({ signedIn: true }),
    accountLinks: { ...site.accountLinks, home: { to: '/jobs', label: user?.name || 'Your Work' } },
  };
  return (
    <SiteProvider site={app}>
      <SiteLayout overlay cta={false}>
        <div className="buni-bg" style={{ backgroundImage: `url(${image})` }} />
        <div className="relative">{children}</div>
      </SiteLayout>
    </SiteProvider>
  );
}

/*
 * Phone pages (signing, shoot day...): a huge photo card, then glass panels.
 * `brand` (a job's link on Pro and Studio): the brand's logo or name at the
 * top, its colour as a thin line under it (Studio), and "Made with
 * Mkreativity" kept at the foot.
 */
export function Phone({ image, eyebrow, title, step, brand, children }) {
  return (
    <div className="okjt-site min-h-screen text-body">
      <div className="buni-bg" style={{ backgroundImage: `url(${image})` }} />
      <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 px-4">
        {brand ? (
          <span className="flex min-w-0 flex-col gap-1.5">
            {brand.logo_url
              ? <img src={brand.logo_url} alt={brand.name || 'The brand running this job'} className="h-7 max-w-[11rem] object-contain object-left" />
              : <span className={`${PANEL_TITLE} truncate`}>{brand.name}</span>}
            {brand.accent && <span aria-hidden="true" className="h-0.5 w-10 rounded-full" style={{ backgroundColor: brand.accent }} />}
          </span>
        ) : <Link to="/"><img src="/brand/logo-light.svg" alt="Mkreativity" className="h-5" /></Link>}
        <span className="frost shrink-0 rounded-full px-4 py-1.5 text-xs text-ink">{step}</span>
      </header>
      <main className="mx-auto max-w-md space-y-3 px-3 pb-10">
        <HugeCard image={image} meta={[eyebrow]} title={title} titleClass={PHONE_TITLE} as="h1" className="!h-[62svh]" />
        {children}
        {brand && (
          <Link to="/" className="flex items-center justify-center gap-2 pt-4 text-xs text-muted">
            Made with <img src="/brand/logo-light.svg" alt="Mkreativity" className="h-3.5" />
          </Link>
        )}
      </main>
    </div>
  );
}

/*
 * A job's mood board on the public look (the job's link, your job page):
 * photos with their captions, and links to boards or references.
 * `photoUrl(item)` gives each photo's address.
 */
export function MoodGrid({ items, photoUrl }) {
  return (
    <ul className="grid grid-cols-2 gap-3">
      {items.map((m) => (
        <li key={m.id} className={m.has_photo ? '' : 'col-span-2'}>
          {m.has_photo ? (
            <figure>
              <img src={photoUrl(m)} alt={m.caption || 'From the mood board'} loading="lazy" className={`aspect-[4/5] w-full object-cover ${RADIUS}`} />
              {(m.caption || m.link) && (
                <figcaption className="mt-2 text-xs leading-relaxed text-soft">
                  {m.caption}
                  {m.link && <> {m.caption ? '· ' : ''}<a href={m.link} target="_blank" rel="noopener noreferrer" className="text-accent underline underline-offset-4">Open</a></>}
                </figcaption>
              )}
            </figure>
          ) : (
            <a href={m.link} target="_blank" rel="noopener noreferrer" className="flex items-center justify-between gap-3 border-b border-white/10 py-3 text-sm">
              <span className="min-w-0 text-ink">{m.caption || new URL(m.link).hostname}</span>
              <span className="shrink-0 text-accent underline underline-offset-4">Open</span>
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

/* A soft light that follows the pointer on the home page. */
export function CursorLight() {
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
