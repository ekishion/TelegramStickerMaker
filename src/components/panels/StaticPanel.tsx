import { useEffect, useRef, useState } from 'react'
import { CircleAlert, Download, ImagePlus, ListChecks, Play, RefreshCw, Trash2, X } from 'lucide-react'
import { DropZone } from '../DropZone'
import { formatFileSize } from '../../lib/format'
import { describeError } from '../../lib/stickerRules'
import { convertImageToTelegramSticker, resolveReusableWebpSticker, type StickerOutput } from '../../lib/stickerConverter'
import { saveSticker } from '../../lib/stickerStore'
import { fetchConfig } from '../../lib/api'
import { triggerDownload } from '../../lib/download'
import { statusText, type TaskStatus } from '../../lib/status'
import { toast } from '../../lib/toast'
import { useCommand } from '../../hooks/useCommand'
import { useFileIntake } from '../../hooks/useFileIntake'

interface ImageTaskResult {
  png?: StickerOutput
  webp: StickerOutput
}

interface ImageTask {
  id: string
  file: File
  name: string
  previewUrl: string
  status: TaskStatus
  progress: number
  width: number
  height: number
  result: ImageTaskResult | null
  error: string
}

const IMAGE_ACCEPT = ['image/png', 'image/webp', 'image/jpeg', 'image/jpg']

interface StaticPanelProps {
  refreshCache: () => Promise<void>
}

function releaseTask(task: ImageTask) {
  URL.revokeObjectURL(task.previewUrl)
  if (task.result?.png) URL.revokeObjectURL(task.result.png.url)
  if (task.result?.webp) URL.revokeObjectURL(task.result.webp.url)
}

export function StaticPanel({ refreshCache }: StaticPanelProps) {
  const [tasks, setTasks] = useState<ImageTask[]>([])
  const [notice, setNotice] = useState('')
  const [limits, setLimits] = useState({ maxImageFiles: 200, maxFileSize: 52428800 })
  const tasksRef = useRef<ImageTask[]>([])

  tasksRef.current = tasks

  useEffect(() => {
    let alive = true
    void fetchConfig().then(config => {
      if (!alive || !config) return
      setLimits({
        maxImageFiles: config.upload.maxImageFiles,
        maxFileSize: config.upload.maxFileSize
      })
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
    const room = Math.max(0, limits.maxImageFiles - tasks.length)
    const accepted = files
      .filter(file => IMAGE_ACCEPT.includes(file.type))
      .filter(file => file.size <= limits.maxFileSize)
      .slice(0, room)

    const skipped = files.length - accepted.length
    setNotice(skipped > 0 ? `已忽略 ${skipped} 个文件：格式不支持、超出体积限制或队列已满。` : '')
    if (!accepted.length) return

    const next: ImageTask[] = accepted.map(file => ({
      id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
      name: file.name,
      previewUrl: URL.createObjectURL(file),
      status: 'pending',
      progress: 0,
      width: 0,
      height: 0,
      result: null,
      error: ''
    }))
    setTasks(prev => [...prev, ...next])
  }

  const convertTask = async (task: ImageTask): Promise<boolean> => {
    setTasks(prev => prev.map(item => item.id === task.id
      ? { ...item, status: 'converting', progress: 12, error: '' }
      : item))

    try {
      const reusable = await resolveReusableWebpSticker(task.file)
      let result: ImageTaskResult
      if (reusable.reusable && reusable.result) {
        result = { webp: reusable.result }
      } else {
        result = await convertImageToTelegramSticker(task.file)
      }

      await saveSticker({
        name: result.webp.fileName,
        type: 'static',
        mime: 'image/webp',
        size: result.webp.size,
        width: result.webp.width,
        height: result.webp.height,
        blob: result.webp.blob
      })

      setTasks(prev => prev.map(item => item.id === task.id
        ? {
            ...item,
            status: 'done',
            progress: 100,
            width: result.webp.width,
            height: result.webp.height,
            result
          }
        : item))
      await refreshCache()
      return true
    } catch (error) {
      setTasks(prev => prev.map(item => item.id === task.id
        ? { ...item, status: 'error', progress: 0, error: describeError(error) }
        : item))
      return false
    }
  }

  const convertSingle = (task: ImageTask) => {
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
      failed > 0 ? `转换完成：${ok} 成功，${failed} 失败` : `转换完成：${ok} 张贴纸`,
      failed > 0 ? 'error' : 'success'
    )
  }

  const downloadOne = (task: ImageTask, format: 'png' | 'webp') => {
    const output = task.result?.[format]
    if (output) triggerDownload(output.url, output.fileName)
  }

  const downloadAll = (format: 'png' | 'webp') => {
    let count = 0
    for (const task of tasks) {
      if (task.status === 'done' && task.result?.[format]) {
        downloadOne(task, format)
        count += 1
      }
    }
    if (count > 0) toast(`已开始下载 ${count} 个 ${format.toUpperCase()} 文件`, 'info')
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
        accept={IMAGE_ACCEPT.join(',')}
        onFiles={handleFiles}
        title="拖入图片，或点击选择"
        hint="支持 PNG / JPG / WEBP，可一次批量处理多张"
        badge="STATIC · 512PX"
        icon={<ImagePlus size={18} strokeWidth={1.9} />}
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
          <p>拖入文件、点击选择，或直接 Ctrl+V 粘贴。转换结果会自动存入本地档案，并出现在「Bot 传输」的待发送列表里。</p>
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
              <button className="btn btn-sm btn-ghost" type="button" onClick={() => downloadAll('png')} disabled={doneCount === 0}>
                <Download size={13} strokeWidth={2} />
                PNG
              </button>
              <button className="btn btn-sm btn-ghost" type="button" onClick={() => downloadAll('webp')} disabled={doneCount === 0}>
                <Download size={13} strokeWidth={2} />
                WEBP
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
                  <img src={task.previewUrl} alt={task.name} />
                  <span className={`status status-${task.status}`}>
                    <span className="status-dot" />
                    {statusText(task.status)}
                  </span>
                </div>
                <div className="card-body">
                  <p className="card-name" title={task.name}>{task.name}</p>
                  <p className="card-meta">
                    <span>{formatFileSize(task.file.size)}</span>
                    {task.width > 0 && <span>{task.width} × {task.height}</span>}
                    {task.result && <span>输出 {formatFileSize(task.result.webp.size)}</span>}
                  </p>
                  {task.status === 'converting' && (
                    <div className="progress">
                      <span style={{ width: `${task.progress}%` }} />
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
                    {task.result?.png && (
                      <button className="btn btn-sm btn-ghost" type="button" onClick={() => downloadOne(task, 'png')}>
                        <Download size={12} strokeWidth={2} />
                        PNG
                      </button>
                    )}
                    {task.result?.webp && (
                      <button className="btn btn-sm btn-ghost" type="button" onClick={() => downloadOne(task, 'webp')}>
                        <Download size={12} strokeWidth={2} />
                        WEBP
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
