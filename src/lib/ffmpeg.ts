import type { FFmpeg } from '@ffmpeg/ffmpeg'

let instance: FFmpeg | null = null
let loading: Promise<FFmpeg> | null = null

export async function loadFfmpeg(onMessage?: (message: string) => void): Promise<FFmpeg> {
  if (instance && instance.loaded) return instance

  if (!loading) {
    loading = (async () => {
      const { FFmpeg } = await import('@ffmpeg/ffmpeg')
      const ffmpeg = instance ?? new FFmpeg()
      instance = ffmpeg
      if (!ffmpeg.loaded) {
        onMessage?.('正在加载转码核心')
        await ffmpeg.load({
          coreURL: '/vendor/ffmpeg/esm/ffmpeg-core.js',
          wasmURL: '/vendor/ffmpeg/esm/ffmpeg-core.wasm'
        })
      }
      return ffmpeg
    })().catch(error => {
      resetFfmpeg()
      console.error('[ffmpeg] failed to load wasm core', error)
      throw new Error('转码核心加载失败')
    })
  }

  return await loading
}

export function resetFfmpeg() {
  if (instance) {
    try {
      instance.terminate()
    } catch {
      // Already terminated.
    }
  }
  instance = null
  loading = null
}
