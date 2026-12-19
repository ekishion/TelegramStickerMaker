import { useEffect, useRef } from 'react'
import { Keyboard, X } from 'lucide-react'

interface ShortcutsDialogProps {
  open: boolean
  onClose: () => void
}

const SHORTCUTS: { label: string; keys: string[] }[] = [
  { label: '切换工位（静态 / 动态 / 传输 / 档案）', keys: ['1', '–', '4'] },
  { label: '粘贴剪贴板中的图片或视频', keys: ['Ctrl/⌘', 'V'] },
  { label: '转换全部（静态 / 动态）或上传（传输）', keys: ['Ctrl/⌘', 'Enter'] },
  { label: '打开快捷键面板', keys: ['?'] },
  { label: '关闭面板 / 取消确认', keys: ['Esc'] },
  { label: '拖拽文件到页面任意位置即可添加', keys: ['Drag'] }
]

export function ShortcutsDialog({ open, onClose }: ShortcutsDialogProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (open) closeRef.current?.focus()
  }, [open])

  if (!open) return null

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="shortcuts-title">
        <div className="modal-head">
          <h2 id="shortcuts-title">
            <Keyboard size={15} strokeWidth={2} />
            键盘快捷键
          </h2>
          <button
            ref={closeRef}
            className="icon-btn"
            type="button"
            onClick={onClose}
            aria-label="关闭快捷键面板"
          >
            <X size={15} strokeWidth={2} />
          </button>
        </div>
        <div className="modal-body">
          <div className="shortcut-list">
            {SHORTCUTS.map(item => (
              <div className="shortcut-row" key={item.label}>
                <span>{item.label}</span>
                <span className="shortcut-keys">
                  {item.keys.map((key, index) => key === '–'
                    ? <span key={index}>–</span>
                    : <kbd key={index}>{key}</kbd>)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
