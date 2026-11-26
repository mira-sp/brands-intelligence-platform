// frontend/middleware.ts
import { NextResponse, type NextRequest } from 'next/server';

/**
 * Send visitors without a session cookie to the login page before any app page renders.
 * This is only a convenience: the backend checks the session on every API call.
 * Local development with AUTH_DISABLED=true (backend) also needs AUTH_DISABLED=true here.
 */
export function middleware(request: NextRequest) {
  if (process.env.AUTH_DISABLED === 'true' || request.cookies.has('bip_session')) return NextResponse.next();
  const url = request.nextUrl.clone();
  url.pathname = '/login';
  url.search = `?next=${encodeURIComponent(request.nextUrl.pathname + request.nextUrl.search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  // Everything except the login page, the API proxy, Next.js internals and static files
  matcher: ['/((?!login|backend|_next/|favicon\\.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)'],
};
