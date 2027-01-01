import { afterEach, describe, expect, it } from "vitest"
import { markTapSpeedPlayed, resetTapSpeedState, selectTapSpeed } from "@/lib/tts-badge"
import { consumeEdgeStreamFrames, decodeBoundariesHeader } from "@/lib/tts-stream"
import {
  getAvailableVoices,
  getListVoiceId,
  getNextVoice,
  getRotateVoices,
  setRotateVoices,
  setSelectedVoice,
  standardEdgeNeuralVoices,
} from "@/lib/tts-voices"

function encodeFrame(type: number, payload: Uint8Array): Uint8Array {
  const frame = new Uint8Array(5 + payload.length)
  frame[0] = type
  new DataView(frame.buffer).setUint32(1, payload.length)
  frame.set(payload, 5)
  return frame
}

describe("tts-badge tap speed", () => {
  afterEach(() => {
    resetTapSpeedState()
  })

  it("cycles Normal -> Pelan -> Lambat -> Normal for the same text", () => {
    expect(selectTapSpeed("你好").rate).toBe(0.9)
    markTapSpeedPlayed("你好")
    expect(selectTapSpeed("你好").rate).toBe(0.6)
    markTapSpeedPlayed("你好")
    expect(selectTapSpeed("你好").rate).toBe(0.4)
    markTapSpeedPlayed("你好")
    expect(selectTapSpeed("你好").rate).toBe(0.9)
  })

  it("resets speed to Normal when text changes", () => {
    selectTapSpeed("你好")
    markTapSpeedPlayed("你好")
    expect(selectTapSpeed("谢谢").rate).toBe(0.9)
  })
})

describe("tts-voices selection", () => {
  afterEach(() => {
    setRotateVoices(true)
    setSelectedVoice(getAvailableVoices()[0])
  })

  it("returns deterministic standard voice when rotation is enabled", () => {
    setRotateVoices(true)
    const first = getNextVoice("你好")
    const second = getNextVoice("你好")
    expect(first.id).toBe(second.id)
    expect(standardEdgeNeuralVoices.some(v => v.id === first.id)).toBe(true)
    expect(getListVoiceId(0)).toBe("zh-CN-XiaoxiaoNeural")
  })

  it("uses selected edge voice and disables list rotation when rotation is off", () => {
    const yunxi = getAvailableVoices().find(v => v.id === "zh-CN-YunxiNeural")!
    setRotateVoices(false)
    setSelectedVoice(yunxi)
    expect(getRotateVoices()).toBe(false)
    expect(getNextVoice("你好").id).toBe("zh-CN-YunxiNeural")
    expect(getListVoiceId(2)).toBeUndefined()
  })
})

describe("tts-stream parsing", () => {
  it("decodes url-safe base64 word boundaries header and rejects invalid input", () => {
    const sample = [{ charIndex: 0, start: 10, end: 120 }]
    const encoded = Buffer.from(JSON.stringify(sample))
      .toString("base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/, "")

    expect(decodeBoundariesHeader(encoded)).toEqual(sample)
    expect(decodeBoundariesHeader(null)).toEqual([])
    expect(decodeBoundariesHeader("not-valid-base64!!!")).toEqual([])
  })

  it("parses complete binary frames and preserves trailing incomplete bytes", () => {
    const audioFrame = encodeFrame(0, new Uint8Array([1, 2, 3]))
    const doneFrame = encodeFrame(2, new Uint8Array())
    const partial = new Uint8Array([1, 0, 0])

    const combined = new Uint8Array(audioFrame.length + doneFrame.length + partial.length)
    combined.set(audioFrame, 0)
    combined.set(doneFrame, audioFrame.length)
    combined.set(partial, audioFrame.length + doneFrame.length)

    const { frames, rest } = consumeEdgeStreamFrames(combined)
    expect(frames).toHaveLength(2)
    expect(frames[0].type).toBe(0)
    expect(Array.from(frames[0].payload)).toEqual([1, 2, 3])
    expect(frames[1].type).toBe(2)
    expect(Array.from(rest)).toEqual([1, 0, 0])
  })
})
