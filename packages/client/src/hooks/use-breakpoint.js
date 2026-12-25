import { useEffect, useState } from 'react';

import {
  BREAKPOINT,
  MOBILE_QUERY,
  NON_DESKTOP_QUERY,
  TABLET_MIN,
  DESKTOP_MIN,
} from '../constants/breakpoints';

// jsdom and very old browsers have no matchMedia; fall back to the window width
const hasMatchMedia = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function';

const compute = () => {
  if (hasMatchMedia()) {
    if (window.matchMedia(MOBILE_QUERY).matches) {
      return BREAKPOINT.MOBILE;
    }
    return window.matchMedia(NON_DESKTOP_QUERY).matches ? BREAKPOINT.TABLET : BREAKPOINT.DESKTOP;
  }
  const width = typeof window !== 'undefined' ? window.innerWidth : DESKTOP_MIN;
  if (width < TABLET_MIN) {
    return BREAKPOINT.MOBILE;
  }
  return width < DESKTOP_MIN ? BREAKPOINT.TABLET : BREAKPOINT.DESKTOP;
};

const useBreakpoint = () => {
  const [breakpoint, setBreakpoint] = useState(compute);

  useEffect(() => {
    const update = () => setBreakpoint(compute());
    update();
    if (!hasMatchMedia()) {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const lists = [window.matchMedia(MOBILE_QUERY), window.matchMedia(NON_DESKTOP_QUERY)];
    lists.forEach(l => l.addEventListener('change', update));
    return () => lists.forEach(l => l.removeEventListener('change', update));
  }, []);

  return breakpoint;
};

export default useBreakpoint;
