import { useEffect, useRef, useState } from 'react'
import { CircleAlert, Clapperboard, Download, ListChecks, Play, RefreshCw, Trash2, X } from 'lucide-react'
import { DropZone } from '../DropZone'
import { formatDuration, formatFileSize } from '../../lib/format'
import { describeError, STICKER_LIMITS } from '../../lib/stickerRules'
import { convertVideoToTelegramSticker, resolveReusableWebmSticker, type StickerOutput } from '../../lib/stickerConverter'
import { saveSticker } from '../../lib/stickerStore'
import { fetchConfig } from '../../lib/api'
import { triggerDownload } from '../../lib/download'
import { statusText, type TaskStatus } from '../../lib/status'
import { toast } from '../../lib/toast'
import { useCommand } from '../../hooks/useCommand'
import { useFileIntake } from '../../hooks/useFileIntake'

interface VideoTask {
  id: string
  file: File
  name: string
  previewUrl: string
  status: TaskStatus
  progress: number
  message: string
  error: string
  result: StickerOutput | null
}

const VIDEO_ACCEPT = ['image/gif', 'video/mp4', 'video/webm']

interface VideoPanelProps {
  refreshCache: () => Promise<void>
}

function releaseTask(task: VideoTask) {
  URL.revokeObjectURL(task.previewUrl)
  if (task.result) URL.revokeObjectURL(task.result.url)
}

