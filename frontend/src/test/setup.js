import '@testing-library/jest-dom/vitest';
import { afterEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

afterEach(cleanup);

// What jsdom lacks and the kit's layout and motion ask for.
class Observer { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
globalThis.IntersectionObserver ??= Observer;
globalThis.ResizeObserver ??= Observer;
window.matchMedia ??= (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
window.scrollTo = () => {};
Element.prototype.scrollIntoView ??= () => {};

// jsdom has no layout, so framer-motion can't track scrolling: the scroll
// progress stays at the top of the page (the browsers in CI do the real thing).
vi.mock('framer-motion', async (load) => {
  const fm = await load();
  return { ...fm, useScroll: () => ({ scrollX: fm.motionValue(0), scrollY: fm.motionValue(0), scrollXProgress: fm.motionValue(0), scrollYProgress: fm.motionValue(0) }) };
});
