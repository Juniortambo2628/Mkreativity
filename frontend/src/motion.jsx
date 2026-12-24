import { Fragment, useEffect, useRef, useState } from 'react';
import { Eyebrow, Chip } from '@okjt/site';
import { TITLE_XL, CARD, CARD_W, CARD_PHOTO, CARD_SHADE, CARD_META, CARD_TITLE, CARD_TEXT, CARD_PAD, CARD_TOP, GUTTER, BTN } from './ui.js';
import { motion, useScroll, useTransform, useSpring, useReducedMotion, useInView, animate, useMotionValue } from 'framer-motion';

/* Still mode: screenshots (?shot=1) and people who ask for less motion get the final state. */
export const SHOT = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('shot');
export function useStill() {
  const reduce = useReducedMotion();
  return SHOT || !!reduce;
}

const ease = [0.22, 1, 0.36, 1];

/* Rises and sharpens into place when scrolled into view. */
export function Reveal({ children, delay = 0, y = 40, className = '', as = 'div', now = false }) {
  const still = useStill();
  const M = motion[as];
  if (still) { const T = as; return <T className={className}>{children}</T>; }
  return (
    <M className={className}
      initial={{ opacity: 0, y, filter: 'blur(10px)' }}
      {...(now ? { animate: { opacity: 1, y: 0, filter: 'blur(0px)' } } : { whileInView: { opacity: 1, y: 0, filter: 'blur(0px)' }, viewport: { once: true, margin: '-10% 0px' } })}
      transition={{ duration: 0.9, delay, ease }}>
      {children}
    </M>
  );
}

/* Headline that comes into focus word by word. */
export function BlurWords({ text, className = '', delay = 0, stagger = 0.06 }) {
  const still = useStill();
  const words = text.split(' ');
  return (
    <span className={className}>
      {words.map((w, i) => (
        <motion.span key={i} className="inline-block whitespace-pre"
          initial={still ? false : { opacity: 0, filter: 'blur(14px)', y: '0.25em' }}
          animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
          transition={{ duration: 1.1, delay: delay + i * stagger, ease }}>
          {w}{i < words.length - 1 ? ' ' : ''}
        </motion.span>
      ))}
    </span>
  );
}

/* Number that counts up once it is on screen. */
export function CountUp({ to, prefix = '', suffix = '', duration = 1.6 }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true });
  const still = useStill();
  const [v, setV] = useState(still ? to : 0);
  useEffect(() => {
    if (!inView || still) return;
    const c = animate(0, to, { duration, ease, onUpdate: (x) => setV(Math.round(x)) });
    return () => c.stop();
  }, [inView, still, to, duration]);
  return <span ref={ref}>{prefix}{v.toLocaleString('en-KE')}{suffix}</span>;
}

/* Card that tilts toward the pointer, with a light that follows it. */
export function Tilt({ children, className = '', max = 6 }) {
  const still = useStill();
  const ref = useRef(null);
  const rx = useSpring(0, { stiffness: 150, damping: 18 });
  const ry = useSpring(0, { stiffness: 150, damping: 18 });
  function move(e) {
    if (still) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
    ry.set((px - 0.5) * max * 2); rx.set(-(py - 0.5) * max * 2);
    ref.current.style.setProperty('--mx', `${px * 100}%`);
    ref.current.style.setProperty('--my', `${py * 100}%`);
  }
  function leave() { rx.set(0); ry.set(0); }
  return (
    <motion.div ref={ref} onPointerMove={move} onPointerLeave={leave}
      style={{ rotateX: rx, rotateY: ry, transformPerspective: 1100 }}
      className={`buni-tilt ${className}`}>
      {children}
    </motion.div>
  );
}

