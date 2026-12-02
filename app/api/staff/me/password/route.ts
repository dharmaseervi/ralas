import { NextResponse } from "next/server"
import { query } from "@/lib/records/db"
import { HttpError, errorResponse, hashPassword, passwordProblem, readJson, requireSameOrigin, requireStaff, verifyPassword } from "@/lib/records/auth"
import { sessionCookie, signSession } from "@/lib/records/session"

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const me = await requireStaff()
    const body = await readJson(request, 2_000)
    const [row] = await query<{ password_hash: string }>("select password_hash from staff where id = $1", [me.id])
    if (!(await verifyPassword(String(body.current ?? ""), row.password_hash))) {
      throw new HttpError(400, "Your current password is incorrect.")
    }
    const problem = passwordProblem(body.next)
    if (problem) throw new HttpError(400, problem)
    const [updated] = await query<{ ver: number }>(
      `update staff set password_hash = $2, password_changed_at = now() where id = $1
       returning floor(extract(epoch from password_changed_at))::int as ver`,
      [me.id, await hashPassword(body.next as string)],
    )
    // Other devices are signed out; this one gets a fresh session.
    const res = NextResponse.json({ ok: true })
    res.cookies.set(sessionCookie(await signSession({ sub: me.id, name: me.name, role: me.role, ver: updated.ver })))
    return res
  } catch (e) {
    return errorResponse(e)
  }
}
