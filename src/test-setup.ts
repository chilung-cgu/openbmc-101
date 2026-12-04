import '@testing-library/jest-dom/vitest';

if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverPolyfill implements ResizeObserver {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  globalThis.ResizeObserver = ResizeObserverPolyfill;
}

if (typeof globalThis.DOMMatrixReadOnly === 'undefined') {
  class DOMMatrixReadOnlyPolyfill {
    m22 = 1;
    constructor(transform?: string | number[]) {
      if (typeof transform === 'string') {
        const match = transform.match(/scale\(([^)]+)\)/);
        if (match) {
          const val = Number.parseFloat(match[1]);
          if (Number.isFinite(val)) {
            this.m22 = val;
          }
        }
      } else if (Array.isArray(transform) && transform.length >= 4) {
        this.m22 = transform[3] ?? 1;
      }
    }
  }
  globalThis.DOMMatrixReadOnly =
    DOMMatrixReadOnlyPolyfill as unknown as typeof DOMMatrixReadOnly;
}
