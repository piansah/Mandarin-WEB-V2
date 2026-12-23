export type ListeningVoiceCode = "A" | "B" | "C" | "D" | "E" | "F"

export type ListeningCharacter = {
  label: string
  pinyin: string
  voice_code: ListeningVoiceCode
  voice_id: string
  avatar: string
}

// Bump this when replacing the static character portraits so Next's image
// optimizer and browser caches fetch the new files instead of stale variants.
const CHARACTER_AVATAR_VERSION = "20261223-2"
const characterAvatar = (filename: string) => `/char/${encodeURIComponent(filename)}?v=${CHARACTER_AVATAR_VERSION}`

export const LISTENING_CHARACTERS_BY_VOICE: Record<ListeningVoiceCode, ListeningCharacter> = {
  A: { label: "李明", pinyin: "Lǐ Míng", voice_code: "A", voice_id: "zh-CN-YunxiNeural", avatar: characterAvatar("Li Ming.jpeg") },
  B: { label: "王月", pinyin: "Wáng Yuè", voice_code: "B", voice_id: "zh-CN-XiaoxiaoNeural", avatar: characterAvatar("Wang Yue.jpeg") },
  C: { label: "陈天", pinyin: "Chén Tiān", voice_code: "C", voice_id: "zh-CN-YunyangNeural", avatar: characterAvatar("Chen Tian.jpeg") },
  D: { label: "张美", pinyin: "Zhāng Měi", voice_code: "D", voice_id: "zh-CN-XiaoyiNeural", avatar: characterAvatar("Zhang Mei.jpeg") },
  E: { label: "大明", pinyin: "Dà Míng", voice_code: "E", voice_id: "zh-CN-YunjianNeural", avatar: characterAvatar("Daming.jpeg") },
  F: { label: "小雨", pinyin: "Xiǎo Yǔ", voice_code: "F", voice_id: "zh-CN-XiaoxuanNeural", avatar: characterAvatar("Xiao Yu.jpeg") },
}

export function getListeningCharacterByVoice(voiceCode: ListeningVoiceCode): ListeningCharacter {
  return LISTENING_CHARACTERS_BY_VOICE[voiceCode]
}
