import { NextResponse } from "next/server"
import { query, transaction } from "@/lib/records/db"
import { HttpError, errorResponse, hashPassword, passwordProblem, readJson, requireSameOrigin } from "@/lib/records/auth"
import { sessionCookie, signSession } from "@/lib/records/session"

// First-run only: creates the first admin while the staff table is empty, then never again.

export async function GET() {
  try {
    const [{ n }] = await query<{ n: number }>("select count(*)::int as n from staff")
    return NextResponse.json({ needed: n === 0 })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const body = await readJson(request, 2_000)
    const name = String(body.name ?? "").trim()
    const email = String(body.email ?? "").trim().toLowerCase()
    const password = body.password
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, "Enter your name and a valid email.")
    const problem = passwordProblem(password)
    if (problem) throw new HttpError(400, problem)
    const hash = await hashPassword(password as string)

    const admin = await transaction(async c => {
      // The lock makes two simultaneous first-run requests unable to both create an admin.
      await c.query("lock table staff in exclusive mode")
      const { rows } = await c.query<{ id: string; ver: number }>(
        `insert into staff (email, name, password_hash, role)
         select $1, $2, $3, 'admin' where not exists (select 1 from staff)
         returning id, floor(extract(epoch from password_changed_at))::int as ver`,
        [email, name, hash],
      )
      return rows[0]
    })
    if (!admin) throw new HttpError(409, "Setup is already done. Sign in instead.")

    const token = await signSession({ sub: admin.id, name, role: "admin", ver: admin.ver })
    const res = NextResponse.json({ ok: true })
    res.cookies.set(sessionCookie(token))
    return res
  } catch (e) {
    return errorResponse(e)
  }
}
