import "server-only"
import { createHash } from "node:crypto"
import { createClient as createSupabaseClient } from "@supabase/supabase-js"
import { unstable_cache } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import type { Database } from "@/lib/database.types"

type RadicalClient = ReturnType<typeof createSupabaseClient<Database>>

// Keep cached results scoped to the authenticated session's permissions.
export async function withRadicalCache<T>(
  key: string,
  load: (client: RadicalClient) => Promise<T>
): Promise<T> {
  const sessionClient = await createClient()
  const { data: { session } } = await sessionClient.auth.getSession()
  if (!session) return load(sessionClient)
  const { data: { user } } = await sessionClient.auth.getUser()
  if (!user) return load(sessionClient)
  const token = session.access_token
  const scope = createHash("sha256").update(token).digest("hex")
  const client = createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } }
  )
  return unstable_cache(() => load(client), ["radical-data-v1", key, scope], {
    revalidate: 600,
    tags: ["radical-data"],
  })()
}
