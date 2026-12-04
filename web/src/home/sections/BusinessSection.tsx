import { Factory, Globe2, Handshake, Wallet } from 'lucide-react'
import GlareHover from '../../fx/GlareHover'
import Title from './Title'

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
        <Title id={headingId} text="Business model" />
        <p className="home-sub">Software sold per site — and with the savings-share option, the customer pays only from money saved.</p>
      </header>
      <ul className="home-cards home-cards--4">
        {/* A glossy light streak follows the pointer across each card (React Bits GlareHover). */}
        {CARDS.map(({ icon: Icon, title, text }) => <li key={title} className="home-card-item home-reveal">
          <GlareHover className="home-card home-glare" width="100%" height="100%" background="var(--surface)" borderRadius="20px"
            borderColor="var(--line)" glareColor="#F5A623" glareOpacity={0.28} glareSize={240}>
            <span className="home-icon home-icon--amber"><Icon aria-hidden="true" /></span>
            <h3>{title}</h3>
            <p>{text}</p>
          </GlareHover>
        </li>)}
      </ul>
    </div>
  </section>
}
