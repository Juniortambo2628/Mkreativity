/* One style per shared role on Mkreativity's pages. Change a role here and every section follows. */

// Page and section titles: the hero, every section, the closing card.
export const TITLE_XL = 'font-display text-[clamp(2.75rem,8vw,8rem)] font-light leading-[0.9] tracking-[-0.05em]';
// The hero at the top of the home page and each landing page: on a phone the
// title, words, buttons and numbers fit the first screen.
export const HERO_BOX = 'flex min-h-[100svh] flex-col justify-end pb-6 pt-24 sm:pb-16 sm:pt-36';
export const HERO_LEAD = 'max-w-xl text-base leading-relaxed text-body sm:text-lg';
// The signed-in pages' title: smaller, so the work itself starts on the first screen.
export const TITLE_APP = 'font-display text-[clamp(2.5rem,5vw,4.5rem)] font-light leading-[0.95] tracking-[-0.05em]';
// The founder's line and other lead statements.
export const LEAD = 'font-display text-[clamp(2rem,4vw,3.8rem)] font-light leading-[1.05] tracking-[-0.04em]';

// Huge cards (the "How a job runs" size): rail, deck, stack and pairs.
export const CARD = 'group relative h-[78vh] overflow-hidden rounded-[1.75rem] shadow-[0_-30px_80px_-30px_rgba(0,0,0,.9)]';
export const CARD_W = 'w-[84vw] sm:w-[46vw]';
export const CARD_PHOTO = 'absolute bg-cover bg-center transition-transform duration-[1400ms] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-105';
export const CARD_SHADE = 'absolute inset-0 bg-gradient-to-t from-black/85 via-black/10 to-black/40';
export const CARD_META = 'flex gap-6 text-[12px] text-ink/80';
export const CARD_TITLE = 'font-display text-[clamp(2.8rem,5.6vw,6.4rem)] font-light leading-[0.9] tracking-[-0.05em] text-ink';
// The huge card's title on the phone pages: the same, but it stops growing at
// the phone column's width, so a long name never breaks inside a word.
export const PHONE_TITLE = 'font-display text-[clamp(2.8rem,5.6vw,3.25rem)] font-light leading-[0.9] tracking-[-0.05em] text-ink';
export const CARD_TEXT = 'mt-3 max-w-md text-sm leading-relaxed text-ink/75';
export const CARD_PAD = 'absolute inset-x-6 bottom-6 sm:inset-x-8 sm:bottom-8';
export const CARD_TOP = 'absolute inset-x-6 top-5 sm:inset-x-8';

// Frosted panels and the page gutter.
export const RADIUS = 'rounded-[1.75rem]';
export const GUTTER = 'px-6 sm:px-10';

// Glass panel titles and buttons.
export const PANEL_TITLE = 'font-display text-2xl font-light tracking-[-0.03em] text-ink';
export const BTN = 'okjt-pill inline-flex items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold';
// Big numbers under a title (the home page hero's row).
export const STAT_NUM = 'font-display text-3xl font-extralight text-ink sm:text-5xl';
export const STAT_LABEL = 'mt-1 text-xs text-soft';
// The card on the right of a two-sided row (ShowcaseRow): one height, and never taller than the screen.
export const SHOWCASE = 'frost justify-between !rounded-[1.75rem] border border-line lg:min-h-[min(36rem,calc(100svh-8rem))]';
