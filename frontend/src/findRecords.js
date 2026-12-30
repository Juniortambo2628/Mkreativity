import { CalendarClock, Clapperboard, Image, ListChecks, Music, NotebookPen, Users } from 'lucide-react';
import api from './services/api';
import { dayTime, partLabel } from './format';
import { EXTRA_STATUS, extraKind } from './licence';
import { OPTION_STATUS, optionKind } from './preproduction';

/** Each kind of record the server's search gives: its group, where it opens (`pick`: usePickedRow) and its second line. */
const KINDS = {
  person: { group: 'People', icon: Users, to: (r) => `/dashboard/people?pick=${r.id}`, text: (r) => [partLabel(r.part), r.text] },
  call: { group: 'Call Sheet', icon: CalendarClock, to: (r) => `/dashboard/call-sheet?pick=${r.id}`, text: (r) => [r.at && dayTime(r.at), r.text] },
  extra: { group: 'Extras', icon: Music, to: (r) => `/dashboard/extras?pick=${r.id}`, text: (r) => [extraKind(r.kind), EXTRA_STATUS[r.status].label] },
  option: { group: 'Shortlists', icon: ListChecks, to: (r) => `/dashboard/shortlists?section=${r.kind}&pick=${r.id}`, text: (r) => [`A ${optionKind(r.kind).one}`, OPTION_STATUS[r.status].label] },
  mood: { group: 'Mood Board', icon: Image, to: (r) => `/dashboard/mood?section=board-${r.board}&pick=${r.id}` },
  note: { group: 'Notes', icon: NotebookPen, to: (r) => `/dashboard/notes?pick=${r.id}` },
  job: { group: 'Your Other Jobs', icon: Clapperboard, to: (r) => `/jobs/${r.slug}` },
};

/** The header search's records: the open job's, and your other jobs by name. The server gives only what you may see. */
export async function findRecords(q, { signal } = {}) {
  const { data } = await api.get('/search', { params: { q }, signal });
  return data.map((r) => {
    const { group, icon, to, text } = KINDS[r.type];
    return { to: to(r), title: r.title, text: text?.(r).filter(Boolean).join(', '), group, icon };
  });
}
