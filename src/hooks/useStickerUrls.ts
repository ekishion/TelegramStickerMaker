import { useEffect, useState } from 'react'
import type { CachedSticker } from '../lib/stickerStore'

/** One blob URL per cached sticker; revoked whenever the list changes. */
export function useStickerUrls(stickers: CachedSticker[]) {
  const [urls, setUrls] = useState<Record<string, string>>({})

  useEffect(() => {
    const next: Record<string, string> = {}
    for (const sticker of stickers) {
      next[sticker.id] = URL.createObjectURL(sticker.blob)
    }
    setUrls(next)
    return () => {
      for (const url of Object.values(next)) URL.revokeObjectURL(url)
    }
  }, [stickers])

  return urls
}
