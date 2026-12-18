import { PillLink, SiteLayout } from '@okjt/site';
import { PageTop } from '../components/Parts.jsx';
import { P } from '../photos.js';

/*
 * A part of Mkreativity that is waiting on the legal review (the advocates'
 * review, the contract check). TODO(legal review): replace with the real page.
 */
export default function NotReady({ eyebrow, image = 'rooftop' }) {
  return (
    <SiteLayout overlay cta={false}>
      <div className="buni-bg" style={{ backgroundImage: `url(${P(image)})` }} />
      <div className="relative">
        <PageTop eyebrow={eyebrow} title="Not open yet."
          lead="This part of Mkreativity is still being checked by an advocate, so it isn’t open yet. In the meantime you can start a job, or see how signing works on a phone."
          actions={<><PillLink to="/sign-up" variant="light" size="lg" arrow>Start a job</PillLink><PillLink to="/demo/sign" variant="glass" size="lg">See it on a phone</PillLink></>} />
      </div>
    </SiteLayout>
  );
}
