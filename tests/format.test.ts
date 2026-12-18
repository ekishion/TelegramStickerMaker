import { describe, expect, it } from 'vitest'
import { formatDuration, formatFileSize } from '@/lib/format'

describe('formatFileSize', () => {
  it('formats bytes, kilobytes and megabytes', () => {
    expect(formatFileSize(512)).toBe('512 B')
    expect(formatFileSize(1536)).toBe('1.5 KB')
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.00 MB')
  })
})

describe('formatDuration', () => {
  it('renders one decimal second', () => {
    expect(formatDuration(3)).toBe('3.0s')
    expect(formatDuration(1.25)).toBe('1.3s')
  })
})
