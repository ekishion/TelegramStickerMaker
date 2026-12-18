import { useEffect, useRef } from 'react'

interface Chip {
  label: string
  accent: boolean
  size: number
  radius: number
  x: number
  y: number
  ax: number
  ay: number
  vx: number
  vy: number
  rot: number
  rot0: number
  vrot: number
  phase: number
  freq: number
}

const LABELS = ['WEBP', 'PNG', 'GIF', 'VP9', '512', '3S', 'BOT', 'WEBM']
const SLOTS = [
  { fx: 0.78, fy: 0.2, size: 118 },
  { fx: 0.55, fy: 0.52, size: 90 },
  { fx: 0.88, fy: 0.62, size: 100 },
  { fx: 0.4, fy: 0.16, size: 76 },
  { fx: 0.68, fy: 0.85, size: 84 },
  { fx: 0.92, fy: 0.32, size: 70 },
  { fx: 0.3, fy: 0.78, size: 74 },
  { fx: 0.62, fy: 0.14, size: 64 }
]

/**
 * Interactive field of die-cut sticker chips. Physics: spring back to anchor,
 * pointer repulsion, idle wander, rotational springs. Pauses offscreen or in
 * reduced-motion mode.
 */
export function StickerCanvas() {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const host = hostRef.current
    const canvas = canvasRef.current
    if (!host || !canvas) return

    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let raf = 0
    let running = false
    let inView = true
    let width = 0
    let height = 0
    let dpr = 1
    let last = 0
    let time = 0
    let chips: Chip[] = []
    let pointer = { x: -9999, y: -9999 }

    const palette = {
      face: '#f3efe4',
      edge: '#faf7ef',
      ink: '#101012',
      accent: '#ff4a1f',
      line: 'rgba(243, 239, 228, 0.18)'
    }
    const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)')

    const roundRect = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
      c.beginPath()
      c.moveTo(x + r, y)
      c.arcTo(x + w, y, x + w, y + h, r)
      c.arcTo(x + w, y + h, x, y + h, r)
      c.arcTo(x, y + h, x, y, r)
      c.arcTo(x, y, x + w, y, r)
      c.closePath()
    }

    const buildChips = (scale: number) => {
      chips = SLOTS.map((slot, i) => {
        const size = Math.round(slot.size * scale)
        return {
          label: LABELS[i % LABELS.length],
          accent: i === 0,
          size,
          radius: size * 0.26,
          x: slot.fx * width,
          y: slot.fy * height,
          ax: slot.fx * width,
          ay: slot.fy * height,
          vx: 0,
          vy: 0,
          rot: 0,
          rot0: (i % 2 === 0 ? 1 : -1) * (0.06 + (i % 3) * 0.05),
          vrot: 0,
          phase: i * 1.7,
          freq: 0.5 + (i % 4) * 0.16
        }
      })
    }

    const resize = () => {
      const rect = host.getBoundingClientRect()
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = rect.width
      height = rect.height
      canvas.width = Math.max(1, Math.round(width * dpr))
      canvas.height = Math.max(1, Math.round(height * dpr))

      // Shrink the chips on narrow viewports so they stay a backdrop instead of
      // covering the hero copy.
      const scale = width < 760 ? Math.max(0.5, width / 760) : 1

      if (!chips.length) {
        buildChips(scale)
      } else {
        chips.forEach((chip, i) => {
          const slot = SLOTS[i % SLOTS.length]
          const size = Math.round(slot.size * scale)
          chip.ax = slot.fx * width
          chip.ay = slot.fy * height
          chip.size = size
          chip.radius = size * 0.26
        })
      }
    }

    const draw = () => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.clearRect(0, 0, width, height)

      // Dashed die-cut outlines drifting behind the chips
      ctx.save()
      ctx.strokeStyle = palette.line
      ctx.lineWidth = 1
      ctx.setLineDash([7, 9])
      ctx.lineDashOffset = -time * 14
      ctx.beginPath()
      ctx.arc(width * 0.82, height * 0.44, Math.min(width, height) * 0.42, 0, Math.PI * 2)
      ctx.stroke()
      ctx.lineDashOffset = time * 10
      ctx.beginPath()
      ctx.arc(width * 0.46, height * 0.86, Math.min(width, height) * 0.3, 0, Math.PI * 2)
      ctx.stroke()
      ctx.restore()

      for (const chip of chips) {
        const s = chip.size
        ctx.save()
        ctx.translate(chip.x, chip.y)
        ctx.rotate(chip.rot)

        // Die-cut edge
        ctx.shadowColor = 'rgba(0, 0, 0, 0.35)'
        ctx.shadowBlur = 22
        ctx.shadowOffsetY = 9
        ctx.fillStyle = palette.edge
        roundRect(ctx, -s / 2 - 5, -s / 2 - 5, s + 10, s + 10, chip.radius + 6)
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.shadowBlur = 0
        ctx.shadowOffsetY = 0

        // Sticker face
        ctx.fillStyle = chip.accent ? palette.accent : palette.face
        roundRect(ctx, -s / 2, -s / 2, s, s, chip.radius)
        ctx.fill()

        // Label
        ctx.fillStyle = palette.ink
        ctx.font = `700 ${Math.round(s * 0.2)}px "JetBrains Mono Variable", ui-monospace, monospace`
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(chip.label, 0, 1)
        ctx.restore()
      }
    }

    const step = (now: number) => {
      if (!last) last = now
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      time += dt

      for (const chip of chips) {
        // Spring back toward the anchor
        chip.vx += (chip.ax - chip.x) * 3.2 * dt
        chip.vy += (chip.ay - chip.y) * 3.2 * dt

        // Pointer repulsion
        const dx = chip.x - pointer.x
        const dy = chip.y - pointer.y
        const dist = Math.hypot(dx, dy)
        const range = 170
        if (dist < range && dist > 0.01) {
          const push = ((range - dist) / range) * 1400
          chip.vx += (dx / dist) * push * dt
          chip.vy += (dy / dist) * push * dt
        }

        // Idle wander
        chip.vx += Math.sin(time * chip.freq + chip.phase) * 26 * dt
        chip.vy += Math.cos(time * chip.freq * 0.8 + chip.phase) * 20 * dt

        chip.vx *= 0.94
        chip.vy *= 0.94
        chip.x += chip.vx * dt
        chip.y += chip.vy * dt

        // Rotation springs home
        chip.vrot += (chip.rot0 - chip.rot) * 5 * dt
        chip.vrot *= 0.9
        chip.rot += chip.vrot * dt

        // Walls
        const m = chip.size / 2 + 14
        if (chip.x < m) { chip.x = m; chip.vx *= -0.5 }
        if (chip.x > width - m) { chip.x = width - m; chip.vx *= -0.5 }
        if (chip.y < m) { chip.y = m; chip.vy *= -0.5 }
        if (chip.y > height - m) { chip.y = height - m; chip.vy *= -0.5 }
      }

      draw()
      if (running) raf = requestAnimationFrame(step)
    }

    const staticRender = () => {
      for (const chip of chips) {
        chip.x = chip.ax + Math.sin(chip.phase) * 6
        chip.y = chip.ay + Math.cos(chip.phase) * 6
        chip.rot = chip.rot0
      }
      draw()
    }

    const start = () => {
      if (running || !inView || reducedQuery.matches) return
      running = true
      last = 0
      raf = requestAnimationFrame(step)
    }

    const stop = () => {
      running = false
      cancelAnimationFrame(raf)
    }

    const surface = host.parentElement ?? host
    const onPointerMove = (event: PointerEvent) => {
      const bounds = canvas.getBoundingClientRect()
      pointer = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
    }
    const onPointerLeave = () => {
      pointer = { x: -9999, y: -9999 }
    }

    resize()
    surface.addEventListener('pointermove', onPointerMove)
    surface.addEventListener('pointerleave', onPointerLeave)

    const ro = new ResizeObserver(() => {
      resize()
      if (!running) staticRender()
    })
    ro.observe(host)

    const vo = new IntersectionObserver(entries => {
      inView = Boolean(entries[0]?.isIntersecting)
      if (inView) start()
      else stop()
    }, { threshold: 0 })
    vo.observe(host)

    const onVisibility = () => {
      if (document.hidden) stop()
      else start()
    }
    document.addEventListener('visibilitychange', onVisibility)

    if (reducedQuery.matches) staticRender()
    else start()

    return () => {
      stop()
      surface.removeEventListener('pointermove', onPointerMove)
      surface.removeEventListener('pointerleave', onPointerLeave)
      document.removeEventListener('visibilitychange', onVisibility)
      ro.disconnect()
      vo.disconnect()
    }
  }, [])

  return (
    <div ref={hostRef} className="sticker-field" aria-hidden="true">
      <canvas ref={canvasRef} />
    </div>
  )
}
