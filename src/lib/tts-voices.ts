import { hashText } from "./tts-key"

export type TtsVoice = {
  id: string
  name: string
  gender: "male" | "female" | "unknown"
  provider: "edge" | "browser"
}

export const edgeNeuralVoices: TtsVoice[] = [
  { id: "zh-CN-XiaoxiaoNeural", name: "Xiaoxiao", gender: "female", provider: "edge" },
  { id: "zh-CN-YunxiNeural", name: "Yunxi", gender: "male", provider: "edge" },
  { id: "zh-CN-YunyangNeural", name: "Yunyang", gender: "male", provider: "edge" },
  { id: "zh-CN-XiaoyiNeural", name: "Xiaoyi", gender: "female", provider: "edge" },
  { id: "zh-CN-YunjianNeural", name: "Yunjian", gender: "male", provider: "edge" },
  { id: "zh-CN-XiaoxuanNeural", name: "Xiaoxuan", gender: "female", provider: "edge" },
  { id: "zh-CN-liaoning-XiaobeiNeural", name: "Xiaobei", gender: "female", provider: "edge" },
  { id: "zh-CN-shaanxi-XiaoniNeural", name: "Xiaoni", gender: "female", provider: "edge" },
]

export const standardEdgeNeuralVoices = edgeNeuralVoices.filter(
  voice => voice.id !== "zh-CN-liaoning-XiaobeiNeural" && voice.id !== "zh-CN-shaanxi-XiaoniNeural",
)

const listVoiceOrder = [
  "zh-CN-XiaoxiaoNeural", // P
  "zh-CN-YunxiNeural",    // L
  "zh-CN-XiaoyiNeural",   // P
  "zh-CN-YunyangNeural",  // L
  "zh-CN-XiaoxuanNeural", // P
  "zh-CN-YunjianNeural",  // L
]

let voices: SpeechSynthesisVoice[] = []
let selectedVoice: TtsVoice | null = edgeNeuralVoices[0]
let lastVoiceIndex = -1
let rotateVoices = true

export function isSpeechSynthesisSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window
}

export function loadBrowserVoices() {
  if (!isSpeechSynthesisSupported()) return
  voices = window.speechSynthesis.getVoices()
}

// Pre-load voices immediately when module loads
if (isSpeechSynthesisSupported()) {
  loadBrowserVoices()
  setTimeout(loadBrowserVoices, 100)
  setTimeout(loadBrowserVoices, 500)
}

export function findBestMandarinVoice(): SpeechSynthesisVoice | null {
  if (!voices.length) loadBrowserVoices()
  const zhVoices = voices.filter(
    voice =>
      voice.lang === "zh-CN" ||
      voice.lang === "zh-TW" ||
      voice.lang.startsWith("zh") ||
      /mandarin|chinese/i.test(voice.name),
  )
  if (!zhVoices.length) return null

  // Utamakan natural/online voices jika tersedia di sistem (mis. Xiaoxiao, Yunxi, Google)
  const natural = zhVoices.find(v => /natural|online|xiaoxiao|yunxi|google/i.test(v.name))
  if (natural) return natural

  const mainland = zhVoices.find(v => v.lang === "zh-CN")
  return mainland || zhVoices[0]
}

export function getNextVoice(text: string): TtsVoice {
  // Satu teks selalu memakai satu suara, supaya cukup satu file di Storage.
  if (rotateVoices) {
    return standardEdgeNeuralVoices[hashText(text.trim()) % standardEdgeNeuralVoices.length]
  }

  return selectedVoice?.provider === "edge" ? selectedVoice : edgeNeuralVoices[0]
}

export function getListVoiceId(index: number): string | undefined {
  // Rotasi dimatikan: biarkan speakMandarin memakai suara pilihan.
  return rotateVoices ? listVoiceOrder[index % listVoiceOrder.length] : undefined
}

export function getEdgeVoiceForSession(): string {
  if (!rotateVoices) return selectedVoice?.provider === "edge" ? selectedVoice.id : standardEdgeNeuralVoices[0].id

  let nextIndex = Math.floor(Math.random() * standardEdgeNeuralVoices.length)
  if (standardEdgeNeuralVoices.length > 1 && nextIndex === lastVoiceIndex) {
    nextIndex = (nextIndex + 1 + Math.floor(Math.random() * (standardEdgeNeuralVoices.length - 1))) % standardEdgeNeuralVoices.length
  }
  lastVoiceIndex = nextIndex
  return standardEdgeNeuralVoices[nextIndex].id
}

export function getAvailableVoices(): TtsVoice[] {
  return edgeNeuralVoices
}

export function setSelectedVoice(voice: TtsVoice | null) {
  selectedVoice = voice?.provider === "edge" ? voice : edgeNeuralVoices[0]
}

export function getSelectedVoice(): TtsVoice | null {
  return selectedVoice
}

export function setRotateVoices(enabled: boolean) {
  rotateVoices = enabled
  if (enabled) lastVoiceIndex = -1
}

export function getRotateVoices(): boolean {
  return rotateVoices
}
