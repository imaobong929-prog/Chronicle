'use client'

const NAV = [
  { key: 'timeline', label: 'Timeline' },
  { key: 'project', label: 'By project' },
  { key: 'brag', label: 'Brag file' }
]

export default function Sidebar({ view, setView, totalCount, profile, email, onSignOut }) {
  return (
    <aside className="w-60 shrink-0 border-r border-stone-200 bg-white flex flex-col">
      <div className="px-5 py-6 flex items-center gap-2">
        <span className="text-lg font-semibold tracking-tight text-stone-900">Chronicle</span>
        <span className="w-2 h-2 rounded-full bg-accent" />
      </div>

      <nav className="px-3 space-y-0.5">
        {NAV.map((item) => {
          const active = view === item.key
          return (
            <button
              key={item.key}
              onClick={() => setView(item.key)}
              className={
                'w-full text-left rounded-md px-3 py-2 text-sm transition-colors ' +
                (active
                  ? 'bg-stone-100 text-stone-900 font-medium'
                  : 'text-stone-500 hover:text-stone-900 hover:bg-stone-50')
              }
            >
              {item.label}
            </button>
          )
        })}
      </nav>

      <div className="mx-5 my-4 border-t border-stone-200" />

      <div className="px-5">
        <div className="text-xs uppercase tracking-wide text-stone-400">Total entries</div>
        <div className="text-2xl font-semibold text-stone-900">{totalCount}</div>
      </div>

      <div className="mt-auto px-5 py-5 border-t border-stone-200">
        <div className="text-sm font-medium text-stone-900 truncate">{profile?.name || email}</div>
        {profile?.role ? (
          <div className="text-xs text-stone-500 truncate">{profile.role}</div>
        ) : null}
        <button
          onClick={onSignOut}
          className="mt-3 text-xs text-stone-400 hover:text-accent"
        >
          Sign out
        </button>
      </div>
    </aside>
  )
}
