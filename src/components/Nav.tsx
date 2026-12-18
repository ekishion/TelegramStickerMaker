import { useEffect, useState } from 'react'
import { ArrowUpRight, Menu, Sticker, X } from 'lucide-react'

const LINKS = [
  { href: '#studio', label: '工作台' },
  { href: '#specs', label: '规格' }
]

export function Nav() {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header className={`nav ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="nav-inner">
        <a href="#top" className="brand" aria-label="DIE-CUT 首页" onClick={() => setOpen(false)}>
          <span className="brand-mark">
            <Sticker size={18} strokeWidth={2} />
          </span>
          <span className="brand-name">DIE-CUT</span>
          <span className="brand-sub">ATELIER</span>
        </a>

        <nav className="nav-links" aria-label="主要导航">
          {LINKS.map(link => (
            <a key={link.href} href={link.href} className="nav-link">
              {link.label}
            </a>
          ))}
          <a
            className="nav-link nav-link-ext"
            href="https://github.com/ekishion/TelegramStickerMaker"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
            <ArrowUpRight size={14} strokeWidth={2} />
          </a>
        </nav>

        <button
          className="nav-burger"
          type="button"
          aria-label={open ? '关闭菜单' : '打开菜单'}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen(value => !value)}
        >
          {open ? <X size={20} /> : <Menu size={20} />}
        </button>
      </div>

      {open && (
        <div className="nav-mobile" id="mobile-menu">
          {LINKS.map(link => (
            <a key={link.href} href={link.href} onClick={() => setOpen(false)}>
              {link.label}
            </a>
          ))}
          <a
            href="https://github.com/ekishion/TelegramStickerMaker"
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpen(false)}
          >
            GitHub <ArrowUpRight size={14} />
          </a>
        </div>
      )}
    </header>
  )
}
