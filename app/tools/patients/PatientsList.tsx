"use client"

import { useEffect, useState } from "react"
import ToolsHeader from "../ToolsHeader"
import css from "../audiogram/audiogram.module.css"
import { ageSex, showDate } from "./format"

type Row = { id: string; op_no: string; name: string; age: string; sex: string; phone: string; visits: number; last_visit: string | null }

export default function PatientsList() {
  const [q, setQ] = useState("")
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/records/patients?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        if (r.status === 401) {
          window.location.href = "/tools/login?next=/tools/patients"
          return
        }
        const d = await r.json()
        if (!r.ok) throw new Error(d.error ?? "Could not load patients.")
        setRows(d.patients)
        setError("")
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message)
      }
    }, 250)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [q])

  return (
    <div className={css.root}>
      <ToolsHeader active="patients" />
      <main className={css.main}>
        <div className={css.pageHead}>
          <h1 className={css.pageTitle}>Patients</h1>
          <input
            className={`${css.input} ${css.search}`}
            type="search"
            placeholder="Search name, OP No. or phone"
            value={q}
            onChange={e => setQ(e.target.value)}
            aria-label="Search patients"
            autoFocus
          />
          <a className={`${css.btn} ${css.btnPrimary}`} href="/tools/audiogram?new=1" style={{ textDecoration: "none" }}>New patient</a>
        </div>

        {error && <p className={`${css.check} ${css.checkerror}`} role="alert" style={{ margin: 0 }}>{error}</p>}

        <section className={css.card}>
          <div className={css.cardHead}>
            <span className={css.cardTitle}>{q.trim() ? "Search results" : "Recently updated"}</span>
            {rows && <span className={css.cardHint}>{rows.length === 50 ? "Showing the first 50 — search to narrow down" : `${rows.length} patient${rows.length === 1 ? "" : "s"}`}</span>}
          </div>
          <div className={css.list}>
            {rows === null && !error && <div className={css.empty2}>Loading…</div>}
            {rows?.length === 0 && (
              <div className={css.empty2}>{q.trim() ? "No patient matches that search." : "No patients saved yet. Fill in the audiogram form and press Save."}</div>
            )}
            {rows?.map(p => (
              <a key={p.id} href={`/tools/patients/${p.id}`} className={css.listRow}>
                <div className={css.rowMain}>
                  {p.name}
                  <div className={css.muted} style={{ fontWeight: 400 }}>
                    {p.op_no ? `OP ${p.op_no}` : "No OP No."} · {ageSex(p.age, p.sex)}
                  </div>
                </div>
                <div className={`${css.muted} ${css.hideNarrow}`}>{p.phone || "—"}</div>
                <div className={`${css.muted} ${css.hideNarrow}`}>Last visit {showDate(p.last_visit)}</div>
                <div className={css.muted}>{p.visits} visit{p.visits === 1 ? "" : "s"}</div>
              </a>
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}
