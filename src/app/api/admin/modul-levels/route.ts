/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   route.ts -- api/admin/modul-levels/route.ts */

import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { verifyAdminRole, handleAdminError } from "@/lib/admin-auth"

// GET - Fetch all modul levels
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

    const from = (page - 1) * limit
    const to = from + limit - 1

    let query = supa
      .from("modul_levels")
      .select("*", { count: "exact" })
      .order("order_index", { ascending: true })
      .range(from, to)

    if (search) {
      // Escape special characters to prevent filter injection
      const escapedSearch = search.replace(/[%,().]/g, '\\$&')
      query = query.or(`code.ilike.%${escapedSearch}%,label.ilike.%${escapedSearch}%,description.ilike.%${escapedSearch}%`)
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
    return handleAdminError(error, "Failed to fetch modul levels")
  }
}

// POST - Create new modul level
export async function POST(request: NextRequest) {
  try {
    const auth = await verifyAdminRole()
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const body = await request.json()
    const { code, label, description, order_index } = body

    if (typeof code !== "string" || !code.trim() || typeof label !== "string" || !label.trim()) {
      return NextResponse.json(
        { error: "code and label are required" },
        { status: 400 }
      )
    }

    const orderIndex = order_index === undefined || order_index === null ? 0 : Number(order_index)
    if (!Number.isInteger(orderIndex) || orderIndex < 0) {
      return NextResponse.json(
        { error: "order_index must be a non-negative integer" },
        { status: 400 }
      )
    }

    const supa = await createClient()
    const { data, error } = await supa
      .from("modul_levels")
      .insert({
        code: code.trim(),
        label: label.trim(),
        description: typeof description === "string" && description.trim() ? description.trim() : null,
        order_index: orderIndex
      })
      .select()
      .single()

    if (error) throw error

    return NextResponse.json({ data }, { status: 201 })
  } catch (error) {
    return handleAdminError(error, "Failed to create modul level")
  }
}