/* Full-screen hero: slow push-in on the photo, pointer parallax, a softbox glow that breathes and a camera flash now and then. */
export function LiveHero({ image, children }) {
  const still = useStill();
  const ref = useRef(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start start', 'end start'] });
  const scale = useTransform(scrollYProgress, [0, 1], [1.05, 1.25]);
  const fade = useTransform(scrollYProgress, [0, 0.8], [1, 0.2]);
  const mx = useSpring(useMotionValue(0), { stiffness: 40, damping: 15 });
  const my = useSpring(useMotionValue(0), { stiffness: 40, damping: 15 });
  function move(e) {
    if (still) return;
    mx.set((e.clientX / window.innerWidth - 0.5) * -24);
    my.set((e.clientY / window.innerHeight - 0.5) * -16);
  }
  return (
    <section ref={ref} onPointerMove={move} className="relative min-h-[100svh] overflow-hidden isolate">
      <motion.div className="absolute inset-[-4%] -z-20 bg-cover bg-center"
        style={{ backgroundImage: `url(${image})`, scale: still ? 1.05 : scale, x: mx, y: my }} />
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(120%_90%_at_20%_40%,transparent_0%,rgba(7,5,4,.55)_55%,rgba(7,5,4,.92)_100%)]" />
      <div className="absolute inset-x-0 bottom-0 h-56 -z-10 bg-gradient-to-b from-transparent to-[#070504]" />
      <div className={`buni-softbox -z-10 ${still ? '' : 'is-live'}`} />
      {!still && <div className="buni-flash -z-10" />}
      <motion.div style={{ opacity: still ? 1 : fade }} className="relative">{children}</motion.div>
    </section>
  );
}

/* Stagger children into view: used on the signed-in screens. */
export function Stagger({ children, className = '' }) {
  const still = useStill();
  return (
    <motion.div className={className} initial={still ? false : 'h'} whileInView="s" viewport={{ once: true }}
      variants={{ h: {}, s: { transition: { staggerChildren: 0.08 } } }}>
      {children}
    </motion.div>
  );
}
export function StaggerItem({ children, className = '' }) {
  return (
    <motion.div className={className}
      variants={{ h: { opacity: 0, y: 30, filter: 'blur(8px)' }, s: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.8, ease } } }}>
      {children}
    </motion.div>
  );
}

/* ---------- Huge cards and huge type (all from ui.js) ---------- */

function useProgress(ref, offset = ['start start', 'end end']) {
  return useScroll({ target: ref, offset }).scrollYProgress;
}

/* The one huge card. Every section below uses it. `more` ({ label, about, onClick }) opens a dialog about it. */
export function HugeCard({ image, n, meta = [], title, titleClass = CARD_TITLE, text, children, photoStyle, className = '', as: T = 'p', top, style, more }) {
  return (
    <div className={`${CARD} ${className}`} style={style}>
      <motion.div className={`${CARD_PHOTO} inset-[-6%]`} style={{ backgroundImage: `url(${image})`, ...photoStyle }} />
      <div className={CARD_SHADE} />
      <div className={`${CARD_TOP} ${CARD_META} items-center`}>{n !== undefined && <span>{String(n).padStart(2, '0')}</span>}{meta.map((m) => <span key={m}>{m}</span>)}{top && <span className="ml-auto">{top}</span>}</div>
      <div className={CARD_PAD}>
        <T className={titleClass}>{title}</T>
        {text && <p className={CARD_TEXT}>{text}</p>}
        {children}
        {more && <button type="button" aria-haspopup="dialog" aria-label={`${more.label}: ${more.about}`} onClick={more.onClick} className={`${BTN} okjt-pill-glass mt-5`}>{more.label}</button>}
      </div>
    </div>
  );
}

/* Section heading: the kit's eyebrow over a title in the one big style. */
export function SectionTitle({ eyebrow, children, className = '', center = false }) {
  return (
    <div className={`${center ? 'text-center' : ''} ${className}`}>
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className={`mt-4 ${TITLE_XL} text-ink`}>{children}</h2>
    </div>
  );
}

