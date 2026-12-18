import { useState } from 'react'
import { Archive, Clapperboard, ImagePlus, Send, type LucideIcon } from 'lucide-react'
import type { CachedSticker } from '../lib/stickerStore'
import { useStickerUrls } from '../hooks/useStickerUrls'
import { StaticPanel } from './panels/StaticPanel'
import { VideoPanel } from './panels/VideoPanel'
import { TransmitPanel } from './panels/TransmitPanel'
import { ArchivePanel } from './panels/ArchivePanel'

type TabKey = 'static' | 'video' | 'transmit' | 'archive'

const TABS: { key: TabKey; index: string; title: string; sub: string; icon: LucideIcon }[] = [
  { key: 'static', index: '01', title: '静态', sub: 'PNG / JPG / WEBP → 512px', icon: ImagePlus },
  { key: 'video', index: '02', title: '动态', sub: 'GIF / MP4 / WEBM → VP9', icon: Clapperboard },
  { key: 'transmit', index: '03', title: '传输', sub: 'Bot → Telegram 贴纸包', icon: Send },
  { key: 'archive', index: '04', title: '档案', sub: 'IndexedDB 本地缓存', icon: Archive }
]

interface WorkbenchProps {
  cached: CachedSticker[]
  refreshCache: () => Promise<void>
}

export function Workbench({ cached, refreshCache }: WorkbenchProps) {
  const [active, setActive] = useState<TabKey>('static')
  const urls = useStickerUrls(cached)

  return (
    <section className="studio" id="studio">
      <header className="section-head" data-reveal>
        <span className="eyebrow">02 — THE PRESS</span>
        <h2>工作台</h2>
        <p>四个工位，一条流水线：转码、压制、发射、归档。所有重活都在你的浏览器里完成。</p>
      </header>

      <div className="workbench" data-reveal>
        <aside className="wb-rail" role="tablist" aria-orientation="vertical" aria-label="工作台">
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
                onClick={() => setActive(tab.key)}
              >
                <span className="wb-tab-index">{tab.index}</span>
                <span className="wb-tab-icon">
                  <Icon size={18} strokeWidth={1.8} />
                </span>
                <span className="wb-tab-text">
                  <strong>{tab.title}</strong>
                  <small>{tab.sub}</small>
                </span>
              </button>
            )
          })}
        </aside>

        <div className="wb-stage">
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
      </div>
    </section>
  )
}
