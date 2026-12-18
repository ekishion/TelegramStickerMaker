import { STICKER_LIMITS, RuleError, getStickerDimensions, objectUrlFileName, stickerBaseName, validateStickerOutput } from './stickerRules'
import { loadFfmpeg, resetFfmpeg } from './ffmpeg'

export interface StickerOutput {
  fileName: string
  blob: Blob
  url: string
  width: number
  height: number
  duration?: number
  size: number
}

export interface ImageConversionResult {
  png: StickerOutput
  webp: StickerOutput
}

export interface ReusableCheckResult {
  reusable: boolean
  result?: StickerOutput
}

export type ProgressCallback = (progress: number, message: string) => void

const VIDEO_FRAME_FPS = 30
const MEDIA_RECORDER_MIME = 'video/webm;codecs=vp9'

/** One sticker is at most 3s, and a missing/NaN duration falls back to that cap. */
function clampVideoDuration(duration?: number) {
  return Math.min(duration || STICKER_LIMITS.maxVideoDuration, STICKER_LIMITS.maxVideoDuration)
}

function isMemoryError(error: unknown) {
  const text = error instanceof Error ? `${error.name} ${error.message}` : String(error)
  return /memory access out of bounds|out of memory|OOM/i.test(text)
}

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (!blob) reject(new Error('无法导出图片'))
      else resolve(blob)
    }, type, quality)
  })
}

function loadVideo(file: File) {
  return new Promise<{ video: HTMLVideoElement; url: string; duration: number }>((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    video.preload = 'auto'
    video.onloadedmetadata = () => {
      resolve({ video, url, duration: Number.isFinite(video.duration) ? video.duration : STICKER_LIMITS.maxVideoDuration })
    }
    video.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('视频解码失败'))
    }
    video.src = url
  })
}

function disposeVideo(video: HTMLVideoElement, url: string) {
  URL.revokeObjectURL(url)
  video.removeAttribute('src')
  video.load()
}

function seekVideo(video: HTMLVideoElement, time: number) {
  return new Promise<void>((resolve, reject) => {
    const cleanup = () => {
      video.removeEventListener('seeked', onSeeked)
      video.removeEventListener('error', onError)
    }
    const onSeeked = () => {
      cleanup()
      resolve()
    }
    const onError = () => {
      cleanup()
      reject(new Error('视频定位失败'))
    }
    video.addEventListener('seeked', onSeeked, { once: true })
    video.addEventListener('error', onError, { once: true })
    video.currentTime = Math.max(0, time)
  })
}

