import { useEffect, useState } from 'react'
import {
  Check,
  ChevronDown,
  CircleAlert,
  CircleCheck,
  CloudUpload,
  Copy,
  Eye,
  EyeOff,
  ExternalLink,
  KeyRound,
  LoaderCircle,
  PenLine,
  RotateCcw,
  Smile,
  Sticker,
  User
} from 'lucide-react'
import { validateBotToken, uploadStickersInBatches, type BotInfo, type UploadResult } from '../../lib/api'
import { describeError } from '../../lib/stickerRules'
import { DEFAULT_EMOJI_ID, EMOJI_PRESETS, emojiGlyph } from '../../lib/emoji'
import { formatFileSize } from '../../lib/format'
import type { CachedSticker } from '../../lib/stickerStore'
import { toast } from '../../lib/toast'
import { useCommand } from '../../hooks/useCommand'

interface TransmitPanelProps {
  cached: CachedSticker[]
  urls: Record<string, string>
  cacheReady: boolean
}

const STORAGE_KEY = 'diecut:telegram-config'
const REMEMBER_KEY = 'diecut:telegram-remember'
const TOKEN_KEY = 'diecut:telegram-token'

interface StoredConfig {
  userId: string
  packName: string
  packTitle: string
  emojiId: string
}

function readStoredConfig(): StoredConfig {
  const fallback: StoredConfig = { userId: '', packName: '', packTitle: '', emojiId: DEFAULT_EMOJI_ID }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as Partial<StoredConfig>
    return {
      userId: typeof parsed.userId === 'string' ? parsed.userId : '',
      packName: typeof parsed.packName === 'string' ? parsed.packName : '',
      packTitle: typeof parsed.packTitle === 'string' ? parsed.packTitle : '',
      emojiId: typeof parsed.emojiId === 'string' && EMOJI_PRESETS.some(preset => preset.id === parsed.emojiId)
        ? parsed.emojiId
        : DEFAULT_EMOJI_ID
    }
  } catch {
    return fallback
  }
}

function readRememberedToken(): { token: string; remember: boolean } {
  try {
    const remember = window.localStorage.getItem(REMEMBER_KEY) === '1'
    const token = remember ? window.localStorage.getItem(TOKEN_KEY) ?? '' : ''
    return { token, remember }
  } catch {
    return { token: '', remember: false }
  }
}

