"use client"

import { useCallback, useEffect, useState } from "react"
import ToolsHeader, { type Me } from "../ToolsHeader"
import SignaturePad from "./SignaturePad"
import css from "../audiogram/audiogram.module.css"

type StaffRow = { id: string; email: string; name: string; role: "admin" | "staff"; active: boolean }

async function api(url: string, method: string, body?: unknown) {
  const r = await fetch(url, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  })
  const d = await r.json().catch(() => ({}))
  if (r.status === 401) window.location.href = "/tools/login?next=/tools/staff"
  if (!r.ok) throw new Error(d.error ?? "Something went wrong.")
  return d
}

export default function StaffPage() {
  const [me, setMe] = useState<Me | null>(null)
  const [staff, setStaff] = useState<StaffRow[]>([])
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    try {
      setStaff((await api("/api/staff", "GET")).staff)
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
    }
  }, [])

  const notify = useCallback((ok: boolean, text: string) => setMsg({ ok, text }), [])

  const onMe = useCallback((m: Me) => {
    setMe(m)
    if (m.role === "admin") load()
  }, [load])

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setMsg(null)
    try {
      await fn()
      setMsg({ ok: true, text: ok })
      if (me?.role === "admin") await load()
      return true
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message })
      return false
    }
  }

  return (
    <div className={css.root}>
      <ToolsHeader active="staff" onMe={onMe} />
      <main className={css.main} style={{ maxWidth: 860 }}>
        <div className={css.pageHead}>
          <h1 className={css.pageTitle}>{me?.role === "admin" ? "Staff" : "My account"}</h1>
        </div>

        {msg && (
          <p className={`${css.check} ${msg.ok ? css.checkinfo : css.checkerror}`} role="status" style={{ margin: 0 }}>{msg.text}</p>
        )}

        {me && <MyProfile onDone={notify} />}
        {me && <MyPassword onDone={notify} />}

        {me?.role === "admin" && (
          <>
            <AddStaff onAdd={b => run(() => api("/api/staff", "POST", b), `${b.name} can now sign in with ${b.email}.`)} />
            <section className={css.card}>
              <div className={css.cardHead}>
                <span className={css.cardTitle}>Staff accounts</span>
                <span className={css.cardHint}>Every active account can see and save all patient records</span>
              </div>
              <div className={css.list}>
                {staff.map(s => (
                  <StaffItem
                    key={s.id}
                    s={s}
                    self={s.id === me.id}
                    onChange={(patch, ok) => run(() => api(`/api/staff/${s.id}`, "PATCH", patch), ok)}
                  />
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  )
}

function MyProfile({ onDone }: { onDone: (ok: boolean, text: string) => void }) {
  const [rci, setRci] = useState("")
  const [signature, setSignature] = useState("")
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    api("/api/staff/me", "GET")
      .then(d => { setRci(d.profile.rci_reg ?? ""); setSignature(d.profile.signature ?? ""); setLoaded(true) })
      .catch(e => onDone(false, (e as Error).message))
  }, [onDone])

  const saveRci = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      await api("/api/staff/me", "PATCH", { rci_reg: rci })
      onDone(true, "RCI registration number saved.")
    } catch (err) {
      onDone(false, (err as Error).message)
    }
  }

  const saveSignature = async (dataUrl: string) => {
    try {
      const d = await api("/api/staff/me", "PATCH", { signature: dataUrl })
      setSignature(d.profile.signature)
      onDone(true, dataUrl ? "Signature saved. It will print on reports you sign." : "Signature removed.")
    } catch (err) {
      onDone(false, (err as Error).message)
    }
  }

  if (!loaded) return null
  return (
    <section className={css.card}>
      <div className={css.cardHead}>
        <span className={css.cardTitle}>My signature for reports</span>
        <span className={css.cardHint}>Printed with your name and RCI number on reports you sign</span>
      </div>
      <div className={css.cardBody}>
        <SignaturePad value={signature} onSave={saveSignature} />
        <form onSubmit={saveRci} style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}>
          <label className={css.field} style={{ flex: "0 1 260px" }}>
            <span className={css.label}>RCI registration number</span>
            <input className={css.input} value={rci} onChange={e => setRci(e.target.value)} placeholder="e.g. A12345" autoComplete="off" />
          </label>
          <button className={css.btn}>Save RCI number</button>
        </form>
      </div>
    </section>
  )
}

