export interface BotInfo {
  id: number
  username: string
  firstName: string
}

export interface ApiConfig {
  upload: {
    maxFileSize: number
    maxImageFiles: number
    maxVideoFiles: number
  }
  sticker: {
    maxStaticFileSize: number
    maxVideoFileSize: number
    maxVideoDuration: number
  }
}

export interface UploadStickerInput {
  name: string
  blob: Blob
}

export interface UploadFailedFile {
  fileName: string
  index: number
  error: string
}

export interface UploadResult {
  success: number
  failed: number
  failedFiles: UploadFailedFile[]
  packUrl: string | null
  packName: string | null
}

export interface BatchUploadParams {
  botToken: string
  userId: string
  packName: string
  packTitle: string
  emoji: string
  stickers: UploadStickerInput[]
}

async function responseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { message?: string; error?: string | boolean }
    if (typeof data.message === 'string' && data.message) return data.message
    if (typeof data.error === 'string' && data.error) return data.error
  } catch {
    // Non-JSON error body.
  }
  return fallback
}

export async function fetchConfig(): Promise<ApiConfig | null> {
  try {
    const res = await fetch('/api/config')
    if (!res.ok) return null
    return (await res.json()) as ApiConfig
  } catch {
    return null
  }
}

export async function validateBotToken(botToken: string): Promise<BotInfo> {
  const res = await fetch('/api/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ botToken })
  })
  if (!res.ok) {
    throw new Error(await responseErrorMessage(res, 'Token 验证失败'))
  }
  const data = (await res.json()) as { valid?: boolean; bot?: BotInfo }
  if (!data.valid || !data.bot) {
    throw new Error('Token 验证失败')
  }
  return data.bot
}

/**
 * Splits stickers into request-sized batches so each multipart body stays
 * comfortably below Vercel's 4.5 MB function request limit.
 */
export function chunkStickers<T extends { blob: Blob }>(
  stickers: T[],
  maxBytes = 3 * 1024 * 1024,
  maxCount = 40
): T[][] {
  const chunks: T[][] = []
  let current: T[] = []
  let bytes = 0

  for (const sticker of stickers) {
    const size = sticker.blob.size
    if (current.length > 0 && (bytes + size > maxBytes || current.length >= maxCount)) {
      chunks.push(current)
      current = []
      bytes = 0
    }
    current.push(sticker)
    bytes += size
  }
  if (current.length > 0) chunks.push(current)
  return chunks
}

export async function uploadStickers(params: BatchUploadParams): Promise<UploadResult> {
  const form = new FormData()
  form.append('botToken', params.botToken)
  form.append('userId', params.userId)
  form.append('packName', params.packName)
  form.append('packTitle', params.packTitle)
  form.append('emoji', params.emoji)
  for (const sticker of params.stickers) {
    form.append('stickers', sticker.blob, sticker.name)
  }

  const res = await fetch('/api/upload', { method: 'POST', body: form })
  if (!res.ok) {
    throw new Error(await responseErrorMessage(res, '上传失败'))
  }

  const data = (await res.json()) as {
    results?: { success?: number; failed?: number; failedFiles?: UploadFailedFile[] }
    packUrl?: string | null
    packName?: string | null
  }
  const results = data.results ?? {}

  return {
    success: results.success ?? 0,
    failed: results.failed ?? 0,
    failedFiles: Array.isArray(results.failedFiles) ? results.failedFiles : [],
    packUrl: data.packUrl ?? null,
    packName: data.packName ?? null
  }
}

export async function uploadStickersInBatches(
  params: BatchUploadParams,
  onProgress?: (done: number, total: number) => void
): Promise<UploadResult> {
  const chunks = chunkStickers(params.stickers)
  const merged: UploadResult = { success: 0, failed: 0, failedFiles: [], packUrl: null, packName: null }

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i]
    if (!chunk) continue
    const result = await uploadStickers({ ...params, stickers: chunk })
    merged.success += result.success
    merged.failed += result.failed
    merged.failedFiles.push(...result.failedFiles)
    if (result.packUrl) merged.packUrl = result.packUrl
    if (result.packName) merged.packName = result.packName
    onProgress?.(i + 1, chunks.length)
  }

  return merged
}
