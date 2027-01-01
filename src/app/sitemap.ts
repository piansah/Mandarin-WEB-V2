import type { MetadataRoute } from "next"

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "https://mandarin-journey.vercel.app"

export default function sitemap(): MetadataRoute.Sitemap {
  const routes = [
    "",
    "/dashboard",
    "/dashboard/modul",
    "/dashboard/flashcard",
    "/dashboard/estafet",
    "/dashboard/latihan-mendengar",
    "/dashboard/cerita",
    "/dashboard/video",
    "/dashboard/forum",
    "/privacy",
    "/terms",
  ]

  return routes.map((route) => ({
    url: `${siteUrl}${route}`,
    changeFrequency: route === "" ? "weekly" : "monthly",
    priority: route === "" ? 1 : 0.7,
  }))
}
