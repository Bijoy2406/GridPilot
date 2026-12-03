import { Factory, Globe2, Handshake, Wallet } from 'lucide-react'

const CARDS = [
  { icon: Factory, title: 'Who pays', text: 'Factories first, then hospitals, cold storage and commercial towers — sites with solar, a battery or a diesel generator.' },
  { icon: Handshake, title: 'How we sell', text: 'Through solar and battery installers, who bundle Gridpilot AI with the systems they already sell.' },
  { icon: Wallet, title: 'How we earn', text: 'A monthly subscription per site, priced by size (kW), or a share of verified savings. Prices set after the first pilot.' },
  { icon: Globe2, title: 'Where next', text: 'South and Southeast Asia: the same costly peak hours and unreliable grids.' },
]

export default function BusinessSection({ id, headingId }: { id: string; headingId: string }) {
  return <section id={id} className="home-section home-business" aria-labelledby={headingId}>
    <div className="home-inner">
      <header className="home-head home-reveal">
        <p className="home-kicker">04 · Business</p>
        <h2 id={headingId} className="home-title">Business model</h2>
        <p className="home-sub">Software sold per site — and with the savings-share option, the customer pays only from money saved.</p>
      </header>
      <ul className="home-cards home-cards--4">
        {CARDS.map(({ icon: Icon, title, text }) => <li key={title} className="home-card home-reveal">
          <span className="home-icon home-icon--amber"><Icon aria-hidden="true" /></span>
          <h3>{title}</h3>
          <p>{text}</p>
        </li>)}
      </ul>
    </div>
  </section>
}
