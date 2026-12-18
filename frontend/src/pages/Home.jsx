import { Container, FaqSection, PillLink, SectionHeading, SiteLayout } from '@okjt/site';

const FAQ = [
  { q: 'Who can see my jobs?', a: 'Only the people you invite, with the role you give them.' },
  { q: 'Can I undo a change?', a: 'Yes: every change is kept in the version history, and any version can be restored.' },
  { q: 'Can we work at the same time?', a: 'Yes: you see who else is there, and what changed since you last looked.' },
];

/** The home page: what Mkreativity is, a way in, and questions. Replace the words with your own. */
export default function Home() {
  return (
    <SiteLayout cta={false}>
      <section className="pt-36 pb-24 sm:pt-44">
        <Container>
          <SectionHeading
            as="h1"
            eyebrow="Mkreativity"
            title="One link and one signed licence for every shoot and brand deal."
            text="Everything your team works on, in one place: who's doing what, what changed, and nothing lost."
          />
          <div className="mt-10 flex flex-wrap justify-center gap-3">
            <PillLink to="/sign-up" size="lg">Get started</PillLink>
            <PillLink to="/sign-in" variant="light" size="lg" arrow>Sign in</PillLink>
          </div>
        </Container>
      </section>
      <section className="pb-24">
        <Container>
          <FaqSection items={FAQ} />
        </Container>
      </section>
    </SiteLayout>
  );
}
