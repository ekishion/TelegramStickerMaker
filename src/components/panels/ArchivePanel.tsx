import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpDown, ChevronDown, CircleAlert, Download, FolderOpen, PenLine, Search, Trash2 } from 'lucide-react'
import { formatDuration, formatFileSize } from '../../lib/format'
import { describeError } from '../../lib/stickerRules'
import { clearStickers, removeSticker, renameSticker, type CachedSticker } from '../../lib/stickerStore'
import { triggerDownload } from '../../lib/download'
import { filterAndSortStickers, type ArchiveFilter, type ArchiveSort } from '../../lib/archiveFilter'
import { toast } from '../../lib/toast'

interface ArchivePanelProps {
  cached: CachedSticker[]
  urls: Record<string, string>
  refreshCache: () => Promise<void>
  cacheReady: boolean
}

interface PendingConfirm {
  kind: 'delete' | 'clear'
  ids: string[]
}

interface EditingState {
  id: string
  value: string
}

export function ArchivePanel({ cached, urls, refreshCache, cacheReady }: ArchivePanelProps) {
  const [filter, setFilter] = useState<ArchiveFilter>('all')
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<ArchiveSort>('newest')
  const [selected, setSelected] = useState<string[]>([])
  const [confirm, setConfirm] = useState<PendingConfirm | null>(null)
  const [editing, setEditing] = useState<EditingState | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const cancelRenameRef = useRef(false)

  useEffect(() => {
    setSelected(prev => prev.filter(id => cached.some(sticker => sticker.id === id)))
  }, [cached])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (editing) {
        cancelRenameRef.current = true
        setEditing(null)
        return
      }
      if (confirm) setConfirm(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirm, editing])

  const staticCount = cached.filter(sticker => sticker.type === 'static').length
  const videoCount = cached.filter(sticker => sticker.type === 'video').length
  const filtered = useMemo(
    () => filterAndSortStickers(cached, filter, query, sort),
    [cached, filter, query, sort]
  )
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
    if (filteredSelected.length > 0) toast(`已开始下载 ${filteredSelected.length} 个文件`, 'info')
  }

  const startRename = (sticker: CachedSticker) => {
    cancelRenameRef.current = false
    setEditing({ id: sticker.id, value: sticker.name })
  }

  const commitRename = async (id: string, value: string) => {
    if (cancelRenameRef.current) {
      cancelRenameRef.current = false
      return
    }
    const next = value.trim().slice(0, 80)
    const current = cached.find(sticker => sticker.id === id)
    setEditing(null)
    if (!next || !current || next === current.name) return
    try {
      await renameSticker(id, next)
      await refreshCache()
      toast('已重命名贴纸', 'success')
    } catch (err) {
      toast(describeError(err), 'error')
    }
  }

  const runConfirm = async () => {
    if (!confirm) return
    const pending = confirm
    setBusy(true)
    setError('')
    try {
      if (pending.kind === 'clear') {
        await clearStickers()
        setSelected([])
      } else {
        for (const id of pending.ids) await removeSticker(id)
        setSelected(prev => prev.filter(id => !pending.ids.includes(id)))
      }
      setConfirm(null)
      await refreshCache()
      toast(
        pending.kind === 'clear' ? '档案已清空' : `已删除 ${pending.ids.length} 项`,
        'success'
      )
    } catch (err) {
      const message = describeError(err)
      setError(message)
      toast(message, 'error')
    } finally {
      setBusy(false)
    }
  }

  const filters: { key: ArchiveFilter; label: string; count: number }[] = [
    { key: 'all', label: '全部', count: cached.length },
    { key: 'static', label: '静态', count: staticCount },
    { key: 'video', label: '动态', count: videoCount }
  ]

  return (
    <div className="panel archive">
      <div className="archive-bar">
        <div className="archive-tools">
          <div className="archive-search">
            <Search size={13} strokeWidth={2} />
            <input
              value={query}
              onChange={event => setQuery(event.target.value)}
              placeholder="搜索文件名…"
              aria-label="搜索档案"
            />
          </div>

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

          <label className="archive-sort">
            <ArrowUpDown size={13} strokeWidth={2} />
            <select
              value={sort}
              onChange={event => setSort(event.target.value as ArchiveSort)}
              aria-label="排序方式"
            >
              <option value="newest">最新优先</option>
              <option value="oldest">最早优先</option>
              <option value="largest">体积最大</option>
              <option value="smallest">体积最小</option>
            </select>
            <ChevronDown size={13} strokeWidth={2} className="sort-chevron" />
          </label>
        </div>
        <span className="archive-stats">{filtered.length} 项 · {formatFileSize(totalBytes)}</span>
      </div>

      <div className="archive-actions">
        <button className="btn btn-sm btn-ghost" type="button" onClick={toggleAll} disabled={!cacheReady || filtered.length === 0}>
          {allFilteredSelected ? '取消全选' : '全选'}
        </button>
        <button className="btn btn-sm btn-tonal" type="button" onClick={downloadSelected} disabled={filteredSelected.length === 0}>
          <Download size={13} strokeWidth={2} />
          下载所选
        </button>
        <button
          className="btn btn-sm btn-ghost danger"
          type="button"
          onClick={() => setConfirm({ kind: 'delete', ids: filteredSelected.map(sticker => sticker.id) })}
          disabled={filteredSelected.length === 0}
        >
          <Trash2 size={13} strokeWidth={2} />
          删除所选
        </button>
        <span className="spacer" />
        <button
          className="btn btn-sm btn-ghost danger"
          type="button"
          onClick={() => setConfirm({ kind: 'clear', ids: [] })}
          disabled={cached.length === 0}
        >
          <Trash2 size={13} strokeWidth={2} />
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
          <CircleAlert size={13} strokeWidth={2} />
          {error}
        </p>
      )}

      {!cacheReady ? (
        <div className="archive-grid" aria-hidden="true">
          {[0, 1, 2, 3].map(index => <div className="skeleton skeleton-archive" key={index} />)}
        </div>
      ) : cached.length === 0 ? (
        <div className="panel-empty">
          <span className="panel-empty-index">ARCHIVE / 00</span>
          <p>转换完成的贴纸会保存在这里（IndexedDB 本地缓存），可直接下载、重命名或发送到 Telegram。</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="panel-empty">
          <span className="panel-empty-index">NO MATCH</span>
          <p>当前搜索或筛选条件下没有贴纸。</p>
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
                  <div className="archive-name-row">
                    {editing?.id === sticker.id ? (
                      <input
                        className="archive-rename-input"
                        autoFocus
                        value={editing.value}
                        maxLength={80}
                        onChange={event => setEditing({ id: sticker.id, value: event.target.value })}
                        onFocus={event => event.currentTarget.select()}
                        onBlur={event => void commitRename(sticker.id, event.currentTarget.value)}
                        onKeyDown={event => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            event.currentTarget.blur()
                          } else if (event.key === 'Escape') {
                            event.preventDefault()
                            event.stopPropagation()
                            cancelRenameRef.current = true
                            setEditing(null)
                          }
                        }}
                        aria-label="重命名贴纸"
                      />
                    ) : (
                      <>
                        <p className="card-name" title={sticker.name} onDoubleClick={() => startRename(sticker)}>
                          {sticker.name}
                        </p>
                        <button
                          className="icon-btn archive-rename-btn"
                          type="button"
                          onClick={() => startRename(sticker)}
                          aria-label={`重命名 ${sticker.name}`}
                          title="重命名"
                        >
                          <PenLine size={12} strokeWidth={2} />
                        </button>
                      </>
                    )}
                  </div>
                  <p className="card-meta">
                    <span>{formatFileSize(sticker.size)}</span>
                    {sticker.width && sticker.height && <span>{sticker.width} × {sticker.height}</span>}
                    {sticker.duration != null && <span>{formatDuration(sticker.duration)}</span>}
                  </p>
                  <div className="card-actions">
                    <button className="btn btn-sm btn-ghost" type="button" onClick={() => downloadOne(sticker)}>
                      <Download size={12} strokeWidth={2} />
                      下载
                    </button>
                    <button
                      className="btn btn-sm btn-ghost danger"
                      type="button"
                      onClick={() => setConfirm({ kind: 'delete', ids: [sticker.id] })}
                    >
                      <Trash2 size={12} strokeWidth={2} />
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
          <FolderOpen size={13} strokeWidth={1.8} />
          缓存上限 180 项 / 40MB；超出后按时间自动清理最旧的记录。双击文件名可重命名。
        </p>
      )}
    </div>
  )
}
