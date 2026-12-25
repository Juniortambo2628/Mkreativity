import { ErasureRequestForm, SiteLayout } from '@okjt/site';
import { Frost, PageTop, PanelTitle, Section } from '../components/Parts.jsx';
import { P } from '../photos.js';

/*
 * Delete your details (/privacy): anyone asks, with the email or phone they
 * used, and the people who run Mkreativity deal with it within 14 days
 * (the kit's privacy module; what goes is backend/app/Privacy/PeopleEraser.php).
 * Signed licences are kept until seven years after they end (Kevin, 21
 * December 2026; app/Privacy/SignedLicencesRetention.php).
 * TODO(legal review): the privacy notice itself, and the words on what is kept.
 */
const GOES = [
  'Your name, email and phone on every job you’re on',
  'The M-Pesa number you gave for your pay, and your number for reminders on WhatsApp',
  'Your account, and the codes and messages we sent you',
  'Your email on any report of misuse you sent from the licence check',
];
const STAYS = [
  'Licences you’ve already signed stay as you signed them, with the record of signing, so everyone on the job can show what was agreed. Seven years after a licence ends, the names come off it.',
  'Your fee stays on the job, so the brand still knows what it owes.',
];

export default function Privacy() {
  return (
    <SiteLayout overlay cta={false}>
      <div className="buni-bg" style={{ backgroundImage: `url(${P('rooftop')})` }} />
      <div className="relative">
        <PageTop eyebrow="Your details" title="Ask us to delete them."
          lead="Tell us the email or phone number you used on Mkreativity. We take your details off every job within 14 days, and you don’t need an account to ask." />
        <Section>
          <div className="mx-3 grid max-w-5xl gap-5 sm:mx-6 lg:grid-cols-[1.2fr_1fr]">
            <Frost>
              <PanelTitle className="mb-5">Your request</PanelTitle>
              <ErasureRequestForm labels={{
                details: 'Anything that helps us find you, like the job’s name (optional)',
                either: 'The email or phone number you used with us. One is enough.',
                send: 'Delete my details',
              }} />
            </Frost>
            <Frost>
              <PanelTitle className="mb-3">What goes</PanelTitle>
              <ul className="space-y-2 text-sm leading-relaxed text-body">{GOES.map((g) => <li key={g}>{g}</li>)}</ul>
              <PanelTitle className="mb-3 mt-8">What stays</PanelTitle>
              <ul className="space-y-2 text-sm leading-relaxed text-body">{STAYS.map((s) => <li key={s}>{s}</li>)}</ul>
            </Frost>
          </div>
        </Section>
      </div>
    </SiteLayout>
  );
}