/* A deck of huge cards turning in 3D in front of one giant line of text. */
export function CardDeck({ line, cards, eyebrow }) {
  const still = useStill();
  const ref = useRef(null);
  const p = useProgress(ref);
  const n = cards.length;
  const rot = useTransform(p, [0.08, 0.92], [0, n - 1]);
  const tx = useTransform(p, [0, 1], ['8%', '-62%']);
  const [active, setActive] = useState(0);
  useEffect(() => rot.on('change', (v) => setActive(Math.round(v))), [rot]);
  const card = (c, i) => <HugeCard image={c.image} n={i + 1} meta={[c.tag]} title={c.title} text={c.text} more={c.more} />;
  if (still) {
    return (
      <div className="py-24">
        <div className={`${GUTTER} text-center`}><Eyebrow>{eyebrow}</Eyebrow></div>
        <p className="mt-6 overflow-hidden whitespace-nowrap text-center font-display text-[17vw] font-light leading-none tracking-[-0.05em] text-ink">{line}</p>
        <div className="mt-10 grid gap-4 px-3 sm:grid-cols-2 sm:px-4">{cards.map((c, i) => <div key={c.title}>{card(c, i)}</div>)}</div>
      </div>
    );
  }
  return (
    <div ref={ref} className="relative" style={{ height: `${n * 85 + 60}vh` }}>
      <div className="sticky top-0 flex h-[100svh] items-center overflow-hidden">
        <motion.p style={{ x: tx }} className="absolute left-0 top-1/2 z-0 -translate-y-1/2 whitespace-nowrap font-display text-[17vw] font-light leading-none tracking-[-0.05em] text-ink">{line}</motion.p>
        <div className="absolute inset-0 z-10 flex items-center justify-center" style={{ perspective: '1800px' }}>
          {cards.map((c, i) => <DeckLayer key={c.title} i={i} rot={rot}>{card(c, i)}</DeckLayer>)}
        </div>
        <div className="absolute bottom-[3vh] left-1/2 z-20 flex -translate-x-1/2 items-center gap-4 whitespace-nowrap">
          <Eyebrow>{eyebrow}</Eyebrow>
          <span className="flex gap-2">{cards.map((c, i) => <span key={c.title} className={`h-1.5 rounded-full transition-all duration-500 ${i === active ? 'w-8 bg-accent' : 'w-1.5 bg-white/30'}`} />)}</span>
        </div>
      </div>
    </div>
  );
}
function DeckLayer({ i, rot, children }) {
  const ang = useTransform(rot, (v) => (i - v) * 42);
  const tr = useTransform(ang, (a) => `translateX(${Math.sin((a * Math.PI) / 180) * 42}vw) translateZ(${(Math.cos((a * Math.PI) / 180) - 1) * 30}vw) rotateY(${a}deg)`);
  const op = useTransform(ang, (a) => (Math.abs(a) > 100 ? 0 : 1 - Math.max(0, Math.abs(a) - 50) / 50));
  const z = useTransform(ang, (a) => 100 - Math.round(Math.abs(a)));
  // A card turned away can't be tabbed to.
  const seen = useTransform(ang, (a) => (Math.abs(a) > 100 ? 'hidden' : 'visible'));
  return <motion.div style={{ transform: tr, opacity: op, zIndex: z, visibility: seen }} className={`absolute ${CARD_W} [backface-visibility:hidden]`}>{children}</motion.div>;
}

/* Huge cards that slide sideways as you scroll down: the reference. */
export function CardRail({ title, items }) {
  const still = useStill();
  const ref = useRef(null);
  const track = useRef(null);
  const [dist, setDist] = useState(0);
  useEffect(() => {
    const m = () => track.current && setDist(track.current.scrollWidth - window.innerWidth);
    m(); window.addEventListener('resize', m); return () => window.removeEventListener('resize', m);
  }, []);
  const p = useProgress(ref);
  const x = useTransform(p, [0, 1], [0, -dist]);
  const bx = useTransform(p, [0, 1], ['30%', '70%']);
  const inner = (
    <div ref={track} className="flex w-max items-stretch gap-4 px-3 sm:px-4">
      <div className={`flex w-[min(80vw,34rem)] shrink-0 flex-col justify-end pb-6 ${GUTTER} !pl-3 sm:!pl-6`}>
        <SectionTitle eyebrow={title[0]}>{title[1]}</SectionTitle>
      </div>
      {items.map((it, i) => (
        <div key={it.title} className={`${CARD_W} shrink-0`}>
          <HugeCard image={it.image} n={i + 1} meta={[it.who, it.when]} title={it.title} text={it.text} more={it.more} photoStyle={still ? {} : { backgroundPositionX: bx }} />
        </div>
      ))}
      <div className="w-[6vw] shrink-0" />
    </div>
  );
  if (still) return <div className="overflow-hidden py-20">{inner}</div>;
  return (
    <div ref={ref} className="relative" style={{ height: `${items.length * 60 + 100}vh` }}>
      <div className="sticky top-0 flex h-[100svh] items-center overflow-hidden pt-16">
        <motion.div style={{ x }}>{inner}</motion.div>
      </div>
    </div>
  );
}

