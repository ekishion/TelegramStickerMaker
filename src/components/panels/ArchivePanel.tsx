import { useEffect, useState } from 'react'
import { CircleAlert, Download, FolderOpen, Trash2 } from 'lucide-react'
import { formatDuration, formatFileSize } from '../../lib/format'
import { describeError } from '../../lib/stickerRules'
import { clearStickers, removeSticker, type CachedSticker } from '../../lib/stickerStore'
import { triggerDownload } from '../../lib/download'

interface ArchivePanelProps {
  cached: CachedSticker[]
  urls: Record<string, string>
  refreshCache: () => Promise<void>
}

type Filter = 'all' | 'static' | 'video'

interface PendingConfirm {
  kind: 'delete' | 'clear'
  ids: string[]
}

export function ArchivePanel({ cached, urls, refreshCache }: ArchivePanelProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const [selected, setSelected] = useState<string[]>([])
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setSelected(prev => prev.filter(id => cached.some(sticker => sticker.id === id)))
  }, [cached])

  const staticCount = cached.filter(sticker => sticker.type === 'static').length
  const videoCount = cached.filter(sticker => sticker.type === 'video').length
  const filtered = cached.filter(sticker => filter === 'all' || sticker.type === filter)
  const selectedSet = new Set(selected)
  const filteredSelected = filtered.filter(sticker => selectedSet.has(sticker.id))
  const totalBytes = cached.reduce((sum, sticker) => sum + sticker.size, 0)
  const allFilteredSelected = filtered.length > 0 && filteredSelected.length === filtered.length

  const toggle = (id: string) => {
    setSelected(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id])
  }

  const toggleAll = () => {
    setSelected(allFilteredSelected ? [] : filtered.map(sticker => sticker.id))
  }

  const downloadOne = (sticker: CachedSticker) => {
    const url = urls[sticker.id]
    if (url) triggerDownload(url, sticker.name)
  }

  const downloadSelected = () => {
    for (const sticker of filteredSelected) downloadOne(sticker)
  }

  const runConfirm = async () => {
    if (!confirm) return
    setBusy(true)
    setError('')
    try {
      if (confirm.kind === 'clear') {
        await clearStickers()
        setSelected([])
      } else {
        for (const id of confirm.ids) await removeSticker(id)
        setSelected(prev => prev.filter(id => !confirm.ids.includes(id)))
      }
      setConfirm(null)
      await refreshCache()
    } catch (err) {
      setError(describeError(err))
    } finally {
      setBusy(false)
    }
  }

  const filters: { key: Filter; label: string; count: number }[] = [
    { key: 'all', label: '全部', count: cached.length },
    { key: 'static', label: '静态', count: staticCount },
    { key: 'video', label: '动态', count: videoCount }
  ]

  return (
    <div className="panel archive">
      <div className="archive-bar">
        <div className="chips" role="tablist" aria-label="档案筛选">
          {filters.map(item => (
            <button
              key={item.key}
              className={`chip ${filter === item.key ? 'is-active' : ''}`}
              type="button"
              onClick={() => setFilter(item.key)}
            >
              {item.label}
              <span>{item.count}</span>
            </button>
          ))}
        </div>
        <span className="archive-stats">{cached.length} 项 · {formatFileSize(totalBytes)}</span>
      </div>

      <div className="archive-actions">
        <button className="btn btn-sm btn-ghost" type="button" onClick={toggleAll} disabled={filtered.length === 0}>
          {allFilteredSelected ? '取消全选' : '全选'}
        </button>
        <button className="btn btn-sm btn-tonal" type="button" onClick={downloadSelected} disabled={filteredSelected.length === 0}>
          <Download size={14} strokeWidth={2} />
          下载所选
        </button>
        <button
          className="btn btn-sm btn-ghost danger"
          type="button"
          onClick={() => setConfirm({ kind: 'delete', ids: filteredSelected.map(sticker => sticker.id) })}
          disabled={filteredSelected.length === 0}
        >
          <Trash2 size={14} strokeWidth={2} />
          删除所选
        </button>
        <span className="spacer" />
        <button
          className="btn btn-sm btn-ghost danger"
          type="button"
          onClick={() => setConfirm({ kind: 'clear', ids: [] })}
          disabled={cached.length === 0}
        >
          <Trash2 size={14} strokeWidth={2} />
          清空全部
        </button>
      </div>

      {confirm && (
        <div className="confirm-bar">
          <span>
            {confirm.kind === 'clear'
              ? `确认清空全部 ${cached.length} 项？此操作不可撤销。`
              : `确认删除 ${confirm.ids.length} 项？此操作不可撤销。`}
          </span>
          <button className="btn btn-sm btn-danger" type="button" onClick={() => void runConfirm()} disabled={busy}>
            删除
          </button>
          <button className="btn btn-sm btn-ghost" type="button" onClick={() => setConfirm(null)} disabled={busy}>
            取消
          </button>
        </div>
      )}

      {error && (
        <p className="panel-notice error">
          <CircleAlert size={14} strokeWidth={2} />
          {error}
        </p>
      )}

      {cached.length === 0 ? (
        <div className="panel-empty">
          <span className="panel-empty-index">ARCHIVE / 00</span>
          <p>转换完成的贴纸会保存在这里（IndexedDB 本地缓存），可直接下载或发送到 Telegram。</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel-empty">
          <span className="panel-empty-index">NO MATCH</span>
          <p>当前筛选条件下没有贴纸。</p>
        </div>
      ) : (
        <div className="archive-grid">
          {filtered.map(sticker => {
            const active = selectedSet.has(sticker.id)
            return (
              <article className={`archive-item ${active ? 'is-selected' : ''}`} key={sticker.id}>
                <button className="archive-thumb" type="button" onClick={() => toggle(sticker.id)} aria-label={`选择 ${sticker.name}`}>
                  {sticker.type === 'video'
                    ? <video src={urls[sticker.id]} muted playsInline preload="metadata" />
                    : <img src={urls[sticker.id]} alt={sticker.name} />}
                  <span className={`archive-type ${sticker.type}`}>{sticker.type === 'video' ? 'VIDEO' : 'STATIC'}</span>
                </button>
                <div className="archive-body">
                  <p className="card-name" title={sticker.name}>{sticker.name}</p>
                  <p className="card-meta">
                    <span>{formatFileSize(sticker.size)}</span>
                    {sticker.width && sticker.height && <span>{sticker.width} × {sticker.height}</span>}
                    {sticker.duration != null && <span>{formatDuration(sticker.duration)}</span>}
                  </p>
                  <div className="card-actions">
                    <button className="btn btn-sm btn-ghost" type="button" onClick={() => downloadOne(sticker)}>
                      <Download size={13} strokeWidth={2} />
                      下载
                    </button>
                    <button
                      className="btn btn-sm btn-ghost danger"
                      type="button"
                      onClick={() => setConfirm({ kind: 'delete', ids: [sticker.id] })}
                    >
                      <Trash2 size={13} strokeWidth={2} />
                      删除
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {cached.length > 0 && (
        <p className="archive-footnote">
          <FolderOpen size={14} strokeWidth={1.8} />
          缓存上限 180 项 / 40MB；超出后按时间自动清理最旧的记录。
        </p>
      )}
    </div>
  )
}
