'use client'

import { useEffect, useState } from 'react'

function mask(token) {
  if (!token) return ''
  if (token.length <= 12) return token
  return `${token.slice(0, 6)}${'•'.repeat(12)}${token.slice(-4)}`
}

export default function TokenSection() {
  const [token, setToken] = useState('')
  const [revealed, setRevealed] = useState(false)
  const [copied, setCopied] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch('/api/token')
      .then((r) => r.json())
      .then((d) => d.token && setToken(d.token))
      .catch(() => {})
  }, [])

  async function copy() {
    await navigator.clipboard.writeText(token)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  async function regenerate() {
    if (!confirm('Regenerate token? Your extension will need the new one to keep syncing.')) return
    setBusy(true)
    try {
      const res = await fetch('/api/token', { method: 'POST' })
      const { token } = await res.json()
      if (token) setToken(token)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mt-12 border-t border-stone-200 pt-8">
      <h2 className="text-sm font-semibold text-stone-900 mb-1">Your Extension Token</h2>
      <p className="text-xs text-stone-500 mb-3">
        Paste this into the Chronicle Chrome extension to connect it to your account.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <code className="flex-1 min-w-0 rounded-md border border-stone-200 bg-white px-3 py-2 text-xs text-stone-700 font-mono truncate">
          {token ? (revealed ? token : mask(token)) : 'Loading…'}
        </code>
        <button
          onClick={() => setRevealed((v) => !v)}
          className="rounded-md border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-600 hover:text-stone-900"
        >
          {revealed ? 'Hide' : 'Reveal'}
        </button>
        <button
          onClick={copy}
          disabled={!token}
          className="rounded-md border border-stone-200 bg-white px-3 py-2 text-xs font-medium text-stone-600 hover:text-stone-900 disabled:opacity-50"
        >
          {copied ? 'Copied ✓' : 'Copy'}
        </button>
        <button
          onClick={regenerate}
          disabled={busy}
          className="rounded-md bg-accent px-3 py-2 text-xs font-medium text-white disabled:opacity-50"
        >
          {busy ? '…' : 'Regenerate'}
        </button>
      </div>
    </section>
  )
}
