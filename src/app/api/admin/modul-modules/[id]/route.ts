/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   route.ts -- api/admin/modul-modules/[id]/route.ts */

import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { verifyAdminRole, handleAdminError } from "@/lib/admin-auth"

// GET - Fetch single modul module
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAdminRole()
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const { id } = await params
    const supa = await createClient()
    const { data, error } = await supa
      .from("modul_modules")
      .select("*")
      .eq("id", id)
      .single()

    if (error) throw error

    return NextResponse.json({ data })
  } catch (error) {
    return handleAdminError(error, "Failed to fetch modul module")
  }
}

// PUT - Update modul module
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAdminRole()
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const body = await request.json()
    const { level_id, title, slug, description, summary, order_index, part_count, has_quiz, is_published } = body
    const { id } = await params

    if (typeof level_id !== "string" || !level_id.trim() || typeof title !== "string" || !title.trim() || typeof slug !== "string" || !slug.trim()) {
      return NextResponse.json({ error: "level_id, title, and slug are required" }, { status: 400 })
    }
    const orderIndex = order_index === undefined || order_index === null ? 0 : Number(order_index)
    const partCount = part_count === undefined || part_count === null ? 0 : Number(part_count)
    if (!Number.isInteger(orderIndex) || orderIndex < 0 || !Number.isInteger(partCount) || partCount < 0) {
      return NextResponse.json({ error: "order_index and part_count must be non-negative integers" }, { status: 400 })
    }

    const supa = await createClient()
    const { data, error } = await supa
      .from("modul_modules")
      .update({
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
      .eq("id", id)
      .select()
      .single()

    if (error) throw error

    return NextResponse.json({ data })
  } catch (error) {
    return handleAdminError(error, "Failed to update modul module")
  }
}

// DELETE - Delete modul module
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await verifyAdminRole()
    if (auth.error) {
      return NextResponse.json({ error: auth.error }, { status: auth.status })
    }

    const { id } = await params
    const supa = await createClient()

    // Check for related parts
    const { count: partCount } = await supa
      .from("modul_module_parts")
      .select("*", { count: "exact", head: true })
      .eq("module_id", id)

    if (partCount && partCount > 0) {
      return NextResponse.json(
        { error: `Cannot delete: ${partCount} parts are linked to this module` },
        { status: 400 }
      )
    }

    const { error } = await supa
      .from("modul_modules")
      .delete()
      .eq("id", id)

    if (error) throw error

    return NextResponse.json({ success: true })
  } catch (error) {
    return handleAdminError(error, "Failed to delete modul module")
  }
}
