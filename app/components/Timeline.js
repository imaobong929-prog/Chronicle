'use client'

import { useMemo, useState } from 'react'
import MomentCard from './MomentCard'

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'praise', label: 'Praise' },
  { key: 'decision', label: 'Decisions' },
  { key: 'manual', label: 'Manual' },
  { key: 'highlighted', label: '★ Highlighted' }
]

const effType = (e) => e.ai_type || e.type || 'manual'

function monthLabel(iso) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
}

export default function Timeline({ entries, groupBy, projects, onUpdate, onDelete }) {
  const [filter, setFilter] = useState('all')
  const [collapsed, setCollapsed] = useState(() => new Set())

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (filter === 'all') return true
      if (filter === 'highlighted') return e.highlighted
      return effType(e) === filter
    })
  }, [entries, filter])

  const groups = useMemo(() => {
    const map = new Map()
    for (const e of filtered) {
      const key =
        groupBy === 'project'
          ? e.ai_project || e.project || 'No project'
          : monthLabel(e.timestamp || e.created_at)
      if (!map.has(key)) map.set(key, [])
      map.get(key).push(e)
    }
    return [...map.entries()]
  }, [filtered, groupBy])

  function toggle(key) {
    setCollapsed((prev) => {
      const next = new Set(prev)
      next.has(key) ? next.delete(key) : next.add(key)
      return next
    })
  }

  return (
    <div>
      <h1 className="text-xl font-semibold text-stone-900 mb-1">
        {groupBy === 'project' ? 'By project' : 'Timeline'}
      </h1>
      <p className="text-sm text-stone-500 mb-5">
        {filtered.length} moment{filtered.length === 1 ? '' : 's'}
      </p>

      <div className="flex flex-wrap gap-1.5 mb-8">
        {FILTERS.map((f) => {
          const active = filter === f.key
          return (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={
                'rounded-full px-3 py-1 text-xs font-medium transition-colors ' +
                (active
                  ? 'bg-accent text-white'
                  : 'bg-white border border-stone-200 text-stone-500 hover:text-stone-900')
              }
            >
              {f.label}
            </button>
          )
        })}
      </div>

      {groups.length === 0 ? (
        <p className="text-sm text-stone-400">Nothing here yet. Your captures will appear as you work.</p>
      ) : (
        <div className="relative pl-6">
          {/* Timeline rail: purple at top → stone at bottom. */}
          <div className="timeline-rail absolute left-0 top-1 bottom-1 w-[1.5px] rounded-full" />

          {groups.map(([key, items]) => {
            const isCollapsed = collapsed.has(key)
            return (
              <section key={key} className="mb-8">
                <button
                  onClick={() => toggle(key)}
                  className="flex items-center gap-2 mb-4 text-stone-900"
                >
                  <span className="text-sm font-semibold">{key}</span>
                  <span className="text-xs text-stone-400">({items.length})</span>
                  <span className="text-xs text-stone-400">{isCollapsed ? '▸' : '▾'}</span>
                </button>

                {!isCollapsed && (
                  <div className="space-y-4">
                    {items.map((entry) => (
                      <MomentCard
                        key={entry.id}
                        entry={entry}
                        projects={projects}
                        onUpdate={onUpdate}
                        onDelete={onDelete}
                      />
                    ))}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