/* Pictures flying out of the dark toward you while the line holds still. */
export function FlyThrough({ images, children }) {
  const still = useStill();
  const ref = useRef(null);
  const p = useProgress(ref);
  const textOp = useTransform(p, [0.05, 0.25, 0.85, 1], [0, 1, 1, 0.6]);
  const spots = [[-30, -22], [28, -26], [-36, 18], [34, 20], [-8, -34], [10, 30], [-22, 2], [24, -4], [0, 26]];
  if (still) {
    return (
      <div className="relative flex min-h-[80vh] items-center justify-center overflow-hidden py-24">
        {images.slice(0, 6).map((im, i) => (
          <div key={i} className="absolute aspect-[4/5] w-[14vw] rounded-[1.75rem] bg-cover bg-center opacity-60" style={{ backgroundImage: `url(${im})`, left: `${50 + spots[i][0]}%`, top: `${50 + spots[i][1]}%`, transform: 'translate(-50%,-50%)' }} />
        ))}
        <div className="relative z-10 px-6 text-center">{children}</div>
      </div>
    );
  }
  return (
    <div ref={ref} className="relative h-[320vh]">
      <div className="sticky top-0 flex h-[100svh] items-center justify-center overflow-hidden">
        <div className="absolute inset-0 z-0" style={{ perspective: '900px' }}>
          {images.map((im, i) => <FlyImage key={i} im={im} i={i} n={images.length} p={p} spot={spots[i % spots.length]} />)}
        </div>
        <motion.div style={{ opacity: textOp }} className="relative z-20 px-6 text-center [text-shadow:0_6px_40px_rgba(7,5,4,.9)]">{children}</motion.div>
      </div>
    </div>
  );
}
function FlyImage({ im, i, n, p, spot }) {
  const start = (i / n) * 0.6;
  const z = useTransform(p, [start, start + 0.38], [-1400, 700]);
  const op = useTransform(p, [start, start + 0.08, start + 0.3, start + 0.38], [0, 1, 1, 0]);
  return (
    <motion.div style={{ z, opacity: op, left: `${50 + spot[0]}%`, top: `${50 + spot[1]}%`, backgroundImage: `url(${im})` }}
      className="absolute aspect-[4/5] w-[16vw] min-w-[140px] -translate-x-1/2 -translate-y-1/2 rounded-[1.75rem] bg-cover bg-center shadow-[0_40px_80px_-30px_#000]" />
  );
}

/* A card that starts tilted in 3D and straightens out until it fills the screen. */
export function ExpandCard({ image, children }) {
  const still = useStill();
  const ref = useRef(null);
  const p = useProgress(ref, ['start end', 'end end']);
  const rx = useTransform(p, [0, 0.7], [28, 0]);
  const rz = useTransform(p, [0, 0.7], [-10, 0]);
  const w = useTransform(p, [0.1, 0.8], ['62vw', '100vw']);
  const h = useTransform(p, [0.1, 0.8], ['62vh', '100vh']);
  const r = useTransform(p, [0.5, 0.85], [28, 0]);
  const inner = (
    <>
      <div className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `url(${image})` }} />
      <div className="absolute inset-0 bg-[radial-gradient(80%_70%_at_30%_60%,rgba(7,5,4,.25),rgba(7,5,4,.85))]" />
      <div className={`relative flex h-full flex-col justify-center ${GUTTER}`}>{children}</div>
    </>
  );
  if (still) return <div className="relative h-[100vh] overflow-hidden">{inner}</div>;
  return (
    <div ref={ref} className="relative h-[200vh]">
      <div className="sticky top-0 flex h-[100svh] items-center justify-center overflow-hidden" style={{ perspective: '1400px' }}>
        <motion.div style={{ width: w, height: h, rotateX: rx, rotateZ: rz, borderRadius: r }} className="relative overflow-hidden shadow-[0_80px_160px_-60px_#000]">
          {inner}
        </motion.div>
      </div>
    </div>
  );
}

