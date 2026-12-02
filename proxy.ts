import { NextResponse, type NextRequest } from "next/server"
import { SESSION_COOKIE, readSession } from "@/lib/records/session"

const PUBLIC_TOOL_PATHS = ["/tools/login"]
const PROTECTED_API = ["/api/records", "/api/staff", "/api/stock", "/api/bills", "/api/appointments", "/api/dashboard"]

// A quick token check only: every protected API also re-checks the account in the database.
export async function proxy(request: NextRequest) {
  const { pathname, origin } = request.nextUrl

  const isToolPage = pathname.startsWith("/tools") && !PUBLIC_TOOL_PATHS.includes(pathname)
  const isProtectedApi = PROTECTED_API.some(p => pathname === p || pathname.startsWith(p + "/"))
  if (isToolPage || isProtectedApi) {
    const session = await readSession(request.cookies.get(SESSION_COOKIE)?.value)
    if (!session) {
      if (isProtectedApi) return NextResponse.json({ error: "Please sign in again." }, { status: 401 })
      const login = new URL("/tools/login", request.url)
      login.searchParams.set("next", pathname + request.nextUrl.search)
      return NextResponse.redirect(login)
    }
  }

  const headers = new Headers(request.headers)
  headers.set("x-url", request.url)
  headers.set("x-origin", origin)
  headers.set("x-pathname", pathname)
  return NextResponse.next({ request: { headers } })
}
