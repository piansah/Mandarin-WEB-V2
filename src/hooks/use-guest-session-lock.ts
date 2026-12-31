"use client"

import { useQuery } from "@tanstack/react-query"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { useGuest } from "@/contexts/guest-context"
import { useSupabase } from "@/hooks/use-supabase"
import {
  GUEST_ALLOWED_HSK_LEVEL,
  GUEST_SESSION_LIMITS,
  getGuestAllowedStorySlugs,
} from "@/lib/guest-access"

export type GuestLockableKind = "modul" | "kosakata" | "kalimat" | "membaca"

export function useGuestSessionLock(
  kind: GuestLockableKind,
  identifier: string | number | null | undefined,
  options?: { skip?: boolean },
): { locked: boolean; checking: boolean } {
  const { isGuest } = useGuest()
  const developerMode = useDeveloperMode()
  const supa = useSupabase()
  const enabled = isGuest && !developerMode.enabled && !options?.skip

  const { data, isPending } = useQuery({
    queryKey: ["guest-allowed", kind],
    enabled,
    staleTime: 10 * 60_000,
    gcTime: 15 * 60_000,
    queryFn: async (): Promise<Set<string>> => {
      if (kind === "modul") {
        const { data: levelRow, error: levelError } = await supa
          .from("modul_levels")
          .select("id")
          .eq("code", `hsk${GUEST_ALLOWED_HSK_LEVEL}`)
          .maybeSingle()
        if (levelError || !levelRow) return new Set()
        const { data: modules, error } = await supa
          .from("modul_modules")
          .select("slug")
          .eq("is_published", true)
          .eq("level_id", levelRow.id)
          .order("order_index", { ascending: true })
          .limit(GUEST_SESSION_LIMITS.modul)
        if (error) return new Set()
        return new Set((modules ?? []).map((row) => row.slug))
      }

      if (kind === "kosakata") {
        const { data: sets, error } = await supa
          .from("flashcard_sets")
          .select("id")
          .eq("is_default", true)
          .eq("hsk_level", GUEST_ALLOWED_HSK_LEVEL)
          .order("id", { ascending: true })
          .limit(GUEST_SESSION_LIMITS.kosakata)
        if (error) return new Set()
        return new Set((sets ?? []).map((row) => String(row.id)))
      }

      if (kind === "kalimat") {
        const { data: sets, error } = await supa
          .from("hanzi_sets")
          .select("key")
          .eq("hsk_level", GUEST_ALLOWED_HSK_LEVEL)
          .order("sort_order", { ascending: true })
          .limit(GUEST_SESSION_LIMITS.kalimat)
        if (error) return new Set()
        return new Set((sets ?? []).map((row) => row.key))
      }

      const { data: stories, error } = await (supa as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: boolean) => {
              eq: (k2: string, v2: number) => {
                order: (c2: string, o?: { ascending?: boolean }) => Promise<{
                  data: Array<{
                    id: string
                    slug: string
                    hsk_level: number
                    sort_order?: number | null
                    story_sentences?: Array<{ count: number }>
                  }> | null
                  error: { message: string } | null
                }>
              }
            }
          }
        }
      })
        .from("stories")
        .select("id, slug, hsk_level, sort_order, story_sentences(count)")
        .eq("is_published", true)
        .eq("hsk_level", GUEST_ALLOWED_HSK_LEVEL)
        .order("sort_order", { ascending: true })
      if (error || !stories) return new Set()
      return getGuestAllowedStorySlugs(stories)
    },
  })

  if (!enabled) return { locked: false, checking: false }
  if (isPending) return { locked: false, checking: true }
  if (identifier === null || identifier === undefined || identifier === "") {
    return { locked: true, checking: false }
  }
  return { locked: !(data?.has(String(identifier))), checking: false }
}
