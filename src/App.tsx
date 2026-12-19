import { useCallback, useEffect, useRef, useState } from 'react'
import { CloudUpload } from 'lucide-react'
import { Landing } from './components/Landing'
import { Workbench } from './components/Workbench'
import { ShortcutsDialog } from './components/ShortcutsDialog'
import { ToastHost } from './components/ToastHost'
import { useRevealObserver } from './hooks/useRevealObserver'
import { listStickers, type CachedSticker } from './lib/stickerStore'
import { isWorkbenchTab, type WorkbenchTab } from './lib/tabs'
import { emitFiles } from './lib/fileIntake'
import { toast } from './lib/toast'

type Route = 'landing' | 'workbench'

function parseHash(): { route: Route; tab: WorkbenchTab | null } {
  const hash = window.location.hash
  if (!hash.startsWith('#/app')) return { route: 'landing', tab: null }
  const queryIndex = hash.indexOf('?')
  const query = queryIndex >= 0 ? new URLSearchParams(hash.slice(queryIndex + 1)) : null
  const raw = query?.get('tab') ?? null
  return { route: 'workbench', tab: isWorkbenchTab(raw) ? raw : null }
}

function fileExtension(file: File) {
  const fromName = file.name.includes('.') ? file.name.split('.').pop() ?? '' : ''
  if (fromName && fromName.length <= 5) return fromName.toLowerCase()
  const fromType = file.type.split('/')[1] ?? 'png'
  return fromType.replace('jpeg', 'jpg')
}

export default function App() {
  const [route, setRoute] = useState<Route>(() => parseHash().route)
  const [tab, setTab] = useState<WorkbenchTab | null>(() => parseHash().tab)
  const [cached, setCached] = useState<CachedSticker[]>([])
  const [cacheReady, setCacheReady] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)
  useRevealObserver()

  const refreshCache = useCallback(async () => {
    try {
      setCached(await listStickers())
    } catch {
      setCached([])
    } finally {
      setCacheReady(true)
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

  const handleIncomingFiles = useCallback((files: File[], source: 'paste' | 'drop') => {
    const hasVideo = files.some(file => file.type.startsWith('video/') || file.type === 'image/gif')
    const hasImage = files.some(file => file.type.startsWith('image/') && file.type !== 'image/gif')
    if (!hasVideo && !hasImage) {
      toast('没有可用的图片或视频文件', 'error')
      return
    }
    const target: WorkbenchTab = hasVideo ? 'video' : 'static'
    openApp(target)
    emitFiles(files)
    toast(source === 'paste' ? `已从剪贴板粘贴 ${files.length} 个文件` : `已添加 ${files.length} 个文件`, 'info')
  }, [openApp])

  // Global clipboard paste (images / videos)
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items
      if (!items) return
      const files: File[] = []
      let index = 0
      for (const item of Array.from(items)) {
        if (item.kind !== 'file') continue
        const raw = item.getAsFile()
        if (!raw) continue
        const name = `pasted-${Date.now()}-${index++}.${fileExtension(raw)}`
        files.push(new File([raw], name, { type: raw.type || 'image/png' }))
      }
      if (files.length === 0) return
      event.preventDefault()
      handleIncomingFiles(files, 'paste')
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [handleIncomingFiles])

  // Global drag & drop overlay
  useEffect(() => {
    const hasFiles = (event: DragEvent) => Array.from(event.dataTransfer?.types ?? []).includes('Files')

    const onEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return
      dragDepth.current += 1
      setDragging(true)
    }
    const onOver = (event: DragEvent) => {
      if (!hasFiles(event)) return
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    }
    const onLeave = (event: DragEvent) => {
      if (!hasFiles(event)) return
      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (dragDepth.current === 0) setDragging(false)
    }
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return
      const handledByDropZone = event.defaultPrevented
      if (!handledByDropZone) event.preventDefault()
      dragDepth.current = 0
      setDragging(false)
      if (handledByDropZone) return
      const files = Array.from(event.dataTransfer?.files ?? [])
      if (files.length > 0) handleIncomingFiles(files, 'drop')
    }

    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [handleIncomingFiles])

  // Global shortcuts: ? toggles shortcut panel, Esc closes it
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = !!target && (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable
      )
      if (event.key === 'Escape') {
        setShortcutsOpen(false)
        return
      }
      if (event.key === '?' && route === 'workbench' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault()
        setShortcutsOpen(value => !value)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [route])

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
          cacheReady={cacheReady}
          visible={route === 'workbench'}
          onShowShortcuts={() => setShortcutsOpen(true)}
        />
      </div>

      <ToastHost />
      <ShortcutsDialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

      <div className={`drop-overlay ${dragging ? 'is-active' : ''}`} aria-hidden={!dragging}>
        <div className="drop-overlay-inner">
          <span className="drop-overlay-icon">
            <CloudUpload size={22} strokeWidth={1.8} />
          </span>
          <strong>松开以添加文件</strong>
          <span>图片进入「静态贴纸」，GIF / 视频进入「动态贴纸」</span>
        </div>
      </div>
    </>
  )
}
