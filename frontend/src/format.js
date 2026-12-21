/** How money and dates read across Mkreativity: "KES 15,000", "3 January 2027", "07:30". */
const kesFmt = new Intl.NumberFormat('en-KE', { maximumFractionDigits: 0 });
export const kes = (n) => `KES ${kesFmt.format(Number(n) || 0)}`;

const dayFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' });
const asDate = (v) => (v ? new Date(String(v).length === 10 ? `${v}T00:00` : v) : null);
export const day = (v) => (asDate(v) ? dayFmt.format(asDate(v)) : '');
export const time = (v) => (asDate(v) ? timeFmt.format(asDate(v)) : '');

/** The tax deducted from a fee, to the nearest shilling (as the server works it out). */
export const taxOn = (total, percent) => Math.round(((Number(total) || 0) * (Number(percent) || 0)) / 100);

/** "Instagram, TikTok and Website" */
export function list(items = []) {
  const xs = items.filter(Boolean);
  return xs.length < 2 ? (xs[0] || '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
}

/** The parts someone can have on a job (the server's JobPerson::PARTS). */
export const PARTS = [
  { value: 'brand', label: 'Brand', one: 'brand', plural: 'brands' },
  { value: 'agency', label: 'Agency', one: 'agency', plural: 'agencies' },
  { value: 'model', label: 'Model', one: 'model', plural: 'models' },
  { value: 'creator', label: 'Creator', one: 'creator', plural: 'creators' },
  { value: 'crew', label: 'Crew', one: 'crew member', plural: 'crew' },
];
export const partLabel = (p) => PARTS.find((x) => x.value === p)?.label || p;

const dayTimeFmt = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
/** "18 December 2026, 14:05" */
export const dayTime = (v) => (asDate(v) ? dayTimeFmt.format(asDate(v)).replace(' at ', ', ') : '');

/** How many people of each part, in words: "1 brand, 2 models and 1 crew member". */
export const headCount = (counts = {}) => list(PARTS.filter((p) => counts[p.value] > 0).map((p) => `${counts[p.value]} ${counts[p.value] === 1 ? p.one : p.plural}`));
