import { ArrowUpRight, Sticker } from 'lucide-react'
import type { WorkbenchTab } from '../lib/tabs'

interface FooterProps {
  onOpenApp: (tab?: WorkbenchTab) => void
}

export function Footer({ onOpenApp }: FooterProps) {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <span className="footer-brand">
          <span className="footer-brand-mark">
            <Sticker size={13} strokeWidth={2.2} />
          </span>
          DIE-CUT
        </span>
        <div className="footer-links">
          <button type="button" onClick={() => onOpenApp()}>工作台</button>
          <a href="#top">回到顶部</a>
          <a href="https://github.com/ekishion/TelegramStickerMaker" target="_blank" rel="noreferrer">
            GitHub
            <ArrowUpRight size={12} strokeWidth={2} />
          </a>
        </div>
        <span className="footer-copy">React 19 · Vite · Go — 本地优先</span>
      </div>
    </footer>
  )
}
