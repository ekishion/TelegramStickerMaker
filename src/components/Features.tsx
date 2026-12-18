import { Archive, Cpu, Send, type LucideIcon } from 'lucide-react'

interface Feature {
  icon: LucideIcon
  title: string
  text: string
  meta: string
}

const FEATURES: Feature[] = [
  {
    icon: Cpu,
    title: '浏览器本地转码',
    text: '图片用 Canvas 缩放导出，视频用 MediaRecorder 编码 VP9，GIF 交给 ffmpeg.wasm。原文件从不离开你的设备。',
    meta: 'Canvas · MediaRecorder · ffmpeg.wasm'
  },
  {
    icon: Send,
    title: '一步发布到 Telegram',
    text: '验证 Bot Token 后批量上传，自动创建新贴纸包或追加到已有贴纸包；失败项可单独重试。',
    meta: 'Batch upload · auto create / append'
  },
  {
    icon: Archive,
    title: '本地档案，随时可取',
    text: '转换完成的贴纸保存在 IndexedDB 中，支持筛选、下载、删除，也直接作为上传的待选列表。',
    meta: 'IndexedDB · 180 项 / 40MB'
  }
]

export function Features() {
  return (
    <section className="section" id="features">
      <div className="section-inner">
        <header className="section-head" data-reveal>
          <span className="eyebrow">FEATURES</span>
          <h2>为贴纸而生的浏览器工作台</h2>
          <p>从素材到贴纸包，所有重活都在你的设备上完成，服务器只负责把成品交给 Telegram。</p>
        </header>

        <div className="feature-grid">
          {FEATURES.map(({ icon: Icon, title, text, meta }, index) => (
            <article
              className="feature-card"
              key={title}
              data-reveal
              style={{ transitionDelay: `${index * 80}ms` }}
            >
              <span className="feature-icon">
                <Icon size={21} strokeWidth={1.9} />
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
              <span className="feature-meta">{meta}</span>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
