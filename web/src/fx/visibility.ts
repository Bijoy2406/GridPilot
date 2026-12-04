/**
 * `new IntersectionObserver(...)` for the React Bits effects, safe where the browser has none: the stand-in reports
 * every observed element as visible once, so effects still render (just without pausing off-screen).
 */
export function createVisibilityObserver(callback: IntersectionObserverCallback, options?: IntersectionObserverInit): IntersectionObserver {
  if (typeof IntersectionObserver !== 'undefined') return new IntersectionObserver(callback, options)
  const stub = {
    root: null, rootMargin: '0px', thresholds: [0], scrollMargin: '0px',
    observe: (target: Element) => callback([{ isIntersecting: true, target, intersectionRatio: 1 } as IntersectionObserverEntry], stub),
    unobserve: () => {}, disconnect: () => {}, takeRecords: () => [],
  } as unknown as IntersectionObserver
  return stub
}
