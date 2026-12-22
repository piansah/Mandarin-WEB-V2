// src/lib/hanzi-segmentation.ts
import { createClient } from "@/lib/supabase/browser"
import { buildQueryTokens, matchPinyinTokens, stripTones, isIndonesianQuery } from "./pinyin-search"
import { isHanzi, splitPinyin as splitHanziPinyin } from "./hanzi-utils"

export type GlobalWord = {
  id: string | number
  set_id?: number
  set_title?: string | null
  hanzi: string
  pinyin: string | null
  arti: string | null
  badge?: string | null
  hsk_level?: number | null
  word_class?: string | null
  source: "hsk" | "compound"
}

export type SegmentedWord = {
  id?: string | number
  set_id?: number
  set_title?: string | null
  source?: "hsk" | "compound"
  hanzi: string
  pinyin?: string | null
  arti?: string | null
  hsk?: number | null
  badge?: string | null
  word_class?: string | null
  found: boolean
  isPunct?: boolean
}

function normalizeWordPinyin(value: string | null | undefined): string {
  return stripTones(value ?? "").toLowerCase().replace(/[^a-zü]/g, "")
}

const PINYIN_TONE_MARKS: Record<string, number> = {
  ā: 1, á: 2, ǎ: 3, à: 4, ē: 1, é: 2, ě: 3, è: 4,
  ī: 1, í: 2, ǐ: 3, ì: 4, ō: 1, ó: 2, ǒ: 3, ò: 4,
  ū: 1, ú: 2, ǔ: 3, ù: 4, ǖ: 1, ǘ: 2, ǚ: 3, ǜ: 4,
}

function pinyinSyllables(value: string | null | undefined): Array<{ base: string; tone: number | null }> {
  const syllables = value?.toLowerCase().match(/[a-züvāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]+[1-5]?/gu) ?? []
  return syllables.map(syllable => {
    const numberedTone = syllable.match(/[1-5]$/)?.[0]
    const markedTone = [...syllable].map(char => PINYIN_TONE_MARKS[char]).find(Boolean)
    const rawBase = syllable.replace(/[1-5]$/, "")
    return {
      base: stripTones(rawBase.replace(/[üǖǘǚǜ]/g, "v")).toLowerCase(),
      tone: numberedTone ? Number(numberedTone) : markedTone ?? null,
    }
  })
}

function pinyinMatches(expectedValue: string | null | undefined, actualValue: string | null | undefined): boolean {
  const expected = pinyinSyllables(expectedValue)
  const actual = pinyinSyllables(actualValue)
  if (expected.length === 0 || actual.length === 0) return false
  if (expected.length !== actual.length) return normalizeWordPinyin(expectedValue) === normalizeWordPinyin(actualValue)
  return expected.every((syllable, index) => {
    const heard = actual[index]
    return syllable.base === heard.base && (syllable.tone === null || heard.tone === null || syllable.tone === heard.tone)
  })
}

function compoundContainsPronunciation(segment: SegmentedWord, hanzi: string, pinyin: string | null | undefined): boolean {
  const segmentSyllables = pinyinSyllables(segment.pinyin)
  const targetSyllables = pinyinSyllables(pinyin)
  if (targetSyllables.length !== hanzi.length || segmentSyllables.length !== segment.hanzi.length) return false
  let offset = segment.hanzi.indexOf(hanzi)
  while (offset >= 0) {
    const candidateSyllables = segmentSyllables.slice(offset, offset + targetSyllables.length)
    // A character can change tone when it appears inside a compound (for
    // example 好 hǎo → 好客 hàokè). Match the syllable's base here and let
    // the sentence's own pinyin carry the contextual tone. Keep initials and
    // finals strict so unrelated readings such as 行 xíng / háng stay apart.
    if (candidateSyllables.length === targetSyllables.length && targetSyllables.every((target, index) =>
      target.base === candidateSyllables[index].base,
    )) return true
    offset = segment.hanzi.indexOf(hanzi, offset + 1)
  }
  return false
}

