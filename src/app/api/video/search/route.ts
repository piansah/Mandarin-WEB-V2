import { videoCatalogClient } from "@/lib/video-lessons-server"

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.get("q")?.trim().slice(0, 80) ?? ""
  if (!query) return Response.json([])

  const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`
  const supabase = await videoCatalogClient()
  const columns = ["title", "title_zh", "source_name"] as const
  const searches = await Promise.all(columns.map(column => supabase
    .from("video_lessons")
    .select("id, title, title_zh, source_name")
    .eq("is_published", true)
    .ilike(column, pattern)
    .order("created_at", { ascending: false })
    .limit(5)))

  const failed = searches.find(result => result.error)
  if (failed) return Response.json({ error: "Pencarian video gagal." }, { status: 500 })

  const videos = new Map<string, { id: string; title: string; title_zh: string | null; source_name: string | null }>()
  for (const result of searches) {
    for (const video of result.data ?? []) {
      if (!videos.has(video.id)) {
        videos.set(video.id, {
          id: video.id,
          title: video.title,
          title_zh: video.title_zh,
          source_name: video.source_name,
        })
      }
    }
  }

  return Response.json([...videos.values()].slice(0, 8), {
    headers: { "Cache-Control": "private, no-store" },
  })
}
