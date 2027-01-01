import { ChartNoAxesColumn, History, House, Settings } from 'lucide-react'
import { t } from '../i18n'
import { routeHref, type Route } from '../hooks/useHashRoute'
import { cx } from './ui'

const TABS = [
  { route: 'home', key: 'home', Icon: House },
  { route: 'storico', key: 'history', Icon: History },
  { route: 'statistiche', key: 'stats', Icon: ChartNoAxesColumn },
  { route: 'impostazioni', key: 'settings', Icon: Settings },
] as const

export function NavBar({ route }: { route: Route }) {
  return (
    <nav
      aria-label={t.nav.label}
      className="tab-bar pointer-events-none fixed inset-x-0 bottom-0 z-10"
    >
      <ul className="pointer-events-auto mx-auto flex max-w-lg rounded-[2rem] bg-card px-1">
        {TABS.map(({ route: target, key, Icon }) => {
          const active = target === route
          return (
            <li key={target} className="flex-1">
              <a
                href={routeHref(target)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  'flex h-16 flex-col items-center justify-center gap-0.5 text-[0.72rem] font-semibold ticket:-mt-px ticket:rounded-b-2xl ticket:text-xs',
                  active ? 'text-primary ticket:border ticket:border-t-0 ticket:border-axis ticket:bg-(--tab)' : 'text-muted ticket:text-(--nav-ink)',
                )}
              >
                <span className={cx('rounded-full px-4 py-0.5 transition-colors ticket:p-0', active && 'bg-primary text-primary-ink ticket:bg-transparent ticket:text-primary')}>
                  <Icon size={22} strokeWidth={active ? 2.4 : 2} aria-hidden />
                </span>
                {t.nav[key]}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
