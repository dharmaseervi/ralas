"use client"

import { useCallback, useEffect, useState } from "react"
import ToolsHeader, { type Me } from "../../ToolsHeader"
import css from "../../audiogram/audiogram.module.css"
import { type AudioMap, EAR_NAME, EARS, calcPTA, degree, formatPTA } from "../../audiogram/clinical"
import { ageSex, showDate } from "../format"

type Patient = { id: string; op_no: string; name: string; age: string; sex: string; phone: string; address: string; created_at: string }
type Visit = {
  id: string
  visit_date: string | null
  created_at: string
  updated_at: string
  created_by_name: string | null
  updated_by_name: string | null
  data: { audio?: AudioMap; diagR?: string; diagL?: string; complaint?: string }
}

export default function PatientDetail({ id }: { id: string }) {
  const [me, setMe] = useState<Me | null>(null)
  const [patient, setPatient] = useState<Patient | null>(null)
  const [visits, setVisits] = useState<Visit[]>([])
  const [error, setError] = useState("")
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null)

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
    // Deleting the last visit also removes the patient.
    if (visits.length === 1) window.location.href = "/tools/patients"
    else load()
  }

  return (
    <div className={css.root}>
      <ToolsHeader active="patients" onMe={setMe} />
      <main className={css.main}>
        <div className={css.pageHead}>
          {/* Plain links between tools pages on purpose: a full load lets the audiogram's unsaved-changes warning fire. */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a href="/tools/patients" className={css.btn} style={{ textDecoration: "none" }}>← All patients</a>
          <div style={{ flex: 1 }} />
          {patient && (
            <a href={`/tools/audiogram?patient=${patient.id}`} className={`${css.btn} ${css.btnPrimary}`} style={{ textDecoration: "none" }}>
              New visit for this patient
            </a>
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
                      const pta = calcPTA(v.data.audio ?? {}, ear)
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
