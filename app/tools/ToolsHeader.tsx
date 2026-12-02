"use client"

import { useEffect, useRef, useState } from "react"
import css from "./audiogram/audiogram.module.css"

export type Me = { id: string; name: string; email: string; role: "admin" | "staff" }

// Shared top bar for every staff page. Plain <a> links (full page loads) so the audiogram
// tool's "unsaved changes" warning can fire when leaving it.
type Section = "dashboard" | "audiogram" | "patients" | "appointments" | "sales" | "stock" | "staff"

export default function ToolsHeader({ active, onMe }: { active: Section; onMe?: (me: Me) => void }) {
  const [me, setMe] = useState<Me | null>(null)
  const onMeRef = useRef(onMe)
  onMeRef.current = onMe

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      const r = await fetch("/api/auth/me").catch(() => null)
      if (!r || cancelled) return
      if (r.status === 401) {
        window.location.href = `/tools/login?next=${encodeURIComponent(location.pathname + location.search)}`
        return
      }
      const d = await r.json().catch(() => null)
      if (d?.staff && !cancelled) {
        setMe(d.staff)
        onMeRef.current?.(d.staff)
      }
    })()
    return () => { cancelled = true }
  }, [])

  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    window.location.href = "/tools/login"
  }

  const link = (key: typeof active, href: string, label: string) => (
    <a href={href} className={`${css.navLink} ${active === key ? css.navOn : ""}`} aria-current={active === key ? "page" : undefined}>
      {label}
    </a>
  )

  return (
    <header className={`${css.topbar} ${css.noPrint}`}>
      <div className={css.topbarInner}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/ralas-logo-mark.png" alt="" className={css.topbarLogo} />
        <div className={css.topbarText}>
          <div className={css.topbarTitle}>Ralas Speech and Hearing Clinic</div>
          <div className={css.topbarSub}>Staff only</div>
        </div>
        <nav className={css.nav}>
          {link("dashboard", "/tools/dashboard", "Dashboard")}
          {link("audiogram", "/tools/audiogram", "Audiogram")}
          {link("patients", "/tools/patients", "Patients")}
          {link("appointments", "/tools/appointments", "Appointments")}
          {link("sales", "/tools/sales", "Sales")}
          {link("stock", "/tools/stock", "Stock")}
          {link("staff", "/tools/staff", me?.role === "admin" ? "Staff" : "Account")}
        </nav>
        <div className={css.user}>
          {me && <span className={css.userName}>{me.name}</span>}
          <button className={css.signOut} onClick={signOut}>Sign out</button>
        </div>
      </div>
    </header>
  )
}
