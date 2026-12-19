type FileListener = (files: File[]) => void

const listeners = new Set<FileListener>()

export function onFiles(handler: FileListener) {
  listeners.add(handler)
  return () => {
    listeners.delete(handler)
  }
}

export function emitFiles(files: File[]) {
  listeners.forEach(handler => handler(files))
}
