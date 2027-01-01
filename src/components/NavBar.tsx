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
    <nav aria-label={t.nav.label} className="fixed inset-x-0 bottom-0 z-10 border-t border-axis bg-tray pb-[env(safe-area-inset-bottom)]">
      <ul className="mx-auto flex max-w-lg px-2">
        {TABS.map(({ route: target, key, Icon }) => {
          const active = target === route
          return (
            <li key={target} className="flex-1">
              {/* La sezione aperta è una linguetta attaccata alla pagina. */}
              <a
                href={routeHref(target)}
                aria-current={active ? 'page' : undefined}
                className={cx(
                  '-mt-px flex h-16 flex-col items-center justify-center gap-0.5 rounded-b-2xl text-xs font-semibold',
                  active ? 'border border-t-0 border-axis bg-(--tab) text-primary' : 'text-(--nav-ink)',
                )}
              >
                <Icon size={22} strokeWidth={active ? 2.4 : 1.9} aria-hidden />
                {t.nav[key]}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
