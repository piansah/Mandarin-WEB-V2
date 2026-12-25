import { describe, expect, it } from "vitest"
import { formatVideoTime, formatVideoTimePrecise, parseVideoImport, parseVideoTimeInput, videoDialogueLines, youtubeId } from "@/lib/video-lessons"

const lesson = {
  title: "Kekayaan", youtube_url: "https://youtu.be/abcdefghijk", youtube_video_id: "abcdefghijk",
  duration_seconds: 10,
  segments: [{ segment_index: 0, start_seconds: 1, end_seconds: 3.5, hanzi: "你好", pinyin: "Nǐ hǎo", translation_id: "Halo" }],
}

describe("impor materi video", () => {
  it("menerima JSON dan blok kode Markdown", () => {
    const parsed = parseVideoImport(`\`\`\`json\n${JSON.stringify(lesson)}\n\`\`\``)
    expect(parsed.youtube_video_id).toBe("abcdefghijk")
    expect(parsed.segments[0].end_seconds).toBe(3.5)
  })
  it("menolak URL palsu dan ID yang berbeda", () => {
    expect(youtubeId("https://youtube.com.evil.example/watch?v=abcdefghijk")).toBeNull()
    expect(() => parseVideoImport(JSON.stringify({ ...lesson, youtube_video_id: "12345678901" }))).toThrow("tidak cocok")
  })
  it("menolak timestamp dan indeks yang tidak valid", () => {
    const segment = lesson.segments[0]
    expect(() => parseVideoImport(JSON.stringify({ ...lesson, segments: [{ ...segment, end_seconds: 0 }] }))).toThrow("Timestamp")
    expect(() => parseVideoImport(JSON.stringify({ ...lesson, segments: [{ ...segment, segment_index: 1 }] }))).toThrow("segment_index")
    expect(() => parseVideoImport(JSON.stringify({ ...lesson, segments: [{ ...segment, end_seconds: 11 }] }))).toThrow("durasi")
  })
  it("menampilkan waktu video", () => expect(formatVideoTime(65.5)).toBe("1:05"))
  it("memasangkan baris dialog dengan newline asli dan escape", () => {
    expect(videoDialogueLines({ hanzi: "乌平：你好\n一平：你好", pinyin: "Upin: nǐ hǎo\\nIpin: nǐ hǎo", translation_id: "Upin: Halo\r\nIpin: Halo" })).toEqual([
      { hanzi: "乌平：你好", pinyin: "Upin: nǐ hǎo", translation_id: "Upin: Halo" },
      { hanzi: "一平：你好", pinyin: "Ipin: nǐ hǎo", translation_id: "Ipin: Halo" },
    ])
  })
  it("otomatis memecah segmen multi-baris saat impor", () => {
    const parsed = parseVideoImport(JSON.stringify({
      ...lesson,
      segments: [{ segment_index: 0, start_seconds: 0, end_seconds: 6, hanzi: "你好\n再见啦", pinyin: "Nǐ hǎo\nZàijiàn la", translation_id: "Halo\nSampai jumpa" }],
    }))
    expect(parsed.segments).toHaveLength(2)
    expect(parsed.segments[0]).toMatchObject({ segment_index: 0, start_seconds: 0, hanzi: "你好" })
    expect(parsed.segments[1]).toMatchObject({ segment_index: 1, end_seconds: 6, hanzi: "再见啦" })
    expect(parsed.segments[0].end_seconds).toBe(parsed.segments[1].start_seconds)
  })
  it("mengonversi detik ke menit:detik dan mem-parse input menit.detik maupun menit:detik", () => {
    expect(formatVideoTimePrecise(0)).toBe("0:00")
    expect(formatVideoTimePrecise(345)).toBe("5:45")
    expect(formatVideoTimePrecise(26.289)).toBe("0:26.289")
    expect(parseVideoTimeInput("5:45")).toBe(345)
    expect(parseVideoTimeInput("5.45")).toBe(345)
    expect(parseVideoTimeInput("0:26.289")).toBe(26.289)
    expect(parseVideoTimeInput("0.26.289")).toBe(26.289)
    expect(parseVideoTimeInput("5.75")).toBeNull()
    expect(parseVideoTimeInput("")).toBeNull()
  })
})
