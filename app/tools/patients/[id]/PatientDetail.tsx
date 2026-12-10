"use client"

import { useCallback, useEffect, useState } from "react"
import ToolsHeader, { type Me } from "../../ToolsHeader"
import css from "../../audiogram/audiogram.module.css"
import { type AudioMap, EAR_NAME, EARS, degree, formatPTA, ptaFor } from "../../audiogram/clinical"
import { ageSex, receiptNo, rupees, showDate } from "../format"
import { type Item, itemTitle } from "../../sales/catalog"
import { type Appt, STATUS_LABEL, time12 } from "../../appointments/AppointmentsPage"

type BillRow = { id: string; bill_no: number; bill_date: string; items: Item[]; total: number; paid: number; cancelled: boolean }

type Patient = { id: string; op_no: string; name: string; age: string; sex: string; phone: string; address: string; created_at: string }
type Visit = {
  id: string
  visit_date: string | null
  created_at: string
  updated_at: string
  created_by_name: string | null
  updated_by_name: string | null
  data: { audio?: AudioMap; diagR?: string; diagL?: string; ptaR?: string; ptaL?: string; complaint?: string }
}

export default function PatientDetail({ id }: { id: string }) {
  const [me, setMe] = useState<Me | null>(null)
  const [patient, setPatient] = useState<Patient | null>(null)
  const [visits, setVisits] = useState<Visit[]>([])
  const [error, setError] = useState("")
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)
  const [bills, setBills] = useState<BillRow[]>([])
  const [appts, setAppts] = useState<Appt[]>([])

  const load = useCallback(async () => {
    const r = await fetch(`/api/records/patients/${id}`)
    if (r.status === 401) {
      window.location.href = `/tools/login?next=/tools/patients/${id}`
      return
    }
    const d = await r.json().catch(() => ({}))
    if (!r.ok) {
      setError(d.error ?? "Could not load this patient.")
      return
    }
    setPatient(d.patient)
    setVisits(d.visits)
    const [b, a] = await Promise.all([
      fetch(`/api/bills?patient=${id}`).then(x => x.json()).catch(() => ({})),
      fetch(`/api/appointments?patient=${id}`).then(x => x.json()).catch(() => ({})),
    ])
    setBills(b.bills ?? [])
    setAppts(a.appointments ?? [])
  }, [id])

  useEffect(() => { load() }, [load])

  const remove = async (visitId: string) => {
    const r = await fetch(`/api/records/visits/${visitId}`, { method: "DELETE" })
    const d = await r.json().catch(() => ({}))
    setConfirmDelete(null)
    if (!r.ok) {
      setError(d.error ?? "Could not delete the visit.")
      return
    }
    // Deleting the last visit removes a patient who has nothing else on file.
    if (visits.length === 1 && bills.length === 0 && appts.length === 0) window.location.href = "/tools/patients"
    else load()
  }

  return (
    <div className={css.root}>
      <ToolsHeader active="patients" onMe={setMe} />
      <main className={css.main}>
        <div className={css.pageHead}>
          <a href="/tools/patients" className={css.btn} style={{ textDecoration: "none" }}>← All patients</a>
          <div style={{ flex: 1 }} />
          {patient && (
            <>
              <a href={`/tools/appointments?patient=${patient.id}#book`} className={css.btn} style={{ textDecoration: "none" }}>Book appointment</a>
              <a href={`/tools/sales/new?patient=${patient.id}`} className={css.btn} style={{ textDecoration: "none" }}>New receipt</a>
              <a href={`/tools/audiogram?patient=${patient.id}`} className={`${css.btn} ${css.btnPrimary}`} style={{ textDecoration: "none" }}>
                New visit for this patient
              </a>
            </>
          )}
        </div>

        {error && <p className={`${css.check} ${css.checkerror}`} role="alert" style={{ margin: 0 }}>{error}</p>}

        {patient && (
          <section className={css.card}>
            <div className={css.cardHead}>
              <span className={css.cardTitle} style={{ textTransform: "none", letterSpacing: 0, fontSize: 18 }}>{patient.name}</span>
              <span className={css.cardHint}>{patient.op_no ? `OP ${patient.op_no}` : "No OP No."}</span>
            </div>
            <div className={css.cardBody}>
              <div className={css.grid}>
                <Info label="Age / Sex" value={ageSex(patient.age, patient.sex)} />
                <Info label="Phone" value={patient.phone || "—"} />
                <Info label="Address" value={patient.address || "—"} />
                <Info label="First saved" value={showDate(patient.created_at)} />
              </div>
            </div>
          </section>
        )}

        {patient && (
          <section className={css.card}>
            <div className={css.cardHead}>
              <span className={css.cardTitle}>Visits</span>
              <span className={css.cardHint}>Open a visit to view, edit, print or download its report</span>
            </div>
            <div className={css.list}>
              {visits.map(v => (
                <div key={v.id} className={css.listRow} style={{ gridTemplateColumns: "minmax(0, 1.2fr) minmax(0, 2fr) auto" }}>
                  <div className={css.rowMain}>
                    {showDate(v.visit_date ?? v.created_at)}
                    <div className={css.muted} style={{ fontWeight: 400 }}>
                      Saved by {v.updated_by_name ?? v.created_by_name ?? "—"}
                    </div>
                  </div>
                  <div className={css.hideNarrow}>
                    {EARS.map(ear => {
                      const pta = ptaFor(v.data.audio ?? {}, ear, ear === "r" ? v.data.ptaR : v.data.ptaL)
                      const dx = ear === "r" ? v.data.diagR : v.data.diagL
                      return (
                        <div key={ear} className={css.muted}>
                          <b style={{ color: ear === "r" ? "var(--r)" : "var(--l)" }}>{EAR_NAME[ear]}</b>{" "}
                          {pta.status === "ok" ? `PTA ${formatPTA(pta)} · ${degree(pta)}` : "No PTA"}
                          {dx ? ` — ${dx}` : ""}
                        </div>
                      )
                    })}
                  </div>
                  <div className={css.rowActions}>
                    <a href={`/tools/audiogram?visit=${v.id}`} className={`${css.btn} ${css.btnPrimary}`} style={{ textDecoration: "none" }}>Open</a>
                    <a href={`/tools/case-history/${v.id}`} className={css.btn} style={{ textDecoration: "none" }}>Case history</a>
                    {me?.role === "admin" && (confirmDelete === v.id ? (
                      <>
                        <button className={`${css.btn} ${css.btnDanger}`} onClick={() => remove(v.id)}>Delete for good</button>
                        <button className={css.btn} onClick={() => setConfirmDelete(null)}>Keep</button>
                      </>
                    ) : (
                      <button className={css.btn} onClick={() => setConfirmDelete(v.id)}>Delete</button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {patient && (
          <div className={css.twoCol} style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)" }}>
            <section className={css.card}>
              <div className={css.cardHead}><span className={css.cardTitle}>Receipts</span></div>
              <div className={css.list}>
                {bills.length === 0 && <div className={css.empty2}>No receipts yet.</div>}
                {bills.map(b => (
                  <a key={b.id} href={`/tools/sales/${b.id}`} className={css.listRow} style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}>
                    <div className={css.rowMain}>
                      {receiptNo(b.bill_no)} · {showDate(b.bill_date)}
                      <div className={css.muted} style={{ fontWeight: 400 }}>{b.items.map(itemTitle).join(", ")}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <b style={{ textDecoration: b.cancelled ? "line-through" : undefined }}>{rupees(b.total)}</b>
                      <div>{b.cancelled ? <span className={`${css.badge} ${css.badgeOff}`}>Cancelled</span> : b.total > b.paid ? <span className={css.badgeWarn}>{rupees(b.total - b.paid)} due</span> : <span className={css.badge}>Paid</span>}</div>
                    </div>
                  </a>
                ))}
              </div>
            </section>
            <section className={css.card}>
              <div className={css.cardHead}><span className={css.cardTitle}>Appointments</span></div>
              <div className={css.list}>
                {appts.length === 0 && <div className={css.empty2}>No appointments yet.</div>}
                {appts.map(a => (
                  <a key={a.id} href={`/tools/appointments`} className={css.listRow} style={{ gridTemplateColumns: "minmax(0, 1fr) auto" }}>
                    <div className={css.rowMain}>
                      {showDate(a.day)} · {time12(a.time)}
                      <div className={css.muted} style={{ fontWeight: 400 }}>{a.purpose || "—"}</div>
                    </div>
                    <span className={a.status === "requested" ? css.badgeWarn : a.status === "cancelled" || a.status === "no_show" ? `${css.badge} ${css.badgeOff}` : css.badge}>
                      {STATUS_LABEL[a.status] ?? a.status}
                    </span>
                  </a>
                ))}
              </div>
            </section>
          </div>
        )}
      </main>
    </div>
  )
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className={css.field}>
      <span className={css.label}>{label}</span>
      <span style={{ fontSize: 14 }}>{value}</span>
    </div>
  )
}