/** Align pinyin word groups with Hanzi by syllable count, then attach dictionary metadata. */
export function normalizeHanziSpacing(text: string): string {
  return text.replace(/(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/gu, "")
}

export function segmentSentenceByPinyin(sentence: string, pinyin?: string | null, sentenceMeaning?: string | null): SegmentedWord[] {
  sentence = normalizeHanziSpacing(sentence)
  if (!sentence) return []
  if (!pinyin?.trim()) return segmentText(sentence)

  const hasDialogueLabels = /(?:^|\s)[AB]\s*:/i.test(pinyin)
  const pinyinGroups = (pinyin.match(/[\p{L}\p{M}üÜ]+(?:[1-5])?/gu) ?? [])
    // Dialogue markers are labels, not Mandarin syllables. The matching A:/B:
    // characters in the Hanzi text remain as punctuation segments below.
    .filter(group => !hasDialogueLabels || !/^[AB]$/i.test(group))
  if (pinyinGroups.length === 0) return []

  const chars = Array.from(sentence)
  const aligned: SegmentedWord[] = []
  let charIndex = 0

  for (const pinyinGroup of pinyinGroups) {
    while (charIndex < chars.length && !isHanzi(chars[charIndex])) {
      const char = chars[charIndex++]
      aligned.push({ hanzi: char, found: false, isPunct: true })
    }

    const syllableCount = splitHanziPinyin(pinyinGroup).length
    let hanzi = ""
    while (charIndex < chars.length && hanzi.length < syllableCount) {
      const char = chars[charIndex]
      if (!isHanzi(char)) break
      hanzi += char
      charIndex += 1
    }
    if (hanzi.length !== syllableCount) return []

    const dictionaryWord = segmentText(hanzi).find(segment => segment.hanzi === hanzi)
    aligned.push(dictionaryWord
      ? { ...dictionaryWord, pinyin: pinyinGroup || dictionaryWord.pinyin }
      : { hanzi, pinyin: pinyinGroup, found: false })
  }

  while (charIndex < chars.length) {
    const char = chars[charIndex++]
    aligned.push(isHanzi(char)
      ? { hanzi: char, found: false }
      : { hanzi: char, found: false, isPunct: true })
  }

  // Pinyin in example sentences is often written one syllable at a time
  // ("nǐ hǎo"), while the Hanzi dictionary treats the same text as one word
  // ("你好"). Rejoin adjacent syllable-aligned pieces when the complete Hanzi
  // sequence is an exact dictionary entry, so its underline and tap target
  // follow the word rather than the spaces in the pinyin.
  const merged: SegmentedWord[] = []
  for (let start = 0; start < aligned.length;) {
    if (aligned[start].isPunct) {
      merged.push(aligned[start])
      start += 1
      continue
    }

    let bestMatch: { word: SegmentedWord; end: number } | null = null
    let candidate = ""
    for (let end = start; end < aligned.length && end < start + 4; end++) {
      if (aligned[end].isPunct) break
      candidate += aligned[end].hanzi
      if (candidate.length > 4) break
      if (end === start) continue

      const exactWord = segmentText(candidate).find(word => word.hanzi === candidate && word.found)
      if (exactWord) {
        // In context, prefer a multi-character dictionary entry only when its
        // meaning fits the sentence. If a constituent clearly fits instead,
        // keep the pinyin-aligned pieces separate (e.g. 大 in 房子不大).
        const compoundMeaningForComparison = exactWord.arti?.replace(/\b(?:tidak|bukan|belum|jangan)\b/gi, " ")
        const compoundMeaningMatch = sentenceMeaningMatches(compoundMeaningForComparison, sentenceMeaning)
        const constituentMeaningMatch = aligned.slice(start, end + 1)
          .some(part => sentenceMeaningMatches(part.arti, sentenceMeaning) === true)
        if (!(compoundMeaningMatch === false && constituentMeaningMatch)) {
          bestMatch = { word: exactWord, end: end + 1 }
        }
      }
    }

    if (bestMatch) {
      const pinyin = aligned.slice(start, bestMatch.end).map(part => part.pinyin).filter(Boolean).join(" ")
      merged.push({ ...bestMatch.word, pinyin: pinyin || bestMatch.word.pinyin })
      start = bestMatch.end
    } else {
      merged.push(aligned[start])
      start += 1
    }
  }

  return merged
}

/**
 * Match a vocabulary item as a complete pinyin-aligned word, not as a Hanzi substring.
 *
 * Pinyin in a sentence is sometimes spaced differently from the dictionary
 * (e.g. "bú kèqi" for 不客气), which splits one word into several consecutive
 * segments. So besides a single exact segment, consecutive non-punctuation
 * segments are joined and compared with the target. Matches always start and
 * end on a segment boundary, so a word is never matched inside a larger one.
 */
function segmentsContainExactWord(segments: SegmentedWord[], hanzi: string, pinyin?: string | null): boolean {
  if (!pinyin?.trim()) return false
  for (let start = 0; start < segments.length; start++) {
    if (segments[start].isPunct) continue
    let joinedHanzi = ""
    let joinedPinyin = ""

    for (let end = start; end < segments.length && joinedHanzi.length < hanzi.length; end++) {
      const segment = segments[end]
      if (segment.isPunct) break
      joinedHanzi += segment.hanzi
      joinedPinyin += ` ${segment.pinyin ?? ""}`

      if (joinedHanzi === hanzi) {
        if (pinyinMatches(pinyin, joinedPinyin)) return true
        break
      }
      if (!hanzi.startsWith(joinedHanzi)) break
    }
  }

  return false
}

function segmentsContainWordInCompound(segments: SegmentedWord[], hanzi: string, pinyin?: string | null): boolean {
  if (!pinyin?.trim()) return false
  return segments.some(segment =>
    segment.hanzi !== hanzi && compoundContainsPronunciation(segment, hanzi, pinyin),
  )
}

export function sentenceContainsExactWord(sentence: string, hanzi: string, pinyin?: string | null, sentencePinyin?: string | null, sentenceMeaning?: string | null): boolean {
  if (!sentencePinyin?.trim()) return false
  return segmentsContainExactWord(segmentSentenceByPinyin(sentence, sentencePinyin, sentenceMeaning), hanzi, pinyin)
}

export function sentenceContainsWordInCompound(sentence: string, hanzi: string, pinyin?: string | null, sentencePinyin?: string | null, sentenceMeaning?: string | null): boolean {
  if (!sentencePinyin?.trim()) return false
  return segmentsContainWordInCompound(segmentSentenceByPinyin(sentence, sentencePinyin, sentenceMeaning), hanzi, pinyin)
}

const MEANING_STOP_WORDS = new Set(["dan", "atau", "dengan", "dari", "untuk", "pada", "dalam", "adalah", "sebagai"])
const INDONESIAN_MEANING_SYNONYMS = [
  ["aku", "saya", "gue"],
  ["kamu", "anda", "engkau"],
  ["halo", "hai"],
  ["ingin", "mau"],
  ["suka", "gemar"],
  ["membeli", "beli"],
  ["membantu", "menolong"],
  ["berbicara", "bicara"],
]

function splitMeaningAlternatives(value: string): string[] {
  const alternatives: string[] = []
  let current = ""
  let parentheses = 0
  for (const char of value) {
    if (char === "(") parentheses += 1
    if (char === ")") parentheses = Math.max(0, parentheses - 1)
    if ((char === ";" || char === "/") && parentheses === 0) {
      alternatives.push(current)
      current = ""
    } else {
      current += char
    }
  }
  alternatives.push(current)
  return alternatives.map(item => item.replace(/\([^)]*\)/g, " ").trim()).filter(Boolean)
}

