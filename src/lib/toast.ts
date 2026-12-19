import { useSyncExternalStore } from 'react'

export type ToastTone = 'info' | 'success' | 'error'

export interface ToastItem {
  id: number
  message: string
  tone: ToastTone
}

let items: ToastItem[] = []
let nextId = 1
const listeners = new Set<() => void>()

function emit() {
  listeners.forEach(listener => listener())
}

export function dismissToast(id: number) {
  const next = items.filter(item => item.id !== id)
  if (next.length === items.length) return
  items = next
  emit()
}

export function toast(message: string, tone: ToastTone = 'info', duration = 3200) {
  const id = nextId++
  items = [...items, { id, message, tone }]
  emit()
  window.setTimeout(() => dismissToast(id), duration)
  return id
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot() {
  return items
}

export function useToasts() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
}
