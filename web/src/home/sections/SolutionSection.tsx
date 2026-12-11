import { CalendarClock, MessageCircleQuestion, SunMedium } from 'lucide-react'
import EnergyFlow from './EnergyFlow'
import Title from './Title'

const STEPS = [
  { icon: SunMedium, title: 'Forecast', text: "Predict tomorrow's sun and energy demand." },
  { icon: CalendarClock, title: 'Plan', text: 'Schedule battery, grid and generator for cost, CO₂ and outages (15-minute slots).' },
  { icon: MessageCircleQuestion, title: 'Explain', text: 'Explain every decision plainly. The manager approves or changes the plan.' },
]

export default function SolutionSection({ id, headingId }: { id: string; headingId: string }) {
  return <section id={id} className="home-section home-solution" aria-labelledby={headingId}>
    <div className="home-inner">
      <header className="home-head">
        <p className="home-kicker">02 · The solution</p>
        <Title id={headingId} text="What Gridpilot AI does" />
        <p className="home-sub">An AI plan for tomorrow, in three steps.</p>
      </header>
      <EnergyFlow />
      <div className="home-timeline">
        <div className="home-rail" aria-hidden="true"><span className="home-rail-fill" /></div>
        <ol className="home-steps">
          {STEPS.map(({ icon: Icon, title, text }, i) => <li key={title} className="home-step home-reveal">
            <span className="home-step-index" aria-hidden="true">{i + 1}</span>
            <span className="home-icon"><Icon aria-hidden="true" /></span>
            <h3>{title}</h3>
            <p>{text}</p>
          </li>)}
        </ol>
      </div>
    </div>
  </section>
}