/** Match any primary meaning alternative; parenthetical notes remain explanatory context. */
export function sentenceMeaningMatches(wordMeaning?: string | null, sentenceMeaning?: string | null): boolean | null {
  if (!wordMeaning?.trim() || !sentenceMeaning?.trim()) return null
  const normalize = (value: string) => value
    .toLocaleLowerCase("id-ID")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .split(/[\s-]+/)
    .filter(token => token.length >= 3 && !MEANING_STOP_WORDS.has(token))
  const sentenceWords = new Set(normalize(sentenceMeaning))
  for (const group of INDONESIAN_MEANING_SYNONYMS) {
    if (group.some(word => sentenceWords.has(word))) group.forEach(word => sentenceWords.add(word))
  }
  if (sentenceWords.size === 0) return null

  let hasComparableMeaning = false
  for (const alternative of splitMeaningAlternatives(wordMeaning)) {
    const targetWords = normalize(alternative)
    for (const group of INDONESIAN_MEANING_SYNONYMS) {
      if (group.some(word => targetWords.includes(word))) targetWords.push(...group.filter(word => !targetWords.includes(word)))
    }
    if (targetWords.length === 0) continue
    hasComparableMeaning = true
    if (targetWords.length === 1) {
      const [word] = targetWords
      if (sentenceWords.has(word)) return true
      continue
    }

    const overlap = targetWords.filter(word => sentenceWords.has(word)).length
    if (overlap / targetWords.length >= 0.5) return true
  }

  return hasComparableMeaning ? false : null
}

