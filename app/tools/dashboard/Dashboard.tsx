"use client"

import { useEffect, useState } from "react"
import ToolsHeader from "../ToolsHeader"
import css from "../audiogram/audiogram.module.css"
import { rupees, showDate } from "../patients/format"
import { Tile } from "../sales/SalesList"
import { STATUS_LABEL, time12 } from "../appointments/AppointmentsPage"

type Data = {
  today: string
  counts: { visits_today: number; visits_month: number; returning_month: number; new_patients_month: number; requests: number; patients: number }
  appointmentsToday: { id: string; patient_id: string | null; name: string; purpose: string; status: string; time: string }[]
  sales: { billed: number; received: number; aids: number; outstanding: number }
  monthly: { month: string; billed: number; received: number }[]
  brands: { brand: string; units: number; amount: number }[]
  followUps: { patient_id: string; name: string; phone: string; op_no: string; last_visit: string; review: string }[]
  warranties: { bill_id: string; patient_id: string | null; name: string; phone: string; aid: string; serial: string; expires: string }[]
  hearing: { degree: Record<string, number>; type: Record<string, number>; patients: number }
}

const monthLabel = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })

export default function Dashboard() {
  const [d, setD] = useState<Data | null>(null)
  const [error, setError] = useState("")

  useEffect(() => {
    fetch("/api/dashboard")
      .then(async r => {
        if (r.status === 401) { window.location.href = "/tools/login?next=/tools/dashboard"; return }
        const j = await r.json()
        if (!r.ok) throw new Error(j.error ?? "Could not load the dashboard.")
        setD(j)
      })
      .catch(e => setError((e as Error).message))
  }, [])

  return (
    <div className={css.root}>
      <ToolsHeader active="dashboard" />
      <main className={css.main}>
        <div className={css.pageHead}>
          <h1 className={css.pageTitle}>Dashboard</h1>
          {d && <span className={css.muted}>{new Date(`${d.today}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}</span>}
        </div>

        {error && <p className={`${css.check} ${css.checkerror}`} role="alert" style={{ margin: 0 }}>{error}</p>}
        {!d && !error && <p className={css.muted}>Loading…</p>}

        {d && (
          <>
            <div className={css.tiles}>
              <Tile label="Patients seen today" value={String(d.counts.visits_today)} />
              <Tile label="Appointments today" value={String(d.appointmentsToday.length)} />
              <Tile label="Visits this month" value={String(d.counts.visits_month)} sub={`${d.counts.new_patients_month} new patients · ${d.counts.returning_month} follow-up visits`} />
              <Tile label="Website requests" value={String(d.counts.requests)} warn={d.counts.requests > 0} sub={d.counts.requests ? "Waiting to be confirmed" : "None waiting"} />
            </div>
            <div className={css.tiles}>
              <Tile label="Billed this month" value={rupees(d.sales.billed)} />
              <Tile label="Received this month" value={rupees(d.sales.received)} />
              <Tile label="Balance due (all receipts)" value={rupees(d.sales.outstanding)} warn={d.sales.outstanding > 0} />
              <Tile label="Hearing aids sold this month" value={String(d.sales.aids)} />
            </div>

            <div className={css.dashGrid}>
              <Panel title="Today's appointments" link={{ href: "/tools/appointments", label: "All appointments" }}>
                {d.appointmentsToday.length === 0 ? <Empty text="No appointments today." /> : d.appointmentsToday.map(a => (
                  <div key={a.id} className={css.dashRow}>
                    <b style={{ fontVariantNumeric: "tabular-nums", width: 74 }}>{time12(a.time)}</b>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      {a.patient_id ? <a href={`/tools/patients/${a.patient_id}`} style={{ color: "inherit" }}>{a.name}</a> : a.name}
                      {a.purpose && <span className={css.muted}> · {a.purpose}</span>}
                    </span>
                    <span className={a.status === "requested" ? css.badgeWarn : css.badge}>{STATUS_LABEL[a.status] ?? a.status}</span>
                  </div>
                ))}
              </Panel>

              <Panel title="Follow-ups due" hint="Review date within the next 7 days or already passed">
                {d.followUps.length === 0 ? <Empty text="Nobody is due for review. Set a next review date on the audiogram." /> : d.followUps.map(f => (
                  <div key={f.patient_id} className={css.dashRow}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <a href={`/tools/patients/${f.patient_id}`} style={{ color: "inherit", fontWeight: 600 }}>{f.name}</a>
                      <span className={css.muted}> · {f.phone || "no phone"}</span>
                    </span>
                    <span className={f.review < d.today ? css.badgeWarn : css.badge}>{f.review < d.today ? "Overdue " : "Due "}{showDate(f.review)}</span>
                  </div>
                ))}
              </Panel>

              <Panel title="Billed by month" hint="Receipts by receipt date; received amount in grey" link={{ href: "/tools/sales", label: "Sales" }}>
                <Bars
                  rows={d.monthly.map(m => ({ key: m.month, label: monthLabel(m.month), value: m.billed, text: rupees(m.billed), sub: m.billed ? `received ${rupees(m.received)}` : "", tip: `${monthLabel(m.month)}: billed ${rupees(m.billed)}, received ${rupees(m.received)}` }))}
                />
              </Panel>

              <Panel title="Hearing aids by brand" hint="Units sold in the last 12 months" link={{ href: "/tools/stock", label: "Stock" }}>
                {d.brands.length === 0 ? <Empty text="No hearing aids sold in the last 12 months." /> : (
                  <Bars rows={d.brands.map(b => ({ key: b.brand, label: b.brand, value: b.units, text: `${b.units}`, sub: rupees(b.amount), tip: `${b.brand}: ${b.units} sold, ${rupees(b.amount)}` }))} />
                )}
              </Panel>

              <Panel title="Hearing loss — degree" hint={`Worse ear, latest visit of ${d.hearing.patients} patient${d.hearing.patients === 1 ? "" : "s"} (Clark 1981 / ASHA)`}>
                <Bars rows={Object.entries(d.hearing.degree).map(([k, v]) => ({ key: k, label: k, value: v, text: String(v), tip: `${k}: ${v} patient${v === 1 ? "" : "s"}` }))} />
              </Panel>

              <Panel title="Hearing loss — type" hint="From the air-bone gap; needs BC at 500, 1K and 2K Hz">
                <Bars rows={Object.entries(d.hearing.type).map(([k, v]) => ({ key: k, label: k, value: v, text: String(v), tip: `${k}: ${v} patient${v === 1 ? "" : "s"}` }))} />
              </Panel>

              <Panel title="Warranties ending soon" hint="Hearing aid warranties ending in the next 60 days">
                {d.warranties.length === 0 ? <Empty text="No warranties end in the next 60 days." /> : d.warranties.map(w => (
                  <div key={`${w.bill_id}${w.serial}`} className={css.dashRow}>
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <a href={w.patient_id ? `/tools/patients/${w.patient_id}` : `/tools/sales/${w.bill_id}`} style={{ color: "inherit", fontWeight: 600 }}>{w.name}</a>
                      <span className={css.muted}> · {w.aid}{w.serial ? ` · ${w.serial}` : ""}</span>
                    </span>
                    <span className={css.badgeWarn}>Ends {showDate(w.expires)}</span>
                  </div>
                ))}
              </Panel>
            </div>
          </>
        )}
      </main>
    </div>
  )
}

function Panel({ title, hint, link, children }: { title: string; hint?: string; link?: { href: string; label: string }; children: React.ReactNode }) {
  return (
    <section className={css.card}>
      <div className={css.cardHead}>
        <span className={css.cardTitle}>{title}</span>
        {link && <a href={link.href} className={css.cardHint} style={{ marginLeft: "auto" }}>{link.label} →</a>}
      </div>
      <div className={css.cardBody} style={{ gap: 8 }}>
        {hint && <p className={css.muted} style={{ margin: 0 }}>{hint}</p>}
        {children}
      </div>
    </section>
  )
}

const Empty = ({ text }: { text: string }) => <p className={css.muted} style={{ margin: 0 }}>{text}</p>

// One series of horizontal bars: the value is always printed, so the chart reads as a table too.
function Bars({ rows }: { rows: { key: string; label: string; value: number; text: string; sub?: string; tip: string }[] }) {
  const max = Math.max(1, ...rows.map(r => r.value))
  const [hover, setHover] = useState<string | null>(null)
  return (
    <div className={css.bars} role="table">
      {rows.map(r => (
        <div
          key={r.key}
          className={`${css.barRow} ${hover === r.key ? css.barRowOn : ""}`}
          role="row"
          title={r.tip}
          onMouseEnter={() => setHover(r.key)}
          onMouseLeave={() => setHover(null)}
        >
          <span className={css.barLabel} role="rowheader">{r.label}</span>
          <span className={css.barTrack} role="presentation">
            {r.value > 0 && <span className={css.barFill} style={{ width: `${(r.value / max) * 100}%` }} />}
          </span>
          <span className={css.barValue} role="cell">
            {r.text}
            {r.sub && <span className={css.muted}> {r.sub}</span>}
          </span>
        </div>
      ))}
    </div>
  )
}
