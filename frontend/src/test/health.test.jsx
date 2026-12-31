import { describe, expect, it, vi } from 'vitest';
import { PRIVATE_PAGES, reportErrors } from '../errorReports';

const skipped = (path) => PRIVATE_PAGES.some((re) => re.test(path));

describe('error reports', () => {
  it('never come from a page whose address is a key', () => {
    ['/j/secret', '/j/secret/sign', '/verify-email/1/hash', '/accept-invite'].forEach((p) => expect(skipped(p)).toBe(true));
    ['/', '/jobs', '/dashboard/people', '/verify/MKR-53BF5-1B347'].forEach((p) => expect(skipped(p)).toBe(false));
  });

  it('go to our own API, once for each error', () => {
    const listeners = {};
    const sendBeacon = vi.fn(() => true);
    const at = (pathname) => ({
      location: { pathname, origin: 'https://x.test', href: `https://x.test${pathname}` },
      navigator: { sendBeacon },
      addEventListener: (name, fn) => { listeners[name] = fn; },
    });
    reportErrors({ win: at('/jobs') });
    listeners.error({ message: 'x is undefined' });
    listeners.error({ message: 'x is undefined' });
    expect(sendBeacon).toHaveBeenCalledTimes(1);
    expect(sendBeacon.mock.calls[0][0]).toBe('/api/client-errors');

    reportErrors({ win: at('/j/secret') });
    listeners.error({ message: 'another' });
    expect(sendBeacon).toHaveBeenCalledTimes(1);
  });
});
