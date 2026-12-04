import BlurText from '../../fx/BlurText'
import { useReducedMotion } from '../../hooks/useReducedMotion'

/**
 * A slide title whose words come into focus one by one when the slide reaches the screen (React Bits BlurText).
 * Plain text with reduced motion; screen readers always get the whole title.
 */
export default function Title({ id, text, className = 'home-title' }: { id: string; text: string; className?: string }) {
  const reduced = useReducedMotion()
  return <h2 id={id} className={className}>
    {reduced ? text : <BlurText as="span" text={text} animateBy="words" trigger="view" direction="bottom" delay={140}
      stepDuration={0.5} blur={14} threshold={0.4} className="home-blur" />}
  </h2>
}
