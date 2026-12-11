import { Factory, Globe2, Handshake, Wallet } from 'lucide-react'
import Title from './Title'

const CARDS = [
  { icon: Factory, title: 'Who pays', text: 'Factories first, then hospitals, cold storage and commercial towers.' },
  { icon: Handshake, title: 'How we sell', text: 'Through solar and battery installers.' },
  { icon: Wallet, title: 'How we earn', text: 'Monthly subscription per site by kW or verified savings share. Pricing after first pilot.' },
  { icon: Globe2, title: 'Where next', text: 'South and Southeast Asia.' },
]

export default function BusinessSection({ id, headingId }: { id: string; headingId: string }) {
  return <section id={id} className="home-section home-business" aria-labelledby={headingId}>
    <div className="home-inner">
      <header className="home-head">
        <p className="home-kicker">04 · Business</p>
        <Title id={headingId} text="Business model" />
        <p className="home-sub">Software sold per site — and with the savings-share option, the customer pays only from money saved.</p>
      </header>
      <ul className="home-cards home-cards--4">
        {CARDS.map(({ icon: Icon, title, text }) => <li key={title} className="home-card home-reveal">
          <span className="home-icon home-icon--navy"><Icon aria-hidden="true" /></span>
          <h3>{title}</h3>
          <p>{text}</p>
        </li>)}
      </ul>
    </div>
  </section>
}
