import { useCallback, useEffect, useState } from 'react'
import { Landing } from './components/Landing'
import { Workbench } from './components/Workbench'
import { useRevealObserver } from './hooks/useRevealObserver'
import { listStickers, type CachedSticker } from './lib/stickerStore'
import { isWorkbenchTab, type WorkbenchTab } from './lib/tabs'

type Route = 'landing' | 'workbench'

function parseHash(): { route: Route; tab: WorkbenchTab | null } {
  const hash = window.location.hash
  if (!hash.startsWith('#/app')) return { route: 'landing', tab: null }
  const queryIndex = hash.indexOf('?')
  const query = queryIndex >= 0 ? new URLSearchParams(hash.slice(queryIndex + 1)) : null
  const raw = query?.get('tab') ?? null
  return { route: 'workbench', tab: isWorkbenchTab(raw) ? raw : null }
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseHash().route)
  const [tab, setTab] = useState<WorkbenchTab | null>(() => parseHash().tab)
  const [cached, setCached] = useState<CachedSticker[]>([])
  useRevealObserver()

  const refreshCache = useCallback(async () => {
    try {
      setCached(await listStickers())
    } catch {
      setCached([])
    }
  }, [])

  useEffect(() => {
    void refreshCache()
  }, [refreshCache])

  useEffect(() => {
    const sync = () => {
      const next = parseHash()
      setRoute(next.route)
      setTab(next.tab)
      if (next.route === 'workbench') window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', sync)
    window.addEventListener('popstate', sync)
    return () => {
      window.removeEventListener('hashchange', sync)
      window.removeEventListener('popstate', sync)
    }
  }, [])

  const openApp = useCallback((nextTab?: WorkbenchTab) => {
    const hash = nextTab ? `#/app?tab=${nextTab}` : '#/app'
    if (window.location.hash === hash) {
      setRoute('workbench')
      setTab(nextTab ?? null)
      window.scrollTo({ top: 0 })
      return
    }
    window.location.hash = hash
  }, [])

  const closeApp = useCallback(() => {
    if (window.location.hash.startsWith('#/app')) {
      history.pushState(null, '', window.location.pathname + window.location.search)
    }
    setRoute('landing')
    setTab(null)
    window.scrollTo({ top: 0 })
  }, [])

  const syncTab = useCallback((next: WorkbenchTab) => {
    setTab(next)
    history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/app?tab=${next}`)
  }, [])

  return (
    <>
      <div hidden={route !== 'landing'}>
        <Landing onOpenApp={openApp} />
      </div>
      <div hidden={route !== 'workbench'}>
        <Workbench
          cached={cached}
          refreshCache={refreshCache}
          initialTab={tab}
          onTabChange={syncTab}
          onBack={closeApp}
        />
      </div>
    </>
  )
}