export function getWordDetailPath(word: {
  id?: string | number
  set_id?: number
  source?: "hsk" | "compound"
}): string | null {
  if (word.id === undefined || word.id === null || word.id === "") return null
  if (word.source === "hsk" && word.set_id != null) {
    return `/dashboard/flashcard/${word.set_id}/word/${word.id}`
  }
  return `/dashboard/flashcard/search/word/${word.id}`
}

let _globalSearchCache: GlobalWord[] | null = null
let _initPromise: Promise<void> | null = null
let _segmentWordMapSource: GlobalWord[] | null = null
let _segmentWordMap = new Map<string, GlobalWord>()

function getSegmentWordMap(): Map<string, GlobalWord> {
  if (_segmentWordMapSource === _globalSearchCache) return _segmentWordMap

  _segmentWordMap = new Map()
  for (const word of _globalSearchCache ?? []) {
    if (word.hanzi && !_segmentWordMap.has(word.hanzi)) _segmentWordMap.set(word.hanzi, word)
  }
  _segmentWordMapSource = _globalSearchCache
  return _segmentWordMap
}

const DB_NAME = "hanzi_cache_db"
const STORE_NAME = "hanzi_store"
const CACHE_KEY = "global_search_v7" // Include source deck title for vocabulary search results

async function getIDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(STORE_NAME)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function getFromIDB(key: string): Promise<unknown> {
  try {
    const db = await getIDB()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly")
      const store = tx.objectStore(STORE_NAME)
      const req = store.get(key)
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  } catch {
    return null
  }
}

async function setToIDB(key: string, value: unknown): Promise<void> {
  try {
    const db = await getIDB()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite")
      const store = tx.objectStore(STORE_NAME)
      const req = store.put(value, key)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
    })
  } catch {
    // ignore
  }
}

