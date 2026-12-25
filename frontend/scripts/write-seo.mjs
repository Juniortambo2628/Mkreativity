import { writeFile } from 'node:fs/promises';
import { forServer } from '../src/seo.js';

// The words for link previews and the sitemap, where Laravel reads them (the kit's PageTags).
await writeFile(new URL('../dist/seo.json', import.meta.url), JSON.stringify(forServer()));
