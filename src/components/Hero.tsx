import { ArrowRight, Clapperboard, ImagePlus, Send, Sparkles } from 'lucide-react'
import type { WorkbenchTab } from '../lib/tabs'

interface HeroProps {
  onOpenApp: (tab?: WorkbenchTab) => void
}

export function Hero({ onOpenApp }: HeroProps) {
  return (
    <section className="hero" id="top">
      <div className="hero-bg" aria-hidden="true">
        <div className="hero-grid" />
        <span className="aurora aurora-a" />
        <span className="aurora aurora-b" />
        <span className="aurora aurora-c" />
      </div>

      <div className="hero-inner">
        <span className="hero-badge">
          <span className="hero-badge-icon">
            <Sparkles size={13} strokeWidth={2.2} />
          </span>
          本地优先 · 浏览器内完成转码
        </span>

        <h1 className="hero-title">
          把图片、GIF 和视频，变成 <span className="grad">Telegram 贴纸</span>。
        </h1>

        <p className="hero-lead">
          无需安装，无需上传原文件。静态与动态贴纸在浏览器本地压制，符合 512px / 3s / 256KB 的官方规范，
          一键通过 Bot 发布到你的贴纸包。
        </p>

        <button className="prompt-bar" type="button" onClick={() => onOpenApp()}>
          <span className="prompt-bar-icon">
            <Sparkles size={17} strokeWidth={2} />
          </span>
          <span className="prompt-bar-text">拖入图片、GIF 或视频，即刻制作贴纸…</span>
          <span className="prompt-bar-go">
            <ArrowRight size={18} strokeWidth={2.2} />
          </span>
        </button>

        <div className="hero-chips">
          <button className="hero-chip" type="button" onClick={() => onOpenApp('static')}>
            <ImagePlus size={15} strokeWidth={2} />
            静态贴纸 · 512px
          </button>
          <button className="hero-chip" type="button" onClick={() => onOpenApp('video')}>
            <Clapperboard size={15} strokeWidth={2} />
            动态贴纸 · VP9 · 3s
          </button>
          <button className="hero-chip" type="button" onClick={() => onOpenApp('transmit')}>
            <Send size={15} strokeWidth={2} />
            Bot 上传
          </button>
        </div>

        <div className="hero-preview" aria-hidden="true">
          <div className="hero-preview-inner">
            <div className="preview-bar">
              <div className="preview-dots">
                <span className="preview-dot" />
                <span className="preview-dot" />
                <span className="preview-dot" />
              </div>
              <div className="preview-tabs">
                <span className="preview-tab active">
                  <ImagePlus size={12} strokeWidth={2} />
                  静态
                </span>
                <span className="preview-tab">
                  <Clapperboard size={12} strokeWidth={2} />
                  动态
                </span>
                <span className="preview-tab">
                  <Send size={12} strokeWidth={2} />
                  传输
                </span>
              </div>
            </div>
            <div className="preview-body">
              <div className="preview-card">
                <span className="preview-thumb">
                  <ImagePlus size={26} strokeWidth={1.6} />
                </span>
                <strong>photo-01.png</strong>
                <span>512 × 512 · 4.2 KB</span>
                <span className="preview-bar-fill"><i /></span>
              </div>
              <div className="preview-card">
                <span className="preview-thumb b">
                  <Clapperboard size={26} strokeWidth={1.6} />
                </span>
                <strong>motion.gif</strong>
                <span>VP9 · 3.0s · 184 KB</span>
                <span className="preview-bar-fill short"><i /></span>
              </div>
              <div className="preview-card">
                <span className="preview-thumb c">
                  <Send size={26} strokeWidth={1.6} />
                </span>
                <strong>my_pack</strong>
                <span>12 张贴纸 · 已发布</span>
                <span className="preview-bar-fill long"><i /></span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
