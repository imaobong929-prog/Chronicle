// Supabase connection values.
//
// These resolve from environment variables when present (the preferred path,
// e.g. Vercel project settings or .env.local), and fall back to the project's
// public values otherwise. The anon key and URL are public by design — they
// ship to the browser and are guarded by Row-Level Security — so baking them
// in as a fallback is safe and means the app deploys without manual env setup.

export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://ukxhexewdtaqxnfaxeha.supabase.co'

export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVreGhleGV3ZHRhcXhuZmF4ZWhhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEwMDA5ODMsImV4cCI6MjA5NjU3Njk4M30.VmNEkOykgTtyM6I05__dcMMWz-LFwyM1ScIekGxYA7A'
