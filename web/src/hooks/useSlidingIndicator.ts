import { useLayoutEffect, useState } from 'react'

const SELECTED = ':scope > [aria-selected="true"], :scope > [aria-pressed="true"]'

/**
 * A pill that slides under the selected item of a tab list or segmented control. Give the returned ref to the
 * container: it measures the selected child into --ind-x/y/w/h and sets data-indicator="on"; CSS draws and
 * animates the pill. With no layout (a hidden panel) the attribute is absent and the selected item keeps its
 * own fill. Selection and keyboard behaviour stay entirely with the caller.
 */
export function useSlidingIndicator(): (node: HTMLElement | null) => void {
  const [node, setNode] = useState<HTMLElement | null>(null)

  useLayoutEffect(() => {
    if (!node) return
    const place = () => {
      const item = node.querySelector<HTMLElement>(SELECTED)
      if (!item?.offsetWidth) { delete node.dataset.indicator; return }
      const box = { x: item.offsetLeft, y: item.offsetTop, w: item.offsetWidth, h: item.offsetHeight }
      for (const [key, value] of Object.entries(box)) node.style.setProperty(`--ind-${key}`, `${value}px`)
      node.dataset.indicator = 'on'
    }
    place()
    const selection = new MutationObserver(place)
    selection.observe(node, { subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-pressed'] })
    // Re-measure when the bar or a button changes size: window width, web fonts, a hidden panel being shown.
    const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    for (const element of [node, ...Array.from(node.children)]) size?.observe(element)
    return () => { selection.disconnect(); size?.disconnect() }
  }, [node])

  return setNode
}
