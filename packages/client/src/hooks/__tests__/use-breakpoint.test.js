import { renderHook, act } from '@testing-library/react';

import useBreakpoint from '../use-breakpoint';
import { TABLET_MIN, DESKTOP_MIN } from '../../constants/breakpoints';
import { installViewport } from '../../test-utils/mock-viewport';

describe('useBreakpoint', () => {
  let viewport;
  afterEach(() => viewport && viewport.remove());

  it.each([
    [TABLET_MIN - 1, 'mobile'],
    [TABLET_MIN, 'tablet'],
    [DESKTOP_MIN - 1, 'tablet'],
    [DESKTOP_MIN, 'desktop'],
  ])('width %i is %s', (width, expected) => {
    viewport = installViewport(width);
    const { result } = renderHook(() => useBreakpoint());
    expect(result.current).toBe(expected);
  });

  it('updates when the viewport is resized', () => {
    viewport = installViewport(1400);
    const { result } = renderHook(() => useBreakpoint());
    expect(result.current).toBe('desktop');
    act(() => viewport.setWidth(800));
    expect(result.current).toBe('tablet');
    act(() => viewport.setWidth(375));
    expect(result.current).toBe('mobile');
  });

  it('falls back to window width and resize events without matchMedia', () => {
    viewport = installViewport(0);
    viewport.remove();
    window.innerWidth = 500;
    const { result } = renderHook(() => useBreakpoint());
    expect(result.current).toBe('mobile');
    act(() => {
      window.innerWidth = 1200;
      window.dispatchEvent(new Event('resize'));
    });
    expect(result.current).toBe('desktop');
    window.innerWidth = 1024;
  });
});
