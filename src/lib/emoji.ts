export interface EmojiPreset {
  id: string
  label: string
  glyph: string
}

// Glyphs are kept as escape sequences so the interface only renders the label;
// the actual emoji is sent to Telegram when uploading.
export const EMOJI_PRESETS: EmojiPreset[] = [
  { id: 'smile', label: '微笑', glyph: '\u{1F642}' },
  { id: 'heart', label: '爱心', glyph: '\u{2764}' },
  { id: 'star', label: '星星', glyph: '\u{2B50}' },
  { id: 'fire', label: '火焰', glyph: '\u{1F525}' },
  { id: 'bolt', label: '闪电', glyph: '\u{26A1}' },
  { id: 'cat', label: '猫', glyph: '\u{1F431}' },
  { id: 'paw', label: '爪印', glyph: '\u{1F43E}' },
  { id: 'thumbs', label: '点赞', glyph: '\u{1F44D}' }
]

export const DEFAULT_EMOJI_ID = 'smile'

export function emojiGlyph(id: string): string {
  const preset = EMOJI_PRESETS.find(item => item.id === id) ?? EMOJI_PRESETS[0]
  return preset.glyph
}
