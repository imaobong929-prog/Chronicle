import { NextResponse } from 'next/server'

// Next.js 16: the former `middleware` convention is now `proxy`.
//
// This runs in Vercel's Edge runtime, where instantiating the full
// `@supabase/ssr` server client is unreliable (it threw "Error running the
// exported function" in production). Following Vercel's recommended pattern,
// we only do an *optimistic* auth check here based on the presence of the
// Supabase auth cookie. Real authentication/authorization is enforced
// server-side in the route handlers and `dashboard/page.js` (via getUser),
// backed by Row-Level Security — so this is purely a UX redirect.
function hasAuthCookie(request) {
  return request.cookies
    .getAll()
    .some((c) => c.name.startsWith('sb-') && c.name.includes('-auth-token') && c.value)
}

export function proxy(request) {
  const { pathname } = request.nextUrl
  const authed = hasAuthCookie(request)

  if (!authed && pathname.startsWith('/dashboard')) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  if (authed && (pathname === '/login' || pathname === '/signup')) {
    return NextResponse.redirect(new URL('/dashboard', request.url))
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/dashboard/:path*', '/login', '/signup']
}
