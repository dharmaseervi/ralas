"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import AudiogramChart from "./AudiogramChart"
import ReportPage from "./ReportPage"
import {
  EAR_NAME, EARS, Ear, FREQS, KINDS, KIND_LABEL, KIND_SHORT, REFLEX_FREQS, TYMP_TYPES, WEBER_FREQS, WEBER_OPTIONS,
  calcPTA, checkEar, parseTypedPTA, ptaFor, degree, formatPTA, freqLabel, parseThreshold, rowKey, suggestDiagnosis,
} from "./clinical"
import {
  REFLEX_COLS, type RecordLink, type Signer, StringField, ToolState, WEBER_KEYS, hasContent, initialState,
  loadRecord, loadState, mergeState, noRecord, pdfFileName, saveRecord, saveState,
} from "./state"
import ToolsHeader, { type Me } from "../ToolsHeader"
import { showDate } from "../patients/format"
import { SYMPTOM_GROUPS, symptomValue } from "./symptoms"
import css from "./audiogram.module.css"

type Match = { id: string; op_no: string; name: string; age: string; sex: string; phone: string; last_visit: string | null }


export default function AudiogramTool() {
  const [tab, setTab] = useState<"entry" | "report">("entry")
  const [s, setS] = useState<ToolState>(initialState)
  const [signers, setSigners] = useState<Signer[]>([])
  const [me, setMe] = useState<Me | null>(null)
  const [confirmReset, setConfirmReset] = useState(false)
  const [busy, setBusy] = useState(false)
  const [pdfError, setPdfError] = useState("")
  const ready = useRef(false)
  const scalerRef = useRef<HTMLDivElement>(null)
  const pageRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const printImgRef = useRef<HTMLImageElement>(null)
  const [printing, setPrinting] = useState(false)
  const [webkit, setWebkit] = useState(false)
  const [desktopSafari, setDesktopSafari] = useState(false)
  const printReady = useRef(false)
  const printPageRef = useRef<HTMLDivElement>(null)
  const [readyPdf, setReady] = useState<{ url: string; file: File; canShare: boolean } | null>(null)

  const [record, setRecord] = useState<RecordLink>(noRecord)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState("")
  const [matches, setMatches] = useState<Match[] | null>(null)
  const [opening, setOpening] = useState("")

  useEffect(() => {
    const saved = loadState()
    if (saved) setS(saved)
    setRecord(loadRecord())
    ready.current = true

    // Links from the Patients pages: ?visit=<id> opens a saved visit, ?patient=<id> starts a new
    // visit for that patient, ?new=1 starts a blank form.
    const params = new URLSearchParams(window.location.search)
    const visitId = params.get("visit"), patientId = params.get("patient"), fresh = params.get("new")
    if (!visitId && !patientId && !fresh) return
    window.history.replaceState(null, "", "/tools/audiogram")
    if (fresh) {
      // From an appointment: ?new=1&name=…&phone=… starts the form with those details.
      setS({ ...initialState(), name: (params.get("name") ?? "").slice(0, 120), phone: (params.get("phone") ?? "").slice(0, 40) })
      setRecord(noRecord())
      return
    }
    setOpening(visitId ? "Opening the saved visit…" : "Loading the patient…")
    ;(async () => {
      try {
        const r = await fetch(visitId ? `/api/records/visits/${visitId}` : `/api/records/patients/${patientId}`)
        const d = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(d.error ?? "Could not open the record.")
        if (visitId) {
          const loaded = mergeState(d.visit.data)
          setS(loaded)
          setRecord({
            patientId: d.visit.patient_id, visitId, savedSnap: JSON.stringify(loaded),
            savedAt: d.visit.updated_at, savedBy: d.visit.updated_by_name,
          })
          setTab("report")
        } else {
          const p = d.patient
          setS({ ...initialState(), op: p.op_no, name: p.name, age: p.age, sex: p.sex, phone: p.phone, address: p.address })
          setRecord({ ...noRecord(), patientId: p.id })
          setTab("entry")
        }
        setOpening("")
      } catch (e) {
        setOpening("")
        setSaveError((e as Error).message)
      }
    })()
  }, [])

  useEffect(() => { if (ready.current) saveState(s) }, [s])
  useEffect(() => { if (ready.current) saveRecord(record) }, [record])

  useEffect(() => {
    fetch("/api/staff/signers")
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.signers) setSigners(d.signers) })
      .catch(() => {})
  }, [])

  // A new form is signed by whoever is signed in, if they have a signature on file.
  useEffect(() => {
    if (!me || record.visitId || s.audiologistId) return
    if (signers.some(g => g.id === me.id)) setS(p => (p.audiologistId ? p : { ...p, audiologistId: me.id }))
  }, [me, signers, record.visitId, s.audiologistId])

  const signer = signers.find(g => g.id === s.audiologistId) ?? null

  const snapshot = JSON.stringify(s)
  const dirty = record.savedSnap ? snapshot !== record.savedSnap : hasContent(s)

  // Warn before leaving with work that isn't saved to the records.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener("beforeunload", warn)
    return () => window.removeEventListener("beforeunload", warn)
  }, [dirty])

  const save = async (opts: { forceNew?: boolean; patientId?: string } = {}) => {
    const data = s
    setSaving(true)
    setSaveError("")
    try {
      const r = await fetch("/api/records/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          data,
          visitId: record.visitId,
          patientId: opts.patientId ?? record.patientId,
          forceNew: opts.forceNew === true,
        }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.status === 401) {
        setSaveError("Your sign-in has expired. Open a new tab, sign in, then come back and press Save — your form is kept.")
        return
      }
      if (r.status === 409) {
        setMatches(d.matches)
        return
      }
      if (!r.ok) throw new Error(d.error ?? "Could not save.")
      setMatches(null)
      setRecord({ patientId: d.patientId, visitId: d.visitId, savedSnap: JSON.stringify(data), savedAt: d.savedAt, savedBy: d.savedBy })
    } catch (e) {
      setSaveError((e as Error).message === "Failed to fetch" ? "No connection — not saved. Your form is kept on this device." : (e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  const saveStatus = opening
    ? opening
    : saving
      ? "Saving…"
      : record.visitId && !dirty
        ? `Saved ${record.savedAt ? new Date(record.savedAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : ""}${record.savedBy ? ` by ${record.savedBy}` : ""}`
        : record.visitId
          ? "Unsaved changes"
          : hasContent(s)
            ? record.patientId ? "New visit — not saved yet" : "Not saved yet"
            : ""

  useEffect(() => {
    if (!confirmReset) return
    const t = setTimeout(() => setConfirmReset(false), 4000)
    return () => clearTimeout(t)
  }, [confirmReset])

  // Fit the fixed-size A4 page to the screen width for preview.
  useEffect(() => {
    if (tab !== "report") return
    const scaler = scalerRef.current, page = pageRef.current
    if (!scaler || !page) return
    const fit = () => {
      const k = Math.min(1, scaler.clientWidth / page.offsetWidth)
      page.style.transform = k < 1 ? `scale(${k})` : "none"
      scaler.style.height = `${page.offsetHeight * k}px`
      scaler.style.width = k < 1 ? "100%" : `${page.offsetWidth}px`
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(scaler.parentElement ?? scaler)
    return () => ro.disconnect()
  }, [tab])

  const set = useCallback((field: StringField, val: string) => setS(p => ({ ...p, [field]: val })), [])
  const setAudio = useCallback((key: string, f: number, val: string) => {
    setS(p => ({ ...p, audio: { ...p.audio, [key]: { ...p.audio[key], [f]: val } } }))
  }, [])
  const setReflex = useCallback((col: string, f: number, val: string) => {
    setS(p => ({ ...p, reflex: { ...p.reflex, [col]: { ...p.reflex[col], [f]: val } } }))
  }, [])
  const setSymptom = useCallback((key: string, opt: string) => {
    setS(p => {
      const values = SYMPTOM_GROUPS.find(g => g.key === key)!.opts.map(o => symptomValue(key, o))
      const v = symptomValue(key, opt)
      const had = p.symptoms.includes(v)
      const rest = p.symptoms.filter(x => !values.includes(x))
      return { ...p, symptoms: had ? rest : [...rest, v] }
    })
  }, [])

  const newPatient = () => {
    // Ask for a second tap only when something would be lost.
    if (dirty && !confirmReset) { setConfirmReset(true); return }
    setS(initialState())
    setRecord(noRecord())
    setMatches(null)
    setSaveError("")
    setConfirmReset(false)
    setTab("entry")
    window.scrollTo({ top: 0 })
  }

  // The capture copies every element's computed size, so a different shape must come from a
  // copy of the report already laid out in that shape (see the off-screen copy below).
  const renderReport = useCallback(async (target?: HTMLElement | null) => {
    const page = target ?? pageRef.current
    if (!page) throw new Error("Report is not rendered")
    const { toCanvas } = await import("html-to-image")
    await document.fonts?.ready
    const opts = {
      pixelRatio: 2.5,
      backgroundColor: "#ffffff",
      width: page.offsetWidth,
      height: page.offsetHeight,
      style: { transform: "none", boxShadow: "none" },
    }
    // Safari can drop images on the first foreignObject render; the second pass is reliable.
    await toCanvas(page, opts)
    return toCanvas(page, opts)
  }, [])

  const clearPrintImage = useCallback(() => {
    printReady.current = false
    if (rootRef.current) delete rootRef.current.dataset.printImage
    printImgRef.current?.removeAttribute("src")
  }, [])

  const preparePrintImage = useCallback(async (isStale: () => boolean = () => false) => {
    const img = printImgRef.current
    if (!img || !printPageRef.current) return false
    const canvas = await renderReport(printPageRef.current)
    if (isStale()) return false
    img.src = canvas.toDataURL("image/jpeg", 0.92)
    await img.decode()
    if (isStale()) return false
    printReady.current = true
    return true
  }, [renderReport])

  // Safari (Mac and iOS) ignores @page margins and zoom, adds its own margins and URL line, may use
  // US Letter, and splits tall layouts across pages — so it prints one pre-rendered image instead.
  useEffect(() => {
    // Every iOS browser is WebKit; their UAs never contain "Chrome/" (Chrome on iOS says "CriOS").
    const ua = navigator.userAgent
    const isWebKit = /AppleWebKit/.test(ua) && !/Chrome\/|Chromium|Edg\/|OPR\/|Android/.test(ua)
    const desktop = isWebKit && window.matchMedia("(pointer: fine)").matches
    setWebkit(isWebKit)
    setDesktopSafari(desktop)
    if (rootRef.current && isWebKit) {
      rootRef.current.dataset.webkit = "1"
      if (desktop) rootRef.current.dataset.desktop = "1"
    }
  }, [])

  // Build the print image ahead of time so Cmd+P / File › Print also get it.
  useEffect(() => {
    if (!webkit || tab !== "report") return
    let cancelled = false
    const t = setTimeout(() => {
      preparePrintImage(() => cancelled).catch(e => { if (!cancelled) console.error(e) })
    }, 400)
    return () => { cancelled = true; clearTimeout(t) }
  }, [webkit, tab, s, signers, preparePrintImage])

  useEffect(() => {
    if (!webkit) return
    const before = () => {
      const root = rootRef.current
      if (!root) return
      if (printReady.current) root.dataset.printImage = "1"
      else delete root.dataset.printImage
    }
    window.addEventListener("beforeprint", before)
    return () => window.removeEventListener("beforeprint", before)
  }, [webkit])

  const print = async () => {
    const prev = document.title
    document.title = pdfFileName(s)
    const restoreTitle = () => { document.title = prev; window.removeEventListener("afterprint", restoreTitle) }
    window.addEventListener("afterprint", restoreTitle)

    if (webkit && !printReady.current) {
      setPrinting(true)
      try {
        await preparePrintImage()
      } catch (e) {
        console.error(e)
        clearPrintImage()
      } finally {
        setPrinting(false)
      }
    }
    if (webkit && printReady.current && rootRef.current) rootRef.current.dataset.printImage = "1"
    window.print()
  }

  const closeReady = useCallback(() => {
    setReady(r => { if (r) URL.revokeObjectURL(r.url); return null })
  }, [])

  // A PDF or print image built from older data must not be used after the form changes.
  useEffect(() => { closeReady(); clearPrintImage() }, [s, signers, closeReady, clearPrintImage])

  const sharePdf = async () => {
    if (!readyPdf) return
    try {
      await navigator.share({ files: [readyPdf.file], title: readyPdf.file.name })
    } catch (e) {
      if ((e as Error).name !== "AbortError") setPdfError("Sharing isn't available here — use Download or Open instead.")
    }
  }

  const downloadPdf = async () => {
    const page = pageRef.current
    if (!page) return
    setBusy(true)
    setPdfError("")
    closeReady()
    try {
      const [canvas, { jsPDF }] = await Promise.all([renderReport(), import("jspdf")])
      const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true })
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, (210 * canvas.height) / canvas.width)
      pdf.setProperties({ title: pdfFileName(s), subject: "Audiological evaluation report", creator: "Ralas Speech and Hearing Clinic" })
      const blob = pdf.output("blob")
      const file = new File([blob], `${pdfFileName(s)}.pdf`, { type: "application/pdf" })
      const url = URL.createObjectURL(blob)
      // Phones can't be relied on to save a script-started download (iOS Safari opens it in place),
      // so on touch devices the user saves, shares or opens it with a direct tap.
      if (window.matchMedia("(pointer: coarse)").matches) {
        setReady({ url, file, canShare: !!navigator.canShare?.({ files: [file] }) })
      } else {
        const a = document.createElement("a")
        a.href = url
        a.download = file.name
        document.body.appendChild(a)
        a.click()
        a.remove()
        setTimeout(() => URL.revokeObjectURL(url), 60_000)
      }
    } catch (e) {
      console.error(e)
      setPdfError("Could not create the PDF on this device. Use Print and choose “Save as PDF” instead.")
    } finally {
      setBusy(false)
    }
  }

  const input = (field: StringField, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input className={css.input} value={s[field]} onChange={e => set(field, e.target.value)} autoComplete="off" {...props} />
  )

  // Enter moves down a column in the threshold grid, like on paper.
  const onCellKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return
    e.preventDefault()
    const el = e.currentTarget
    const next = document.querySelector<HTMLInputElement>(
      `input[data-ear="${el.dataset.ear}"][data-row="${Number(el.dataset.row) + 1}"][data-col="${el.dataset.col}"]`,
    )
    next?.focus()
  }

  return (
    <div ref={rootRef} className={css.root}>
      <ToolsHeader active="audiogram" onMe={setMe} />

      <div className={`${css.toolbar} ${css.noPrint}`}>
        <div className={css.toolbarInner}>
          <div className={css.tabs} role="tablist">
            <button role="tab" aria-selected={tab === "entry"} className={`${css.tab} ${tab === "entry" ? css.tabOn : ""}`} onClick={() => setTab("entry")}>
              Patient entry
            </button>
            <button role="tab" aria-selected={tab === "report"} className={`${css.tab} ${tab === "report" ? css.tabOn : ""}`} onClick={() => setTab("report")}>
              Report
            </button>
          </div>
          <div className={css.spacer} />
          {saveStatus && <span className={`${css.saveStatus} ${dirty ? css.saveDirty : ""}`} role="status">{saveStatus}</span>}
          <button
            className={`${css.btn} ${dirty ? css.btnPrimary : ""}`}
            onClick={() => save()}
            disabled={saving || !!opening || (!dirty && !!record.visitId)}
          >
            {saving ? "Saving…" : record.visitId && !dirty ? "Saved" : "Save"}
          </button>
          <button className={`${css.btn} ${confirmReset ? css.btnDanger : ""}`} onClick={newPatient}>
            {confirmReset ? "Not saved — tap again to clear" : "New patient"}
          </button>
          {hasContent(s) && (
            <a
              className={css.btn}
              style={{ textDecoration: "none" }}
              href={`/tools/case-history/${record.visitId && !dirty ? record.visitId : "draft"}`}
              target="_blank"
              rel="noopener"
            >
              Case history sheet
            </a>
          )}
          {tab === "report" && (
            <>
              <button className={css.btn} onClick={print} disabled={printing}>{printing ? "Preparing…" : "Print"}</button>
              <button className={css.btn} onClick={downloadPdf} disabled={busy}>
                {busy ? "Preparing PDF…" : "Download PDF"}
              </button>
            </>
          )}
        </div>
      </div>

      <main className={css.main}>
        {saveError && <p className={`${css.check} ${css.checkerror} ${css.noPrint}`} role="alert" style={{ margin: 0 }}>{saveError}</p>}
        {matches && (
          <div className={`${css.matchPanel} ${css.noPrint}`} role="dialog" aria-label="Patient may already be on file">
            <b>This may be a patient already on file (same OP No. or phone).</b>
            {matches.map(m => (
              <div key={m.id} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                <span style={{ flex: "1 1 220px" }}>
                  <b>{m.name}</b> · {m.op_no ? `OP ${m.op_no}` : "no OP No."} · {m.phone || "no phone"} · last visit {showDate(m.last_visit)}
                </span>
                <button className={`${css.btn} ${css.btnPrimary}`} onClick={() => save({ patientId: m.id })} disabled={saving}>
                  Add this visit to {m.name}
                </button>
              </div>
            ))}
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button className={css.btn} onClick={() => save({ forceNew: true })} disabled={saving}>No — save as a new patient</button>
              <button className={css.btn} onClick={() => setMatches(null)}>Cancel</button>
            </div>
          </div>
        )}
        {tab === "entry" && (
          <div className={`${css.noPrint}`} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* ── Patient details ── */}
            <section className={css.card}>
              <div className={css.cardHead}><span className={css.cardTitle}>Patient details</span></div>
              <div className={css.cardBody}>
                <div className={css.grid}>
                  <label className={css.field}><span className={css.label}>OP No.</span>{input("op", { placeholder: "013" })}</label>
                  <label className={css.field}><span className={css.label}>Test date</span>{input("date", { type: "date" })}</label>
                  <label className={css.field}>
                    <span className={css.label}>Case</span>
                    <select className={css.input} value={s.caseType} onChange={e => set("caseType", e.target.value)}>
                      <option>New Case</option><option>Old Case</option>
                    </select>
                  </label>
                  <label className={css.field}>
                    <span className={css.label}>Patient type</span>
                    <select className={css.input} value={s.patientType} onChange={e => set("patientType", e.target.value)}>
                      <option>Outpatient</option><option>Inpatient</option>
                    </select>
                  </label>
                  <label className={`${css.field} ${css.span2}`}><span className={css.label}>Patient name</span>{input("name", { placeholder: "Full name", autoCapitalize: "words" })}</label>
                  <label className={css.field}><span className={css.label}>Age</span>{input("age", { placeholder: "e.g. 85 yrs", inputMode: "text" })}</label>
                  <label className={css.field}>
                    <span className={css.label}>Sex</span>
                    <select className={css.input} value={s.sex} onChange={e => set("sex", e.target.value)}>
                      <option value="">—</option><option>Male</option><option>Female</option><option>Other</option>
                    </select>
                  </label>
                  <label className={css.field}><span className={css.label}>Phone</span>{input("phone", { type: "tel", inputMode: "tel", placeholder: "98765 43210" })}</label>
                  <label className={css.field}><span className={css.label}>Referred by</span>{input("refBy", { placeholder: "Dr. / Self" })}</label>
                  <label className={`${css.field} ${css.span2}`}><span className={css.label}>Address</span>{input("address", { placeholder: "Area, city" })}</label>
                  <label className={css.field}><span className={css.label}>Occupation</span>{input("occupation")}</label>
                  <label className={css.field}>
                    <span className={css.label}>Test method</span>
                    <select className={css.input} value={s.testMethod} onChange={e => set("testMethod", e.target.value)}>
                      {["Conventional", "Conditioning", "VRA", "BOA", "Aided"].map(m => <option key={m}>{m}</option>)}
                    </select>
                  </label>
                  <label className={`${css.field} ${css.span4}`}>
                    <span className={css.label}>Chief complaint</span>
                    <textarea className={css.input} rows={2} value={s.complaint} onChange={e => set("complaint", e.target.value)} placeholder="e.g. Reduced hearing in both ears for 2 years" />
                  </label>
                </div>
              </div>
            </section>

            {/* ── Case history (kept on this device, not printed) ── */}
            <section className={css.card}>
              <div className={css.cardHead}>
                <span className={css.cardTitle}>Case history</span>
                <span className={css.cardHint}>Not on the audiogram report. Print it with “Case history sheet” in the toolbar</span>
              </div>
              <div className={css.cardBody}>
                <div className={css.symptoms}>
                  {SYMPTOM_GROUPS.map(g => (
                    <div key={g.key} className={css.symptomRow}>
                      <span>{g.label}</span>
                      <span className={css.chips}>
                        {g.opts.map(o => {
                          const on = s.symptoms.includes(symptomValue(g.key, o))
                          return (
                            <button key={o} type="button" aria-pressed={on} className={`${css.chip} ${on ? css.chipOn : ""}`} onClick={() => setSymptom(g.key, o)}>
                              {o === "-" ? "−" : o}
                            </button>
                          )
                        })}
                      </span>
                    </div>
                  ))}
                </div>
                <div className={css.grid}>
                  <label className={css.field}><span className={css.label}>Progression</span>{input("progression", { placeholder: "Gradual / Sudden" })}</label>
                  <label className={css.field}><span className={css.label}>Duration</span>{input("duration", { placeholder: "e.g. 2 years" })}</label>
                  <label className={css.field}><span className={css.label}>Onset</span>{input("onset", { placeholder: "Insidious / Acute" })}</label>
                  <label className={css.field}>
                    <span className={css.label}>Ear favoured</span>
                    <select className={css.input} value={s.earFavoured} onChange={e => set("earFavoured", e.target.value)}>
                      <option value="">—</option><option>R</option><option>L</option><option>NA</option>
                    </select>
                  </label>
                  <label className={`${css.field} ${css.span2}`}><span className={css.label}>ENT findings</span>{input("entFindings")}</label>
                  <label className={`${css.field} ${css.span2}`}><span className={css.label}>Medical / surgical history</span>{input("medHistory")}</label>
                  <label className={`${css.field} ${css.span4}`}><span className={css.label}>Family history</span>{input("familyHistory")}</label>
                </div>
              </div>
            </section>

            {/* ── Pure tone audiometry, one card per ear ── */}
            {EARS.map(ear => (
              <EarCard
                key={ear}
                ear={ear}
                s={s}
                setAudio={setAudio}
                onCellKey={onCellKey}
              />
            ))}

            {/* ── Speech + Weber ── */}
            <div className={css.twoCol}>
              <section className={css.card}>
                <div className={css.cardHead}><span className={css.cardTitle}>Speech audiometry</span></div>
                <div className={css.cardBody}>
                  <div className={css.tableWrap}>
                    <table className={css.table}>
                      <thead>
                        <tr><th>Ear</th><th>PTA</th><th>SRT/SAT<br />dB HL</th><th>SDS<br />%</th><th>MCL<br />dB HL</th><th>UCL<br />dB HL</th><th>SPIN<br />%</th></tr>
                      </thead>
                      <tbody>
                        {EARS.map(ear => {
                          const k = ear === "r" ? "R" : "L"
                          return (
                            <tr key={ear}>
                              <td className={css.rowLabel} style={{ color: ear === "r" ? "var(--r)" : "var(--l)" }}>{EAR_NAME[ear]}</td>
                              <td>
                                <PtaCell s={s} ear={ear} onChange={v => set(ear === "r" ? "ptaR" : "ptaL", v)} />
                              </td>
                              {(["srt", "sds", "mcl", "ucl", "spin"] as const).map(f => {
                                const field = `${f}${k}` as StringField
                                return (
                                  <td key={f}>
                                    <input className={css.cell} value={s[field]} onChange={e => set(field, e.target.value)} inputMode="numeric" aria-label={`${EAR_NAME[ear]} ${f.toUpperCase()}`} autoComplete="off" />
                                  </td>
                                )
                              })}
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </section>
              <section className={css.card}>
                <div className={css.cardHead}><span className={css.cardTitle}>Audiometric Weber</span></div>
                <div className={css.cardBody}>
                  <div className={css.grid} style={{ gridTemplateColumns: "repeat(2, minmax(0, 1fr))" }}>
                    {WEBER_FREQS.map(f => {
                      const key = WEBER_KEYS[f]
                      const known = WEBER_OPTIONS.some(o => o.value === s[key])
                      return (
                        <label key={f} className={css.field}>
                          <span className={css.label}>{freqLabel(f)} Hz</span>
                          <select className={css.input} value={s[key]} onChange={e => set(key, e.target.value)}>
                            {!known && <option value={s[key]}>{s[key]}</option>}
                            {WEBER_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                        </label>
                      )
                    })}
                  </div>
                </div>
              </section>
            </div>

            {/* ── Immittance ── */}
            <section className={css.card}>
              <div className={css.cardHead}>
                <span className={css.cardTitle}>Immittance</span>
                <span className={css.cardHint}>Tympanometry 226 Hz · type per Jerger</span>
              </div>
              <div className={css.cardBody}>
                <div className={css.tableWrap}>
                  <table className={css.table}>
                    <thead>
                      <tr><th>Ear</th><th>E.C.V (ml)</th><th>M.E.P (daPa)</th><th>S.C. (ml)</th><th>Gradient</th><th>Type</th></tr>
                    </thead>
                    <tbody>
                      {EARS.map(ear => {
                        const k = ear === "r" ? "R" : "L"
                        const ty = `ty${k}` as StringField
                        return (
                          <tr key={ear}>
                            <td className={css.rowLabel} style={{ color: ear === "r" ? "var(--r)" : "var(--l)" }}>{EAR_NAME[ear]}</td>
                            {(["Ecv", "Mep", "Sc", "Grad"] as const).map(f => {
                              const field = `ty${k}${f}` as StringField
                              return (
                                <td key={f}>
                                  <input
                                    className={`${css.cell} ${css.cellWide}`}
                                    value={s[field]}
                                    onChange={e => set(field, e.target.value)}
                                    inputMode={f === "Ecv" || f === "Sc" ? "decimal" : "text"}
                                    placeholder={f === "Mep" ? "e.g. -20" : "—"}
                                    aria-label={`${EAR_NAME[ear]} ${f}`}
                                    autoComplete="off"
                                  />
                                </td>
                              )
                            })}
                            <td>
                              <select className={`${css.cell} ${css.selectCell}`} value={s[ty]} onChange={e => set(ty, e.target.value)} aria-label={`${EAR_NAME[ear]} tympanogram type`}>
                                <option value="">—</option>
                                {TYMP_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                              </select>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div className={css.tableWrap}>
                  <table className={css.table}>
                    <thead>
                      <tr>
                        <th colSpan={2} style={{ color: "var(--r)" }}>Right</th>
                        <th rowSpan={2}>Acoustic reflex<br />(Hz)</th>
                        <th colSpan={2} style={{ color: "var(--l)" }}>Left</th>
                      </tr>
                      <tr><th>Ipsi</th><th>Contra</th><th>Ipsi</th><th>Contra</th></tr>
                    </thead>
                    <tbody>
                      {REFLEX_FREQS.map(f => (
                        <tr key={f}>
                          {REFLEX_COLS.slice(0, 2).map(c => (
                            <td key={c}><input className={css.cell} value={s.reflex[c]?.[f] ?? ""} onChange={e => setReflex(c, f, e.target.value)} aria-label={`${c} ${f} Hz`} autoComplete="off" /></td>
                          ))}
                          <td style={{ fontWeight: 700 }}>{freqLabel(f)}</td>
                          {REFLEX_COLS.slice(2).map(c => (
                            <td key={c}><input className={css.cell} value={s.reflex[c]?.[f] ?? ""} onChange={e => setReflex(c, f, e.target.value)} aria-label={`${c} ${f} Hz`} autoComplete="off" /></td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className={css.note}>Reflex cells accept a level in dB HL or text such as “Absent”. Empty sections print as “Not tested”.</p>
              </div>
            </section>

            {/* ── Tinnitus & handicap ── */}
            <section className={css.card}>
              <div className={css.cardHead}>
                <span className={css.cardTitle}>Tinnitus &amp; handicap indices</span>
                <span className={css.cardHint}>Printed only when filled</span>
              </div>
              <div className={css.cardBody}>
                <div className={css.grid}>
                  <label className={css.field}><span className={css.label}>Tinnitus pitch</span>{input("tinPitch", { placeholder: "e.g. 4000 Hz" })}</label>
                  <label className={css.field}><span className={css.label}>Tinnitus loudness</span>{input("tinLoud", { placeholder: "e.g. 10 dB SL" })}</label>
                  <label className={`${css.field} ${css.span2}`}><span className={css.label}>Residual inhibition</span>{input("tinRI", { placeholder: "e.g. Partial, 20 s" })}</label>
                  <label className={css.field}><span className={css.label}>THI</span>{input("thi", { inputMode: "numeric" })}</label>
                  <label className={css.field}><span className={css.label}>DHI</span>{input("dhi", { inputMode: "numeric" })}</label>
                  <label className={css.field}><span className={css.label}>HHI</span>{input("hhi", { inputMode: "numeric" })}</label>
                </div>
              </div>
            </section>

            {/* ── Diagnosis ── */}
            <section className={css.card}>
              <div className={css.cardHead}><span className={css.cardTitle}>Diagnosis &amp; recommendation</span></div>
              <div className={css.cardBody}>
                <div className={css.grid}>
                  {EARS.map(ear => {
                    const field = ear === "r" ? "diagR" : "diagL"
                    const sug = suggestDiagnosis(s.audio, ear)
                    const applied = !!sug && s[field].trim().toLowerCase() === sug.text.toLowerCase()
                    return (
                      <div key={ear} className={`${css.field} ${css.span2}`}>
                        <label className={css.field}>
                          <span className={css.label} style={{ color: ear === "r" ? "var(--r)" : "var(--l)" }}>
                            Diagnosis — {EAR_NAME[ear].toLowerCase()} ear
                          </span>
                          {input(field, { placeholder: ear === "r" ? "e.g. Severe mixed hearing loss" : "e.g. Mild sensorineural hearing loss" })}
                        </label>
                        <div className={css.suggest}>
                          {sug ? (
                            <>
                              <div className={css.suggestRow}>
                                <span>Suggested: <b>{sug.text}</b></span>
                                <button type="button" className={css.suggestBtn} disabled={applied} onClick={() => set(field, sug.text)}>
                                  {applied ? "Applied" : "Use"}
                                </button>
                              </div>
                              <div className={css.suggestDetail}>{sug.detail}</div>
                              {sug.note && <div className={css.suggestNote}>{sug.note}</div>}
                            </>
                          ) : (
                            <div className={css.suggestDetail}>Enter AC thresholds at 500, 1K and 2K Hz to get a suggestion.</div>
                          )}
                        </div>
                      </div>
                    )
                  })}
                  <label className={`${css.field} ${css.span4}`}>
                    <span className={css.label}>Recommendation</span>
                    <textarea className={css.input} rows={2} value={s.rec} onChange={e => set("rec", e.target.value)} placeholder="e.g. Hearing aid trial, ENT review, follow up" />
                  </label>
                  <label className={`${css.field} ${css.span4}`}>
                    <span className={css.label}>Other evaluation / AEP / comments</span>
                    <textarea className={css.input} rows={2} value={s.comments} onChange={e => set("comments", e.target.value)} />
                  </label>
                  <label className={`${css.field} ${css.span2}`}>
                    <span className={css.label}>Audiologist (signs the report)</span>
                    <select className={css.input} value={s.audiologistId} onChange={e => set("audiologistId", e.target.value)}>
                      <option value="">— No signature —</option>
                      {signers.map(g => <option key={g.id} value={g.id}>{g.name}{g.rci_reg ? ` · RCI ${g.rci_reg}` : ""}</option>)}
                      {s.audiologistId && !signer && <option value={s.audiologistId}>Signature no longer available</option>}
                    </select>
                  </label>
                  <label className={`${css.field} ${css.span2}`}>
                    <span className={css.label}>Next review date</span>
                    <input className={css.input} type="date" value={s.nextReview} onChange={e => set("nextReview", e.target.value)} />
                  </label>
                </div>
                <p className={css.note}>
                  Suggestions: degree from the AC PTA (Clark 1981 / ASHA); type from the 500–2000 Hz air-bone gap (over 10 dB is
                  significant) and BC PTA (15 dB HL or better is normal). They are a starting point — confirm clinically.
                  {signers.length === 0 && " To sign reports, each audiologist draws their signature once under Staff/Account."}
                  {" "}The next review date shows on the dashboard when the patient is due.
                </p>
              </div>
            </section>

            <div className={css.footerActions}>
              <button className={`${css.btn} ${css.btnPrimary}`} onClick={() => { setTab("report"); window.scrollTo({ top: 0 }) }}>
                View report →
              </button>
            </div>
          </div>
        )}

        {/* The report is always rendered so printing from either tab prints it. */}
        <div className={tab === "report" ? css.previewWrap : css.hiddenOnScreen}>
          <p className={`${css.previewHint} ${css.noPrint}`}>
            One A4 page. <b>Download PDF</b> saves it to this device; <b>Print</b> sends it to a printer (or choose “Save as PDF”).
          </p>
          {pdfError && <p className={`${css.check} ${css.checkerror} ${css.noPrint}`}>{pdfError}</p>}
          {readyPdf && (
            <div className={`${css.ready} ${css.noPrint}`} role="status">
              <div className={css.readyText}>
                <b>PDF ready</b>
                <span>{readyPdf.file.name}</span>
              </div>
              <div className={css.readyActions}>
                {readyPdf.canShare && (
                  <button className={`${css.btn} ${css.btnPrimary}`} onClick={sharePdf}>Save or share</button>
                )}
                <a className={`${css.btn} ${readyPdf.canShare ? "" : css.btnPrimary}`} href={readyPdf.url} download={readyPdf.file.name}>Download</a>
                <a className={css.btn} href={readyPdf.url} target="_blank" rel="noopener">Open</a>
                <button className={css.btn} onClick={closeReady} aria-label="Close">✕</button>
              </div>
              {readyPdf.canShare && (
                <p className={css.readyHint}>
                  <b>Save or share</b>{" "}opens your phone&rsquo;s share menu — Save to Files, WhatsApp, or Print (always one page).
                </p>
              )}
            </div>
          )}
          <div ref={scalerRef} className={css.scaler}>
            <ReportPage ref={pageRef} s={s} signer={signer} />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img ref={printImgRef} alt="" className={css.printImage} />
          {/* Safari's print image source: desktop fills A4 inside half-inch margins; phones stay compact. */}
          {webkit && (
            <div className={css.offscreen} aria-hidden="true">
              <ReportPage ref={printPageRef} s={s} signer={signer} shape={desktopSafari ? "tall" : "compact"} />
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

function EarCard({ ear, s, setAudio, onCellKey }: {
  ear: Ear
  s: ToolState
  setAudio: (key: string, f: number, val: string) => void
  onCellKey: (e: React.KeyboardEvent<HTMLInputElement>) => void
}) {
  const typed = ear === "r" ? s.ptaR : s.ptaL
  const pta = ptaFor(s.audio, ear, typed)
  const manual = !!parseTypedPTA(typed)
  const checks = checkEar(s.audio, ear, ear === "r" ? s.srtR : s.srtL)
  const name = EAR_NAME[ear]

  return (
    <section className={`${css.card} ${ear === "r" ? css.earR : css.earL}`}>
      <div className={css.cardHead}>
        <span className={css.cardTitle}>{name} ear — pure tone thresholds</span>
        <span className={css.cardHint}>dB HL · type 105NR for no response</span>
        <span className={css.ptaBadge}>
          PTA {formatPTA(pta)}{pta.status === "ok" && !pta.allNR ? " dB HL" : ""}{pta.status === "ok" ? ` · ${degree(pta)}` : ""}{manual ? " (entered)" : ""}
        </span>
      </div>
      <div className={css.cardBody}>
        <div className={css.earLayout}>
          <div style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
            <div className={css.tableWrap}>
              <table className={css.table}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", paddingLeft: 12 }}>Hz</th>
                    {FREQS.map(f => <th key={f}>{freqLabel(f)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {KINDS.map((kind, row) => {
                    const key = rowKey(ear, kind)
                    return (
                      <tr key={kind}>
                        <td className={css.rowLabel} style={{ color: ear === "r" ? "var(--r)" : "var(--l)" }}>
                          <span className={css.longLabel}>{KIND_LABEL[kind]}</span>
                          <span className={css.shortLabel}>{KIND_SHORT[kind]}</span>
                        </td>
                        {FREQS.map((f, col) => {
                          const raw = s.audio[key]?.[f] ?? ""
                          const p = parseThreshold(raw)
                          const bad = !!p && "invalid" in p
                          return (
                            <td key={f}>
                              <input
                                className={`${css.cell} ${ear === "r" ? css.cellR : css.cellL} ${bad ? css.cellBad : ""}`}
                                value={raw}
                                onChange={e => setAudio(key, f, e.target.value)}
                                onKeyDown={onCellKey}
                                data-ear={ear}
                                data-row={row}
                                data-col={col}
                                enterKeyHint="next"
                                autoComplete="off"
                                autoCapitalize="characters"
                                spellCheck={false}
                                aria-label={`${name} ${KIND_LABEL[kind]} ${freqLabel(f)} Hz`}
                                aria-invalid={bad}
                              />
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            {checks.length > 0 && (
              <ul className={css.checks}>
                {checks.map((c, i) => (
                  <li key={i} className={`${css.check} ${css[`check${c.level}`]}`}>{c.text}</li>
                ))}
              </ul>
            )}
          </div>
          <div className={css.earChart}>
            <AudiogramChart audio={s.audio} ear={ear} />
          </div>
        </div>
      </div>
    </section>
  )
}

// PTA is calculated from 500, 1K and 2K Hz; typing a value here replaces it on the report.
function PtaCell({ s, ear, onChange }: { s: ToolState; ear: Ear; onChange: (v: string) => void }) {
  const typed = ear === "r" ? s.ptaR : s.ptaL
  const calc = calcPTA(s.audio, ear)
  const bad = !!typed.trim() && !parseTypedPTA(typed)
  const differs = !!typed.trim() && !bad && calc.status === "ok"
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
      <input
        className={`${css.cell} ${bad ? css.cellBad : ""}`}
        style={{ fontWeight: 700 }}
        value={typed}
        onChange={e => onChange(e.target.value)}
        placeholder={formatPTA(calc) === "—" ? "" : formatPTA(calc)}
        inputMode="decimal"
        autoComplete="off"
        aria-label={`${EAR_NAME[ear]} PTA (leave blank to calculate)`}
        title="Leave blank to use the calculated PTA (500, 1K, 2K Hz). Type a number, > 90, or NR to override."
      />
      {differs && (
        <button type="button" className={css.ptaReset} onClick={() => onChange("")} title="Use the calculated PTA">
          calc {formatPTA(calc)} · reset
        </button>
      )}
      {bad && <span className={css.ptaReset} style={{ color: "var(--err)" }}>number, &gt; 90 or NR</span>}
    </div>
  )
}
