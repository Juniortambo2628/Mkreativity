import { P } from './photos.js';

/*
 * What the research found, for the home page's cards and the dialog behind
 * each one (Kevin, 22 December 2026). Everything here is from the Buni
 * Research Tracker (December 2026), by the question it came from. Nobody in a
 * dispute is named in our words, as some of these are still in court; the
 * sources say who. `note` says when a page was only read in part.
 * TODO(legal review): the 2025 case is read from summaries (concept doc, question 4).
 */
export const RESEARCH = [
  {
    id: 'usage', a: 'Where will these run?', b: 'Agreed before the shoot.', tag: 'Usage', image: P('billboard'), // B2
    fix: 'In 2025 three models lost a KES 1.5 million award on appeal: nobody could produce a signed release. Here, where and how long are signed first.',
    context: [
      'A release says where someone’s pictures may run, and for how long. On many shoots it is never written down, or it’s signed and then can’t be found.',
      'So we asked: if people sign on a phone, is that strong enough to rely on later?',
    ],
    found: [
      ['Signing on a phone can count', 'Kenyan law says a contract isn’t invalid only because it was made electronically. For a model’s release or a non-exclusive licence, that is probably enough, if good proof is kept.'],
      ['The proof decides it', 'The Data Commissioner awarded a group of models KES 1.5 million over their pictures. In March 2025 they lost on appeal, because no signed release could be produced.'],
      ['Some papers need more', 'An exclusive licence, or handing over copyright, must be in writing and signed. The safe way to do that electronically is a certified signature.'],
      ['Still open', 'We found no Kenyan judgment that rules directly on signing with a one-time code.'],
    ],
    job: 'The platforms, the countries and the dates are on the licence before anyone signs. Each signature keeps who, when, the device and a fingerprint of exactly what they saw.',
    sources: [
      { name: 'High Court of Kenya', what: 'The March 2025 appeal, [2025] KEHC 3891', url: 'https://new.kenyalaw.org/akn/ke/judgment/kehc/2025/3891/eng@2025-03-05', note: 'The page wouldn’t open for us, so we relied on the summary below.' },
      { name: 'Data Privacy Advocates', what: 'Kenya privacy law reports, volume 1', url: 'https://dataprivacyadvocates.co.ke/downloads/kplr-volume-i-master-edition.pdf', note: 'Read as a summary of the case.' },
      { name: 'Kenya Law', what: 'The Copyright Act', url: 'https://new.kenyalaw.org/akn/ke/act/2001/12/eng@2022-12-31', note: 'Read as a summary.' },
      { name: 'CMS', what: 'What changed for electronic signatures in 2020', url: 'https://cms.law/en/ken/publication/key-amendments-under-the-business-laws-amendment-act-no.-1-of-2020' },
    ],
  },
  {
    id: 'payment', a: 'Who pays, and when?', b: 'It’s on the job.', tag: 'Payment', image: P('creator'), // B3, B18
    fix: 'On one 2024 campaign, creators waited over five months after the brand had paid the agency. Here the fee and the date are written down, and the brand can confirm them.',
    context: [
      'Most brand deals pass through a chain: a brand, its agency or a platform contacts the creator. Whoever pays usually writes the terms, and the creator often signs with the agency, not the brand.',
      'So we asked: when the money stops halfway, who has to pay?',
    ],
    found: [
      ['Late pay is common', 'On a 2024 phone campaign, creators waited over five months after the brand had paid its agency in full. The brand said it couldn’t chase the agency for them.'],
      ['Usually, only the agency owes you', 'If the agency signs in its own name, Kenyan courts mostly let you claim only from the agency. If it signs for a brand you know about, the claim is against the brand.'],
      ['Half before, half after', 'A common pattern is half the fee before the work and half on delivery. Bigger clients increasingly ask for a KRA electronic tax invoice first.'],
      ['Still open', 'We found little about how paid boosting or extra edits are agreed in Kenya.'],
    ],
    job: 'The brand and the agency are both named, with your fee, the tax and a pay-by date. You both hear three days before that date, and again if it passes.',
    sources: [
      { name: 'HapaKenya', what: 'The 2024 campaign and its late payments (February 2025)', url: 'https://hapakenya.com/2025/02/10/oppo-kenya-sues-aifluence-over-delayed-payments-to-influencers/' },
      { name: 'High Court of Kenya', what: 'When an agent signs for someone else, [2024] KEHC 11226', url: 'https://new.kenyalaw.org/akn/ke/judgment/kehc/2024/11226/eng@2024-09-26' },
      { name: 'Court of Appeal of Kenya', what: 'Who can enforce a contract, [2015] KECA 784', url: 'https://new.kenyalaw.org/akn/ke/judgment/keca/2015/784/eng@2015-04-24' },
    ],
  },
  {
    id: 'music', a: 'Can we use this song?', b: 'Checked first.', tag: 'Music', image: P('music'), // B12
    fix: 'One song in a brand video ended in a KES 4 million award. Here each track, location and artwork is marked clear, ask or replace before anything goes live.',
    context: [
      'A song makes a video. It can also bring a claim months later, against whoever posted it or the brand behind it.',
      'So we asked: what does it take to use a song properly in a paid video?',
    ],
    found: [
      ['One song, two permissions', 'You usually need a yes from whoever owns the song, and another from whoever owns the recording. Ask the owners directly.'],
      ['A society’s licence isn’t enough', 'Collecting societies mainly license playing music in public. The copyright board says their blanket licences don’t cover a recording used as a soundtrack.'],
      ['It gets expensive', 'One artist won KES 1 million in 2023 over a song in a brand’s video, later raised to KES 4 million. On appeal in 2026 the court held the brand liable, and cleared the influencer.'],
      ['Trending sounds aren’t for adverts', 'TikTok bars businesses from using its general library in paid work, and points them to its free commercial library.'],
      ['Still open', 'We found no published Kenyan price for using a song in a video.'],
    ],
    job: 'Every track, place and artwork is marked clear, ask or replace. “Clear” needs proof, and nothing goes out to sign while anything is open.',
    sources: [
      { name: 'CIPIT, Strathmore University', what: 'Music in videos, and what collecting societies cover (2022)', url: 'https://cipit.strathmore.edu/synchronization-licensing-and-the-role-of-collective-management-organizations/' },
      { name: 'The Standard', what: 'The KES 4 million award (2026)', url: 'https://www.standardmedia.co.ke/business/amp/crime-and-justice/article/2001539975/win-for-nonini-as-high-court-upholds-sh4-million-award', note: 'Read in part: the rest is for subscribers.' },
      { name: 'TikTok', what: 'Music for businesses and branded content (2025)', url: 'https://ads.tiktok.com/help/article?aid=10005905' },
      { name: 'Music in Africa', what: 'Which societies are licensed in Kenya (2025)', url: 'https://www.musicinafrica.net/node/374093' },
    ],
  },
  {
    id: 'fees', a: 'Day rate or usage?', b: 'Both, shown apart.', tag: 'Fees', image: P('beach'), // B4, B13
    fix: 'The last model rate guide, with renewals at 110%, expired in 2017. Here time on set and use of the work are separate fees, so each one is easy to see.',
    context: [
      'A day on set and a year on a billboard are different things, but they often arrive as one number.',
      'So we asked: is there a guide to what modelling pays in Kenya, and does anyone still keep it?',
    ],
    found: [
      ['The last guide is out of date', 'A models’ association published rates for 2015 to 2017: payment within 45 days, two years of use, and renewals at 110%. We found nothing newer, and the association looks quiet.'],
      ['Real fees are often far lower', 'Models in music videos reported KES 2,000 to 20,000 a shoot.'],
      ['Nobody may set the price for everyone', 'Kenyan competition law bars trade associations from recommending prices. So we don’t suggest one either: the fee is between you and the brand.'],
      ['Still open', 'There is no reliable count of how many shoots happen in Kenya each year.'],
    ],
    job: 'The day rate and the usage fee are separate lines, with the tax and what reaches you under them. The renewal fee is agreed at the start.',
    sources: [
      { name: 'KECAMTWA', what: 'The 2015 to 2017 rate guide', url: 'https://www.kecamtwa.com/docs/2015-updated-rates-tvc-print.pdf' },
      { name: 'Nation', what: 'What models in music videos were paid (about 2016 to 2020)', url: 'https://nation.africa/kenya/life-and-style/lifestyle/confessions-of-the-video-vixens-4025214' },
      { name: 'Cliffe Dekker Hofmeyr', what: 'The Competition Authority’s notice on minimum fees (2021)', url: 'https://www.cliffedekkerhofmeyr.com/en/news/publications/2021/Competition/competition-alert-20-october-2021-Competition-Authority-of-Kenya-issues-notice-on-the-prescription-of-minimum-fees-by-professional-associations.html' },
    ],
  },
];
