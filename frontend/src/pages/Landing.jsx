import { Container, Eyebrow, PillLink, SiteLayout } from '@okjt/site';
import { CardDeck, CardRail, ExpandCard, SectionTitle, TallPairs } from '../motion.jsx';
import { TITLE_XL, LEAD } from '../ui.js';
import { CursorLight, LandingHero } from '../components/Parts.jsx';
import { TourCards, TourDialog } from '../components/Tour.jsx';
import { LANDING, photo } from '../landing.js';
import { useLinkedDialog } from '../useLinkedDialog.js';

/* The two buttons a landing page offers: the first light, the second glass. */
function Actions({ links }) {
  return links.map((l, i) => <PillLink key={l.to} to={l.to} variant={i ? 'glass' : 'light'} size="lg" arrow={!i}>{l.label}</PillLink>);
}

/**
 * A landing page from the top bar (how it works, models, creators,
 * organisers and brands), built from the home page's pieces. Its words are
 * in landing.js.
 */
export default function Landing({ path }) {
  const page = LANDING[path];
  const [tour, setTour, closeTour] = useLinkedDialog('try', page.tour.topics);
  const pics = (list) => list.map((c) => ({ ...c, image: photo(c.image) }));
  return (
    <SiteLayout overlay>
      <CursorLight />
      <LandingHero image={photo(page.image)} eyebrow={page.eyebrow} title={page.title} accent={page.accent}
        lead={page.lead} actions={<Actions links={page.actions} />} stats={page.stats} />

      <TallPairs
        intro={<>
          <Eyebrow>{page.pairs.eyebrow}</Eyebrow>
          <p className={`mt-4 ${LEAD} text-ink`}>{page.pairs.lead}</p>
        </>}
        cards={pics(page.pairs.cards).map((c, i) => ({ ...c, id: `question-${i + 1}` }))} />

      <CardRail title={page.rail.title} items={pics(page.rail.items)} />

      {page.parts && <CardDeck eyebrow="Where the answers live · one licence" line="Your face · your work · your music · your pay ·" cards={page.parts} />}

      <Container as="section" className="pb-24 pt-20">
        <SectionTitle eyebrow="No account needed" className="mb-10">{page.tour.title}</SectionTitle>
        <TourCards topics={page.tour.topics} onOpen={setTour} />
      </Container>

      <ExpandCard image={photo(page.image)}>
        <div>
          <Eyebrow>{page.end.eyebrow}</Eyebrow>
          <h2 className={`mt-4 ${TITLE_XL} text-ink`}>{page.end.title}<br /><span className="text-accent">{page.end.accent}</span></h2>
          <div className="mt-8 flex flex-wrap gap-3"><Actions links={page.end.actions} /></div>
        </div>
      </ExpandCard>
      <TourDialog topic={tour} topics={page.tour.topics} onClose={closeTour} />
    </SiteLayout>
  );
}
