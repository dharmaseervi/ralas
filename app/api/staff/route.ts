import { NextResponse } from "next/server"
import { query } from "@/lib/records/db"
import { HttpError, errorResponse, hashPassword, passwordProblem, readJson, requireSameOrigin, requireStaff } from "@/lib/records/auth"

export async function GET() {
  try {
    await requireStaff({ admin: true })
    const staff = await query(
      "select id, email, name, role, active, created_at from staff order by active desc, name",
    )
    return NextResponse.json({ staff })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    await requireStaff({ admin: true })
    const body = await readJson(request, 2_000)
    const name = String(body.name ?? "").trim()
    const email = String(body.email ?? "").trim().toLowerCase()
    const role = body.role === "admin" ? "admin" : "staff"
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, "Enter a name and a valid email.")
    const problem = passwordProblem(body.password)
    if (problem) throw new HttpError(400, problem)
    const [exists] = await query("select 1 from staff where email = $1", [email])
    if (exists) throw new HttpError(409, "Someone already has that email.")
    await query("insert into staff (email, name, password_hash, role) values ($1, $2, $3, $4)", [
      email, name, await hashPassword(body.password as string), role,
    ])
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
