import { Asterisk, Scissors } from 'lucide-react'

const ITEMS = ['STATIC WEBP', 'VIDEO VP9', '512 PX', '3 SECONDS', '256 KB', 'LOCAL ONLY', 'BOT READY', 'DIE-CUT']
const ROW = [...ITEMS, ...ITEMS]

export function Marquee() {
  let iconIndex = 0
  return (
    <section className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {ROW.map((item, index) => {
          const useScissors = iconIndex % 3 === 0
          iconIndex += 1
          return (
            <span className="marquee-item" key={`${item}-${index}`}>
              {useScissors
                ? <Scissors size={24} strokeWidth={1.6} />
                : <Asterisk size={24} strokeWidth={1.6} />}
              {item}
            </span>
          )
        })}
      </div>
    </section>
  )
}
