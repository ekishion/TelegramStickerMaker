import { ArrowUp } from 'lucide-react'

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-top">
        <a href="#top" className="footer-brand">DIE-CUT <span>ATELIER</span></a>
        <a className="btn btn-sm btn-ghost" href="#top">
          <ArrowUp size={15} strokeWidth={2} />
          回到顶部
        </a>
      </div>
      <p className="footer-mark" aria-hidden="true">STICKER ATELIER</p>
      <div className="footer-bottom">
        <span>Telegram Sticker Atelier — React 19 · Vite · Go</span>
        <span>所有转码在浏览器本地完成</span>
      </div>
    </footer>
  )
}