export function VideoPanel({ refreshCache }: VideoPanelProps) {
  const [tasks, setTasks] = useState<VideoTask[]>([])
  const [notice, setNotice] = useState('')
  const [limits, setLimits] = useState({ maxVideoFiles: 100 })
  const tasksRef = useRef<VideoTask[]>([])

  tasksRef.current = tasks

  useEffect(() => {
    let alive = true
    void fetchConfig().then(config => {
      if (!alive || !config) return
      setLimits({ maxVideoFiles: config.upload.maxVideoFiles })
    })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    return () => {
      for (const task of tasksRef.current) releaseTask(task)
    }
  }, [])

  const busy = tasks.some(task => task.status === 'converting')
  const pendingCount = tasks.filter(task => task.status === 'pending').length
  const doneCount = tasks.filter(task => task.status === 'done').length
  const failedCount = tasks.filter(task => task.status === 'error').length
  const convertibleCount = pendingCount + failedCount

  const handleFiles = (files: File[]) => {
    const room = Math.max(0, limits.maxVideoFiles - tasks.length)
    const accepted = files
      .filter(file => VIDEO_ACCEPT.includes(file.type))
      .slice(0, room)

    const skipped = files.length - accepted.length
    setNotice(skipped > 0 ? `已忽略 ${skipped} 个文件：格式不支持或队列已满。` : '')
    if (!accepted.length) return

    const next: VideoTask[] = accepted.map(file => {
      const tooLarge = file.size > STICKER_LIMITS.maxSourceVideoBytes
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        file,
        name: file.name,
        previewUrl: URL.createObjectURL(file),
        status: tooLarge ? 'error' : 'pending',
        progress: 0,
        message: '',
        error: tooLarge ? '源视频超过 50MB，请先裁剪' : '',
        result: null
      }
    })
    setTasks(prev => [...prev, ...next])
  }

  const convertTask = async (task: VideoTask): Promise<boolean> => {
    if (task.file.size > STICKER_LIMITS.maxSourceVideoBytes) {
      setTasks(prev => prev.map(item => item.id === task.id
        ? { ...item, status: 'error', progress: 0, message: '', error: '源视频超过 50MB，请先裁剪' }
        : item))
      return false
    }

    setTasks(prev => prev.map(item => item.id === task.id
      ? { ...item, status: 'converting', progress: 4, message: '准备素材', error: '' }
      : item))

    try {
      const reusable = await resolveReusableWebmSticker(task.file)
      let result: StickerOutput
      if (reusable.reusable && reusable.result) {
        result = reusable.result
        setTasks(prev => prev.map(item => item.id === task.id
          ? { ...item, progress: 90, message: '复用合规 WebM' }
          : item))
      } else {
        result = await convertVideoToTelegramSticker(task.file, (progress, message) => {
          setTasks(prev => prev.map(item => item.id === task.id ? { ...item, progress, message } : item))
        })
      }

      await saveSticker({
        name: result.fileName,
        type: 'video',
        mime: 'video/webm',
        size: result.size,
        width: result.width,
        height: result.height,
        duration: result.duration,
        blob: result.blob
      })

      setTasks(prev => prev.map(item => item.id === task.id
        ? { ...item, status: 'done', progress: 100, message: '', result }
        : item))
      await refreshCache()
      return true
    } catch (error) {
      setTasks(prev => prev.map(item => item.id === task.id
        ? { ...item, status: 'error', progress: 0, message: '', error: describeError(error) }
        : item))
      return false
    }
  }

  const convertSingle = (task: VideoTask) => {
    if (task.status === 'converting' || busy) return
    void convertTask(task)
  }

  const convertAll = async () => {
    if (busy) return
    const pending = tasks.filter(task => task.status === 'pending' || task.status === 'error')
    if (!pending.length) return
    let ok = 0
    let failed = 0
    for (const task of pending) {
      if (await convertTask(task)) ok += 1
      else failed += 1
    }
    toast(
      failed > 0 ? `转换完成：${ok} 成功，${failed} 失败` : `转换完成：${ok} 个视频贴纸`,
      failed > 0 ? 'error' : 'success'
    )
  }

  const downloadOne = (task: VideoTask) => {
    if (task.result) triggerDownload(task.result.url, task.result.fileName)
  }

  const downloadAll = () => {
    let count = 0
    for (const task of tasks) {
      if (task.status === 'done' && task.result) {
        downloadOne(task)
        count += 1
      }
    }
    if (count > 0) toast(`已开始下载 ${count} 个 WEBM 文件`, 'info')
  }

  const removeTask = (id: string) => {
    const task = tasks.find(item => item.id === id)
    if (task) releaseTask(task)
    setTasks(prev => prev.filter(item => item.id !== id))
  }

  const clearAll = () => {
    tasks.forEach(releaseTask)
    setTasks([])
    setNotice('')
  }

  useFileIntake(handleFiles)
  useCommand('convert-all', () => {
    if (!busy && convertibleCount > 0) void convertAll()
  })

  return (
    <div className="panel">
      <DropZone
        accept={VIDEO_ACCEPT.join(',')}
        onFiles={handleFiles}
        title="拖入 GIF 或视频，或点击选择"
        hint="支持 GIF / MP4 / WEBM，自动压成 3 秒内的 VP9 WebM"
        badge="MOTION · VP9"
        icon={<Clapperboard size={18} strokeWidth={1.9} />}
      />

      {notice && (
        <p className="panel-notice">
          <CircleAlert size={13} strokeWidth={2} />
          {notice}
        </p>
      )}

      {tasks.length === 0 ? (
        <div className="panel-empty">
          <span className="panel-empty-index">QUEUE / 00</span>
          <p>视频编码依赖浏览器的 MediaRecorder 与 ffmpeg.wasm（GIF 转换）；首次处理 GIF 时会加载约 30MB 的转码核心。</p>
        </div>
      ) : (
        <div className="queue">
          <div className="queue-head">
            <div className="queue-meta">
              <div className="queue-title">
                <ListChecks size={15} strokeWidth={2} />
                队列
                <span>{tasks.length}</span>
              </div>
              <span className="queue-stats">
                待处理 {pendingCount} · 完成 {doneCount} · 失败 {failedCount}
              </span>
            </div>
            <div className="queue-actions">
              <button className="btn btn-sm btn-tonal" type="button" onClick={() => void convertAll()} disabled={convertibleCount === 0 || busy}>
                <RefreshCw size={13} strokeWidth={2} />
                转换全部
              </button>
              <button className="btn btn-sm btn-ghost" type="button" onClick={downloadAll} disabled={doneCount === 0}>
                <Download size={13} strokeWidth={2} />
                下载 WEBM
              </button>
              <button className="btn btn-sm btn-ghost danger" type="button" onClick={clearAll} disabled={tasks.length === 0}>
                <Trash2 size={13} strokeWidth={2} />
                清空
              </button>
            </div>
          </div>

          <div className="queue-grid">
            {tasks.map(task => (
              <article className={`card card-${task.status}`} key={task.id}>
                <div className="card-media">
                  <video src={task.result?.url || task.previewUrl} muted playsInline loop preload="metadata" />
                  <span className={`status status-${task.status}`}>
                    <span className="status-dot" />
                    {statusText(task.status)}
                  </span>
                </div>
                <div className="card-body">
                  <p className="card-name" title={task.name}>{task.name}</p>
                  <p className="card-meta">
                    <span>{formatFileSize(task.file.size)}</span>
                    {task.result && <span>{task.result.width} × {task.result.height}</span>}
                    {task.result?.duration != null && <span>{formatDuration(task.result.duration)}</span>}
                    {task.result && <span>输出 {formatFileSize(task.result.size)}</span>}
                  </p>
                  {task.status === 'converting' && (
                    <div className="progress-wrap">
                      <div className="progress">
                        <span style={{ width: `${task.progress}%` }} />
                      </div>
                      {task.message && <span className="progress-label">{task.message}</span>}
                    </div>
                  )}
                  {task.error && (
                    <p className="card-error">
                      <CircleAlert size={12} strokeWidth={2} />
                      {task.error}
                    </p>
                  )}
                  <div className="card-actions">
                    {(task.status === 'pending' || task.status === 'error') && (
                      <button className="btn btn-sm btn-tonal" type="button" onClick={() => convertSingle(task)} disabled={busy}>
                        <Play size={12} strokeWidth={2} />
                        {task.status === 'error' ? '重试' : '转换'}
                      </button>
                    )}
                    {task.result && (
                      <button className="btn btn-sm btn-ghost" type="button" onClick={() => downloadOne(task)}>
                        <Download size={12} strokeWidth={2} />
                        WEBM
                      </button>
                    )}
                    <button
                      className="icon-btn danger"
                      type="button"
                      onClick={() => removeTask(task.id)}
                      aria-label={`移除 ${task.name}`}
                    >
                      <X size={13} strokeWidth={2} />
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
