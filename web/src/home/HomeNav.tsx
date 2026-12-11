import { LayoutDashboard } from 'lucide-react'
import SiteNav from '../components/SiteNav'
import ThemeToggle from '../components/ThemeToggle'

export default function HomeNav() {
  return <SiteNav className="home-nav">
    <ThemeToggle />
    <a className="nav-pill" href="/dashboard">
      <LayoutDashboard aria-hidden="true" size={18} />
      <span>Dashboard</span>
    </a>
  </SiteNav>
}
