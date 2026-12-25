import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/lib/database.types'

export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

export async function getClientSessionUser(supa = createClient()) {
  const {
    data: { session },
  } = await supa.auth.getSession()
  return session?.user ?? null
}

export async function getClientUserId(supa = createClient()): Promise<string | null> {
  const user = await getClientSessionUser(supa)
  return user?.id ?? null
}
