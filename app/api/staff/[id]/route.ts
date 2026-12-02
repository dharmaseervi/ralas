import { NextResponse } from "next/server"
import { query, transaction } from "@/lib/records/db"
import { HttpError, errorResponse, hashPassword, passwordProblem, readJson, requireSameOrigin, requireStaff } from "@/lib/records/auth"

// Admin edits another account: switch on/off, change role, or set a new password.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request)
    const me = await requireStaff({ admin: true })
    const { id } = await params
    const body = await readJson(request, 2_000)

    await transaction(async c => {
      const { rows } = await c.query<{ role: string; active: boolean }>("select role, active from staff where id = $1 for update", [id])
      const target = rows[0]
      if (!target) throw new HttpError(404, "Staff member not found.")

      const active = typeof body.active === "boolean" ? body.active : target.active
      const role = body.role === "admin" || body.role === "staff" ? body.role : target.role
      if (id === me.id && (!active || role !== "admin")) {
        throw new HttpError(400, "You can't switch off or demote your own account.")
      }
      if (target.role === "admin" && target.active && (!active || role !== "admin")) {
        const { rows: admins } = await c.query<{ n: number }>("select count(*)::int as n from staff where role = 'admin' and active")
        if (admins[0].n <= 1) throw new HttpError(400, "The clinic needs at least one active admin.")
      }

      await c.query("update staff set active = $2, role = $3 where id = $1", [id, active, role])
      if (body.password !== undefined) {
        const problem = passwordProblem(body.password)
        if (problem) throw new HttpError(400, problem)
        // Bumping password_changed_at signs that person out everywhere.
        await c.query("update staff set password_hash = $2, password_changed_at = now() where id = $1", [
          id, await hashPassword(body.password as string),
        ])
      }
    })
    const [staff] = await query("select id, email, name, role, active, created_at from staff where id = $1", [id])
    return NextResponse.json({ staff })
  } catch (e) {
    return errorResponse(e)
  }
}
