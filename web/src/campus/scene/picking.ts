import type { ThreeEvent } from '@react-three/fiber'

export interface Interaction {
  selectedId: string | null
  hoveredId: string | null
  onSelect?: (id: string | null) => void
  onHover?: (id: string | null) => void
}

/** Pointer handlers for every mesh that belongs to building `id` (body and landmark details alike). */
export function pickHandlers(id: string, interaction: Interaction) {
  const { onSelect, onHover } = interaction
  return {
    userData: { buildingId: id },
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation()
      if (typeof e.delta === 'number' && e.delta > 6) return
      onSelect?.(id)
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      if (onSelect) document.body.style.cursor = 'pointer' // nothing to click in the hero
      onHover?.(id)
    },
    onPointerOut: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      document.body.style.cursor = ''
      onHover?.(null)
    },
  }
}

export interface HoverGate { set: (id: string | null) => void; dispose: () => void }

/**
 * Steadies hover across the several meshes of one building: moving from the walls onto the dome fires
 * pointer-out (null) then pointer-over (same id). A null is only passed on after `delayMs` with no new id,
 * and repeated ids are dropped, so the highlight never flickers.
 */
export function createHoverGate(emit: (id: string | null) => void, delayMs = 60): HoverGate {
  let current: string | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  const cancel = () => {
    if (timer !== null) clearTimeout(timer)
    timer = null
  }
  return {
    set(id) {
      if (id === null) {
        if (current === null || timer !== null) return
        timer = setTimeout(() => {
          timer = null
          current = null
          emit(null)
        }, delayMs)
        return
      }
      cancel()
      if (id !== current) {
        current = id
        emit(id)
      }
    },
    dispose: cancel,
  }
}
