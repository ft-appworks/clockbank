import { useSyncExternalStore } from 'react'

export const ROUTES = ['home', 'storico', 'statistiche', 'impostazioni'] as const
export type Route = (typeof ROUTES)[number]

function current(): Route {
  const name = location.hash.replace(/^#\/?/, '')
  return ROUTES.find((r) => r === name) ?? 'home'
}

function subscribe(onChange: () => void) {
  window.addEventListener('hashchange', onChange)
  return () => window.removeEventListener('hashchange', onChange)
}

export const routeHref = (route: Route) => (route === 'home' ? '#/' : `#/${route}`)

export function useHashRoute(): Route {
  return useSyncExternalStore(subscribe, current)
}
