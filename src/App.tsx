import { useCallback, useEffect, useState } from 'react'
import { Nav } from './components/Nav'
import { Hero } from './components/Hero'
import { Marquee } from './components/Marquee'
import { Workbench } from './components/Workbench'
import { Specs } from './components/Specs'
import { Footer } from './components/Footer'
import { useRevealObserver } from './hooks/useRevealObserver'
import { listStickers, type CachedSticker } from './lib/stickerStore'

export default function App() {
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

  return (
    <>
      <div className="grain" aria-hidden="true" />
      <Nav />
      <main>
        <Hero />
        <Marquee />
        <Workbench cached={cached} refreshCache={refreshCache} />
        <Specs />
      </main>
      <Footer />
    </>
  )
}