/* Huge cards that pin and stack on top of each other as you scroll. */
const STRIP = 56; // px of each waiting card left showing, as a tab

export function StackCards({ eyebrow, title, cards }) {
  const ref = useRef(null);
  const anchors = useRef([]);
  const p = useProgress(ref);
  const n = cards.length;
  const jump = (i) => {
    const a = anchors.current[i]; if (!a) return;
    const y = a.getBoundingClientRect().top + window.scrollY - (window.innerHeight * 0.09 + i * STRIP);
    window.scrollTo({ top: y, behavior: 'smooth' });
  };
  return (
    <section ref={ref} className="relative px-3 pb-[10vh] pt-24 sm:px-4">
      <SectionTitle eyebrow={eyebrow} className="mb-10 px-3 sm:px-6">{title}</SectionTitle>
      {cards.map((c, i) => (
        <Fragment key={c.title}>
          <div ref={(el) => { anchors.current[i] = el; }} aria-hidden="true" />
          <StackCard c={c} i={i} n={n} p={p} onJump={() => jump(i)} />
        </Fragment>
      ))}
    </section>
  );
}
function StackCard({ c, i, n, p, onJump }) {
  const still = useStill();
  const scale = useTransform(p, [Math.min(1, (i + 1) / n), 1], [1, 1 - (n - 1 - i) * 0.03]);
  const h = `calc(91vh - ${n * STRIP + 24}px)`;
  return (
    <div className="sticky" style={{ top: `calc(9vh + ${i * STRIP}px)`, bottom: `calc(${(n - i) * STRIP + 8}px - (${h}))`, marginBottom: i === n - 1 ? 0 : '14vh' }}>
      <motion.div style={still ? {} : { scale }} className="relative origin-top">
        <HugeCard image={c.image} n={i + 1} meta={[c.title, c.who]} title={c.title} text={c.text} more={c.more} className="!h-[var(--stack-h)]" style={{ '--stack-h': h }}>
          <div className="mt-5 flex max-w-xl flex-wrap gap-2">{c.kinds.map((k) => <Chip key={k}>{k}</Chip>)}</div>
        </HugeCard>
        <button type="button" onClick={onJump} aria-label={`Go to ${c.title}`} className="absolute inset-x-0 top-0 z-10 cursor-pointer rounded-t-[1.75rem] hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent" style={{ height: STRIP }} />
      </motion.div>
    </div>
  );
}

/* Huge cards in two offset columns, with a slow drift inside each photo. */
export function TallPairs({ intro, cards }) {
  return (
    <section className="relative px-3 pb-24 sm:px-4">
      <div className={`mx-auto max-w-5xl py-20 text-center ${GUTTER}`}>{intro}</div>
      <div className="grid gap-4 lg:grid-cols-2">
        {cards.map((c, i) => <Reveal key={c.a} y={80} className={i % 2 ? 'lg:mt-[30vh]' : ''}><PairCard c={c} i={i} /></Reveal>)}
      </div>
    </section>
  );
}
function PairCard({ c, i }) {
  const still = useStill();
  const ref = useRef(null);
  const p = useProgress(ref, ['start end', 'end start']);
  const y = useTransform(p, [0, 1], ['-6%', '6%']);
  return (
    <div ref={ref} id={c.id} className="scroll-mt-24">
      <HugeCard image={c.image} n={i + 1} meta={[c.tag]} title={<>{c.a}<br /><span className="text-accent">{c.b}</span></>} more={c.more} photoStyle={still ? {} : { y }}>
        <div className="frost mt-6 max-w-md rounded-2xl p-4 text-sm leading-relaxed text-ink/90">
          <span className="mr-2"><Chip>On the job</Chip></span>{c.fix}
        </div>
      </HugeCard>
    </div>
  );
}
