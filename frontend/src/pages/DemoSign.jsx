import { CheckCircle2 } from 'lucide-react';
import { StepFlow } from '@okjt/ui';
import { PANEL_TITLE } from '../ui.js';
import { Btn, Frost, PanelTitle, Phone, Row } from '../components/Parts.jsx';
import { P } from '../photos.js';

/*
 * "See it on a phone": signing a release, as an example with invented
 * details. Nothing here is sent or signed.
 * TODO(PR 4): the real signing page (/sign/:token) with the one-time code.
 * TODO(legal review): the release wording, who issues it, and Lu.
 */
export default function DemoSign() {
  return (
    <Phone image={P('hero')} eyebrow="Coastal Linen · your release" title="Your release." step="Example">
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
