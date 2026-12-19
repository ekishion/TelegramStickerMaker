import type { CachedSticker } from './stickerStore'

export type ArchiveFilter = 'all' | 'static' | 'video'
export type ArchiveSort = 'newest' | 'oldest' | 'largest' | 'smallest'

export function filterAndSortStickers(
  stickers: CachedSticker[],
  filter: ArchiveFilter,
  query: string,
  sort: ArchiveSort
): CachedSticker[] {
  const needle = query.trim().toLowerCase()
  const filtered = stickers.filter(sticker => {
    if (filter !== 'all' && sticker.type !== filter) return false
    if (needle && !sticker.name.toLowerCase().includes(needle)) return false
    return true
  })

  const sorted = [...filtered]
  switch (sort) {
    case 'oldest':
      sorted.sort((a, b) => a.createdAt - b.createdAt)
      break
    case 'largest':
      sorted.sort((a, b) => b.size - a.size)
      break
    case 'smallest':
      sorted.sort((a, b) => a.size - b.size)
      break
    default:
      sorted.sort((a, b) => b.createdAt - a.createdAt)
  }
  return sorted
}
