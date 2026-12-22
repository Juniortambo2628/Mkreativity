/**
 * Before the shoot: the shortlists' kinds and how each option stands (the
 * server's ShortlistOption), in the words the pages use.
 */
export const OPTION_KINDS = [
  { value: 'location', label: 'Places', one: 'place', use: 'Put It on the Brief', used: 'On the brief' },
  { value: 'talent', label: 'People', one: 'person', use: 'Add Them to the Job', used: 'On the job' },
];

export const optionKind = (k) => OPTION_KINDS.find((x) => x.value === k);

export const OPTION_STATUS = {
  option: { tone: 'wait', label: 'An option' },
  chosen: { tone: 'ok', label: 'Chosen' },
  dropped: { tone: 'risk', label: 'Dropped' },
};

/** The parts someone on a shortlist can join the job as (ShortlistOption::TALENT_PARTS). */
export const TALENT_PARTS = ['model', 'creator', 'crew'];
