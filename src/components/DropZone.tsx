import { useRef, useState, type DragEvent, type ReactNode } from 'react'
import { CloudUpload } from 'lucide-react'

interface DropZoneProps {
  accept: string
  onFiles: (files: File[]) => void
  title: string
  hint: string
  badge: string
  icon?: ReactNode
}

export function DropZone({ accept, onFiles, title, hint, badge, icon }: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [drag, setDrag] = useState(false)

  const open = () => inputRef.current?.click()

  const handleFiles = (list: FileList | null) => {
    const files = Array.from(list ?? [])
    if (files.length) onFiles(files)
  }

  const onDragOver = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
  }

  const onDragLeave = (event: DragEvent<HTMLDivElement>) => {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
    setDrag(false)
  }

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    event.stopPropagation()
    setDrag(false)
    handleFiles(event.dataTransfer.files)
  }

  return (
    <div
      className={`dropzone ${drag ? 'is-drag' : ''}`}
      role="button"
      tabIndex={0}
      onClick={open}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          open()
        }
      }}
      onDragOver={onDragOver}
      onDragEnter={() => setDrag(true)}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        className="visually-hidden"
        type="file"
        multiple
        accept={accept}
        onClick={event => event.stopPropagation()}
        onChange={event => {
          handleFiles(event.currentTarget.files)
          event.currentTarget.value = ''
        }}
      />
      <span className="dropzone-icon">{icon ?? <CloudUpload size={18} strokeWidth={1.9} />}</span>
      <div className="dropzone-copy">
        <strong>{title}</strong>
        <span>{hint}</span>
      </div>
      <span className="dropzone-badge">{badge}</span>
      <kbd>Ctrl V</kbd>
    </div>
  )
}
