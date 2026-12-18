export const STICKER_LIMITS = {
  maxStaticBytes: 512 * 1024,
  maxVideoBytes: 256 * 1024,
  maxSide: 512,
  maxVideoDuration: 3,
  maxSourceVideoBytes: 50 * 1024 * 1024
} as const

export type StickerType = 'static' | 'video'
export type StickerRuleError = 'size' | 'side' | 'duration' | 'sourceSize'

export class RuleError extends Error {
  readonly codes: StickerRuleError[]

  constructor(codes: StickerRuleError[]) {
    super(codes.join(';'))
    this.name = 'RuleError'
    this.codes = codes
  }
}

const RULE_MESSAGES: Record<StickerRuleError, string> = {
  size: '体积超出 Telegram 上限',
  side: '尺寸需满足一边 512px，另一边不超过 512px',
  duration: '时长超过 3 秒',
  sourceSize: '源视频超过 50MB，请先裁剪'
}

export function describeRuleError(codes: StickerRuleError[]): string {
  return codes.map(code => RULE_MESSAGES[code] ?? code).join('；')
}

export function describeError(error: unknown): string {
  if (error instanceof RuleError) return describeRuleError(error.codes)
  if (error instanceof Error) return error.message
  return '处理失败'
}

export function getStickerDimensions(width: number, height: number) {
  const maxSide = STICKER_LIMITS.maxSide
  if (!width || !height) return { width: maxSide, height: maxSide }
  if (width >= height) {
    return { width: maxSide, height: Math.max(1, Math.round((height / width) * maxSide)) }
  }
  return { width: Math.max(1, Math.round((width / height) * maxSide)), height: maxSide }
}

export function stickerBaseName(fileName: string) {
  const base = fileName.replace(/\.[^.]+$/, '').trim() || 'sticker'
  return base.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'sticker'
}

function randomToken(length = 12) {
  const cryptoApi = globalThis.crypto
  if (cryptoApi?.getRandomValues) {
    const bytes = new Uint8Array(Math.ceil(length / 2))
    cryptoApi.getRandomValues(bytes)
    return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').slice(0, length)
  }
  return Math.random().toString(16).slice(2, 2 + length).padEnd(length, '0')
}

export function objectUrlFileName(ext: 'png' | 'webp' | 'webm') {
  return `${Date.now()}-${randomToken(12)}.${ext}`
}

export function validateStickerOutput(input: {
  type: StickerType
  size: number
  width?: number
  height?: number
  duration?: number
}): StickerRuleError[] {
  const errors: StickerRuleError[] = []
  const maxBytes = input.type === 'video' ? STICKER_LIMITS.maxVideoBytes : STICKER_LIMITS.maxStaticBytes

  if (input.size > maxBytes) {
    errors.push('size')
  }
  if (input.width && input.height) {
    const max = Math.max(input.width, input.height)
    const min = Math.min(input.width, input.height)
    if (max !== STICKER_LIMITS.maxSide || min > STICKER_LIMITS.maxSide) {
      errors.push('side')
    }
  }
  if (input.type === 'video' && input.duration && input.duration > STICKER_LIMITS.maxVideoDuration) {
    errors.push('duration')
  }

  return errors
}
