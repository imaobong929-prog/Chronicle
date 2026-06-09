import { createClient } from '@/lib/supabase-server'
import { getUserId } from '@/lib/auth'
import { NextResponse } from 'next/server'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'PATCH, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, content-type'
}

function json(body, init = {}) {
  return NextResponse.json(body, { ...init, headers: { ...CORS, ...(init.headers || {}) } })
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: CORS })
}

export async function PATCH(request, { params }) {
  const { id } = await params
  const supabase = await createClient()
  const userId = await getUserId(request, supabase)
  if (!userId) return json({ error: 'Unauthorized' }, { status: 401 })

  const body = await request.json()
  const { data, error } = await supabase
    .from('entries')
    .update(body)
    .eq('id', id)
    .eq('user_id', userId)
    .select()
    .single()

  if (error) return json({ error: error.message }, { status: 500 })
  return json({ entry: data })
}

export async function DELETE(request, { params }) {
  const { id } = await params
  const supabase = await createClient()
  const userId = await getUserId(request, supabase)
  if (!userId) return json({ error: 'Unauthorized' }, { status: 401 })

  const { error } = await supabase
    .from('entries')
    .delete()
    .eq('id', id)
    .eq('user_id', userId)

  if (error) return json({ error: error.message }, { status: 500 })
  return json({ success: true })
}
