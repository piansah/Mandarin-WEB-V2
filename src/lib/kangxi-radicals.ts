export const radicalGroups = [
  { name: "Manusia", description: "Radikal yang berkaitan dengan tubuh, anggota badan, dan tindakan manusia.", entries: "人|儿|力|卩|又|口|大|女|子|尸|心|手|欠|见|疒|目|立|耳|肉|页|言|足|士|己|毋|氏|爪|父|牙|皮|老|臣|自|舌|血|身|面|首|骨|彡|鼻|齿" },
  { name: "Alam", description: "Radikal tentang unsur-unsur alam seperti air, api, dan gunung.", entries: "冫|厂|土|山|川|日|月|木|水|火|田|石|禾|穴|雨|夕|生|气|瓜|谷|辰|青|韭|风|香|卤|麦|麻|黍" },
  { name: "Hewan", description: "Radikal tentang berbagai jenis hewan.", entries: "马|牛|犬|鸟|羊|羽|虎|虫|隹|鱼|毛|角|豕|豸|鹿|黾|鼠|龙|龟" },
  { name: "Tindakan", description: "Radikal yang berkaitan dengan gerakan dan tindakan.", entries: "刀|寸|廾|彳|辶|戈|攴|斤|曰|止|殳|贝|走|金|入|夂|夊|乇|支|癶|至|舛|行|飞|鬥" },
  { name: "Arah & Tempat", description: "Komponen yang menunjukkan posisi, arah, dan ruang.", entries: "囗|宀|广|门|方|阝|户|西|里|阜" },
  { name: "Benda", description: "Komponen tentang perabot, makanan, dan peralatan.", entries: "冖|几|工|巾|弓|艹|车|玉|皿|矢|竹|米|纟|网|舟|衣|酉|革|食|匕|匚|干|弋|斗|爿|片|瓦|矛|缶|未|聿|臼|豆|韦|鬯|鬲|鼎|鼓|龠" },
  { name: "Simbol & Abstrak", description: "Radikal yang mewakili konsep abstrak.", entries: "一|丨|丶|丿|乙|二|亠|八|冂|凵|勹|十|卜|小|歹|白|示|辛|鬼|亅|口_|厶|幺|彑|彡|文|无|比|爻|玄|甘|生|用|疋|禸|而|艮|色|赤|采|长|隶|非|音|高|黄|黑|齐" },
] as const

// Kangxi order provides the complete set, including radicals absent from the database.
const canonical = Array.from({ length: 214 }, (_, i) => String.fromCodePoint(0x2f00 + i).normalize("NFKC"))
// Mandarin readings in Kangxi radical order.
const readings = [
  "yī gǔ diǎn piě yǐ jué èr tóu rén ér rù bā jiōng mìng bīng jǐ kǎn dāo lì bāo",
  "bǐ fāng xǐ shí bǔ jié chǎn sī yòu kǒu wéi tǔ shì zhǐ suī xī dà nǚ zǐ mián",
  "cùn xiǎo wāi shī chè shān chuān gōng jǐn jīn gān yāo guǎng yǐ gǒng yì gōng jì biāo chǐ",
  "xīn gē hù shǒu zhī pū wén dǒu jīn fāng wú rì yuē yuè mù qiàn zhǐ dǎi shū wú",
  "bǐ máo shì qì shuǐ huǒ zhǎo fù yáo qiáng piàn yá niú quǎn xuán yù guā wǎ gān shēng",
  "yòng tián pǐ nè xù bái pí mǐn mù máo shǐ shí shì lòu hé xué lì zhú mǐ mì",
  "fǒu wǎng yáng yǔ lǎo ér lěi ěr yù ròu chén zì zhì jiù shé chuǎn zhōu gèn sè cǎo",
  "hǔ chóng xuè xíng yī yà jiàn jiǎo yán gǔ dòu shǐ zhì bèi chì zǒu zú shēn chē xīn",
  "chén chuò yì yǒu biàn lǐ jīn cháng mén fù lì zhuī yǔ qīng fēi miàn gé wéi jiǔ yīn",
  "yè fēng fēi shí shǒu xiāng mǎ gǔ gāo biāo cháng dòu chàng guǐ yú niǎo lǔ lù mài má",
  "huáng shǔ hēi zhǐ lǐng dǐng gǔ shǔ bí qí chǐ lóng guī yuè",
].join(" ").split(" ")
const radicalReadings = new Map(canonical.map((character, index) => [character, readings[index] ?? ""]))
const variants: Record<string, string> = {
  兒: "儿", 見: "见", 頁: "页", 齒: "齿", 馬: "马", 鳥: "鸟", 魚: "鱼", 龍: "龙", 龜: "龟",
  風: "风", 麥: "麦", 貝: "贝", 飛: "飞", 鬥: "鬥", 門: "门", 車: "车", 糸: "纟",
  言: "言", 金: "金", 食: "食", 網: "网", 长: "长", 長: "长", 黽: "黾", 韋: "韦",
}

export function normalizeRadical(value: string) {
  const char = value.trim().normalize("NFKC")
  const forms: Record<string, string> = { 亻: "人", 氵: "水", 扌: "手", 忄: "心", 灬: "火", 礻: "示", 衤: "衣", 犭: "犬", 钅: "金", 讠: "言", 饣: "食", 虫: "虫", 阝: "阜", 刂: "刀", 牜: "牛", 艹: "艸", 纟: "糸", 纟_: "糸", 儿: "兒", 见: "見", 页: "頁", 齿: "齒", 马: "馬", 鸟: "鳥", 鱼: "魚", 龙: "龍", 龟: "龜", 风: "風", 麦: "麥", 贝: "貝", 飞: "飛", 门: "門", 车: "車", 长: "長", 黾: "黽", 韦: "韋", 广: "广", 攴: "攴", 网: "网" }
  const aliases: Record<string, string> = { 巛: "川", 靑: "青", 鹵: "卤", 虍: "虎", 辵: "辶", 戶: "户", 襾: "西", 無: "无", 隸: "隶", 黃: "黄", 齊: "齐" }
  const normalized = forms[char] ?? char
  return aliases[normalized] ?? normalized
}

export function getRadicalDetailKey(value?: string | null) {
  if (!value) return null
  const key = normalizeRadical(value)
  return canonical.some(character => normalizeRadical(character) === key) ? key : null
}

export function getRadicalPinyin(key: string) {
  for (const [character, reading] of radicalReadings) {
    if (normalizeRadical(character) === key) return reading
  }
  return ""
}

export function getRadicalGroups() {
  const used = new Set<string>()
  const validKeys = new Set(canonical.map(normalizeRadical))
  const groups = radicalGroups.map(group => ({
    name: group.name,
    description: group.description,
    radicals: group.entries.split("|").filter(Boolean).flatMap(entry => {
      const character = entry
      const key = normalizeRadical(character)
      if (used.has(key) || !validKeys.has(key)) return []
      used.add(key)
      return [{ character, key }]
    }),
  }))
  for (const original of canonical) {
    const key = normalizeRadical(original)
    if (!used.has(key)) {
      used.add(key)
      const groupFor: Record<string, number> = { 髟: 0, 邑: 4, 耒: 5, 釆: 6, 廴: 3 }
      groups[groupFor[original] ?? 6].radicals.push({ character: variants[original] ?? original, key })
    }
  }
  return groups
}
