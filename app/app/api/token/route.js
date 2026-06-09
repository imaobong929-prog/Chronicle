import { createClient } from '@/lib/supabase-server'
import { NextResponse } from 'next/server'

// GET — return the user's existing API token, creating one if none exists.
export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let { data: existing } = await supabase
    .from('api_tokens')
    .select('token')
    .eq('user_id', user.id)
    .single()

  if (existing) return NextResponse.json({ token: existing.token })

  const { data: created, error } = await supabase
    .from('api_tokens')
    .insert({ user_id: user.id })
    .select('token')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ token: created.token })
}

// POST — regenerate: drop all existing tokens for the user, mint a fresh one.
export async function POST() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  await supabase.from('api_tokens').delete().eq('user_id', user.id)

  const { data: created, error } = await supabase
    .from('api_tokens')
    .insert({ user_id: user.id })
    .select('token')
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ token: created.token })
}
