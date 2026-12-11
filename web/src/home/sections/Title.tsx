import type { CSSProperties } from 'react'

export default function Title({ id, text, className = 'home-title' }: { id: string; text: string; className?: string }) {
  return (
    <h2 id={id} className={className}>
      {text.split(/(\S+)/).map((part, index) => {
        // The even parts keep the original whitespace between words.
        if (index % 2 === 0) return part

        return <span key={index} className="home-title-word" style={{ '--i': (index - 1) / 2 } as CSSProperties}>{part}</span>
      })}
    </h2>
  )
}
