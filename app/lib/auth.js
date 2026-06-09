import { createClient } from '@/lib/supabase-server'

// Returns the authenticated user (via session cookie) or null.
export async function getUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  return user || null
}

// Resolves a user id from either the Supabase session cookie or a Bearer
// API token (used by the Chrome extension). Returns null when neither matches.
export async function getUserId(request, supabase) {
  const { data: { user } } = await supabase.auth.getUser()
  if (user) return user.id

  const auth = request.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  const token = auth.split(' ')[1]
  const { data } = await supabase
    .from('api_tokens')
    .select('user_id')
    .eq('token', token)
    .single()
  return data?.user_id || null
}