function wait(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

function stopStream(stream: MediaStream) {
  stream.getTracks().forEach(track => track.stop())
}

function requestRecorderData(recorder: MediaRecorder) {
  if (recorder.state === 'recording') recorder.requestData()
}

function toBlobPart(data: string | Uint8Array): string | ArrayBuffer {
  if (typeof data === 'string') return data
  const bytes = new Uint8Array(data.byteLength)
  bytes.set(data)
  return bytes.buffer as ArrayBuffer
}

async function remuxWebmBlob(blob: Blob, onProgress?: ProgressCallback) {
  const instance = await loadFfmpeg(message => onProgress?.(90, message))
  const inputName = `recorded-${Date.now()}.webm`
  const outputName = `remuxed-${Date.now()}.webm`

  try {
    onProgress?.(90, '正在修复 WebM 容器')
    await instance.writeFile(inputName, new Uint8Array(await blob.arrayBuffer()))
    const code = await instance.exec([
      '-fflags', '+genpts',
      '-i', inputName,
      '-map', '0:v:0',
      '-an',
      '-c:v', 'copy',
      '-avoid_negative_ts', 'make_zero',
      '-cluster_time_limit', '1000',
      outputName
    ], 60000)

    if (code !== 0) return blob
    const data = await instance.readFile(outputName)
    return new Blob([toBlobPart(data)], { type: 'video/webm' })
  } catch (error) {
    console.warn('[ffmpeg] remux failed, using recorded webm', error)
    return blob
  } finally {
    await instance.deleteFile(inputName).catch(() => undefined)
    await instance.deleteFile(outputName).catch(() => undefined)
  }
}

async function convertVideoWithMediaRecorder(file: File, onProgress?: ProgressCallback): Promise<StickerOutput> {
  const { video, url, duration } = await loadVideo(file)
  if (!MediaRecorder.isTypeSupported(MEDIA_RECORDER_MIME)) {
    disposeVideo(video, url)
    throw new Error('当前浏览器不支持 VP9 编码')
  }
  const outputDuration = clampVideoDuration(duration)
  const dimensions = getStickerDimensions(video.videoWidth || 512, video.videoHeight || 512)
  const canvas = document.createElement('canvas')
  canvas.width = dimensions.width
  canvas.height = dimensions.height
  const ctx = canvas.getContext('2d', { alpha: false })
  if (!ctx) {
    disposeVideo(video, url)
    throw new Error('无法获取视频画布上下文')
  }

  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  const stream = canvas.captureStream(VIDEO_FRAME_FPS)
  const bitrates = [240_000, 180_000, 130_000, 95_000]

  try {
    let bestBlob: Blob | null = null

    for (const bitsPerSecond of bitrates) {
      onProgress?.(8, '正在编码 VP9')
      await seekVideo(video, 0)
      video.playbackRate = 1
      video.muted = true

      const chunks: BlobPart[] = []
      const recorder = new MediaRecorder(stream, {
        mimeType: MEDIA_RECORDER_MIME,
        videoBitsPerSecond: bitsPerSecond
      })
      const recordDone = new Promise<Blob>((resolve, reject) => {
        recorder.ondataavailable = event => {
          if (event.data.size > 0) chunks.push(event.data)
        }
        recorder.onerror = () => reject(new Error('视频编码失败'))
        recorder.onstop = () => resolve(new Blob(chunks, { type: MEDIA_RECORDER_MIME }))
      })

      const startedAt = performance.now()
      let rafId = 0
      const draw = () => {
        ctx.drawImage(video, 0, 0, dimensions.width, dimensions.height)
        const elapsed = Math.min((performance.now() - startedAt) / 1000, outputDuration)
        onProgress?.(10 + Math.round((elapsed / outputDuration) * 75), '正在编码 VP9 WebM')
        if (elapsed < outputDuration && !video.ended) {
          rafId = requestAnimationFrame(draw)
        }
      }

      recorder.start(100)
      await video.play()
      draw()
      await wait(Math.ceil(outputDuration * 1000))
      video.pause()
      cancelAnimationFrame(rafId)
      ctx.drawImage(video, 0, 0, dimensions.width, dimensions.height)
      requestRecorderData(recorder)
      if (recorder.state !== 'inactive') recorder.stop()

      const blob = await recordDone
      bestBlob = blob
      if (blob.size <= STICKER_LIMITS.maxVideoBytes) break
    }

    if (!bestBlob) throw new Error('没有生成可用的 WebM 文件')
    bestBlob = await remuxWebmBlob(bestBlob, onProgress)
    const errors = validateStickerOutput({
      type: 'video',
      size: bestBlob.size,
      width: dimensions.width,
      height: dimensions.height,
      duration: outputDuration
    })
    if (errors.length) throw new RuleError(errors)

    onProgress?.(100, '转换完成')
    return {
      fileName: objectUrlFileName('webm'),
      blob: bestBlob,
      url: URL.createObjectURL(bestBlob),
      width: dimensions.width,
      height: dimensions.height,
      duration: outputDuration,
      size: bestBlob.size
    }
  } finally {
    stopStream(stream)
    disposeVideo(video, url)
  }
}

async function readVideoSize(file: File) {
  const { video, url } = await loadVideo(file)
  try {
    return { width: video.videoWidth || 512, height: video.videoHeight || 512 }
  } finally {
    disposeVideo(video, url)
  }
}

async function readVideoDuration(file: File) {
  const { video, url, duration } = await loadVideo(file)
  try {
    return Number.isFinite(duration) && duration > 0 ? duration : STICKER_LIMITS.maxVideoDuration
  } finally {
    disposeVideo(video, url)
  }
}

export async function resolveReusableWebpSticker(file: File): Promise<ReusableCheckResult> {
  if (file.type !== 'image/webp') {
    return { reusable: false }
  }

  const source = await createImageBitmap(file)

  try {
    const errors = validateStickerOutput({
      type: 'static',
      size: file.size,
      width: source.width,
      height: source.height
    })

    // A non-compliant source (e.g. 100x100, or over 512KB) is not a failure —
    // it just cannot be reused byte-for-byte. Callers fall through to
    // conversion, which scales the long side to 512px and re-encodes.
    if (errors.length) {
      return { reusable: false }
    }

    const blob = file.slice(0, file.size, 'image/webp')
    return {
      reusable: true,
      result: {
        fileName: objectUrlFileName('webp'),
        blob,
        url: URL.createObjectURL(blob),
        width: source.width,
        height: source.height,
        size: blob.size
      }
    }
  } finally {
    source.close()
  }
}

export async function resolveReusableWebmSticker(file: File): Promise<ReusableCheckResult> {
  if (file.type !== 'video/webm') {
    return { reusable: false }
  }

  const { video, url, duration } = await loadVideo(file)

  try {
    const width = video.videoWidth || 512
    const height = video.videoHeight || 512
    const safeDuration = Number.isFinite(duration) ? duration : STICKER_LIMITS.maxVideoDuration
    const errors = validateStickerOutput({
      type: 'video',
      size: file.size,
      width,
      height,
      duration: safeDuration
    })

    // Not directly reusable (wrong size, over 256KB, longer than 3s): the
    // caller re-encodes it, which clamps duration and rescales to 512px.
    if (errors.length) {
      return { reusable: false }
    }

    const blob = file.slice(0, file.size, 'video/webm')
    return {
      reusable: true,
      result: {
        fileName: objectUrlFileName('webm'),
        blob,
        url: URL.createObjectURL(blob),
        width,
        height,
        duration: Math.min(safeDuration, STICKER_LIMITS.maxVideoDuration),
        size: blob.size
      }
    }
  } finally {
    disposeVideo(video, url)
  }
}

export async function convertImageToTelegramSticker(file: File): Promise<ImageConversionResult> {
  const source = await createImageBitmap(file)
  const size = getStickerDimensions(source.width, source.height)
  const canvas = document.createElement('canvas')
  canvas.width = size.width
  canvas.height = size.height

  const ctx = canvas.getContext('2d')
  if (!ctx) {
    source.close()
    throw new Error('画布不可用')
  }
  ctx.clearRect(0, 0, size.width, size.height)
  ctx.drawImage(source, 0, 0, size.width, size.height)
  source.close()

  const pngBlob = await canvasToBlob(canvas, 'image/png')
  let webpBlob = await canvasToBlob(canvas, 'image/webp', 0.9)
  for (const quality of [0.82, 0.74, 0.66, 0.58]) {
    if (webpBlob.size <= STICKER_LIMITS.maxStaticBytes) break
    webpBlob = await canvasToBlob(canvas, 'image/webp', quality)
  }

  const webpErrors = validateStickerOutput({
    type: 'static',
    size: webpBlob.size,
    width: size.width,
    height: size.height
  })
  if (webpErrors.length) throw new RuleError(webpErrors)

  return {
    png: {
      fileName: objectUrlFileName('png'),
      blob: pngBlob,
      url: URL.createObjectURL(pngBlob),
      width: size.width,
      height: size.height,
      size: pngBlob.size
    },
    webp: {
      fileName: objectUrlFileName('webp'),
      blob: webpBlob,
      url: URL.createObjectURL(webpBlob),
      width: size.width,
      height: size.height,
      size: webpBlob.size
    }
  }
}

async function convertGifWithFfmpeg(file: File, onProgress?: ProgressCallback): Promise<StickerOutput> {
  const instance = await loadFfmpeg(message => onProgress?.(5, message))
  const { FFFSType } = await import('@ffmpeg/ffmpeg')
  const mountPoint = '/input'
  const inputName = `${stickerBaseName(file.name)}-${Date.now()}${file.name.match(/\.[^.]+$/)?.[0] || '.gif'}`
  const inputFile = new File([file], inputName, { type: file.type })
  const inputPath = `${mountPoint}/${inputName}`
  const outputName = `output-${Date.now()}.webm`

  const progressHandler = ({ progress }: { progress: number }) => {
    onProgress?.(Math.min(95, Math.max(10, Math.round(progress * 85))), '正在转换 GIF')
  }

  instance.on('progress', progressHandler)

  try {
    await instance.createDir(mountPoint).catch(() => undefined)
    await instance.mount(FFFSType.WORKERFS, { files: [inputFile] }, mountPoint)
    const code = await instance.exec([
      '-i', inputPath,
      '-t', String(STICKER_LIMITS.maxVideoDuration),
      '-vf', "scale='if(gte(iw,ih),512,-2)':'if(gte(iw,ih),-2,512)',fps=20",
      '-an',
      '-c:v', 'libvpx-vp9',
      '-pix_fmt', 'yuva420p',
      '-b:v', '90k',
      '-crf', '50',
      '-deadline', 'realtime',
      '-cpu-used', '8',
      '-lag-in-frames', '0',
      '-auto-alt-ref', '0',
      outputName
    ], 120000)

    if (code !== 0) throw new Error('GIF 转换失败')
    const data = await instance.readFile(outputName)
    const blob = new Blob([toBlobPart(data)], { type: 'video/webm' })
    const size = await readVideoSize(new File([blob], outputName, { type: 'video/webm' })).catch(() => ({ width: 512, height: 512 }))
    // `-t 3` only caps an over-long GIF; a short one stays shorter, so read the
    // real duration instead of claiming the cap.
    const duration = await readVideoDuration(new File([blob], outputName, { type: 'video/webm' }))
      .catch(() => STICKER_LIMITS.maxVideoDuration)
    const errors = validateStickerOutput({
      type: 'video',
      size: blob.size,
      width: size.width,
      height: size.height,
      duration
    })
    if (errors.length) throw new RuleError(errors)
    return {
      fileName: objectUrlFileName('webm'),
      blob,
      url: URL.createObjectURL(blob),
      width: size.width,
      height: size.height,
      duration,
      size: blob.size
    }
  } finally {
    instance.off('progress', progressHandler)
    await instance.deleteFile(outputName).catch(() => undefined)
    await instance.unmount(mountPoint).catch(() => undefined)
    await instance.deleteDir(mountPoint).catch(() => undefined)
  }
}

export async function convertVideoToTelegramSticker(file: File, onProgress?: ProgressCallback): Promise<StickerOutput> {
  if (file.size > STICKER_LIMITS.maxSourceVideoBytes) {
    throw new RuleError(['sourceSize'])
  }

  try {
    if (file.type === 'image/gif') {
      return await convertGifWithFfmpeg(file, onProgress)
    }
    return await convertVideoWithMediaRecorder(file, onProgress)
  } catch (error) {
    console.error('[ffmpeg] convert failed', error)
    if (isMemoryError(error)) {
      resetFfmpeg()
      throw new Error('浏览器内存不足，已重置转码核心，请换更小的视频再试')
    }
    throw error
  }
}
