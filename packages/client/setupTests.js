import '@testing-library/jest-dom';
import {configure} from '@testing-library/react';

configure({testIdAttribute: 'testid'});

global.console = {
  ...console,
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

global.IntersectionObserver = class IntersectionObserver {
  constructor() {}
  disconnect() {}
  observe() {}
  unobserve() {}
};

global.ResizeObserver = class ResizeObserver {
  constructor() {}
  disconnect() {}
  observe() {}
  unobserve() {}
};

global.fetch = jest.fn();

afterEach(() => {
  jest.clearAllMocks();
  fetch.mockClear();
}); 