import { describe, expect, it } from 'vitest'
import { filterAndSortStickers } from '@/lib/archiveFilter'
import type { CachedSticker } from '@/lib/stickerStore'

const sticker = (overrides: Partial<CachedSticker>): CachedSticker => ({
  id: 'id',
  name: 'sticker.webp',
  type: 'static',
  mime: 'image/webp',
  size: 100,
  createdAt: 0,
  blob: new Blob([]),
  ...overrides
})

const sample: CachedSticker[] = [
  sticker({ id: 'a', name: 'alpha.webp', type: 'static', size: 300, createdAt: 100 }),
  sticker({ id: 'b', name: 'beta.webm', type: 'video', size: 100, createdAt: 200 }),
  sticker({ id: 'c', name: 'gamma.webp', type: 'static', size: 200, createdAt: 300 })
]

describe('filterAndSortStickers', () => {
  it('filters by type', () => {
    expect(filterAndSortStickers(sample, 'video', '', 'newest').map(s => s.id)).toEqual(['b'])
    expect(filterAndSortStickers(sample, 'static', '', 'newest').map(s => s.id)).toEqual(['c', 'a'])
  })

  it('filters by case-insensitive name query', () => {
    expect(filterAndSortStickers(sample, 'all', 'ALPHA', 'newest').map(s => s.id)).toEqual(['a'])
  })

  it('sorts by date and size', () => {
    expect(filterAndSortStickers(sample, 'all', '', 'newest').map(s => s.id)).toEqual(['c', 'b', 'a'])
    expect(filterAndSortStickers(sample, 'all', '', 'oldest').map(s => s.id)).toEqual(['a', 'b', 'c'])
    expect(filterAndSortStickers(sample, 'all', '', 'largest').map(s => s.id)).toEqual(['a', 'c', 'b'])
    expect(filterAndSortStickers(sample, 'all', '', 'smallest').map(s => s.id)).toEqual(['b', 'c', 'a'])
  })
})
