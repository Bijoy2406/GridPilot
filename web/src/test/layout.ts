/**
 * jsdom has no layout, so every offset is 0. This gives elements the box named by their data-left / data-top /
 * data-width / data-height attributes, or `fallbackWidth` x 40 px. Returns a function that removes it again.
 */
export function fakeLayout(fallbackWidth = 0): () => void {
  const box: Record<string, (el: HTMLElement) => number> = {
    offsetLeft: (el) => Number(el.dataset.left ?? 0),
    offsetTop: (el) => Number(el.dataset.top ?? 0),
    offsetWidth: (el) => Number(el.dataset.width ?? fallbackWidth),
    offsetHeight: (el) => Number(el.dataset.height ?? (el.dataset.width || fallbackWidth ? 40 : 0)),
  }
  const before = Object.keys(box).map((key) => [key, Object.getOwnPropertyDescriptor(HTMLElement.prototype, key)] as const)
  for (const [key, read] of Object.entries(box)) {
    Object.defineProperty(HTMLElement.prototype, key, { configurable: true, get(this: HTMLElement) { return read(this) } })
  }
  return () => {
    for (const [key, descriptor] of before) {
      if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor)
      else Reflect.deleteProperty(HTMLElement.prototype, key)
    }
  }
}
