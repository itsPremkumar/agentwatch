import "@testing-library/jest-dom";

// Minimal window.matchMedia + ResizeObserver polyfills that some
// component libraries rely on during tests.
(window as any).matchMedia =
  (window as any).matchMedia ||
  ((q: string) => ({
    matches: false,
    media: q,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  }));
