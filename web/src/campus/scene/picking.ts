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
      onSelect?.(id)
    },
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      document.body.style.cursor = 'pointer'
      onHover?.(id)
    },
    onPointerOut: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation()
      document.body.style.cursor = ''
      onHover?.(null)
    },
  }
}