export function TransmitPanel({ cached, urls, cacheReady }: TransmitPanelProps) {
  const [initial] = useState(readStoredConfig)
  const [rememberInit] = useState(readRememberedToken)
  const [botToken, setBotToken] = useState(rememberInit.token)
  const [rememberToken, setRememberToken] = useState(rememberInit.remember)
  const [showToken, setShowToken] = useState(false)
  const [validating, setValidating] = useState(false)
  const [botInfo, setBotInfo] = useState<BotInfo | null>(null)
  const [tokenError, setTokenError] = useState('')
  const [userId, setUserId] = useState(initial.userId)
  const [packName, setPackName] = useState(initial.packName)
  const [packTitle, setPackTitle] = useState(initial.packTitle)
  const [emojiId, setEmojiId] = useState(initial.emojiId)
  const [selected, setSelected] = useState<string[]>([])
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState({ done: 0, total: 0 })
  const [uploadResult, setUploadResult] = useState<UploadResult | null>(null)
  const [uploadError, setUploadError] = useState('')
  const [copied, setCopied] = useState(false)

  // Persist everything except the bot token: credentials stay in memory only
  // unless the user explicitly enables "remember token".
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ userId, packName, packTitle, emojiId }))
    } catch {
      // Storage unavailable or full; non-fatal.
    }
  }, [userId, packName, packTitle, emojiId])

  useEffect(() => {
    setSelected(prev => prev.filter(id => cached.some(sticker => sticker.id === id)))
  }, [cached])

  const selectedSet = new Set(selected)
  const selectedBytes = cached
    .filter(sticker => selectedSet.has(sticker.id))
    .reduce((sum, sticker) => sum + sticker.size, 0)
  const allSelected = cached.length > 0 && selected.length === cached.length

  const connectionState = validating ? 'loading' : botInfo ? 'connected' : tokenError ? 'error' : 'idle'
  const connectionLabel = validating
    ? '正在验证'
    : botInfo
      ? `已连接 @${botInfo.username}`
      : tokenError
        ? '连接失败'
        : '未连接'

  const canUpload = Boolean(
    botToken.trim() && userId.trim() && packName.trim() && selected.length > 0 && !uploading
  )

  const toggleSticker = (id: string) => {
    setSelected(prev => prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id])
  }

  const toggleAll = () => {
    setSelected(allSelected ? [] : cached.map(sticker => sticker.id))
  }

  const updateToken = (value: string) => {
    setBotToken(value)
    setBotInfo(null)
    setTokenError('')
    if (rememberToken) {
      try {
        if (value.trim()) window.localStorage.setItem(TOKEN_KEY, value.trim())
        else window.localStorage.removeItem(TOKEN_KEY)
      } catch {
        // Ignore storage failures.
      }
    }
  }

  const toggleRemember = (checked: boolean) => {
    setRememberToken(checked)
    try {
      if (checked) {
        window.localStorage.setItem(REMEMBER_KEY, '1')
        if (botToken.trim()) window.localStorage.setItem(TOKEN_KEY, botToken.trim())
      } else {
        window.localStorage.removeItem(REMEMBER_KEY)
        window.localStorage.removeItem(TOKEN_KEY)
      }
    } catch {
      // Ignore storage failures.
    }
  }

  const validateToken = async () => {
    const token = botToken.trim()
    if (!token) return
    setValidating(true)
    setTokenError('')
    setBotInfo(null)
    try {
      const bot = await validateBotToken(token)
      setBotInfo(bot)
      toast(`Bot 连接成功 @${bot.username}`, 'success')
    } catch (error) {
      const message = describeError(error)
      setTokenError(message)
      toast(message, 'error')
    } finally {
      setValidating(false)
    }
  }

  const runUpload = async (ids: string[]) => {
    const chosen = cached.filter(sticker => ids.includes(sticker.id))
    if (!chosen.length || uploading) return

    setUploading(true)
    setUploadError('')
    setUploadResult(null)
    setUploadProgress({ done: 0, total: 0 })

    try {
      const result = await uploadStickersInBatches({
        botToken: botToken.trim(),
        userId: userId.trim(),
        packName: packName.trim(),
        packTitle: packTitle.trim() || 'My Sticker Pack',
        emoji: emojiGlyph(emojiId),
        stickers: chosen.map(sticker => ({ name: sticker.name, blob: sticker.blob }))
      }, (done, total) => setUploadProgress({ done, total }))
      setUploadResult(result)
      toast(
        result.failed > 0
          ? `上传完成：${result.success} 成功，${result.failed} 失败`
          : `上传完成：${result.success} 张贴纸已发布`,
        result.failed > 0 ? 'error' : 'success'
      )
    } catch (error) {
      const message = describeError(error)
      setUploadError(message)
      toast(message, 'error')
    } finally {
      setUploading(false)
    }
  }

  const retryFailed = () => {
    if (!uploadResult) return
    const failedNames = new Set(
      uploadResult.failedFiles.filter(file => file.index >= 0).map(file => file.fileName)
    )
    const retryIds = cached.filter(sticker => failedNames.has(sticker.name)).map(sticker => sticker.id)
    if (!retryIds.length) return
    setSelected(retryIds)
    void runUpload(retryIds)
  }

  const copyPackLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      toast('贴纸包链接已复制', 'success')
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      toast('复制失败，请手动复制链接', 'error')
    }
  }

  useCommand('upload', () => {
    if (canUpload) void runUpload(selected)
  })

  const progressPercent = uploadProgress.total > 0
    ? Math.round((uploadProgress.done / uploadProgress.total) * 100)
    : 8

  return (
    <div className="panel transmit">
      <div className="conn-bar">
        <span className={`conn-pill conn-${connectionState}`}>
          <span className="conn-dot" />
          {connectionLabel}
        </span>
        <div className="conn-side">
          <label className="switch" title="Token 仅保存在本机浏览器，可随时关闭清除">
            <input
              type="checkbox"
              checked={rememberToken}
              onChange={event => toggleRemember(event.target.checked)}
            />
            <span className="switch-track"><span className="switch-thumb" /></span>
            记住 Token
          </label>
          <span className="conn-hint">仅随请求发送</span>
        </div>
      </div>

      <div className="form-grid">
        <div className="field field-wide">
          <label htmlFor="tg-token">Bot Token</label>
          <div className="input-wrap">
            <KeyRound size={14} strokeWidth={1.9} className="input-icon" />
            <input
              id="tg-token"
              type={showToken ? 'text' : 'password'}
              value={botToken}
              onChange={event => updateToken(event.target.value)}
              placeholder="123456:ABC-DEF..."
              autoComplete="off"
              spellCheck={false}
            />
            <button
              className="input-btn"
              type="button"
              onClick={() => setShowToken(value => !value)}
              aria-label={showToken ? '隐藏 Token' : '显示 Token'}
            >
              {showToken ? <EyeOff size={14} strokeWidth={1.9} /> : <Eye size={14} strokeWidth={1.9} />}
            </button>
          </div>
          <div className="field-row">
            <button
              className="btn btn-sm btn-tonal"
              type="button"
              onClick={() => void validateToken()}
              disabled={!botToken.trim() || validating}
            >
              {validating
                ? <LoaderCircle size={13} className="spin" />
                : <CircleCheck size={13} strokeWidth={2} />}
              验证连接
            </button>
            {tokenError && (
              <span className="inline-error">
                <CircleAlert size={12} strokeWidth={2} />
                {tokenError}
              </span>
            )}
            {botInfo && !tokenError && (
              <span className="inline-ok">
                <CircleCheck size={12} strokeWidth={2} />
                @{botInfo.username}
              </span>
            )}
          </div>
        </div>

        <div className="field">
          <label htmlFor="tg-user">User ID</label>
          <div className="input-wrap">
            <User size={14} strokeWidth={1.9} className="input-icon" />
            <input
              id="tg-user"
              value={userId}
              onChange={event => setUserId(event.target.value)}
              placeholder="Telegram 数字 ID"
              autoComplete="off"
              inputMode="numeric"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="tg-pack">Pack Name</label>
          <div className="input-wrap">
            <Sticker size={14} strokeWidth={1.9} className="input-icon" />
            <input
              id="tg-pack"
              value={packName}
              onChange={event => setPackName(event.target.value)}
              placeholder="my_pack"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="tg-title">Pack Title</label>
          <div className="input-wrap">
            <PenLine size={14} strokeWidth={1.9} className="input-icon" />
            <input
              id="tg-title"
              value={packTitle}
              onChange={event => setPackTitle(event.target.value)}
              placeholder="My Sticker Pack"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="field">
          <label htmlFor="tg-emoji">关联 Emoji</label>
          <div className="input-wrap select-wrap">
            <Smile size={14} strokeWidth={1.9} className="input-icon" />
            <select id="tg-emoji" value={emojiId} onChange={event => setEmojiId(event.target.value)}>
              {EMOJI_PRESETS.map(preset => (
                <option key={preset.id} value={preset.id}>{preset.label}</option>
              ))}
            </select>
            <ChevronDown size={14} strokeWidth={1.9} className="select-chevron" />
          </div>
        </div>
      </div>

      <div className="picker">
        <div className="picker-head">
          <div className="queue-meta">
            <div className="queue-title">
              <Sticker size={15} strokeWidth={2} />
              待发送贴纸
              <span>{cached.length}</span>
            </div>
          </div>
          <button
            className="btn btn-sm btn-ghost"
            type="button"
            onClick={toggleAll}
            disabled={!cacheReady || cached.length === 0}
          >
            {allSelected ? '取消全选' : '全选'}
          </button>
        </div>

        {!cacheReady ? (
          <div className="picker-grid" aria-hidden="true">
            {[0, 1, 2, 3].map(index => <div className="skeleton skeleton-tile" key={index} />)}
          </div>
        ) : cached.length === 0 ? (
          <p className="picker-empty">还没有可发送的贴纸，先在「静态贴纸」或「动态贴纸」完成转换。</p>
        ) : (
          <div className="picker-grid">
            {cached.map(sticker => {
              const active = selectedSet.has(sticker.id)
              return (
                <label className={`picker-item ${active ? 'is-selected' : ''}`} key={sticker.id}>
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() => toggleSticker(sticker.id)}
                  />
                  <span className="picker-thumb">
                    {sticker.type === 'video'
                      ? <video src={urls[sticker.id]} muted playsInline />
                      : <img src={urls[sticker.id]} alt={sticker.name} />}
                  </span>
                  <span className="picker-name">{sticker.name}</span>
                  <span className="picker-size">{formatFileSize(sticker.size)}</span>
                  <span className="picker-check"><Check size={11} strokeWidth={3} /></span>
                </label>
              )
            })}
          </div>
        )}
      </div>

      <div className="upload-bar">
        <div className="upload-summary">
          <span>已选 {selected.length} 个</span>
          {selected.length > 0 && <span>{formatFileSize(selectedBytes)}</span>}
          <kbd>Ctrl Enter</kbd>
        </div>
        <button
          className="btn btn-primary"
          type="button"
          onClick={() => void runUpload(selected)}
          disabled={!canUpload}
        >
          {uploading ? <LoaderCircle size={14} className="spin" /> : <CloudUpload size={14} strokeWidth={2} />}
          {uploading ? '正在上传' : '上传到 Telegram'}
        </button>
      </div>

      {uploading && (
        <div className="upload-progress">
          <div className="progress">
            <span style={{ width: `${progressPercent}%` }} />
          </div>
          <span className="progress-label">
            {uploadProgress.total > 0
              ? `正在上传 ${uploadProgress.done}/${uploadProgress.total} 批`
              : '正在上传'}
          </span>
        </div>
      )}

      {uploadError && (
        <p className="panel-notice error">
          <CircleAlert size={13} strokeWidth={2} />
          {uploadError}
        </p>
      )}

      {uploadResult && (
        <div className="upload-result">
          <div className="upload-result-head">
            <CircleCheck size={16} strokeWidth={2} />
            <strong>上传完成</strong>
            <span>成功 {uploadResult.success} · 失败 {uploadResult.failed}</span>
          </div>
          {uploadResult.packUrl && (
            <div className="result-actions">
              <a className="btn btn-sm btn-outline" href={uploadResult.packUrl} target="_blank" rel="noreferrer">
                <ExternalLink size={13} strokeWidth={2} />
                打开贴纸包
              </a>
              <button
                className="btn btn-sm btn-ghost"
                type="button"
                onClick={() => void copyPackLink(uploadResult.packUrl as string)}
              >
                {copied ? <Check size={13} strokeWidth={2} /> : <Copy size={13} strokeWidth={2} />}
                {copied ? '已复制' : '复制链接'}
              </button>
            </div>
          )}
          {uploadResult.failedFiles.length > 0 && (
            <div className="upload-failed">
              <ul>
                {uploadResult.failedFiles.map((file, index) => (
                  <li key={`${file.fileName}-${index}`}>
                    <span>{file.fileName}</span>
                    <small>{file.error}</small>
                  </li>
                ))}
              </ul>
              <button className="btn btn-sm btn-tonal" type="button" onClick={retryFailed}>
                <RotateCcw size={13} strokeWidth={2} />
                重试失败项
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