function MyPassword({ onDone }: { onDone: (ok: boolean, text: string) => void }) {
  const [current, setCurrent] = useState("")
  const [next, setNext] = useState("")
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await api("/api/staff/me/password", "POST", { current, next })
      setCurrent("")
      setNext("")
      onDone(true, "Password changed. Other devices have been signed out.")
    } catch (err) {
      onDone(false, (err as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className={css.card}>
      <div className={css.cardHead}><span className={css.cardTitle}>Change my password</span></div>
      <form className={css.cardBody} onSubmit={submit}>
        <div className={css.grid}>
          <label className={`${css.field} ${css.span2}`}>
            <span className={css.label}>Current password</span>
            <input className={css.input} type="password" value={current} onChange={e => setCurrent(e.target.value)} autoComplete="current-password" required />
          </label>
          <label className={`${css.field} ${css.span2}`}>
            <span className={css.label}>New password (8+ characters)</span>
            <input className={css.input} type="password" value={next} onChange={e => setNext(e.target.value)} autoComplete="new-password" minLength={8} required />
          </label>
        </div>
        <div><button className={css.btn} disabled={busy}>{busy ? "Saving…" : "Change password"}</button></div>
      </form>
    </section>
  )
}

function AddStaff({ onAdd }: { onAdd: (b: { name: string; email: string; password: string; role: string }) => Promise<boolean> }) {
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState("staff")
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    if (await onAdd({ name, email, password, role })) {
      setName("")
      setEmail("")
      setPassword("")
      setRole("staff")
    }
    setBusy(false)
  }
  return (
    <section className={css.card}>
      <div className={css.cardHead}>
        <span className={css.cardTitle}>Add a staff member</span>
        <span className={css.cardHint}>Give them this password; they can change it under My account</span>
      </div>
      <form className={css.cardBody} onSubmit={submit}>
        <div className={css.grid}>
          <label className={css.field}>
            <span className={css.label}>Name</span>
            <input className={css.input} value={name} onChange={e => setName(e.target.value)} required autoComplete="off" />
          </label>
          <label className={css.field}>
            <span className={css.label}>Email</span>
            <input className={css.input} type="email" value={email} onChange={e => setEmail(e.target.value)} required autoComplete="off" autoCapitalize="none" />
          </label>
          <label className={css.field}>
            <span className={css.label}>Starting password</span>
            <input className={css.input} value={password} onChange={e => setPassword(e.target.value)} minLength={8} required autoComplete="new-password" />
          </label>
          <label className={css.field}>
            <span className={css.label}>Role</span>
            <select className={css.input} value={role} onChange={e => setRole(e.target.value)}>
              <option value="staff">Staff</option>
              <option value="admin">Admin</option>
            </select>
          </label>
        </div>
        <div><button className={`${css.btn} ${css.btnPrimary}`} disabled={busy}>{busy ? "Adding…" : "Add staff member"}</button></div>
      </form>
    </section>
  )
}

function StaffItem({ s, self, onChange }: { s: StaffRow; self: boolean; onChange: (patch: object, ok: string) => Promise<boolean> }) {
  const [resetting, setResetting] = useState(false)
  const [pw, setPw] = useState("")
  return (
    <div className={css.listRow}>
      <div className={css.rowMain}>
        {s.name} {self && <span className={css.muted}>(you)</span>}
        <div className={css.muted} style={{ fontWeight: 400 }}>{s.email}</div>
      </div>
      <div className={css.hideNarrow}><span className={css.badge}>{s.role === "admin" ? "Admin" : "Staff"}</span></div>
      <div className={css.hideNarrow}><span className={`${css.badge} ${s.active ? "" : css.badgeOff}`}>{s.active ? "Active" : "Switched off"}</span></div>
      <div className={css.rowActions}>
        {resetting ? (
          <form
            style={{ display: "flex", gap: 6 }}
            onSubmit={async e => {
              e.preventDefault()
              if (await onChange({ password: pw }, `New password set for ${s.name}. They have been signed out.`)) {
                setResetting(false)
                setPw("")
              }
            }}
          >
            <input className={css.input} style={{ width: 160, padding: "6px 9px" }} placeholder="New password" value={pw} onChange={e => setPw(e.target.value)} minLength={8} required autoComplete="new-password" />
            <button className={css.btn}>Set</button>
            <button type="button" className={css.btn} onClick={() => setResetting(false)}>Cancel</button>
          </form>
        ) : (
          <>
            <button className={css.btn} onClick={() => setResetting(true)}>Reset password</button>
            {!self && (
              <button className={css.btn} onClick={() => onChange({ role: s.role === "admin" ? "staff" : "admin" }, `${s.name} is now ${s.role === "admin" ? "staff" : "an admin"}.`)}>
                {s.role === "admin" ? "Make staff" : "Make admin"}
              </button>
            )}
            {!self && (
              <button className={`${css.btn} ${s.active ? css.btnDanger : ""}`} onClick={() => onChange({ active: !s.active }, s.active ? `${s.name} can no longer sign in.` : `${s.name} can sign in again.`)}>
                {s.active ? "Switch off" : "Switch on"}
              </button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