export async function initGlobalSearchCache(forceRefresh = false) {
  if (_globalSearchCache && !forceRefresh) return
  if (_initPromise && !forceRefresh) return _initPromise

  _initPromise = (async () => {
    if (!forceRefresh) {
      const saved = await getFromIDB(CACHE_KEY)
      if (saved && Array.isArray(saved) && saved.length > 0) {
        _globalSearchCache = saved as GlobalWord[]
        return
      }
    }

    const supabase = createClient()
    
    // Fetch HSK Sets mapping
    const { data: sets } = await supabase
      .from("flashcard_sets")
      .select("id, title, hsk_level, badge")

    const setHskMap: Record<number, number> = {}
    const setBadgeMap: Record<number, string> = {}
    const setTitleMap: Record<number, string> = {}
    if (sets) {
      sets.forEach((s) => {
        setHskMap[s.id] = s.hsk_level || 1
        setBadgeMap[s.id] = s.badge || ""
        setTitleMap[s.id] = s.title
      })
    }

    // Helper to fetch all rows
    async function fetchAll<T>(table: string, select: string): Promise<T[]> {
      let allData: T[] = []
      let from = 0
      const limit = 1000
      let hasMore = true
      
      while (hasMore) {
        const { data, error } = await supabase
          .from(table as any) // eslint-disable-line @typescript-eslint/no-explicit-any
          .select(select)
          .order("id", { ascending: true })
          .range(from, from + limit - 1)
          
        if (error) {
          console.error(`Error fetching ${table}:`, error)
          break
        }
        
        if (data && data.length > 0) {
          allData = [...allData, ...(data as T[])]
          from += limit
          if (data.length < limit) {
            hasMore = false
          }
        } else {
          hasMore = false
        }
      }
      return allData
    }

    // Fetch Cards
    const cards = await fetchAll<{ id: string | number; set_id?: number; hanzi: string; pinyin: string | null; arti: string | null; word_class?: string | null }>("flashcard_cards", "id, set_id, hanzi, pinyin, arti, word_class")

    // Fetch Compounds
    const compounds = await fetchAll<{ id: string | number; hanzi: string; pinyin: string | null; arti: string | null; badge?: string | null; word_class?: string | null }>("word_compounds", "id, hanzi, pinyin, arti, badge, word_class")

    const hskMapped: GlobalWord[] = (cards || []).map((c) => ({
      ...c,
      source: "hsk" as const,
      set_title: c.set_id ? setTitleMap[c.set_id] ?? null : null,
      hsk_level: c.set_id ? (setHskMap[c.set_id] || 1) : 1,
      badge: c.set_id ? setBadgeMap[c.set_id] : null,
    }))

    const compMapped: GlobalWord[] = (compounds || []).map((c) => ({
      ...c,
      source: "compound" as const,
    }))

    _globalSearchCache = [...hskMapped, ...compMapped]
    await setToIDB(CACHE_KEY, _globalSearchCache)
  })().catch((err) => {
    console.error("Global cache init failed:", err)
    _initPromise = null
  })

  return _initPromise
}

export function getCachedSearchData(): GlobalWord[] {
  return _globalSearchCache || []
}

