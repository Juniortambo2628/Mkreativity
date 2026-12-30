import { installErrorReporter } from '@okjt/ui/helpers';

/**
 * Pages whose address is itself a key (a job's link, the links in emails):
 * their errors never leave the browser. The server drops them too
 * (backend/config/okjt.php client_errors.skip_paths).
 */
export const PRIVATE_PAGES = [/^\/j\//, /^\/verify-email/, /^\/accept-invite/];

/** An error in someone's browser goes to our own log for 7 days: the error, the page's path and the browser, never a name or an email. */
export function reportErrors(options = {}) {
  installErrorReporter({ endpoint: `${import.meta.env.VITE_API_URL || '/api'}/client-errors`, skipPages: PRIVATE_PAGES, ...options });
}
