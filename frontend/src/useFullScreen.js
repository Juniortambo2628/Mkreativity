import { useCallback, useEffect, useState } from 'react';

/**
 * Full screen for part of a dashboard page: [full, setFull]. The part draws
 * itself over the page (PortalWhen, fixed inset-0, under the floating bar's
 * z-50); this asks the browser for the whole screen as well, where it can
 * (iPhones can't), centres the floating bar, and keeps the page behind out of
 * reach. Escape in the browser's full screen closes both.
 */
export default function useFullScreen() {
  const [full, set] = useState(false);
  const setFull = useCallback((on) => {
    set(on);
    if (on) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, []);
  useEffect(() => {
    if (!full) return undefined;
    const html = document.documentElement;
    const app = document.getElementById('root');
    const sidebar = html.style.getPropertyValue('--okjt-sidebar-w');
    const { overflow } = document.body.style;
    html.style.setProperty('--okjt-sidebar-w', '0px');
    html.setAttribute('data-full-screen', '');
    document.body.style.overflow = 'hidden';
    app?.setAttribute('inert', '');
    const onChange = () => { if (!document.fullscreenElement) set(false); };
    document.addEventListener('fullscreenchange', onChange);
    return () => {
      html.style.setProperty('--okjt-sidebar-w', sidebar);
      html.removeAttribute('data-full-screen');
      document.body.style.overflow = overflow;
      app?.removeAttribute('inert');
      document.removeEventListener('fullscreenchange', onChange);
      // Leaving the page altogether.
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    };
  }, [full]);
  return [full, setFull];
}
