import { LayoutDashboard } from 'lucide-react'
import ThemeToggle from '../components/ThemeToggle'

export default function HomeNav({ theme }: { theme: 'light' | 'dark' }) {
  return <header className="home-nav">
    <a className="home-nav-brand" href="/" aria-label="GridPilot AI home">
      <img src={theme === 'dark' ? '/logo-mark-light.png' : '/logo-mark.png'} alt="" width={32} height={32} />
      <span>GridPilot <strong>AI</strong></span>
    </a>
    <div className="home-nav-actions">
      <ThemeToggle />
      <a className="home-nav-link" href="/dashboard">
        <LayoutDashboard aria-hidden="true" size={18} />
        <span>Dashboard</span>
      </a>
    </div>
  </header>
}
