'use client'

import { useState } from 'react'

const effType = (e) => e.ai_type || e.type || 'manual'
const displayText = (e) => e.ai_summary || e.text
const isPraise = (e) => effType(e) === 'praise'

function buildMarkdown(entries, profile) {
  const highlighted = entries.filter((e) => e.highlighted)
  const rest = entries.filter((e) => !e.highlighted)

  const lines = []
  lines.push(`# ${profile?.name || 'My'} — Brag File`)
  if (profile?.role) lines.push(`_${profile.role}_`)
  lines.push('')
  lines.push(`**${entries.length}** moments documented · **${highlighted.length}** highlighted`)
  lines.push('')

  if (highlighted.length) {
    lines.push('## Highlights')
    lines.push('')
    for (const e of highlighted) {
      if (e.context) lines.push(`**${e.context}**`)
      lines.push(`> ${displayText(e)}`)
      lines.push('')
    }
  }

  const byProject = {}
  for (const e of rest) {
    const key = e.ai_project || e.project || 'Other'
    ;(byProject[key] ||= []).push(e)
  }
  const keys = Object.keys(byProject).sort()
  if (keys.length) {
    lines.push('## Supporting work')
    lines.push('')
    for (const k of keys) {
      lines.push(`### ${k}`)
      for (const e of byProject[k]) {
        if (e.context) lines.push(`- **${e.context}** — ${displayText(e)}`)
        else lines.push(`- ${displayText(e)}`)
      }
      lines.push('')
    }
  }

  return lines.join('\n')
}

export default function BragFile({ entries, profile }) {
  const [copied, setCopied] = useState(false)
  const highlighted = entries.filter((e) => e.highlighted)
  const rest = entries.filter((e) => !e.highlighted)

  const byProject = {}
  for (const e of rest) {
    const key = e.ai_project || e.project || 'Other'
    ;(byProject[key] ||= []).push(e)
  }
  const projectKeys = Object.keys(byProject).sort()

  async function copy() {
    await navigator.clipboard.writeText(buildMarkdown(entries, profile))
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }

  function download() {
    const blob = new Blob([buildMarkdown(entries, profile)], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'brag-file.md'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="mx-auto max-w-[680px]">
      <div className="flex justify-end gap-2 mb-6">
        <button
          onClick={copy}
          className="rounded-md border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-600 hover:text-stone-900"
        >
          {copied ? 'Copied ✓' : 'Copy to clipboard'}
        </button>
        <button
          onClick={download}
          className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white"
        >
          Download .md
        </button>
      </div>

      <header className="mb-8">
        <h1 className="font-serif text-3xl text-stone-900">{profile?.name || 'Your'} Brag File</h1>
        {profile?.role && <p className="mt-1 text-sm text-stone-500">{profile.role}</p>}
        <p className="mt-3 text-sm text-stone-500">
          <span className="font-semibold text-stone-900">{entries.length}</span> moments documented
          {' · '}
          <span className="font-semibold text-stone-900">{highlighted.length}</span> highlighted
        </p>
      </header>

      {highlighted.length > 0 && (
        <section className="mb-10">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-400 mb-3">Highlights</h2>
          <div className="space-y-3">
            {highlighted.map((e) => (
              <div
                key={e.id}
                className="rounded-lg border p-4"
                style={{ borderColor: '#E8D5FF', background: '#FAFAFF' }}
              >
                {e.context && <p className="text-sm font-medium text-stone-900 mb-1">{e.context}</p>}
                <blockquote
                  className={isPraise(e) ? 'text-sm italic text-stone-700' : 'text-sm text-stone-700'}
                  style={{ borderLeft: '2px solid #7604F1', paddingLeft: '0.75rem' }}
                >
                  {displayText(e)}
                </blockquote>
              </div>
            ))}
          </div>
        </section>
      )}

      {projectKeys.length > 0 && (
        <section>
          <h2 className="text-xs font-semibold uppercase tracking-wider text-stone-400 mb-3">Supporting work</h2>
          <div className="space-y-6">
            {projectKeys.map((k) => (
              <div key={k}>
                <h3 className="text-sm font-semibold text-stone-900 mb-2">{k}</h3>
                <ul className="space-y-2">
                  {byProject[k].map((e) => (
                    <li key={e.id} className="text-sm text-stone-700">
                      {e.context && <span className="font-medium text-stone-900">{e.context} — </span>}
                      {displayText(e)}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {entries.length === 0 && (
        <p className="text-sm text-stone-400">No entries yet — your brag file fills itself as you work.</p>
      )}
    </div>
  )
}
