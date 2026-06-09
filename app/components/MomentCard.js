'use client'

import { useRef, useState } from 'react'
import AddContextModal from './AddContextModal'

const effType = (e) => e.ai_type || e.type || 'manual'
const displayText = (e) => e.ai_summary || e.text

const BADGE = {
  praise: { label: 'Praise', cls: 'bg-accent/10 text-accent' },
  decision: { label: 'Decision', cls: 'bg-stone-100 text-stone-600' },
  manual: { label: 'Manual', cls: 'bg-stone-100 text-stone-500' }
}

function fmtTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'
  })
}

export default function MomentCard({ entry, projects, onUpdate, onDelete }) {
  const [adding, setAdding] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const fileRef = useRef(null)
  const deleteTimer = useRef(null)

  const type = effType(entry)
  const badge = BADGE[type] || BADGE.manual
  const praise = type === 'praise'
  const images = entry.images || []

  function toggleStar() {
    onUpdate(entry.id, { highlighted: !entry.highlighted })
  }

  function handleDelete() {
    if (confirmDelete) {
      clearTimeout(deleteTimer.current)
      onDelete(entry.id)
      return
    }
    setConfirmDelete(true)
    deleteTimer.current = setTimeout(() => setConfirmDelete(false), 2000)
  }

  function changeProject(e) {
    const value = e.target.value || null
    onUpdate(entry.id, { project: value })
  }

  async function addImages(e) {
    const files = [...(e.target.files || [])]
    if (!files.length) return
    const encoded = await Promise.all(
      files.map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader()
            reader.onload = () => resolve(reader.result)
            reader.readAsDataURL(file)
          })
      )
    )
    onUpdate(entry.id, { images: [...images, ...encoded] })
    e.target.value = ''
  }

  return (
    <div className="group relative rounded-lg border border-stone-200 bg-white overflow-hidden">
      {entry.highlighted && (
        <div className="bg-accent text-white text-[11px] font-medium tracking-wide px-4 py-1">
          ★ HIGHLIGHTED
        </div>
      )}

      <div className="p-4">
        {/* WHAT I DID */}
        {entry.context ? (
          <div className="mb-3">
            <div className="text-[10px] font-semibold tracking-wider text-stone-400 mb-1">WHAT I DID</div>
            <p className="text-sm text-stone-900 whitespace-pre-wrap">{entry.context}</p>
          </div>
        ) : adding ? (
          <AddContextModal
            onCancel={() => setAdding(false)}
            onSave={(text) => {
              onUpdate(entry.id, { context: text })
              setAdding(false)
            }}
          />
        ) : (
          <button
            onClick={() => setAdding(true)}
            className="mb-3 text-xs font-medium text-accent hover:underline"
          >
            + Add context
          </button>
        )}

        {/* WHAT CAME OF IT */}
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-stone-400 mb-1">WHAT CAME OF IT</div>
          {praise ? (
            <p className="text-sm italic text-stone-700">
              <span className="text-accent font-serif text-base align-top">“</span>
              {displayText(entry)}
              <span className="text-accent font-serif text-base align-top">”</span>
            </p>
          ) : (
            <p className="text-sm text-stone-700 whitespace-pre-wrap">{displayText(entry)}</p>
          )}
        </div>

        {/* Images */}
        {images.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {images.map((src, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={i}
                src={src}
                alt=""
                className="h-16 w-16 rounded-md border border-stone-200 object-cover"
              />
            ))}
          </div>
        )}

        {/* Footer */}
        <div className="mt-4 flex items-center gap-3 text-xs text-stone-400">
          <span className={'rounded px-1.5 py-0.5 font-medium ' + badge.cls}>{badge.label}</span>
          {entry.source && <span>{entry.source}</span>}
          <span>{fmtTime(entry.timestamp || entry.created_at)}</span>

          <select
            value={entry.project || ''}
            onChange={changeProject}
            className="ml-auto rounded border border-stone-200 bg-white px-1.5 py-0.5 text-stone-500 outline-none focus:border-accent"
          >
            <option value="">No project</option>
            {projects.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
            {entry.project && !projects.includes(entry.project) && (
              <option value={entry.project}>{entry.project}</option>
            )}
          </select>

          <button
            onClick={() => fileRef.current?.click()}
            className="opacity-0 group-hover:opacity-100 transition-opacity hover:text-accent"
            title="Add image"
          >
            ⊕
          </button>
          <input ref={fileRef} type="file" accept="image/*" multiple onChange={addImages} className="hidden" />

          <button
            onClick={toggleStar}
            className={
              'transition-opacity hover:text-accent ' +
              (entry.highlighted ? 'text-accent opacity-100' : 'opacity-0 group-hover:opacity-100')
            }
            title="Highlight"
          >
            {entry.highlighted ? '★' : '☆'}
          </button>

          <button
            onClick={handleDelete}
            className={
              'transition-opacity hover:text-red-600 ' +
              (confirmDelete ? 'text-red-600 opacity-100' : 'opacity-0 group-hover:opacity-100')
            }
            title="Delete"
          >
            {confirmDelete ? 'Confirm?' : '✕'}
          </button>
        </div>
      </div>
    </div>
  )
}
