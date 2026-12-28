// Dipakai klien (lib/tts.ts) dan server (app/api/tts/route.ts) supaya nama file selalu sama.

export const TTS_BUCKET = "tts"
export const MAX_STORED_CHARS = 300

/** Hash kecil untuk memilih suara tetap per teks. */
export function hashText(text: string) {
  let h = 5381
  for (const ch of text) h = ((h * 33) ^ ch.codePointAt(0)!) >>> 0
  return h
}

export function sanitizeTtsGroup(group?: string): string {
  if (!group) return ""
  return group
    .split("/")
    .map((part) => part.trim().toLowerCase().replace(/[^a-z0-9_-]/g, ""))
    .filter(Boolean)
    .join("/")
}

/** Hash 64-bit hex untuk nama file TTS tanpa ekstensi. */
export function ttsTextHash(text: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (const ch of text) {
    const c = ch.codePointAt(0)!
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0")
  return `${hex(h2)}${hex(h1)}`
}

/** Path file di bucket, tanpa ekstensi: "<voice>/[<group>/]<hash 64 bit>". */
export function ttsStorageKey(voiceId: string, text: string, group?: string) {
  const hash = ttsTextHash(text)
  const safeGroup = sanitizeTtsGroup(group)
  return safeGroup
    ? `${voiceId}/${safeGroup}/${hash}`
    : `${voiceId}/${hash}`
}