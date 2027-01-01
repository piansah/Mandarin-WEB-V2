import type { ForumFeedbackStatus, ForumReply } from "@/lib/forum"

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "P"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export type ReplyGroup = {
  root: ForumReply
  children: ForumReply[]
}

export function groupRepliesIntoThreads(replies: ForumReply[]): ReplyGroup[] {
  const byId = new Map<string, ForumReply>()
  for (const r of replies) byId.set(r.id, r)

  const getRootId = (reply: ForumReply): string => {
    let cur: ForumReply = reply
    const visited = new Set<string>([cur.id])
    while (cur.parent_reply_id) {
      const parent = byId.get(cur.parent_reply_id)
      if (!parent || visited.has(parent.id)) break
      visited.add(parent.id)
      cur = parent
    }
    return cur.id
  }

  const groups: ReplyGroup[] = []
  const groupByRootId = new Map<string, ReplyGroup>()

  for (const reply of replies) {
    const rootId = getRootId(reply)
    if (rootId === reply.id) {
      const group: ReplyGroup = { root: reply, children: [] }
      groups.push(group)
      groupByRootId.set(reply.id, group)
    }
  }

  for (const reply of replies) {
    const rootId = getRootId(reply)
    if (rootId === reply.id) continue
    const group = groupByRootId.get(rootId)
    if (group) {
      group.children.push(reply)
    } else {
      const fallback: ReplyGroup = { root: reply, children: [] }
      groups.push(fallback)
      groupByRootId.set(reply.id, fallback)
    }
  }

  return groups
}

export function hasInlineReplyText(raw: string, authorName: string): boolean {
  const trimmed = raw.trim()
  if (!trimmed) return false
  const prefix = `@${authorName}`
  const withoutPrefix = trimmed.toLowerCase().startsWith(prefix.toLowerCase())
    ? trimmed.slice(prefix.length).trim()
    : trimmed
  return withoutPrefix.length > 0
}

export const FEEDBACK_OPTIONS: ReadonlyArray<{
  value: ForumFeedbackStatus | null
  label: string
}> = [
  { value: null, label: "Belum ditinjau" },
  { value: "ditinjau", label: "Ditinjau" },
  { value: "direncanakan", label: "Direncanakan" },
  { value: "selesai", label: "Selesai" },
]
