"use client"

import { useCallback, useEffect, useState } from "react"
import ToolsHeader from "../ToolsHeader"
import css from "../audiogram/audiogram.module.css"
import { showDate } from "../patients/format"

export type Appt = {
  id: string; patient_id: string | null; name: string; phone: string; purpose: string; status: string
  notes: string; source: "staff" | "website"; day: string; time: string; op_no: string | null
}
type Patient = { id: string; name: string; phone: string; op_no: string }

export const STATUS_LABEL: Record<string, string> = {
  requested: "Requested", booked: "Booked", arrived: "Arrived", done: "Done", cancelled: "Cancelled", no_show: "No-show",
}
const PURPOSES = ["Hearing test", "Hearing aid trial", "Hearing aid fitting", "Hearing aid follow-up / service", "Review", "Speech therapy", "Tinnitus consultation", "Consultation"]

const todayIST = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())
const shiftDay = (d: string, n: number) => {
  const x = new Date(`${d}T12:00:00Z`)
  x.setUTCDate(x.getUTCDate() + n)
  return x.toISOString().slice(0, 10)
}
export const time12 = (t: string) => {
  const [h, m] = t.split(":").map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
}
const weekday = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })

export default function AppointmentsPage() {
  const [day, setDay] = useState(todayIST())
  const [list, setList] = useState<Appt[] | null>(null)
  const [requests, setRequests] = useState<Appt[]>([])
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([fetch(`/api/appointments?date=${day}`), fetch("/api/appointments?requests=1")])
    if (a.status === 401) { window.location.href = "/tools/login?next=/tools/appointments"; return }
    const da = await a.json().catch(() => ({})), db = await b.json().catch(() => ({}))
    if (!a.ok) { setMsg({ ok: false, text: da.error ?? "Could not load appointments." }); return }
    setList(da.appointments)
    setRequests(db.appointments ?? [])
  }, [day])

  useEffect(() => { load() }, [load])

  const patch = async (id: string, body: object, ok?: string) => {
    const r = await fetch(`/api/appointments/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) setMsg({ ok: false, text: d.error ?? "Could not update." })
    else if (ok) setMsg({ ok: true, text: ok })
    await load()
  }

  return (
    <div className={css.root}>
      <ToolsHeader active="appointments" />
      <main className={css.main}>
        <div className={css.pageHead}>
          <h1 className={css.pageTitle}>Appointments</h1>
          <button className={css.btn} onClick={() => setDay(d => shiftDay(d, -1))} aria-label="Previous day">←</button>
          <input className={css.input} style={{ width: 170 }} type="date" value={day} onChange={e => setDay(e.target.value || todayIST())} aria-label="Day" />
          <button className={css.btn} onClick={() => setDay(d => shiftDay(d, 1))} aria-label="Next day">→</button>
          <button className={css.btn} onClick={() => setDay(todayIST())} disabled={day === todayIST()}>Today</button>
        </div>

        {msg && <p className={`${css.check} ${msg.ok ? css.checkinfo : css.checkerror}`} role="status" style={{ margin: 0 }}>{msg.text}</p>}

        {requests.length > 0 && (
          <section className={css.card} style={{ borderColor: "#f1d58f" }}>
            <div className={css.cardHead} style={{ background: "var(--warn-bg)" }}>
              <span className={css.cardTitle}>Website requests to confirm</span>
              <span className={css.cardHint}>Call the patient, then confirm or cancel</span>
            </div>
            <div className={css.list}>
              {requests.map(a => <ApptRow key={a.id} a={a} showDay onPatch={patch} />)}
            </div>
          </section>
        )}

        <section className={css.card}>
          <div className={css.cardHead}>
            <span className={css.cardTitle}>{day === todayIST() ? "Today" : weekday(day)} · {showDate(day)}</span>
            {list && <span className={css.cardHint}>{list.filter(a => a.status !== "cancelled").length} booked</span>}
          </div>
          <div className={css.list}>
            {list === null && <div className={css.empty2}>Loading…</div>}
            {list?.length === 0 && <div className={css.empty2}>No appointments on this day.</div>}
            {list?.map(a => <ApptRow key={a.id} a={a} onPatch={patch} />)}
          </div>
        </section>

        <BookForm day={day} onBooked={async (text, d) => { setMsg({ ok: true, text }); setDay(d); await load() }} onError={text => setMsg({ ok: false, text })} />
      </main>
    </div>
  )
}

function ApptRow({ a, showDay, onPatch }: { a: Appt; showDay?: boolean; onPatch: (id: string, body: object, ok?: string) => Promise<void> }) {
  const [moving, setMoving] = useState(false)
  const [date, setDate] = useState(a.day)
  const [time, setTime] = useState(a.time)
  const startAudiogram = a.patient_id
    ? `/tools/audiogram?patient=${a.patient_id}`
    : `/tools/audiogram?new=1&name=${encodeURIComponent(a.name)}&phone=${encodeURIComponent(a.phone)}`
  const dim = a.status === "cancelled" || a.status === "no_show"
  return (
    <div className={css.listRow} style={{ gridTemplateColumns: "88px minmax(0, 2fr) minmax(0, 1.4fr) auto", opacity: dim ? 0.6 : 1 }}>
      <div style={{ fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
        {time12(a.time)}
        {showDay && <div className={css.muted} style={{ fontWeight: 400 }}>{showDate(a.day)}</div>}
      </div>
      <div className={css.rowMain}>
        {a.patient_id ? <a href={`/tools/patients/${a.patient_id}`} style={{ color: "inherit" }}>{a.name}</a> : a.name}
        {a.source === "website" && <span className={css.badgeWarn} style={{ marginLeft: 6 }}>Website</span>}
        <div className={css.muted} style={{ fontWeight: 400 }}>
          {[a.op_no && `OP ${a.op_no}`, a.phone, a.purpose].filter(Boolean).join(" · ")}
        </div>
        {a.notes && <div className={css.muted} style={{ fontWeight: 400, whiteSpace: "pre-wrap" }}>{a.notes}</div>}
      </div>
      <div className={css.hideNarrow}>
        <select className={css.input} style={{ paddingTop: 6, paddingBottom: 6, minHeight: 0 }} value={a.status} onChange={e => onPatch(a.id, { status: e.target.value })} aria-label="Status">
          {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
      </div>
      <div className={css.rowActions}>
        {moving ? (
          <form style={{ display: "flex", flexWrap: "wrap", gap: 6 }} onSubmit={async e => { e.preventDefault(); setMoving(false); await onPatch(a.id, { date, time }, "Appointment moved.") }}>
            <input className={css.input} style={{ width: 150, padding: "6px 8px" }} type="date" value={date} onChange={e => setDate(e.target.value)} required />
            <input className={css.input} style={{ width: 110, padding: "6px 8px" }} type="time" step={900} value={time} onChange={e => setTime(e.target.value)} required />
            <button className={css.btn}>Save</button>
            <button type="button" className={css.btn} onClick={() => setMoving(false)}>Cancel</button>
          </form>
        ) : (
          <>
            {a.status === "requested" && <button className={`${css.btn} ${css.btnPrimary}`} onClick={() => onPatch(a.id, { status: "booked" }, "Appointment confirmed.")}>Confirm</button>}
            {a.status === "booked" && <button className={css.btn} onClick={() => onPatch(a.id, { status: "arrived" })}>Arrived</button>}
            {(a.status === "arrived" || a.status === "booked") && <a className={`${css.btn} ${css.btnPrimary}`} href={startAudiogram} style={{ textDecoration: "none" }}>Audiogram</a>}
            {a.status === "arrived" && <button className={css.btn} onClick={() => onPatch(a.id, { status: "done" })}>Done</button>}
            {!dim && a.status !== "done" && <button className={css.btn} onClick={() => setMoving(true)}>Move</button>}
          </>
        )}
      </div>
    </div>
  )
}

function BookForm({ day, onBooked, onError }: { day: string; onBooked: (text: string, day: string) => Promise<void>; onError: (text: string) => void }) {
  const [patient, setPatient] = useState<Patient | null>(null)
  const [search, setSearch] = useState("")
  const [results, setResults] = useState<Patient[]>([])
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [date, setDate] = useState(day)
  const [time, setTime] = useState("10:00")
  const [purpose, setPurpose] = useState(PURPOSES[0])
  const [notes, setNotes] = useState("")
  const [busy, setBusy] = useState(false)

  useEffect(() => { setDate(day) }, [day])
  useEffect(() => {
    if (patient || search.trim().length < 2) { setResults([]); return }
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      fetch(`/api/records/patients?q=${encodeURIComponent(search)}`, { signal: ctrl.signal })
        .then(r => r.json()).then(d => setResults((d.patients ?? []).slice(0, 6))).catch(() => {})
    }, 250)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [search, patient])

  // ?patient=<id> (from a patient's page) preselects that patient.
  useEffect(() => {
    const pid = new URLSearchParams(window.location.search).get("patient")
    if (pid) fetch(`/api/records/patients/${pid}`).then(r => r.json()).then(d => { if (d.patient) setPatient(d.patient) }).catch(() => {})
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await fetch("/api/appointments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId: patient?.id ?? null, name, phone, date, time, purpose, notes }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(d.error ?? "Could not book.")
      await onBooked(`Booked ${patient?.name ?? name} on ${showDate(date)} at ${time12(time)}.`, date)
      setPatient(null); setName(""); setPhone(""); setNotes(""); setSearch("")
    } catch (err) {
      onError((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={css.card} id="book">
      <div className={css.cardHead}><span className={css.cardTitle}>Book an appointment</span></div>
      <form className={css.cardBody} onSubmit={submit}>
        {patient ? (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <div style={{ flex: 1 }}><b>{patient.name}</b><div className={css.muted}>{[patient.op_no && `OP ${patient.op_no}`, patient.phone].filter(Boolean).join(" · ")}</div></div>
            <button type="button" className={css.btn} onClick={() => setPatient(null)}>Change</button>
          </div>
        ) : (
          <>
            <label className={css.field}>
              <span className={css.label}>Saved patient</span>
              <input className={css.input} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search name, OP No. or phone" autoComplete="off" />
            </label>
            {results.length > 0 && (
              <div className={css.list} style={{ border: "1px solid var(--border)", borderRadius: 10 }}>
                {results.map(p => (
                  <button key={p.id} type="button" className={css.listRow} style={{ background: "none", border: 0, borderBottom: "1px solid var(--border)", textAlign: "left", cursor: "pointer", font: "inherit", gridTemplateColumns: "1fr auto" }} onClick={() => { setPatient(p); setSearch("") }}>
                    <span className={css.rowMain}>{p.name}</span>
                    <span className={css.muted}>{[p.op_no && `OP ${p.op_no}`, p.phone].filter(Boolean).join(" · ")}</span>
                  </button>
                ))}
              </div>
            )}
            <div className={css.grid}>
              <label className={`${css.field} ${css.span2}`}>
                <span className={css.label}>Or new patient name</span>
                <input className={css.input} value={name} onChange={e => setName(e.target.value)} autoComplete="off" />
              </label>
              <label className={`${css.field} ${css.span2}`}>
                <span className={css.label}>Phone</span>
                <input className={css.input} type="tel" value={phone} onChange={e => setPhone(e.target.value)} autoComplete="off" />
              </label>
            </div>
          </>
        )}
        <div className={css.grid}>
          <label className={css.field}>
            <span className={css.label}>Date</span>
            <input className={css.input} type="date" value={date} onChange={e => setDate(e.target.value)} required />
          </label>
          <label className={css.field}>
            <span className={css.label}>Time</span>
            <input className={css.input} type="time" step={900} value={time} onChange={e => setTime(e.target.value)} required />
          </label>
          <label className={`${css.field} ${css.span2}`}>
            <span className={css.label}>Purpose</span>
            <select className={css.input} value={purpose} onChange={e => setPurpose(e.target.value)}>
              {PURPOSES.map(p => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label className={`${css.field} ${css.span4}`}>
            <span className={css.label}>Notes</span>
            <input className={css.input} value={notes} onChange={e => setNotes(e.target.value)} autoComplete="off" />
          </label>
        </div>
        <div><button className={`${css.btn} ${css.btnPrimary}`} disabled={busy}>{busy ? "Booking…" : "Book appointment"}</button></div>
      </form>
    </section>
  )
}
