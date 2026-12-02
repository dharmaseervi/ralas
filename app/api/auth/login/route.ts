import { NextResponse } from "next/server"
import { query } from "@/lib/records/db"
import { HttpError, burnPasswordCheck, errorResponse, readJson, requireSameOrigin, verifyPassword } from "@/lib/records/auth"
import { sessionCookie, signSession } from "@/lib/records/session"

const WINDOW = "15 minutes"
const MAX_PER_EMAIL = 5
const MAX_PER_IP = 20

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const body = await readJson(request, 2_000)
    const email = String(body.email ?? "").trim().toLowerCase()
    const password = String(body.password ?? "")
    const ip = (request.headers.get("x-forwarded-for") ?? "").split(",")[0].trim()
    if (!email || !password) throw new HttpError(400, "Enter your email and password.")

    const [recent] = await query<{ by_email: number; by_ip: number }>(
      `select count(*) filter (where email = $1)::int as by_email,
              count(*) filter (where ip = $2 and ip <> '')::int as by_ip
         from login_attempts
        where not ok and at > now() - interval '${WINDOW}'`,
      [email, ip],
    )
    if (recent.by_email >= MAX_PER_EMAIL || recent.by_ip >= MAX_PER_IP) {
      throw new HttpError(429, "Too many wrong attempts. Wait 15 minutes and try again.")
    }

    const [staff] = await query<{ id: string; name: string; role: "admin" | "staff"; active: boolean; password_hash: string; ver: number }>(
      `select id, name, role, active, password_hash, floor(extract(epoch from password_changed_at))::int as ver
         from staff where email = $1`,
      [email],
    )
    const ok = staff ? await verifyPassword(password, staff.password_hash) : await burnPasswordCheck(password)
    await query("insert into login_attempts (email, ip, ok) values ($1, $2, $3)", [email, ip, ok && !!staff?.active])

    if (!staff || !ok) throw new HttpError(401, "Email or password is incorrect.")
    if (!staff.active) throw new HttpError(403, "This account has been switched off. Ask the clinic admin.")

    const token = await signSession({ sub: staff.id, name: staff.name, role: staff.role, ver: staff.ver })
    const res = NextResponse.json({ ok: true })
    res.cookies.set(sessionCookie(token))
    return res
  } catch (e) {
    return errorResponse(e)
  }
}
