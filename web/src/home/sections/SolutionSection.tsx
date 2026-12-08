import type { CSSProperties } from 'react'
import { CalendarClock, MessageCircleQuestion, SunMedium } from 'lucide-react'
import EnergyFlow from './EnergyFlow'
import Title from './Title'

const STEPS = [
  { icon: SunMedium, title: "Forecasts tomorrow's sun and demand", text: 'How much solar the roof will make, and how much power the factory will need, hour by hour.' },
  { icon: CalendarClock, title: 'Plans every 15 minutes: when to charge, use the battery, or start the generator', text: 'The best mix of cost and CO₂, while keeping the lights on during outages.' },
  { icon: MessageCircleQuestion, title: "Explains every decision in plain words — ask it 'why?'", text: 'The manager stays in charge: see the reason behind each choice, then approve or change it.' },
]

export default function SolutionSection({ id, headingId }: { id: string; headingId: string }) {
  return <section id={id} className="home-section home-solution" aria-labelledby={headingId}>
    <div className="home-inner">
      <header className="home-head home-reveal">
        <p className="home-kicker">02 · The solution</p>
        <Title id={headingId} text="What Gridpilot AI does" />
        <p className="home-sub">An AI plan for tomorrow, in three steps.</p>
      </header>
      <EnergyFlow />
      {/* A "how it works" timeline: the rail fills and each step lights up in turn once the slide is on screen. */}
      <div className="home-timeline">
      <div className="home-rail" aria-hidden="true"><span className="home-rail-fill" /></div>
      <ol className="home-steps">
        {STEPS.map(({ icon: Icon, title, text }, i) => <li key={title} className="home-step home-reveal" style={{ '--i': i } as CSSProperties}>
          <span className="home-step-index" aria-hidden="true">{i + 1}</span>
          <span className="home-icon home-icon--blue"><Icon aria-hidden="true" /></span>
          <h3>{title}</h3>
          <p>{text}</p>
        </li>)}
      </ol>
      </div>
    </div>
  </section>
}
