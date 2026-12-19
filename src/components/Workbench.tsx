import { useEffect, useState } from 'react'
import {
  Archive,
  ArrowLeft,
  Clapperboard,
  ImagePlus,
  Keyboard,
  Lock,
  Send,
  Sticker,
  type LucideIcon
} from 'lucide-react'
import type { CachedSticker } from '../lib/stickerStore'
import { WORKBENCH_TABS, type WorkbenchTab } from '../lib/tabs'
import { emitCommand } from '../lib/commands'
import { useStickerUrls } from '../hooks/useStickerUrls'
import { StaticPanel } from './panels/StaticPanel'
import { VideoPanel } from './panels/VideoPanel'
import { TransmitPanel } from './panels/TransmitPanel'
import { ArchivePanel } from './panels/ArchivePanel'

const TABS: { key: WorkbenchTab; title: string; icon: LucideIcon }[] = [
  { key: 'static', title: '静态贴纸', icon: ImagePlus },
  { key: 'video', title: '动态贴纸', icon: Clapperboard },
  { key: 'transmit', title: 'Bot 传输', icon: Send },
  { key: 'archive', title: '本地档案', icon: Archive }
]

const TAB_KEYS: Record<WorkbenchTab, string> = {
  static: '1',
  video: '2',
  transmit: '3',
  archive: '4'
}

interface WorkbenchProps {
  cached: CachedSticker[]
  refreshCache: () => Promise<void>
  initialTab: WorkbenchTab | null
  onTabChange: (tab: WorkbenchTab) => void
  onBack: () => void
  cacheReady: boolean
  visible: boolean
  onShowShortcuts: () => void
}

export function Workbench({
  cached,
  refreshCache,
  initialTab,
  onTabChange,
  onBack,
  cacheReady,
  visible,
  onShowShortcuts
}: WorkbenchProps) {
  const [active, setActive] = useState<WorkbenchTab>(initialTab ?? 'static')
  const urls = useStickerUrls(cached)

  useEffect(() => {
    if (initialTab) setActive(initialTab)
  }, [initialTab])

  const selectTab = (tab: WorkbenchTab) => {
    setActive(tab)
    onTabChange(tab)
  }

  useEffect(() => {
    if (!visible) return

    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const typing = !!target && (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable
      )

      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        if (active === 'static' || active === 'video') emitCommand('convert-all')
        else if (active === 'transmit') emitCommand('upload')
        return
      }

      if (typing || event.metaKey || event.ctrlKey || event.altKey) return

      const index = Number(event.key) - 1
      if (index >= 0 && index < WORKBENCH_TABS.length) {
        const next = WORKBENCH_TABS[index]
        if (next) {
          setActive(next)
          onTabChange(next)
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, onTabChange, visible])

  return (
    <div className="app-shell">
      <header className="app-bar">
        <div className="app-bar-left">
          <button className="back-btn" type="button" onClick={onBack}>
            <ArrowLeft size={14} strokeWidth={2} />
            首页
          </button>
          <span className="app-bar-divider" aria-hidden="true" />
          <span className="app-bar-brand">
            <span className="app-bar-mark">
              <Sticker size={14} strokeWidth={2} />
            </span>
            <span>DIE-CUT 工作台</span>
          </span>
        </div>
        <div className="app-bar-right">
          <button
            className="shortcut-btn"
            type="button"
            onClick={onShowShortcuts}
            title="查看键盘快捷键"
          >
            <Keyboard size={13} strokeWidth={2} />
            <kbd>?</kbd>
          </button>
          <span className="app-pill">
            <span className="app-pill-dot" />
            本地处理
          </span>
        </div>
      </header>

      <div className="app-layout">
        <aside className="sidebar">
          <span className="sidebar-label">工位 / WORKSPACE</span>

          <div className="sidebar-tabs" role="tablist" aria-label="工作台">
            {TABS.map(tab => {
              const Icon = tab.icon
              const selected = active === tab.key
              return (
                <button
                  key={tab.key}
                  id={`tab-${tab.key}`}
                  role="tab"
                  type="button"
                  aria-selected={selected}
                  aria-controls={`panel-${tab.key}`}
                  className={`sidebar-tab ${selected ? 'is-active' : ''}`}
                  onClick={() => selectTab(tab.key)}
                >
                  <span className="sidebar-tab-icon">
                    <Icon size={15} strokeWidth={2} />
                  </span>
                  <span className="sidebar-tab-label">{tab.title}</span>
                  {tab.key === 'archive' && cached.length > 0 && (
                    <span className="sidebar-tab-count">{cached.length}</span>
                  )}
                  <kbd>{TAB_KEYS[tab.key]}</kbd>
                </button>
              )
            })}
          </div>

          <div className="sidebar-note">
            <Lock size={14} strokeWidth={1.9} />
            <div>
              <strong>本地优先</strong>
              转码全在浏览器完成；只有上传时才经 Bot API 转发。
            </div>
          </div>

          <button className="sidebar-help" type="button" onClick={onShowShortcuts}>
            <span>
              <Keyboard size={13} strokeWidth={2} />
              快捷键
            </span>
            <kbd>?</kbd>
          </button>
        </aside>

        <main className="wb-main">
          <div className="wb-head">
            <div>
              <h1>工作台</h1>
              <p>所有转码在你的浏览器里完成；只有点击上传时，贴纸才会经 Bot API 发给 Telegram。</p>
            </div>
          </div>

          <div className="workbench">
            <div
              id="panel-static"
              role="tabpanel"
              aria-labelledby="tab-static"
              className="wb-panel"
              hidden={active !== 'static'}
            >
              <StaticPanel refreshCache={refreshCache} />
            </div>
            <div
              id="panel-video"
              role="tabpanel"
              aria-labelledby="tab-video"
              className="wb-panel"
              hidden={active !== 'video'}
            >
              <VideoPanel refreshCache={refreshCache} />
            </div>
            <div
              id="panel-transmit"
              role="tabpanel"
              aria-labelledby="tab-transmit"
              className="wb-panel"
              hidden={active !== 'transmit'}
            >
              <TransmitPanel cached={cached} urls={urls} cacheReady={cacheReady} />
            </div>
            <div
              id="panel-archive"
              role="tabpanel"
              aria-labelledby="tab-archive"
              className="wb-panel"
              hidden={active !== 'archive'}
            >
              <ArchivePanel cached={cached} urls={urls} refreshCache={refreshCache} cacheReady={cacheReady} />
            </div>
          </div>
        </main>
      </div>
    </div>
  )
}
