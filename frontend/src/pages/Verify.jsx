import { AlertTriangle, ShieldCheck, Upload } from 'lucide-react';
import { Container, Eyebrow, SiteLayout } from '@okjt/site';
import { LiveHero, BlurWords, Reveal } from '../motion.jsx';
import { TITLE_XL } from '../ui.js';
import { Btn, Frost, PanelTitle, Row, Section } from '../components/Parts.jsx';
import { P } from '../photos.js';

/*
 * The public licence check, as the prototype has it. For now it shows an
 * invented example licence.
 * TODO(PR 4): look the licence up by its number (/verify/:number) from the
 * signed records, and wire "Check a photo or video" and "Report misuse".
 */
const EXAMPLE = {
  number: 'MKR-27-0412',
  until: '30 June 2027.',
  brand: 'Coastal Linen',
  rows: [
    ['Work', '24 photos from the summer lookbook shoot, 3 January 2027'],
    ['Allowed', 'Instagram, TikTok and coastallinen.co.ke, including paid adverts'],
    ['Not allowed', 'Billboards, print and TV'],
    ['People', '2 models, both signed. No AI copies.'],
    // TODO(legal review): who issues the documents, and how they are named here.
    ['Issued by', "[Advocate's practice], template 1.2"],
  ],
};

export default function Verify() {
  const l = EXAMPLE;
  return (
    <SiteLayout overlay cta={false}>
      <LiveHero image={P('billboard')}>
        <Container><div className="flex min-h-[100svh] flex-col justify-end pb-16 pt-36">
          <Reveal now y={10}><Eyebrow>Example · Licence {l.number}</Eyebrow></Reveal>
          <h1 className={`mt-5 max-w-6xl ${TITLE_XL} text-ink`}><BlurWords text="Valid until" /><br /><span className="text-accent"><BlurWords text={l.until} delay={0.3} /></span></h1>
          <Reveal now delay={0.5}><p className="mt-8 max-w-xl text-lg leading-relaxed text-body">A media house, platform or printer can check here before running the work. No personal details are shown.</p></Reveal>
        </div></Container>
      </LiveHero>
      <Section className="-mt-8">
        <Frost className="frost-strong mx-auto max-w-4xl">
          <div className="mb-4 flex items-center gap-3"><ShieldCheck className="h-7 w-7 text-[#9cd4ae]" aria-hidden="true" /><PanelTitle>{l.brand} may publish this work</PanelTitle></div>
          {l.rows.map(([k, v]) => <Row key={k} k={k} v={v} />)}
          <div className="mt-6 flex flex-wrap gap-3">
            <Btn><Upload className="h-4 w-4" aria-hidden="true" />Check a photo or video</Btn>
            <Btn variant="glass"><AlertTriangle className="h-4 w-4" aria-hidden="true" />Report misuse</Btn>
          </div>
        </Frost>
      </Section>
    </SiteLayout>
  );
}
