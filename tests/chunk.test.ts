import { describe, expect, it } from 'vitest'
import { chunkStickers } from '@/lib/api'
import { EMOJI_PRESETS } from '@/lib/emoji'

const item = (size: number, name = 'a') => ({ name, blob: { size } as Blob })

describe('chunkStickers', () => {
  it('keeps everything in one chunk when under the limits', () => {
    expect(chunkStickers([item(100), item(100)])).toHaveLength(1)
  })

  it('splits when adding the next sticker would exceed maxBytes', () => {
    const chunks = chunkStickers([item(100), item(100), item(100)], 250)
    expect(chunks.map(chunk => chunk.length)).toEqual([2, 1])
  })

  it('splits on the count cap as well', () => {
    const chunks = chunkStickers([item(10), item(10), item(10)], 1000, 2)
    expect(chunks.map(chunk => chunk.length)).toEqual([2, 1])
  })

  it('returns an empty array for no stickers', () => {
    expect(chunkStickers([])).toEqual([])
  })
})

describe('EMOJI_PRESETS', () => {
  it('keeps labels free of pictographic emoji for the interface', () => {
    for (const preset of EMOJI_PRESETS) {
      expect(/\p{Extended_Pictographic}/u.test(preset.label), preset.label).toBe(false)
    }
  })

  it('still carries a glyph for the Telegram API', () => {
    for (const preset of EMOJI_PRESETS) {
      expect(preset.glyph.length).toBeGreaterThan(0)
    }
  })
})
