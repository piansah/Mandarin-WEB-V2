import { describe, expect, it } from "vitest"
import {
  NARRATOR_SPEAKER_ID,
  computeListeningStreak,
  getDialogueAudioLines,
  isSessionData,
  readSavedProgress,
  type ListeningQuestion,
} from "@/lib/listening-session-helpers"

function makeQuestion(id: string, index = 0): ListeningQuestion {
  return {
    id,
    question_index: index,
    question_json: {
      speakers: [
        { id: "s1", label: "Li Ming", pinyin: "Lǐ Míng", voice_code: "A", avatar: "/char/Li%20Ming.jpeg" },
        { id: "s2", label: "Wang Yue", pinyin: "Wáng Yuè", voice_code: "B", avatar: "/char/Wang%20Yue.jpeg" },
      ],
      dialogue: [
        { speaker_id: "s1", hanzi: "你好", pinyin: "nǐ hǎo", translation_id: "Halo" },
        { speaker_id: "s2", hanzi: "你去哪儿？", pinyin: "nǐ qù nǎr?", translation_id: "Mau ke mana?" },
      ],
      prompt: { hanzi: "他在问什么？", pinyin: "tā zài wèn shénme?", translation_id: "Apa yang ditanyakan?", voice_code: "E" },
    },
    choices: [
      { key: "A", hanzi: "去学校" },
      { key: "B", hanzi: "回家" },
    ],
  }
}

describe("listening-session-helpers", () => {
  it("builds dialogue audio lines with narrator pause and voice mapping", () => {
    const lines = getDialogueAudioLines(makeQuestion("q1"))
    expect(lines).toHaveLength(3)
    expect(lines[0].voice).toBe("zh-CN-YunxiNeural")
    expect(lines[1].pauseAfterMs).toBeGreaterThanOrEqual(350)
    expect(lines[2]).toMatchObject({ speakerId: NARRATOR_SPEAKER_ID, voice: "zh-CN-YunjianNeural", pauseAfterMs: 0 })
  })

  it("validates session data requires 10 questions and token", () => {
    const questions = Array.from({ length: 10 }, (_, i) => makeQuestion(`q${i}`, i))
    expect(isSessionData({ set: { id: "s1" }, questions, answer_session_token: "tok" })).toBe(true)
    expect(isSessionData({ set: { id: "s1" }, questions: questions.slice(0, 9), answer_session_token: "tok" })).toBe(false)
    expect(isSessionData({ set: { id: "s1" }, questions })).toBe(false)
  })

  it("sanitizes saved listening progress against valid question and choice keys", () => {
    const questions = [makeQuestion("q1", 0), makeQuestion("q2", 1)]
    const raw = JSON.stringify({
      version: 1,
      index: 99,
      finished: false,
      answers: {
        q1: { choiceKey: "A", checked: { correct: true, correctKey: "A", explanation: "Tepat" } },
        q2: { choiceKey: "INVALID", checked: null },
        unknown: { choiceKey: "A", checked: null },
      },
    })
    const parsed = readSavedProgress(raw, questions)
    expect(parsed).toEqual({
      version: 1,
      index: 1,
      finished: false,
      answers: {
        q1: { choiceKey: "A", checked: { correct: true, correctKey: "A", explanation: "Tepat" } },
      },
    })
  })

  it("computes current correct streak ending at current index", () => {
    const questions = [makeQuestion("q1", 0), makeQuestion("q2", 1), makeQuestion("q3", 2)]
    const answers = {
      q1: { choiceKey: "A", checked: { correct: false, correctKey: "B", explanation: null } },
      q2: { choiceKey: "A", checked: { correct: true, correctKey: "A", explanation: null } },
      q3: { choiceKey: "A", checked: { correct: true, correctKey: "A", explanation: null } },
    }
    expect(computeListeningStreak(questions, answers, 2)).toBe(2)
    expect(computeListeningStreak(questions, answers, 0)).toBe(0)
  })
})
