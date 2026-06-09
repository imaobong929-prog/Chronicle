'use client'

import { useEffect, useRef, useState } from 'react'

export default function AddContextModal({ onSave, onCancel, initial = '' }) {
  const [text, setText] = useState(initial)
  const [recording, setRecording] = useState(false)
  const recogRef = useRef(null)
  const baseRef = useRef('')

  useEffect(() => {
    const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
    if (!SR) return
    const recog = new SR()
    recog.continuous = true
    recog.interimResults = true
    recog.lang = (typeof navigator !== 'undefined' && navigator.language) || 'en-US'
    recog.onstart = () => setRecording(true)
    recog.onend = () => setRecording(false)
    recog.onerror = () => setRecording(false)
    recog.onresult = (ev) => {
      let t = ''
      for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript
      setText(baseRef.current + t)
    }
    recogRef.current = recog
    return () => { try { recog.stop() } catch {} }
  }, [])

  function toggleVoice() {
    const recog = recogRef.current
    if (!recog) return
    if (recording) { recog.stop(); return }
    baseRef.current = text ? text.trim() + ' ' : ''
    try { recog.start() } catch {}
  }

  return (
    <div className="mb-3 rounded-md border border-stone-200 bg-stone-50 p-3">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[10px] font-semibold tracking-wider text-stone-400">WHAT I DID</span>
        {recogRef.current && (
          <button
            onClick={toggleVoice}
            className={
              'text-xs font-medium ' + (recording ? 'text-red-600' : 'text-accent hover:underline')
            }
          >
            {recording ? '● Stop' : '🎤 Record'}
          </button>
        )}
      </div>
      <textarea
        autoFocus
        rows={3}
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Add the context behind this — what you actually did."
        className="w-full resize-none rounded-md border border-stone-200 bg-white px-2.5 py-2 text-sm text-stone-900 outline-none focus:border-accent"
      />
      <div className="mt-2 flex gap-2">
        <button
          onClick={() => onSave(text.trim())}
          disabled={!text.trim()}
          className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
        >
          Save
        </button>
        <button
          onClick={onCancel}
          className="rounded-md px-3 py-1.5 text-xs font-medium text-stone-500 hover:text-stone-900"
        >
          Cancel
        </button>
      </div>
    </div>
  )
}
