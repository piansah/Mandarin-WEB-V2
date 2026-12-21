export type ListeningVoiceCode = "A" | "B" | "C" | "D" | "E" | "F"

export type ListeningCharacter = {
  label: string
  pinyin: string
  voice_code: ListeningVoiceCode
  avatar: string
}

export const LISTENING_CHARACTERS_BY_VOICE: Record<ListeningVoiceCode, ListeningCharacter> = {
  A: { label: "李明", pinyin: "Lǐ Míng", voice_code: "A", avatar: "/char/Li%20Ming.jpeg" },
  B: { label: "王月", pinyin: "Wáng Yuè", voice_code: "B", avatar: "/char/Wang%20Yue.jpeg" },
  C: { label: "陈天", pinyin: "Chén Tiān", voice_code: "C", avatar: "/char/Chen%20Tian.jpeg" },
  D: { label: "张美", pinyin: "Zhāng Měi", voice_code: "D", avatar: "/char/Zhang%20Mei.jpeg" },
  E: { label: "大明", pinyin: "Dà Míng", voice_code: "E", avatar: "/char/Daming.jpeg" },
  F: { label: "小雨", pinyin: "Xiǎo Yǔ", voice_code: "F", avatar: "/char/Xiaou.jpeg" },
}

export function getListeningCharacterByVoice(voiceCode: ListeningVoiceCode): ListeningCharacter {
  return LISTENING_CHARACTERS_BY_VOICE[voiceCode]
}
