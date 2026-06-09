// Supabase connection values.
//
// These resolve from environment variables when present AND valid, and fall
// back to the project's public values otherwise. The anon key and URL are
// public by design (they ship to the browser and are guarded by Row-Level
// Security), so baking them in as a fallback is safe.
//
// We validate the env values because a misconfigured Vercel env var (a typo, a
// trailing newline from pasting, or a placeholder) would otherwise be passed
// straight to createClient and throw "Invalid supabaseUrl", 500ing the app.

const FALLBACK_URL = 'https://ukxhexewdtaqxnfaxeha.supabase.co'
const FALLBACK_ANON_KEY =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVreGhleGV3ZHRhcXhuZmF4ZWhhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEwMDA5ODMsImV4cCI6MjA5NjU3Njk4M30.VmNEkOykgTtyM6I05__dcMMWz-LFwyM1ScIekGxYA7A'

function resolveUrl(value) {
  const v = (value || '').trim()
  if (!v) return FALLBACK_URL
  try {
    const u = new URL(v)
    if (u.protocol === 'https:' || u.protocol === 'http:') return u.origin
  } catch {
    /* fall through */
  }
  return FALLBACK_URL
}

function resolveKey(value) {
  const v = (value || '').trim()
  // Supabase anon keys are JWTs and always start with "eyJ".
  return v.startsWith('eyJ') ? v : FALLBACK_ANON_KEY
}

export const SUPABASE_URL = resolveUrl(process.env.NEXT_PUBLIC_SUPABASE_URL)
export const SUPABASE_ANON_KEY = resolveKey(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
