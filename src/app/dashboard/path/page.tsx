/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   page.tsx -- Peta Belajar - Learning Path Map */

import { fetchLearningPath, type PathListeningSet } from "@/lib/path"
import { createClient } from "@/lib/supabase/server"
import { isDeveloperModeEnabled } from "@/lib/developer-mode-server"
import { createListeningAdminClient } from "@/lib/listening-practice-server"
import { LearningPathView } from "@/components/learning-path-view"

export const metadata = {
  title: "Peta Belajar - Journey Learning",
}

export default async function PathPage() {
  const supa = await createClient()
  const listeningAdmin = createListeningAdminClient()

  const [{ data: { session } }, developerModeEnabled, listeningRes] = await Promise.all([
    supa.auth.getSession(),
    isDeveloperModeEnabled(),
    listeningAdmin
      ? listeningAdmin
          .from("listening_sets")
          .select("id, title, hsk_level, sort_order")
          .order("sort_order", { ascending: true })
      : Promise.resolve({ data: undefined }),
  ])

  const listeningSets = (listeningRes.data ?? undefined) as PathListeningSet[] | undefined
  const pathSteps = await fetchLearningPath(supa, listeningSets)

  const visiblePathSteps = developerModeEnabled
    ? pathSteps.map((step) => ({
        ...step,
        status: step.status === "locked" ? ("active" as const) : step.status,
        modules: step.modules.map((mod) =>
          mod.status === "locked" ? { ...mod, status: "active" as const } : mod,
        ),
      }))
    : pathSteps

  return (
    <LearningPathView
      steps={visiblePathSteps}
      isGuest={!session?.user}
      developerModeEnabled={developerModeEnabled}
    />
  )
}
