/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   route.ts -- api/admin/modul-modules/route.ts */

import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { verifyAdminRole, handleAdminError } from "@/lib/admin-auth"

// GET - Fetch all modul modules
export async function GET(request: NextRequest) {
  try {
    const auth = await verifyAdminRole()
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const supa = await createClient()
    const { searchParams } = new URL(request.url)
    const page = Math.max(1, Number.parseInt(searchParams.get("page") || "1", 10) || 1)
    const limit = Math.min(100, Math.max(1, Number.parseInt(searchParams.get("limit") || "10", 10) || 10))
    const search = searchParams.get("search") || ""
    const levelId = searchParams.get("level_id") || ""

    const from = (page - 1) * limit
    const to = from + limit - 1

    let query = supa
      .from("modul_modules")
      .select("*", { count: "exact" })
      .order("order_index", { ascending: true })
      .range(from, to)

    if (levelId) {
      query = query.eq("level_id", levelId)
    }

    if (search) {
      // Escape special characters to prevent filter injection
      const escapedSearch = search.replace(/[%,().]/g, '\\$&')
      query = query.or(`title.ilike.%${escapedSearch}%,slug.ilike.%${escapedSearch}%,description.ilike.%${escapedSearch}%`)
    }

    const { data, error, count } = await query

    if (error) throw error

    return NextResponse.json({
      data,
      count,
      page,
      limit
    })
  } catch (error) {
    return handleAdminError(error, "Failed to fetch modul modules")
  }
}

// POST - Create new modul module
export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAdminRole()
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const body = await request.json()
    const { level_id, title, slug, description, summary, order_index, part_count, has_quiz, is_published } = body

    if (typeof level_id !== "string" || !level_id.trim() || typeof title !== "string" || !title.trim() || typeof slug !== "string" || !slug.trim()) {
      return NextResponse.json(
        { error: "level_id, title, and slug are required" },
        { status: 400 }
      )
    }

    const orderIndex = order_index === undefined || order_index === null ? 0 : Number(order_index)
    const partCount = part_count === undefined || part_count === null ? 0 : Number(part_count)
    if (!Number.isInteger(orderIndex) || orderIndex < 0 || !Number.isInteger(partCount) || partCount < 0) {
      return NextResponse.json(
        { error: "order_index and part_count must be non-negative integers" },
        { status: 400 }
      )
    }

    const supa = await createClient()
    const { data, error } = await supa
      .from("modul_modules")
      .insert({
        level_id: level_id.trim(),
        title: title.trim(),
        slug: slug.trim(),
        description: typeof description === "string" && description.trim() ? description.trim() : null,
        summary: typeof summary === "string" && summary.trim() ? summary.trim() : null,
        order_index: orderIndex,
        part_count: partCount,
        has_quiz: Boolean(has_quiz),
        is_published: is_published !== undefined ? Boolean(is_published) : true
      })
      .select()
      .single()

    if (error) throw error

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    return handleAdminError(error, "Failed to create modul module")
  }
}