export async function performSmartSearch(raw: string, filter: "all" | "hsk" | "common" | "native" = "all", searchType: "all" | "hanzi" | "pinyin" | "arti" = "all"): Promise<GlobalWord[]> {
  if (!raw) return []
  const q = raw.trim().toLowerCase()
  if (!q) return []

  if (!_globalSearchCache) {
    await initGlobalSearchCache()
  }
  if (!_globalSearchCache) return []

  const queryTokens = buildQueryTokens(raw)
  const hasTone = queryTokens.some((t) => t.toned !== null)
  const isID = isIndonesianQuery(raw)

  // Filter local cache
  const hskResults = _globalSearchCache.filter((c) => {
    const hanzi = (c.hanzi || "").toLowerCase()
    const arti = (c.arti || "").toLowerCase()
    const py = (c.pinyin || "").toLowerCase()

    // Strict type filter — only search one field
    if (searchType === "hanzi") {
      return hanzi.includes(q)
    }

    if (searchType === "pinyin") {
      if (hasTone) return matchPinyinTokens(py, queryTokens)
      const qStrip = stripTones(q)
      const qCompact = qStrip.replace(/\s+/g, "")
      const pyStrip = stripTones(py)
      if (matchPinyinTokens(py, queryTokens)) return true
      if (pyStrip.replace(/\s+/g, "").includes(qCompact)) return true
      const queryParts = qStrip.split(/\s+/).filter(Boolean)
      const syllables = pyStrip.split(/\s+/).filter(Boolean)
      if (queryParts.length > 1) {
        return syllables.some((_, i) =>
          queryParts.every((qp, j) => syllables[i + j]?.startsWith(qp))
        )
      }
      return syllables.some((s) => s.startsWith(qStrip))
    }

    if (searchType === "arti") {
      const artiWords = arti.split(/[\s\/,;\-\(\)]+/).filter(Boolean)
      const queryParts = q.split(/\s+/).filter(Boolean)
      if (queryParts.length > 1) {
        return artiWords.some((_, i) =>
          queryParts.every((qp, j) => artiWords[i + j]?.startsWith(qp))
        )
      }
      return artiWords.some((w) => w.startsWith(q)) || arti.includes(q)
    }

    // Default "all": smart multi-field search
    if (hanzi.includes(q)) return true
    
    if (hasTone) {
      if (matchPinyinTokens(py, queryTokens)) return true
    } else {
      const qStrip = stripTones(q)
      const qCompact = qStrip.replace(/\s+/g, "")
      const pyStrip = stripTones(py)
      
      if (matchPinyinTokens(py, queryTokens)) return true
      if (pyStrip.replace(/\s+/g, "").includes(qCompact)) return true
      
      const queryParts = qStrip.split(/\s+/).filter(Boolean)
      const syllables = pyStrip.split(/\s+/).filter(Boolean)
      if (queryParts.length > 1) {
        const found = syllables.some((_, i) =>
          queryParts.every((qp, j) => syllables[i + j]?.startsWith(qp))
        )
        if (found) return true
      } else {
        if (syllables.some((s) => s.startsWith(qStrip))) return true
      }
    }

    if (isID) {
      const artiWords = arti.split(/[\s\/,;\-\(\)]+/).filter(Boolean)
      const queryParts = q.split(/\s+/).filter(Boolean)
      if (queryParts.length > 1) {
        return artiWords.some((_, i) =>
          queryParts.every((qp, j) => artiWords[i + j]?.startsWith(qp))
        )
      }
      return artiWords.some((w) => w === q)
    }
    
    return arti.includes(q)
  })

  // We skip the fallback DB call to word_compounds via regex because it's already fully cached in IDB in this rewrite.
  // The original did a fallback fetch for extra compound words.
  
  let merged = [...hskResults]

  if (filter === "hsk") {
    merged = merged.filter((r) => r.source === "hsk")
  } else if (filter === "common") {
    merged = merged.filter((r) => r.badge === "common")
  } else if (filter === "native") {
    merged = merged.filter((r) => r.badge === "native" || (r.source === "compound" && !r.badge))
  }

  // Deduplicate by Hanzi
  const uniqueMap = new Map<string, GlobalWord>()
  merged.forEach(item => {
    if (!uniqueMap.has(item.hanzi)) {
      uniqueMap.set(item.hanzi, item)
    }
  })

  return Array.from(uniqueMap.values())
}

export function segmentText(text: string): SegmentedWord[] {
  const hanziMap = getSegmentWordMap()

  const maxLen = 4
  const result: SegmentedWord[] = []
  let i = 0

  while (i < text.length) {
    let matched = false

    for (let len = Math.min(maxLen, text.length - i); len >= 1; len--) {
      const candidate = text.substring(i, i + len)
      const wordData = hanziMap.get(candidate)

      if (wordData) {
        result.push({
          id: wordData.id,
          set_id: wordData.set_id,
          set_title: wordData.set_title,
          source: wordData.source,
          hanzi: candidate,
          pinyin: wordData.pinyin,
          arti: wordData.arti,
          hsk: wordData.hsk_level,
          badge: wordData.badge,
          word_class: wordData.word_class,
          found: true,
        })
        i += len
        matched = true
        break
      }
    }

    if (!matched) {
      const char = text[i]
      const isPunct = /[\u3000-\u303F\uFF00-\uFFEF]/.test(char)

      result.push({
        hanzi: char,
        found: false,
        isPunct,
      })
      i++
    }
  }

  return result
}
