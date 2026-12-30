"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   page.tsx -- Standalone Forum thread detail route (used on mobile and direct links) */

import { useParams } from "next/navigation"
import { ThreadDetailPanel } from "@/components/forum/thread-detail-panel"

export default function ForumThreadDetailPage() {
  const params = useParams()
  const rawThreadId = params.threadId
  const threadId = Array.isArray(rawThreadId) ? rawThreadId[0] : (rawThreadId ?? "")

  return <ThreadDetailPanel threadId={threadId} />
}
