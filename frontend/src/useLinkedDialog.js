import { useState } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * The open one of a page's dialogs, by id: [id, open, close]. A link opens it
 * too, as `#name-id` (the site's search uses these), each time it's followed.
 * Closing leaves the address alone, so the page stays where it was.
 */
export function useLinkedDialog(name, ids) {
  const { hash, key } = useLocation();
  const [picked, pick] = useState(null);
  const [closed, setClosed] = useState(null); // the visit whose link has been closed
  const id = hash.startsWith(`#${name}-`) ? hash.slice(name.length + 2) : null;
  const linked = closed !== key && ids.includes(id) ? id : null;
  return [picked ?? linked, pick, () => { pick(null); setClosed(key); }];
}
