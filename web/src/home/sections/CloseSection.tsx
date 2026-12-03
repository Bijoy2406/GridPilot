import { ArrowRight, MessageCircleQuestion } from 'lucide-react'

export const HONESTY = 'Simulated factory data · historical replay · illustrative model of the DIU campus'

export default function CloseSection({ id, headingId }: { id: string; headingId: string }) {
  return <section id={id} className="home-section home-close" aria-labelledby={headingId}>
    <div className="home-inner home-close-inner home-reveal">
      <p className="home-kicker">05 · Try it</p>
      <h2 id={headingId} className="home-title home-close-title">See it live</h2>
      <p className="home-sub">Open the dashboard, move the cost and CO₂ slider, and ask the AI why it made each choice.</p>
      <div className="home-actions home-actions--center">
        <a className="home-button home-button--primary" href="/dashboard">
          Open the live dashboard <ArrowRight aria-hidden="true" size={18} />
        </a>
        <a className="home-button home-button--ghost" href="/dashboard#ask">
          <MessageCircleQuestion aria-hidden="true" size={18} /> Ask the AI why
        </a>
      </div>
      <p className="home-honesty">{HONESTY}</p>
      <p className="home-credit">Built for the International AI Builders Congress 2026, hosted by Daffodil International University</p>
    </div>
  </section>
}
