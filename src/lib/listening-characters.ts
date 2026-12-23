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


export type ListeningCharacterProfile = {
  hanzi: string
  pinyin: string
  gender: "Pria" | "Wanita"
  age: number
  role: string
  roleBadge: string
  originAndFamily: string
  relationships: string[]
}

const LISTENING_CHARACTER_PROFILES: Record<string, ListeningCharacterProfile> = {
  "李明": {
    hanzi: "李明",
    pinyin: "Lǐ Míng",
    gender: "Pria",
    age: 18,
    role: "Pelajar SMA",
    roleBadge: "Pelajar SMA",
    originAndFamily:
      "Asal Beijing; tinggal bersama ayah, ibu, dan kakak laki-lakinya 大明 – Dà Míng. Keluarga 6 orang (+2 kakak perempuan: 李美 – Lǐ Měi & 李红 – Lǐ Hóng), memelihara 2 kucing kecil & 1 anjing besar.",
    relationships: [
      "Adik kandung 大明 – Dà Míng & adik dari 李美 – Lǐ Měi (punya 2 anak: 小美 – Xiǎo Měi 5 tahun & 小天 – Xiǎo Tiān 2 tahun) serta adik dari 李红 – Lǐ Hóng.",
      "Teman sekelas & teman baik 小雨 – Xiǎo Yǔ, 周红 – Zhōu Hóng, dan 赵丽 – Zhào Lì.",
      "Murid di SMA tempat 王月 – Wáng Yuè mengajar.",
    ],
  },
  "小雨": {
    hanzi: "小雨",
    pinyin: "Xiǎo Yǔ",
    gender: "Wanita",
    age: 17,
    role: "Pelajar SMA",
    roleBadge: "Pelajar SMA",
    originAndFamily: "Asal Shanghai tinggal bersama ayah, ibu, dan seorang adik laki-laki usia 8 tahun.",
    relationships: [
      "Teman sekelas & teman baik 李明 – Lǐ Míng.",
      "Teman akrab 张美 – Zhāng Měi (sering mengobrol, belajar, dan belanja buku bersama).",
      "Murid di SMA tempat 王月 – Wáng Yuè mengajar.",
    ],
  },
  "陈天": {
    hanzi: "陈天",
    pinyin: "Chén Tiān",
    gender: "Pria",
    age: 28,
    role: "Dokter di rumah sakit (Senin–Sabtu, 08.00)",
    roleBadge: "Dokter",
    originAndFamily:
      "Tinggal bersama ayah, ibu, adik perempuannya 张美 – Zhāng Měi, dan seorang adik laki-laki (murid SD).",
    relationships: [
      "Kakak kandung 张美 – Zhāng Měi dan seorang adik laki-laki (murid SD).",
      "Teman sebaya 大明 – Dà Míng sesama pekerja dewasa.",
    ],
  },
  "张美": {
    hanzi: "张美",
    pinyin: "Zhāng Měi",
    gender: "Wanita",
    age: 20,
    role: "Mahasiswi (大学生)",
    roleBadge: "Mahasiswi",
    originAndFamily:
      "Tinggal bersama ayah, ibu, kakak laki-lakinya 陈天 – Chén Tiān, dan seorang adik laki-laki (murid SD).",
    relationships: [
      "Adik kandung 陈天 – Chén Tiān dan kakak dari seorang adik laki-laki (murid SD).",
      "Teman akrab 小雨 – Xiǎo Yǔ.",
    ],
  },
  "大明": {
    hanzi: "大明",
    pinyin: "Dà Míng",
    gender: "Pria",
    age: 26,
    role: "Karyawan perusahaan (Senin–Sabtu)",
    roleBadge: "Karyawan",
    originAndFamily:
      "Tinggal serumah bersama orang tua dan adiknya 李明 – Lǐ Míng; ayahnya orang Beijing & ibunya orang Shanghai.",
    relationships: [
      "Kakak kandung 李明 – Lǐ Míng & adik dari 李美 – Lǐ Měi serta 李红 – Lǐ Hóng.",
      "Pacar 王月 – Wáng Yuè.",
      "Teman sebaya 陈天 – Chén Tiān.",
    ],
  },
  "王月": {
    hanzi: "王月",
    pinyin: "Wáng Yuè",
    gender: "Wanita",
    age: 25,
    role: "Guru SMA (高中老师)",
    roleBadge: "Guru SMA",
    originAndFamily:
      "Tinggal di rumah yang di depannya ada apotek (terlihat di HSK 1 Level 3 saat sakit kepala & merayakan ulang tahun bersama 大明 – Dà Míng).",
    relationships: [
      "Pacar 大明 – Dà Míng.",
      "Guru SMA di sekolah 小雨 – Xiǎo Yǔ dan 李明 – Lǐ Míng.",
    ],
  },
}

export function getListeningCharacterProfile(label: string): ListeningCharacterProfile | null {
  return LISTENING_CHARACTER_PROFILES[label.trim()] ?? null
}


export type MentionedListeningCharacter = {
  label: string
  pinyin: string
  avatar: string
  roleBadge?: string
}

export function getMentionedListeningCharacters(hanzi: string): MentionedListeningCharacter[] {
  const profile = LISTENING_CHARACTER_PROFILES[hanzi.trim()]
  if (!profile) return []
  const text = `${profile.originAndFamily} ${profile.relationships.join(" ")}`
  return Object.values(LISTENING_CHARACTERS_BY_VOICE)
    .filter(char => char.label !== profile.hanzi && text.includes(char.label))
    .map(char => ({
      label: char.label,
      pinyin: char.pinyin,
      avatar: char.avatar,
      roleBadge: LISTENING_CHARACTER_PROFILES[char.label]?.roleBadge,
    }))
}
