"use client"

import { useEffect, useState } from "react"
import { ArrowLeft, Printer } from "lucide-react"
import ToolsHeader from "../../ToolsHeader"
import CaseHistorySheet from "../CaseHistorySheet"
import { type Signer, type ToolState, loadRecord, loadState, mergeState, pdfFileName } from "../../audiogram/state"
import css from "../../audiogram/audiogram.module.css"

export default function CaseHistory({ id }: { id: string }) {
  const [s, setS] = useState<ToolState | null>(null)
  const [patientId, setPatientId] = useState<string | null>(null)
  const [signers, setSigners] = useState<Signer[]>([])
  const [error, setError] = useState("")

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        if (id === "draft") {
          const st = loadState()
          if (!st) { setError("Nothing to print yet. Fill in the audiogram form first."); return }
          setS(st)
          setPatientId(loadRecord().patientId)
        } else {
          const r = await fetch(`/api/records/visits/${id}`)
          if (r.status === 401) { window.location.href = `/tools/login?next=/tools/case-history/${id}`; return }
          const d = await r.json().catch(() => ({}))
          if (!r.ok) { setError(d.error ?? "Could not load this case history."); return }
          if (cancelled) return
          setS(mergeState(d.visit.data ?? {}))
          setPatientId(d.visit.patient_id)
        }
        const sr = await fetch("/api/staff/signers").catch(() => null)
        const sd = sr && sr.ok ? await sr.json().catch(() => null) : null
        if (!cancelled && sd?.signers) setSigners(sd.signers)
      } catch {
        if (!cancelled) setError("Could not load this case history.")
      }
    })()
    return () => { cancelled = true }
  }, [id])

  const print = () => {
    const prev = document.title
    if (s) document.title = pdfFileName(s).replace(/^Audiogram_/, "CaseHistory_")
    window.addEventListener("afterprint", () => { document.title = prev }, { once: true })
    window.print()
  }

  const signer = s ? signers.find(x => x.id === s.audiologistId) ?? null : null
  const back = patientId ? `/tools/patients/${patientId}` : "/tools/audiogram"

  return (
    <div className={css.root}>
      <ToolsHeader active="patients" />
      <main className={css.main}>
        <div className={`${css.chBar} ${css.noPrint}`}>
          <a className={css.btn} href={back}><ArrowLeft size={15} /> Back</a>
          <h1 className={css.pageTitle} style={{ margin: "0 auto 0 4px", fontSize: 20 }}>Case history</h1>
          {s && <button className={`${css.btn} ${css.btnPrimary}`} onClick={print}><Printer size={15} /> Print case history</button>}
        </div>
        {error && <p className={`${css.check} ${css.checkerror}`} role="alert" style={{ margin: 0 }}>{error}</p>}
        {!s && !error && <p className={css.muted}>Loading…</p>}
        {s && <CaseHistorySheet s={s} signer={signer} />}
      </main>
    </div>
  )
}
