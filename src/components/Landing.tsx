import { ArrowRight } from 'lucide-react'
import { Nav } from './Nav'
import { Hero } from './Hero'
import { Features } from './Features'
import { Specs } from './Specs'
import { Footer } from './Footer'
import type { WorkbenchTab } from '../lib/tabs'

interface LandingProps {
  onOpenApp: (tab?: WorkbenchTab) => void
}

export function Landing({ onOpenApp }: LandingProps) {
  return (
    <div className="landing">
      <Nav onOpenApp={onOpenApp} />
      <main>
        <Hero onOpenApp={onOpenApp} />
        <Features />
        <Specs />
        <section className="cta-band">
          <div className="cta-inner" data-reveal>
            <div className="cta-copy">
              <span className="eyebrow">GET STARTED</span>
              <h2>把第一张贴纸做出来。</h2>
              <p>打开工作台，选择素材，剩下的交给浏览器。无需注册，无需上传原文件。</p>
            </div>
            <button className="btn btn-primary" type="button" onClick={() => onOpenApp()}>
              打开工作台
              <ArrowRight size={15} strokeWidth={2} />
            </button>
          </div>
        </section>
      </main>
      <Footer onOpenApp={onOpenApp} />
    </div>
  )
}
