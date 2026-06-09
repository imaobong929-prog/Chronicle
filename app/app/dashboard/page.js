import { createClient } from '@/lib/supabase-server'
import { redirect } from 'next/navigation'
import DashboardClient from '@/components/DashboardClient'

export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: entries }, { data: profile }] = await Promise.all([
    supabase.from('entries').select('*').eq('user_id', user.id).order('timestamp', { ascending: false }),
    supabase.from('profiles').select('*').eq('id', user.id).single()
  ])

  return (
    <DashboardClient
      initialEntries={entries || []}
      profile={profile || { name: user.email, role: '' }}
      email={user.email}
    />
  )
}
