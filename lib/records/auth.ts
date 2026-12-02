import { randomBytes, scrypt as scryptCb, timingSafeEqual } from "node:crypto"
import { promisify } from "node:util"
import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { query } from "./db"
import { SESSION_COOKIE, readSession } from "./session"

const scrypt = promisify(scryptCb) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>
const N = 16384, R = 8, P = 1, KEYLEN = 64

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, KEYLEN, { N, r: R, p: P })
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${key.toString("base64")}`
}

export async function verifyPassword(password: string, stored: string) {
  const [alg, n, r, p, salt, hash] = stored.split("$")
  if (alg !== "scrypt" || !salt || !hash) return false
  const expected = Buffer.from(hash, "base64")
  const key = await scrypt(password, Buffer.from(salt, "base64"), expected.length, { N: +n, r: +r, p: +p })
  return key.length === expected.length && timingSafeEqual(key, expected)
}

// Same cost as a real check, so an unknown email takes as long as a wrong password.
const DUMMY_HASH = "scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$" + Buffer.alloc(64).toString("base64")
export const burnPasswordCheck = (password: string) => verifyPassword(password, DUMMY_HASH)

export const passwordProblem = (password: unknown) =>
  typeof password !== "string" || password.length < 8 ? "Password must be at least 8 characters." : null

export type Staff = { id: string; email: string; name: string; role: "admin" | "staff" }

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

// The cookie alone is not trusted: the account must still exist, be active, and not have
// changed its password since the session was issued.
export async function requireStaff(opts: { admin?: boolean } = {}): Promise<Staff> {
  const session = await readSession((await cookies()).get(SESSION_COOKIE)?.value)
  if (!session) throw new HttpError(401, "Please sign in again.")
  const rows = await query<Staff & { active: boolean; ver: number }>(
    `select id, email, name, role, active, floor(extract(epoch from password_changed_at))::int as ver
       from staff where id = $1`,
    [session.sub],
  )
  const staff = rows[0]
  if (!staff || !staff.active || staff.ver !== session.ver) throw new HttpError(401, "Please sign in again.")
  if (opts.admin && staff.role !== "admin") throw new HttpError(403, "Only an admin can do this.")
  return { id: staff.id, email: staff.email, name: staff.name, role: staff.role }
}

// Blocks cross-site form posts that would otherwise ride on the session cookie.
export function requireSameOrigin(request: Request) {
  const origin = request.headers.get("origin")
  if (!origin) return
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host")
  if (!host || new URL(origin).host !== host) throw new HttpError(403, "Request blocked.")
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status })
  const msg = e instanceof Error ? e.message : ""
  if (msg.includes("DATABASE_URL")) {
    return NextResponse.json({ error: "The records database isn't connected yet (DATABASE_URL missing)." }, { status: 503 })
  }
  if (msg.includes("AUTH_SECRET")) {
    return NextResponse.json({ error: "Sign-in isn't set up on the server yet (AUTH_SECRET missing)." }, { status: 503 })
  }
  console.error(e)
  return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 })
}

export async function readJson(request: Request, maxBytes = 300_000) {
  const text = await request.text()
  if (text.length > maxBytes) throw new HttpError(413, "That record is too large to save.")
  try {
    return JSON.parse(text) as Record<string, unknown>
  } catch {
    throw new HttpError(400, "Invalid request.")
  }
}
