/**
 * The pictures, by key: P('hero'), P('beach')... A photo in src/photos with
 * that name wins; otherwise the drawn placeholder in src/art is shown. Drop
 * full-size photos in with the same names and they replace the drawings
 * without code changes. Save them as WebP: the same picture at two thirds of
 * a JPEG's size.
 */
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

export const ART = { studio, beach, creator, music, sign, paid, renew, verify, practice, venue, day };

const PHOTOS = Object.fromEntries(Object.entries(import.meta.glob('./photos/*.{webp,jpg}', { eager: true, import: 'default' }))
  .map(([k, v]) => [k.split('/').pop().replace(/\.\w+$/, ''), v]));
const FALLBACK = { hero: 'studio', rooftop: 'venue', billboard: 'renew' };

for (const k of Object.keys(PHOTOS)) if (ART[k]) ART[k] = PHOTOS[k];
if (PHOTOS.hero) ART.studio = PHOTOS.hero;

export const P = (k) => PHOTOS[k] || ART[k] || ART[FALLBACK[k]] || ART.studio;

export const ALT = {
  studio: 'A model on set under a softbox', beach: 'A shoot on a beach terrace at golden hour', creator: 'A phone filming under a ring light',
  music: 'A sound wave and a record', sign: 'A signed page with a tick', paid: 'A phone showing a payment beside a stack of coins',
  renew: 'A clock counting down', verify: 'A shield over a wall of photos', practice: 'The scales of justice', venue: 'A crowd under stage lights', day: 'The day’s schedule at sunrise',
};
