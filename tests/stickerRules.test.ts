import { describe, expect, it } from 'vitest'
import {
  STICKER_LIMITS,
  RuleError,
  describeError,
  describeRuleError,
  getStickerDimensions,
  objectUrlFileName,
  stickerBaseName,
  validateStickerOutput
} from '@/lib/stickerRules'

describe('validateStickerOutput', () => {
  it('accepts a 512x512 static sticker inside the size cap', () => {
    const errors = validateStickerOutput({
      type: 'static',
      size: 100 * 1024,
      width: 512,
      height: 512
    })
    expect(errors).toEqual([])
  })

  it('returns rule codes, not user-facing copy', () => {
    const errors = validateStickerOutput({
      type: 'static',
      size: STICKER_LIMITS.maxStaticBytes + 1,
      width: 512,
      height: 512
    })
    expect(errors).toContain('size')
  })

  it('rejects a side that is neither 512 nor under 512', () => {
    expect(validateStickerOutput({ type: 'static', size: 1024, width: 640, height: 512 })).toContain('side')
  })

  it('allows a portrait sticker as long as one side is 512', () => {
    expect(validateStickerOutput({ type: 'static', size: 1024, width: 512, height: 300 })).toEqual([])
  })

  it('flags video stickers longer than the cap', () => {
    const errors = validateStickerOutput({
      type: 'video',
      size: 100 * 1024,
      width: 512,
      height: 512,
      duration: STICKER_LIMITS.maxVideoDuration + 0.5
    })
    expect(errors).toContain('duration')
  })

  it('ignores the duration rule for static stickers', () => {
    expect(validateStickerOutput({ type: 'static', size: 1024, width: 512, height: 512, duration: 99 })).toEqual([])
  })
})

describe('getStickerDimensions', () => {
  it('scales the long side to 512 and keeps the ratio', () => {
    expect(getStickerDimensions(1024, 512)).toEqual({ width: 512, height: 256 })
    expect(getStickerDimensions(300, 600)).toEqual({ width: 256, height: 512 })
  })

  it('falls back to a square when dimensions are missing', () => {
    expect(getStickerDimensions(0, 0)).toEqual({ width: 512, height: 512 })
  })
})

describe('stickerBaseName', () => {
  it('sanitizes punctuation and spaces', () => {
    expect(stickerBaseName('My Photo #1.png')).toBe('My_Photo_1')
  })

  it('falls back to sticker when the name is empty after sanitizing', () => {
    expect(stickerBaseName('###.png')).toBe('sticker')
  })
})

describe('objectUrlFileName', () => {
  it('produces timestamp + random token + extension', () => {
    expect(objectUrlFileName('webp')).toMatch(/^\d{13,}-[0-9a-f]{12}\.webp$/)
  })
})

describe('describeError', () => {
  it('maps rule codes to readable copy', () => {
    expect(describeRuleError(['size', 'duration'])).toBe('体积超出 Telegram 上限；时长超过 3 秒')
    expect(describeError(new RuleError(['side']))).toContain('512px')
  })

  it('passes through regular Error messages', () => {
    expect(describeError(new Error('boom'))).toBe('boom')
  })

  it('handles unknown values', () => {
    expect(describeError('nope')).toBe('处理失败')
  })
})
