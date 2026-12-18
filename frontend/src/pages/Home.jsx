import { Container, Eyebrow, PillLink, RollingWord, SiteLayout, useRolling } from '@okjt/site';
import { LiveHero, BlurWords, Reveal, CardDeck, CardRail, FlyThrough, ExpandCard, StackCards, TallPairs } from '../motion.jsx';
import { TITLE_XL, LEAD } from '../ui.js';
import { CursorLight, StatRow } from '../components/Parts.jsx';
import { P } from '../photos.js';

const rolling = [{ phrase: 'billboard.' }, { phrase: 'timeline.' }, { phrase: 'lookbook.' }, { phrase: 'reel.' }];

/** The home page for creatives, exactly as the approved prototype has it. */
export default function Home() {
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
                  <PillLink to="/sign-up" variant="light" size="lg" arrow>Start a job</PillLink>
                  <PillLink to="/demo/sign" variant="glass" size="lg">See it on a phone</PillLink>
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

      {/* What the research found (Buni Research Tracker, December 2026: B2, B3, B4, B12, B13, B18).
          TODO(legal review): the 2025 case is read from summaries (concept doc, question 4). */}
      <TallPairs
        intro={<>
          <Eyebrow>What the research found</Eyebrow>
          <p className={`mt-4 ${LEAD} text-ink`}>Most shoots and brand deals in Kenya are agreed in chats and calls. We looked at the law, the platforms and the pay, and they go wrong in the same few ways.</p>
        </>}
        cards={[
          { a: 'Where will these run?', b: 'Agreed before the shoot.', tag: 'Usage', image: P('billboard'), fix: 'In 2025 three models lost a KES 1.5 million award on appeal: nobody could produce a signed release. Here, where and how long are signed first.' },
          { a: 'Who pays, and when?', b: 'It’s on the job.', tag: 'Payment', image: P('creator'), fix: 'On one 2024 campaign, creators waited over five months after the brand had paid the agency. Here the fee and the date are written down, and the brand can confirm them.' },
          { a: 'Can we use this song?', b: 'Checked first.', tag: 'Music', image: P('music'), fix: 'One song in a brand video ended in a KES 4 million award. Here each track, location and artwork is marked clear, ask or replace before anything goes live.' },
          { a: 'Day rate or usage?', b: 'Both, shown apart.', tag: 'Fees', image: P('beach'), fix: 'The last model rate guide, with renewals at 110%, expired in 2017. Here time on set and use of the work are separate fees, so each one is easy to see.' },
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
            <PillLink to="/sign-up" variant="light" size="lg" arrow>Start a job</PillLink>
            <PillLink to="/demo/sign" variant="glass" size="lg">See it on a phone</PillLink>
          </div>
        </div>
      </ExpandCard>
    </SiteLayout>
  );
}
