import { useEffect } from 'react'

/**
 * Adds `is-visible` to every `[data-reveal]` element once it enters the
 * viewport. Runs once on mount; elements added later are not observed.
 */
export function useRevealObserver() {
  useEffect(() => {
    const nodes = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'))
    if (nodes.length === 0) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      nodes.forEach(node => node.classList.add('is-visible'))
      return
    }

    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' })

    nodes.forEach(node => observer.observe(node))
    return () => observer.disconnect()
  }, [])
}
