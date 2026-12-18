import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { StickerCanvas } from './StickerCanvas'
import { useMagnetic } from '../hooks/useMagnetic'

export function Hero() {
  const primaryRef = useMagnetic<HTMLAnchorElement>(0.18)

  return (
    <section className="hero" id="top">
      <StickerCanvas />
      <div className="hero-inner">
        <p className="hero-kicker">
          <span className="kicker-dot" />
          TELEGRAM STICKER ATELIER
          <span className="kicker-sep">/</span>
          浏览器本地铸造
        </p>

        <h1 className="hero-title">
          <span className="hero-line">IMAGES IN.</span>
          <span className="hero-line hero-line-serif">
            <em>Stickers</em> out.
          </span>
        </h1>

        <div className="hero-bottom">
          <p className="hero-lead">
            把图片、GIF 与视频压成符合 Telegram 规格的贴纸。转码全程在你的浏览器里发生，
            服务器只负责把你的作品交给 Bot。
          </p>
          <div className="hero-actions">
            <a ref={primaryRef} className="btn btn-primary" href="#studio">
              进入工作台
              <ArrowDownRight size={18} strokeWidth={2.2} />
            </a>
            <a className="btn btn-ghost" href="#specs">
              查看规格
              <ArrowUpRight size={16} strokeWidth={2} />
            </a>
          </div>
        </div>

        <div className="hero-meta">
          <div className="meta-item">
            <span className="meta-num">01</span>
            <span className="meta-label">静态贴纸</span>
            <small>PNG / JPG / WEBP → 512px</small>
          </div>
          <div className="meta-item">
            <span className="meta-num">02</span>
            <span className="meta-label">动态贴纸</span>
            <small>GIF / MP4 / WEBM → VP9</small>
          </div>
          <div className="meta-item">
            <span className="meta-num">03</span>
            <span className="meta-label">Bot 上传</span>
            <small>批量创建或追加贴纸包</small>
          </div>
        </div>
      </div>
      <div className="hero-scroll" aria-hidden="true">
        <span>SCROLL TO PRESS</span>
        <span className="hero-scroll-line" />
      </div>
    </section>
  )
}
