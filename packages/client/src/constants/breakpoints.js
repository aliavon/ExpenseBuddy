// Widths in px: mobile < TABLET_MIN, tablet < DESKTOP_MIN, desktop >= DESKTOP_MIN
export const TABLET_MIN = 600;
export const DESKTOP_MIN = 1024;

export const BREAKPOINT = {
  MOBILE: 'mobile',
  TABLET: 'tablet',
  DESKTOP: 'desktop',
};

export const MOBILE_QUERY = `(max-width: ${TABLET_MIN - 1}px)`;
export const NON_DESKTOP_QUERY = `(max-width: ${DESKTOP_MIN - 1}px)`;

export const MIN_TOUCH_TARGET = 44;
