export interface CachedSticker {
  id: string
  name: string
  type: 'static' | 'video'
  mime: string
  size: number
  width?: number
  height?: number
  duration?: number
  createdAt: number
  blob: Blob
}

const DB_NAME = 'diecut-sticker-cache'
const DB_VERSION = 1
const STORE_NAME = 'stickers'
const MAX_CACHE_ITEMS = 180
const MAX_CACHE_BYTES = 40 * 1024 * 1024

let dbPromise: Promise<IDBDatabase> | null = null

export class StickerStorageFullError extends Error {
  constructor() {
    super('浏览器缓存已满，请先清理档案')
    this.name = 'StickerStorageFullError'
  }
}

function isQuotaError(error: unknown) {
  return error instanceof DOMException && error.name === 'QuotaExceededError'
}

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('当前环境不支持 IndexedDB'))
  }
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('createdAt', 'createdAt')
      }
    }
    request.onsuccess = () => {
      const db = request.result
      // A browser-closed connection must poison nothing: drop the cached
      // promise so the next call reopens instead of failing forever.
      db.onclose = () => { dbPromise = null }
      db.onversionchange = () => {
        db.close()
        dbPromise = null
      }
      resolve(db)
    }
    request.onerror = () => {
      dbPromise = null
      reject(request.error || new Error('无法打开贴纸缓存'))
    }
    request.onblocked = () => {
      dbPromise = null
      reject(new Error('贴纸缓存被另一个标签页占用'))
    }
  })

  return dbPromise
}

async function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest | void): Promise<T> {
  const db = await openDb()
  return await new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode)
    const store = tx.objectStore(STORE_NAME)
    let result: T | undefined
    let settled = false

    const finish = (error?: unknown) => {
      if (settled) return
      settled = true
      if (error) reject(error)
      else resolve(result as T)
    }

    const request = run(store)
    if (request) {
      request.onsuccess = () => { result = request.result as T }
      request.onerror = () => finish(request.error || new Error('缓存请求失败'))
    }

    tx.oncomplete = () => finish()
    tx.onerror = () => finish(tx.error || new Error('缓存事务失败'))
    tx.onabort = () => finish(tx.error || new Error('缓存事务中止'))
  })
}

export async function saveSticker(input: Omit<CachedSticker, 'id' | 'createdAt'> & { id?: string }) {
  const record: CachedSticker = {
    ...input,
    id: input.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    createdAt: Date.now()
  }
  try {
    await withStore('readwrite', store => store.put(record))
  } catch (error) {
    if (isQuotaError(error)) throw new StickerStorageFullError()
    throw error
  }
  await pruneStickers([record.id])
  return record
}

export async function listStickers() {
  const items = await withStore<CachedSticker[]>('readonly', store => store.getAll())
  return (items || []).sort((a, b) => b.createdAt - a.createdAt)
}

export async function removeSticker(id: string) {
  await withStore('readwrite', store => store.delete(id))
}

export async function clearStickers() {
  await withStore('readwrite', store => store.clear())
}

/**
 * Reads the cache index only (id/size/createdAt) via a cursor walk, so blobs are
 * never materialised just to measure the cache.
 */
async function collectCacheIndex(): Promise<{ id: string; size: number; createdAt: number }[]> {
  const db = await openDb()
  return await new Promise((resolve, reject) => {
    const collected: { id: string; size: number; createdAt: number }[] = []
    const tx = db.transaction(STORE_NAME, 'readonly')
    const request = tx.objectStore(STORE_NAME).index('createdAt').openCursor()

    request.onsuccess = () => {
      const cursor = request.result
      if (!cursor) return
      const value = cursor.value as { id: string; size?: number; createdAt?: number }
      collected.push({
        id: String(value.id),
        size: value.size || 0,
        createdAt: value.createdAt || 0
      })
      cursor.continue()
    }
    request.onerror = () => reject(request.error || new Error('缓存请求失败'))
    tx.onerror = () => reject(tx.error || new Error('缓存事务失败'))
    tx.onabort = () => reject(tx.error || new Error('缓存事务中止'))
    tx.oncomplete = () => resolve(collected)
  })
}

async function pruneStickers(protectedIds: string[] = []) {
  const entries = await collectCacheIndex()

  let totalSize = entries.reduce((sum, entry) => sum + entry.size, 0)
  let totalCount = entries.length
  const protectedSet = new Set(protectedIds)
  const removable = [...entries].sort((a, b) => a.createdAt - b.createdAt)

  for (const entry of removable) {
    if (totalCount <= MAX_CACHE_ITEMS && totalSize <= MAX_CACHE_BYTES) break
    if (protectedSet.has(entry.id)) continue

    await removeSticker(entry.id)
    totalCount -= 1
    totalSize -= entry.size
  }
}

export async function renameSticker(id: string, name: string) {
  const existing = await withStore<CachedSticker | undefined>('readonly', store => store.get(id))
  if (!existing) return undefined
  const record: CachedSticker = { ...existing, name }
  await withStore('readwrite', store => store.put(record))
  return record
}
