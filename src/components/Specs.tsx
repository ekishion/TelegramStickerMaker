import { HardDrive, Lock, Ruler, Timer, Upload, type LucideIcon } from 'lucide-react'

interface SpecItem {
  num: string
  unit: string
  icon: LucideIcon
  title: string
  text: string
}

const SPECS: SpecItem[] = [
  {
    num: '512',
    unit: 'px',
    icon: Ruler,
    title: '长边像素',
    text: '任意比例的图片都会被等比压到长边 512px，短边按比例自动计算。'
  },
  {
    num: '3',
    unit: 's',
    icon: Timer,
    title: '动态时长',
    text: 'GIF、MP4 与 WEBM 转成 VP9 编码的 WebM，超过 3 秒的部分会被裁掉。'
  },
  {
    num: '256',
    unit: 'KB',
    icon: HardDrive,
    title: '视频体积',
    text: '编码器会按阶梯降低码率，直到输出落在 256KB 以内。'
  },
  {
    num: '50',
    unit: 'MB',
    icon: Upload,
    title: '素材上限',
    text: '更大的源视频请先裁剪；静态贴纸的体积上限是 512KB。'
  }
]

export function Specs() {
  return (
    <section className="specs" id="specs">
      <header className="section-head" data-reveal>
        <span className="eyebrow">03 — SPEC SHEET</span>
        <h2>规格</h2>
        <p>Telegram 对贴纸的硬性约束，由浏览器端编码器与 Go 代理两侧共同校验。</p>
      </header>

      <div className="specs-list">
        {SPECS.map(({ num, unit, icon: Icon, title, text }) => (
          <article className="spec-row" key={title} data-reveal>
            <span className="spec-num">{num}<small>{unit}</small></span>
            <span className="spec-icon"><Icon size={20} strokeWidth={1.7} /></span>
            <div className="spec-copy">
              <h3>{title}</h3>
              <p>{text}</p>
            </div>
          </article>
        ))}
      </div>

      <aside className="specs-note" data-reveal>
        <span className="specs-note-icon"><Lock size={18} strokeWidth={1.8} /></span>
        <p>
          <strong>本地优先。</strong>
          你的文件不会上传到本服务的服务器；只有点击「上传到 Telegram」时，贴纸字节才会经 Bot API 转发给 Telegram。
        </p>
      </aside>
    </section>
  )
}
