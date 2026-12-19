import { CircleAlert, CircleCheck, Info, X } from 'lucide-react'
import { dismissToast, useToasts } from '../lib/toast'

export function ToastHost() {
  const toasts = useToasts()
  if (toasts.length === 0) return null

  return (
    <div className="toast-host" role="status" aria-live="polite">
      {toasts.map(item => (
        <div key={item.id} className={`toast toast-${item.tone}`}>
          {item.tone === 'success'
            ? <CircleCheck size={15} strokeWidth={2} />
            : item.tone === 'error'
              ? <CircleAlert size={15} strokeWidth={2} />
              : <Info size={15} strokeWidth={2} />}
          <span>{item.message}</span>
          <button
            className="toast-close"
            type="button"
            onClick={() => dismissToast(item.id)}
            aria-label="关闭提示"
          >
            <X size={13} width={13} height={13} />
          </button>
        </div>
      ))}
    </div>
  )
}
