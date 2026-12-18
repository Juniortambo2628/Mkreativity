import { Container, PillLink, SectionHeading, SiteLayout } from '@okjt/site';

export default function NotFound() {
  return (
    <SiteLayout cta={false}>
      <section className="pt-40 pb-32">
        <Container>
          <SectionHeading as="h1" eyebrow="404" title="This page isn’t here." text="It may have moved, or the address has a typo." />
          <div className="mt-10 flex justify-center"><PillLink to="/">Home</PillLink></div>
        </Container>
      </section>
    </SiteLayout>
  );
}
