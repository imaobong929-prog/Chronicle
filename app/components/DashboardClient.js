'use client'

import { useCallback, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase-client'
import Sidebar from './Sidebar'
import Timeline from './Timeline'
import BragFile from './BragFile'
import TokenSection from './TokenSection'

export default function DashboardClient({ initialEntries, profile, email }) {
  const router = useRouter()
  const [entries, setEntries] = useState(initialEntries)
  const [view, setView] = useState('timeline') // timeline | project | brag

  const projects = useMemo(
    () => [...new Set(entries.map((e) => e.ai_project || e.project).filter(Boolean))].sort(),
    [entries]
  )

  const updateEntry = useCallback(async (id, patch) => {
    // Optimistic update.
    setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)))
    try {
      const res = await fetch(`/api/entries/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch)
      })
      const { entry } = await res.json()
      if (entry) setEntries((prev) => prev.map((e) => (e.id === id ? entry : e)))
    } catch {
      /* keep optimistic state */
    }
  }, [])

  const deleteEntry = useCallback(async (id) => {
    setEntries((prev) => prev.filter((e) => e.id !== id))
    try {
      await fetch(`/api/entries/${id}`, { method: 'DELETE' })
    } catch {
      /* already removed locally */
    }
  }, [])

  async function signOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="flex min-h-screen bg-stone-50 text-stone-900">
      <Sidebar
        view={view}
        setView={setView}
        totalCount={entries.length}
        profile={profile}
        email={email}
        onSignOut={signOut}
      />

      <main className="flex-1 min-w-0">
        <div className="mx-auto max-w-3xl px-6 py-10">
          {view === 'brag' ? (
            <BragFile entries={entries} profile={profile} />
          ) : (
            <Timeline
              entries={entries}
              groupBy={view === 'project' ? 'project' : 'month'}
              projects={projects}
              onUpdate={updateEntry}
              onDelete={deleteEntry}
            />
          )}

          {view !== 'brag' && <TokenSection />}
        </div>
      </main>
    </div>
  )
}
