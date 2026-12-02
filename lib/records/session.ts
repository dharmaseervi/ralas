import { SignJWT, jwtVerify } from "jose"

// Kept free of database imports so the route guard (proxy.ts) can use it cheaply.

export const SESSION_COOKIE = "ralas_staff"
export const SESSION_HOURS = 12

export type Session = { sub: string; name: string; role: "admin" | "staff"; ver: number }

function secret() {
  const s = process.env.AUTH_SECRET
  if (!s || s.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 characters")
  return new TextEncoder().encode(s)
}

export async function signSession(session: Session) {
  return new SignJWT({ name: session.name, role: session.role, ver: session.ver })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secret())
}

export async function readSession(token: string | undefined): Promise<Session | null> {
  if (!token) return null
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] })
    if (typeof payload.sub !== "string") return null
    return {
      sub: payload.sub,
      name: String(payload.name ?? ""),
      role: payload.role === "admin" ? "admin" : "staff",
      ver: Number(payload.ver ?? 0),
    }
  } catch {
    return null
  }
}

export const sessionCookie = (token: string) => ({
  name: SESSION_COOKIE,
  value: token,
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_HOURS * 3600,
})
