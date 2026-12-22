/**
 * The pieces every Mkreativity page is built from, as in the approved
 * prototype (handoff/prototype/src/Screens.jsx). Styles come from ui.js.
 */
import { Badge, labelCase } from '@okjt/ui';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Container, Eyebrow, SiteLayout, SiteProvider } from '@okjt/site';
import { AdminFloatingToolbar, useAuth } from '@okjt/dashboard';
import { site } from '../site.config';
import { BlurWords, CountUp, HugeCard, LiveHero, Reveal, useStill } from '../motion.jsx';
import { TITLE_XL, TITLE_APP, HERO_BOX, HERO_LEAD, RADIUS, PANEL_TITLE, BTN, STAT_NUM, STAT_LABEL, PHONE_TITLE, CARD_PHOTO, CARD_SHADE, CARD_META } from '../ui.js';

/* A status tag: the kit's badge (outline, a small line for the status), dark enough to read over a photo. */
export function Pill({ tone = 'info', children }) {
  // The kit reads "1 of 4 signed" as starting at "of", and gives it a capital.
  const text = typeof children === 'string' ? <>{labelCase(children).replace(/^(\d+) Of /, '$1 of ')}</> : children;
  return <Badge tone={tone} className="shrink-0 !bg-[#140f09]/80 backdrop-blur">{text}</Badge>;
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

/* Top of a page: eyebrow, the one big title, a line, actions and the numbers.
   `compact` on the signed-in pages, where the work under it matters more. */
export function PageTop({ eyebrow, title, lead, actions, stats, compact = false }) {
  return (
    <Container as="section" className={compact ? 'pb-10 pt-28 sm:pt-32' : 'pb-14 pt-36 sm:pt-40'}>
      <Reveal now y={10}><Eyebrow>{eyebrow}</Eyebrow></Reveal>
      <h1 className={`${compact ? `mt-3 ${TITLE_APP}` : `mt-5 ${TITLE_XL}`} max-w-6xl text-ink`}><BlurWords text={title} /></h1>
      <div className={`grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end ${compact ? 'mt-5' : 'mt-10'}`}>
        <Reveal now delay={0.4}>
          {lead && <p className={`max-w-xl leading-relaxed text-body ${compact ? '' : 'text-lg'}`}>{lead}</p>}
          {actions && <div className={`flex flex-wrap gap-3 ${compact ? 'mt-5' : 'mt-7'}`}>{actions}</div>}
        </Reveal>
        {stats && <Reveal now delay={0.6}><StatRow stats={stats} /></Reveal>}
      </div>
    </Container>
  );
}

/*
 * What someone can do, once: buttons on a laptop, the floating bar on a
 * phone. Actions: { id, label, icon, onClick, main (the filled one), hidden }.
 */
export function Actions({ actions, className = '' }) {
  const shown = actions.filter((a) => !a.hidden);
  if (!shown.length) return null;
  return (
    <div className={`hidden flex-wrap gap-3 sm:flex ${className}`}>
      {shown.map(({ id, label, icon: Icon, onClick, main }) => (
        <Btn key={id} variant={main ? 'light' : 'glass'} onClick={onClick}>{Icon && <Icon className="h-4 w-4" aria-hidden="true" />}{labelCase(label)}</Btn>
      ))}
    </div>
  );
}
export function PhoneActions({ actions }) {
  return <AdminFloatingToolbar wrapperClassName="sm:hidden" actions={actions.map(({ main, ...a }) => ({ ...a, variant: main ? 'secondary' : undefined }))} />;
}

/* The card on the right of a two-sided row (ShowcaseTabs): a photo with the name and status, what's inside, and the actions. */
export function ShowcaseCard({ image, meta, title, tag, children, actions }) {
  return (
    <div className="space-y-5">
      <div className={`relative h-48 overflow-hidden sm:h-56 ${RADIUS}`}>
        <div className={`${CARD_PHOTO} inset-0`} style={{ backgroundImage: `url(${image})` }} aria-hidden="true" />
        <div className={CARD_SHADE} aria-hidden="true" />
        <div className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-black/60 to-transparent" aria-hidden="true" />
        <div className="absolute inset-x-5 top-5 flex items-center justify-between gap-3">
          <p className={CARD_META}>{meta}</p>
          {tag}
        </div>
        <h2 className={`absolute inset-x-5 bottom-5 ${PHONE_TITLE}`}>{title}</h2>
      </div>
      {children}
      {actions && <Actions actions={actions} />}
    </div>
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

/* Links to the parts of a long page: a row along the top on a phone, down the
   left on a laptop. The page keeps every part in view, so nothing is missed. */
function PartLinks({ parts }) {
  const [active, setActive] = useState(parts[0].id);
  const ids = parts.map((p) => p.id).join('|');
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const watch = new IntersectionObserver((seen) => {
      const top = seen.filter((e) => e.isIntersecting)[0];
      if (top) setActive(top.target.id);
    }, { rootMargin: '-20% 0px -65% 0px' });
    ids.split('|').forEach((id) => { const el = document.getElementById(id); if (el) watch.observe(el); });
    return () => watch.disconnect();
  }, [ids]);
  return (
    <nav aria-label="Parts of this page" className="frost sticky top-16 z-10 flex gap-1 overflow-x-auto rounded-full p-1.5 [scrollbar-width:none] lg:static lg:flex-col lg:rounded-[1.75rem] lg:p-4">
      {parts.map((p) => (
        <a key={p.id} href={`#${p.id}`} onClick={() => setActive(p.id)} aria-current={active === p.id ? 'true' : undefined}
          className={`shrink-0 whitespace-nowrap rounded-full px-4 py-2 text-sm transition-colors lg:rounded-none lg:border-l-2 lg:py-2.5 ${active === p.id ? 'bg-[#f3ead5] font-semibold text-[#1d160d] lg:border-accent lg:bg-transparent lg:text-ink' : 'text-body hover:text-ink lg:border-white/15'}`}>
          {labelCase(p.label)}
        </a>
      ))}
    </nav>
  );
}

/*
 * Phone pages (signing, shoot day...): a huge photo card, then glass panels.
 * `parts` ({ id, label, content }): a long page's parts, with links to them;
 * on a laptop the card and the links stay on the left, the parts on the right.
 * `brand` (a job's link on Pro and Studio): the brand's logo or name at the
 * top, its colour as a thin line under it (Studio), and "Made with
 * Mkreativity" kept at the foot.
 */
export function Phone({ image, eyebrow, title, step, brand, parts = [], children }) {
  const two = parts.length > 1;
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
      <main className={`mx-auto flex max-w-md flex-col gap-3 px-3 pb-10 ${two ? 'lg:grid lg:max-w-5xl lg:grid-cols-[21rem_minmax(0,1fr)] lg:items-start lg:gap-5' : ''}`}>
        <div className={two ? 'contents lg:sticky lg:top-20 lg:block lg:space-y-3' : 'contents'}>
          <HugeCard image={image} meta={[eyebrow]} title={title} titleClass={PHONE_TITLE} as="h1" className={`!h-[62svh] ${two ? 'lg:!h-[46svh]' : ''}`} />
          {two && <PartLinks parts={parts} />}
        </div>
        <div className="space-y-3">
          {children}
          {parts.map((p) => <section key={p.id} id={p.id} className="scroll-mt-32 space-y-3 lg:scroll-mt-20">{p.content}</section>)}
          {brand && (
            <Link to="/" className="flex items-center justify-center gap-2 pt-4 text-xs text-muted">
              Made with <img src="/brand/logo-light.svg" alt="Mkreativity" className="h-3.5" />
            </Link>
          )}
        </div>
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
