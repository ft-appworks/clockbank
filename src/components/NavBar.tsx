import { ChartNoAxesColumn, History, House, Settings } from 'lucide-react'
import { routeHref, type Route } from '../hooks/useHashRoute'
import { cx } from './ui'

const TABS = [
  { route: 'home', label: 'Home', Icon: House },
  { route: 'storico', label: 'Storico', Icon: History },
  { route: 'statistiche', label: 'Statistiche', Icon: ChartNoAxesColumn },
  { route: 'impostazioni', label: 'Impostazioni', Icon: Settings },
] as const

export function NavBar({ route }: { route: Route }) {
  return (
    <nav
      aria-label="Sezioni"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card pb-[env(safe-area-inset-bottom)]"
    >
      <ul className="mx-auto flex max-w-lg">
        {TABS.map(({ route: target, label, Icon }) => {
          const active = target === route
          return (
            <li key={target} className="flex-1">
              <a
                href={routeHref(target)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex h-16 flex-col items-center justify-center gap-0.5 text-[0.72rem] font-semibold',
                  active ? 'text-primary' : 'text-muted',
                )}
              >
                <span className={cx('rounded-full px-4 py-0.5 transition-colors', active && 'bg-primary-soft')}>
                  <Icon size={22} strokeWidth={active ? 2.4 : 2} aria-hidden />
                </span>
                {label}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
