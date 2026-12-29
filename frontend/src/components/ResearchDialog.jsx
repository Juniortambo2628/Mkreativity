import { DetailDialog } from '@okjt/site';
import { BookOpen, ClipboardCheck, Link2, Search } from 'lucide-react';
import { RESEARCH } from '../research.js';
import { OutLink } from './AdminParts.jsx';

/** More about one of the research cards: why we asked, what we found, what the job does about it, and where it comes from. */
export default function ResearchDialog({ topic, onClose }) {
  const r = RESEARCH.find((x) => x.id === topic);
  if (!r) return null;
  return (
    <DetailDialog open onClose={onClose} eyebrow="What the research found" title={r.a} items={[
      { id: 'context', label: 'Context', icon: BookOpen, title: 'Why we asked', content: (
        <div className="max-w-2xl space-y-4 leading-relaxed">{r.context.map((t) => <p key={t}>{t}</p>)}</div>
      ) },
      { id: 'found', label: 'Findings', icon: Search, title: 'What we found', content: (
        <dl className="max-w-2xl divide-y divide-white/10">
          {r.found.map(([head, text]) => (
            <div key={head} className="py-4 first:pt-0">
              <dt className="font-semibold text-ink">{head}</dt>
              <dd className="mt-1 text-sm leading-relaxed">{text}</dd>
            </div>
          ))}
        </dl>
      ) },
      { id: 'job', label: 'On the job', icon: ClipboardCheck, title: r.b, content: <p className="max-w-2xl leading-relaxed">{r.job}</p> },
      { id: 'sources', label: 'Sources', icon: Link2, title: 'Where this comes from', content: (
        <div className="max-w-2xl">
          <ul className="divide-y divide-white/10">
            {r.sources.map((s) => (
              <li key={s.url} className="py-4 text-sm leading-relaxed first:pt-0">
                <OutLink href={s.url}><span className="underline underline-offset-4">{s.name}</span></OutLink>
                <p className="mt-1">{s.what}</p>
                {s.note && <p className="mt-1 text-soft">{s.note}</p>}
              </li>
            ))}
          </ul>
          <p className="mt-4 border-t border-contrast/10 pt-4 text-sm text-soft">Our own research, December 2026. It’s here to explain why Mkreativity works the way it does; it isn’t legal advice.</p>
        </div>
      ) },
    ]} />
  );
}
