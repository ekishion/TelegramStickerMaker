import { useEffect, useState } from 'react'
import { ArrowRight, ArrowUpRight, Menu, Sticker, X } from 'lucide-react'
import type { WorkbenchTab } from '../lib/tabs'

interface NavProps {
  onOpenApp: (tab?: WorkbenchTab) => void
}

const SECTIONS = [
  { id: 'features', label: '特性' },
  { id: 'specs', label: '规格' }
]

export function Nav({ onOpenApp }: NavProps) {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  const scrollTo = (id: string) => {
    setOpen(false)
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <header className={`nav ${scrolled ? 'is-scrolled' : ''}`}>
      <div className="nav-inner">
        <a
          href="#top"
          className="brand"
          aria-label="DIE-CUT 首页"
          onClick={event => {
            event.preventDefault()
            scrollTo('top')
          }}
        >
          <span className="brand-mark">
            <Sticker size={18} strokeWidth={2} />
          </span>
          <span className="brand-name">DIE-CUT</span>
          <span className="brand-sub">Sticker Studio</span>
        </a>

        <nav className="nav-links" aria-label="主要导航">
          {SECTIONS.map(section => (
            <button
              key={section.id}
              className="nav-link"
              type="button"
              onClick={() => scrollTo(section.id)}
            >
              {section.label}
            </button>
          ))}
          <a
            className="nav-link"
            href="https://github.com/ekishion/TelegramStickerMaker"
            target="_blank"
            rel="noreferrer"
          >
            GitHub
            <ArrowUpRight size={14} strokeWidth={2} />
          </a>
          <button className="btn btn-primary btn-sm nav-cta" type="button" onClick={() => onOpenApp()}>
            打开工作台
            <ArrowRight size={14} strokeWidth={2} />
          </button>
        </nav>

        <button
          className="nav-burger"
          type="button"
          aria-label={open ? '关闭菜单' : '打开菜单'}
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen(value => !value)}
        >
          {open ? <X size={19} /> : <Menu size={19} />}
        </button>
      </div>

      {open && (
        <div className="nav-mobile" id="mobile-menu">
          {SECTIONS.map(section => (
            <button key={section.id} type="button" onClick={() => scrollTo(section.id)}>
              {section.label}
            </button>
          ))}
          <a
            href="https://github.com/ekishion/TelegramStickerMaker"
            target="_blank"
            rel="noreferrer"
            onClick={() => setOpen(false)}
          >
            GitHub <ArrowUpRight size={14} />
          </a>
          <button
            className="mobile-cta"
            type="button"
            onClick={() => {
              setOpen(false)
              onOpenApp()
            }}
          >
            打开工作台
            <ArrowRight size={15} strokeWidth={2} />
          </button>
        </div>
      )}
    </header>
  )
}
