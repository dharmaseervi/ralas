"use client"

import { useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import css from "../audiogram/audiogram.module.css"

// Only same-site paths under /tools are allowed as the post-login destination.
const safeNext = (next: string | null) => (next && next.startsWith("/tools/") && !next.startsWith("//") ? next : "/tools/dashboard")

export default function LoginForm() {
  const params = useSearchParams()
  const [mode, setMode] = useState<"loading" | "login" | "setup">("loading")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    fetch("/api/auth/setup")
      .then(r => r.json())
      .then(d => {
        if (d.error) setError(d.error)
        setMode(d.needed ? "setup" : "login")
      })
      .catch(() => setMode("login"))
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError("")
    try {
      const r = await fetch(mode === "setup" ? "/api/auth/setup" : "/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "setup" ? { name, email, password } : { email, password }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) {
        setError(d.error ?? "Could not sign in.")
        return
      }
      window.location.href = safeNext(params.get("next"))
    } catch {
      setError("No connection. Check the internet and try again.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={css.root}>
      <main className={css.authWrap}>
        <form className={css.authCard} onSubmit={submit}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ralas-logo-mark.png" alt="" className={css.authLogo} />
          <h1 className={css.authTitle}>{mode === "setup" ? "Create the admin account" : "Staff sign in"}</h1>
          <p className={css.authSub}>
            {mode === "setup"
              ? "First-time setup. This account can add other staff and manage records."
              : "Ralas Speech and Hearing Clinic — patient records and audiogram reports."}
          </p>

          {mode === "setup" && (
            <label className={css.field}>
              <span className={css.label}>Your name</span>
              <input className={css.input} value={name} onChange={e => setName(e.target.value)} autoComplete="name" required />
            </label>
          )}
          <label className={css.field}>
            <span className={css.label}>Email</span>
            <input className={css.input} type="email" value={email} onChange={e => setEmail(e.target.value)} autoComplete="username" required autoCapitalize="none" />
          </label>
          <label className={css.field}>
            <span className={css.label}>{mode === "setup" ? "Choose a password" : "Password"}</span>
            <input
              className={css.input}
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              autoComplete={mode === "setup" ? "new-password" : "current-password"}
              minLength={mode === "setup" ? 8 : undefined}
              required
            />
          </label>
          {mode === "setup" && <p className={css.note} style={{ margin: 0 }}>At least 8 characters.</p>}

          {error && <p className={`${css.check} ${css.checkerror}`} role="alert" style={{ margin: 0 }}>{error}</p>}

          <button className={`${css.btn} ${css.btnPrimary}`} type="submit" disabled={busy || mode === "loading"} style={{ justifyContent: "center", padding: "11px 14px" }}>
            {busy ? "Please wait…" : mode === "setup" ? "Create account and sign in" : "Sign in"}
          </button>
          {mode === "login" && <p className={css.note} style={{ margin: 0, textAlign: "center" }}>Forgot your password? Ask the clinic admin to reset it.</p>}
        </form>
      </main>
    </div>
  )
}
