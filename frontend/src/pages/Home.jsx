import { useState } from 'react';
import { Container, Eyebrow, PillLink, RollingWord, SiteLayout, useRolling } from '@okjt/site';
import { LiveHero, BlurWords, Reveal, CardDeck, CardRail, FlyThrough, ExpandCard, StackCards, TallPairs } from '../motion.jsx';
import { TITLE_XL, LEAD, HERO_BOX, HERO_LEAD } from '../ui.js';
import { CursorLight, StatRow } from '../components/Parts.jsx';
import { P } from '../photos.js';
import { PARTS, STEPS } from '../story.js';
import { RESEARCH } from '../research.js';
import { useLinkedDialog } from '../useLinkedDialog.js';
import ResearchDialog from '../components/ResearchDialog.jsx';
import { TourDialog } from '../components/Tour.jsx';

const rolling = [{ phrase: 'billboard.' }, { phrase: 'timeline.' }, { phrase: 'lookbook.' }, { phrase: 'reel.' }];

/**
 * The home page for creatives, as the approved prototype has it. Its cards
 * open dialogs (Kevin, 22 December 2026): the research behind the four
 * questions, and the app on a phone you can try.
 */
export default function Home() {
  const roll = useRolling(rolling, { interval: 2400 });
  const [tour, setTour] = useState(null);
  const [study, setStudy, closeStudy] = useLinkedDialog('research', RESEARCH.map((r) => r.id));
  const tried = (cards) => cards.map((c) => ({ ...c, more: { label: 'Try It on a Phone', about: c.title, onClick: () => setTour(c.tour) } }));
  return (
    <SiteLayout overlay>
      <CursorLight />
      <LiveHero image={P('hero')}>
        <Container>
          <div className={HERO_BOX}>
            <Reveal now y={10}><Eyebrow>For models, creators and the people who book them</Eyebrow></Reveal>
            <h1 className={`mt-3 max-w-6xl sm:mt-5 ${TITLE_XL} text-ink`}>
              <BlurWords text="From the booking" />
              <span className="flex flex-wrap items-end gap-x-[0.25em] text-ink/60">
                <span className="block h-[1.15em] leading-[1.15]"><BlurWords text="to the" delay={0.35} /></span>
                <RollingWord item={roll.item} className="min-w-[5.5em] leading-[1.15] text-accent" {...roll.hold} />
              </span>
              <span className="sr-only">From the booking to the billboard, the timeline, the lookbook and the reel.</span>
            </h1>
            <div className="mt-5 grid gap-5 sm:mt-10 sm:gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
              <Reveal now delay={0.6}>
                <p className={HERO_LEAD}>Mkreativity crosses your T’s and dots your I’s. Every shoot or brand deal gets one link: everyone on the job sees the same plan and signs the same licence, so the work goes where it was agreed, for as long as it was agreed.</p>
                <div className="mt-5 flex flex-wrap gap-3 sm:mt-7">
                  <PillLink to="/sign-up" variant="light" size="lg" arrow>Start a job</PillLink>
                  <PillLink to="/demo/sign" variant="glass" size="lg">See it on a phone</PillLink>
                </div>
              </Reveal>
              <Reveal now delay={0.8}><StatRow stats={[[1, '', 'link per job'], [3, '', 'parts, one signature'], [0, 'KES ', 'held by Mkreativity']]} /></Reveal>
            </div>
          </div>
        </Container>
      </LiveHero>

      <StackCards eyebrow="Who’s on the job" title={<>Everyone on<br />the job.</>} cards={tried([
        { tour: 'sign', title: 'Models', who: 'In front of the camera', image: P('hero'), text: 'You bring the face, the pose and the day. Before you arrive, you can see where the pictures will run, for how long, and what each part pays.', kinds: ['Lookbooks', 'Campaigns', 'Billboards', 'Runway', 'E-commerce'] },
        { tour: 'extras', title: 'Creators', who: 'Your voice, your audience', image: P('creator'), text: 'You bring the idea and the people who follow you. Brand deals arrive in plain words, so you can read them properly before you sign.', kinds: ['Reels', 'TikToks', 'YouTube', 'Podcasts', 'Brand deals'] },
        { tour: 'day', title: 'Photographers & crew', who: 'Behind the camera', image: P('rooftop'), text: 'You make the work. Your name is on the job and travels with the files, and the whole crew works from the same call sheet.', kinds: ['Photographers', 'Videographers', 'Stylists', 'Make-up artists', 'Producers'] },
        { tour: 'brief', title: 'Brands & organisers', who: 'The people who book', image: P('billboard'), text: 'You bring everyone together. One link carries the brief, the call sheet and the licence, and every yes stays in one place.', kinds: ['Agencies', 'Event organisers', 'Media houses', 'Small brands'] },
      ])} />

      <FlyThrough images={[P('rooftop'), P('creator'), P('beach'), P('music'), P('billboard'), P('sign'), P('hero'), P('creator'), P('beach')]}>
        <Eyebrow>Who made it</Eyebrow>
        <h2 className={`mt-4 ${TITLE_XL} text-ink`}>Made from<br />this side of<br />the camera.</h2>
      </FlyThrough>

      {/* The words, and where each comes from, are in research.js. */}
      <TallPairs
        intro={<>
          <Eyebrow>What the research found</Eyebrow>
          <p className={`mt-4 ${LEAD} text-ink`}>Most shoots and brand deals in Kenya are agreed in chats and calls. We looked at the law, the platforms and the pay, and they go wrong in the same few ways.</p>
        </>}
        cards={RESEARCH.map((r) => ({ ...r, more: { label: 'Read the Research', about: r.a, onClick: () => setStudy(r.id) } }))} />

      <CardDeck eyebrow="Where the answers live · one licence" line="Your face · your work · your music · your pay ·" cards={tried(PARTS)} />

      <CardRail title={['From start to finish', 'How a job runs.']} items={tried(STEPS)} />

      <ExpandCard image={P('rooftop')}>
        <div>
          <Eyebrow>Got a shoot coming up?</Eyebrow>
          <h2 className={`mt-4 ${TITLE_XL} text-ink`}>Start it with<br /><span className="text-accent">one link.</span></h2>
          <div className="mt-8 flex flex-wrap gap-3">
            <PillLink to="/sign-up" variant="light" size="lg" arrow>Start a job</PillLink>
            <PillLink to="/demo/sign" variant="glass" size="lg">See it on a phone</PillLink>
          </div>
        </div>
      </ExpandCard>

      <ResearchDialog topic={study} onClose={closeStudy} />
      <TourDialog topic={tour} onClose={() => setTour(null)} />
    </SiteLayout>
  );
}
