import { describe, expect, it } from "vitest"
import { getInitials, groupRepliesIntoThreads, hasInlineReplyText } from "@/lib/forum-thread-helpers"
import type { ForumReply } from "@/lib/forum"

function makeReply(id: string, parent_reply_id: string | null = null): ForumReply {
  return {
    id,
    thread_id: "t1",
    parent_reply_id,
    author_id: "u1",
    body: `reply-${id}`,
    created_at: "2027-01-01T00:00:00Z",
    updated_at: "2027-01-01T00:00:00Z",
    author: {
      user_id: "u1",
      display_name: "Tester",
      avatar_url: null,
      title: null,
      is_admin: false,
    },
  }
}

describe("forum-thread-helpers", () => {
  it("extracts initials from single and multi-word names", () => {
    expect(getInitials("")).toBe("P")
    expect(getInitials("budi")).toBe("BU")
    expect(getInitials("Li Ming")).toBe("LM")
  })

  it("groups nested replies under their root and guards against cycles", () => {
    const grouped = groupRepliesIntoThreads([
      makeReply("r1"),
      makeReply("r2", "r1"),
      makeReply("r3", "r2"),
      makeReply("r4"),
      makeReply("c1", "c2"),
      makeReply("c2", "c1"),
    ])

    expect(grouped.map((g) => g.root.id)).toEqual(["r1", "r4", "c1"])
    expect(grouped[0].children.map((c) => c.id)).toEqual(["r2", "r3"])
    expect(grouped[1].children).toEqual([])
    expect(grouped[2].children.map((c) => c.id)).toEqual(["c2"])
  })

  it("requires actual text beyond the prefilled @mention", () => {
    expect(hasInlineReplyText("", "Budi")).toBe(false)
    expect(hasInlineReplyText("@Budi   ", "Budi")).toBe(false)
    expect(hasInlineReplyText("@budi terima kasih", "Budi")).toBe(true)
    expect(hasInlineReplyText("langsung balas", "Budi")).toBe(true)
  })
})
