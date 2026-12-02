"use client"

import { useEffect, useState } from "react"
import ToolsHeader from "../ToolsHeader"
import css from "../audiogram/audiogram.module.css"
import { receiptNo, rupees, showDate } from "../patients/format"
import { type Item, itemTitle } from "./catalog"

type Bill = {
  id: string; bill_no: number; bill_date: string; patient_name: string; patient_phone: string
  items: Item[]; total: number; paid: number; cancelled: boolean; created_by_name: string | null
}

const thisMonth = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()).slice(0, 7)

export default function SalesList() {
  const [month, setMonth] = useState(thisMonth())
  const [q, setQ] = useState("")
  const [bills, setBills] = useState<Bill[] | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      try {
        // A search looks across all months; otherwise show the chosen month.
        const r = await fetch(`/api/bills?q=${encodeURIComponent(q)}&month=${q.trim() ? "" : month}`, { signal: ctrl.signal })
        if (r.status === 401) { window.location.href = "/tools/login?next=/tools/sales"; return }
        const d = await r.json()
        if (!r.ok) throw new Error(d.error ?? "Could not load receipts.")
        setBills(d.bills)
        setError("")
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError((e as Error).message)
      }
    }, 250)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [month, q])

  const live = bills?.filter(b => !b.cancelled) ?? []
  const billed = live.reduce((a, b) => a + b.total, 0)
  const received = live.reduce((a, b) => a + b.paid, 0)
  const aids = live.reduce((a, b) => a + b.items.filter(i => i.kind === "hearing_aid").reduce((n, i) => n + i.qty, 0), 0)

  return (
    <div className={css.root}>
      <ToolsHeader active="sales" />
      <main className={css.main}>
        <div className={css.pageHead}>
          <h1 className={css.pageTitle}>Sales &amp; receipts</h1>
          <input className={`${css.input} ${css.search}`} type="search" placeholder="Search name, phone or receipt no." value={q} onChange={e => setQ(e.target.value)} aria-label="Search receipts" />
          <input className={css.input} style={{ width: 170 }} type="month" value={month} onChange={e => setMonth(e.target.value || thisMonth())} aria-label="Month" disabled={!!q.trim()} />
          <a className={`${css.btn} ${css.btnPrimary}`} href="/tools/sales/new" style={{ textDecoration: "none" }}>New receipt</a>
        </div>

        {error && <p className={`${css.check} ${css.checkerror}`} role="alert" style={{ margin: 0 }}>{error}</p>}

        {bills && !q.trim() && (
          <div className={css.tiles}>
            <Tile label="Billed this month" value={rupees(billed)} />
            <Tile label="Received" value={rupees(received)} />
            <Tile label="Balance due" value={rupees(billed - received)} warn={billed - received > 0} />
            <Tile label="Hearing aids sold" value={String(aids)} />
          </div>
        )}

        <section className={css.card}>
          <div className={css.cardHead}>
            <span className={css.cardTitle}>{q.trim() ? "Search results" : "Receipts"}</span>
            {bills && <span className={css.cardHint}>{bills.length} receipt{bills.length === 1 ? "" : "s"}</span>}
          </div>
          <div className={css.list}>
            {bills === null && !error && <div className={css.empty2}>Loading…</div>}
            {bills?.length === 0 && <div className={css.empty2}>{q.trim() ? "No receipt matches that search." : "No receipts this month yet."}</div>}
            {bills?.map(b => {
              const due = b.total - b.paid
              return (
                <a key={b.id} href={`/tools/sales/${b.id}`} className={css.listRow}>
                  <div className={css.rowMain}>
                    {b.patient_name}
                    <div className={css.muted} style={{ fontWeight: 400 }}>
                      {receiptNo(b.bill_no)} · {showDate(b.bill_date)}
                    </div>
                  </div>
                  <div className={`${css.muted} ${css.hideNarrow}`}>{b.items.map(itemTitle).join(", ")}</div>
                  <div className={css.hideNarrow}>
                    {b.cancelled ? <span className={`${css.badge} ${css.badgeOff}`}>Cancelled</span>
                      : due > 0 ? <span className={css.badgeWarn}>{rupees(due)} due</span>
                      : <span className={css.badge}>Paid</span>}
                  </div>
                  <div style={{ fontWeight: 700, textAlign: "right", textDecoration: b.cancelled ? "line-through" : undefined }}>{rupees(b.total)}</div>
                </a>
              )
            })}
          </div>
        </section>
      </main>
    </div>
  )
}

export function Tile({ label, value, warn, sub }: { label: string; value: string; warn?: boolean; sub?: string }) {
  return (
    <div className={css.tile}>
      <div className={css.tileLabel}>{label}</div>
      <div className={css.tileValue} style={warn ? { color: "var(--warn)" } : undefined}>{value}</div>
      {sub && <div className={css.muted}>{sub}</div>}
    </div>
  )
}
