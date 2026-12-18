import { useEffect, useState } from 'react'
import { Archive, ArrowLeft, Clapperboard, ImagePlus, Send, Sticker, type LucideIcon } from 'lucide-react'
import type { CachedSticker } from '../lib/stickerStore'
import type { WorkbenchTab } from '../lib/tabs'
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

interface WorkbenchProps {
  cached: CachedSticker[]
  refreshCache: () => Promise<void>
  initialTab: WorkbenchTab | null
  onTabChange: (tab: WorkbenchTab) => void
  onBack: () => void
}

export function Workbench({ cached, refreshCache, initialTab, onTabChange, onBack }: WorkbenchProps) {
  const [active, setActive] = useState<WorkbenchTab>(initialTab ?? 'static')
  const urls = useStickerUrls(cached)

  useEffect(() => {
    if (initialTab) setActive(initialTab)
  }, [initialTab])

  const selectTab = (tab: WorkbenchTab) => {
    setActive(tab)
    onTabChange(tab)
  }

  return (
    <div className="app-shell">
      <header className="app-bar">
        <div className="app-bar-left">
          <button className="back-btn" type="button" onClick={onBack}>
            <ArrowLeft size={15} strokeWidth={2} />
            首页
          </button>
          <span className="app-bar-divider" aria-hidden="true" />
          <span className="app-bar-brand">
            <span className="app-bar-mark">
              <Sticker size={15} strokeWidth={2} />
            </span>
            <span>DIE-CUT 工作台</span>
          </span>
        </div>
        <div className="app-bar-right">
          <span className="app-pill">
            <span className="app-pill-dot" />
            本地处理 · {cached.length} 项档案
          </span>
        </div>
      </header>

      <main className="app-main">
        <div className="app-head">
          <div>
            <h1>工作台</h1>
            <p>所有转码在你的浏览器里完成；只有点击上传时，贴纸才会经 Bot API 发给 Telegram。</p>
          </div>
        </div>

        <div className="wb-tabs" role="tablist" aria-label="工作台">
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
                className={`wb-tab ${selected ? 'is-active' : ''}`}
                onClick={() => selectTab(tab.key)}
              >
                <Icon size={16} strokeWidth={2} />
                {tab.title}
              </button>
            )
          })}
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
            <TransmitPanel cached={cached} urls={urls} />
          </div>
          <div
            id="panel-archive"
            role="tabpanel"
            aria-labelledby="tab-archive"
            className="wb-panel"
            hidden={active !== 'archive'}
          >
            <ArchivePanel cached={cached} urls={urls} refreshCache={refreshCache} />
          </div>
        </div>
      </main>
    </div>
  )
}
