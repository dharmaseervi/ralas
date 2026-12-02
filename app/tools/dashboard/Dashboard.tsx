"use client"

import { useEffect, useState } from "react"
import {
  AlertCircle, ArrowUpRight, CalendarCheck, CalendarDays, CalendarPlus, Clock, Ear, Globe, IndianRupee, Package,
  Receipt, ShieldCheck, Stethoscope, UserRound, Wallet,
  type LucideIcon,
} from "lucide-react"
import ToolsHeader, { type Me } from "../ToolsHeader"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"
import css from "../audiogram/audiogram.module.css"
import { rupees, showDate } from "../patients/format"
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

const GREEN = "#2e9945"
const monthShort = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "short", timeZone: "UTC" })
const monthLong = (m: string) => new Date(`${m}-01T12:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" })
const compact = (n: number) => (n >= 10_000_000 ? `₹${+(n / 10_000_000).toFixed(1)}Cr` : n >= 100_000 ? `₹${+(n / 100_000).toFixed(1)}L` : n >= 1000 ? `₹${+(n / 1000).toFixed(1)}k` : `₹${n}`)
const greeting = () => {
  const h = new Date().getHours()
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"
}

export default function Dashboard() {
  const [d, setD] = useState<Data | null>(null)
  const [me, setMe] = useState<Me | null>(null)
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

  const first = me?.name.split(/\s+/)[0]
  const collected = d && d.sales.billed > 0 ? Math.min(100, Math.round((d.sales.received / d.sales.billed) * 100)) : 0

  return (
    <div className={css.root}>
      <ToolsHeader active="dashboard" onMe={setMe} />
      <main className="mx-auto flex max-w-[1240px] flex-col gap-6 px-4 pb-14 pt-6 sm:px-6">
        {/* Heading */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-bold leading-tight tracking-tight" style={{ fontFamily: "var(--ag-display), system-ui, sans-serif" }}>
              {greeting()}{first ? `, ${first}` : ""}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {d ? new Date(`${d.today}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }) : "Here is how the clinic is doing."}
              {d ? ` · ${d.counts.patients} patients on file` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Action href="/tools/audiogram?new=1" icon={Ear} label="New visit" primary />
            <Action href="/tools/sales/new" icon={Receipt} label="New receipt" />
            <Action href="/tools/appointments" icon={CalendarPlus} label="Book appointment" />
            <Action href="/tools/stock" icon={Package} label="Add stock" />
          </div>
        </div>

        {error && <p className={`${css.check} ${css.checkerror}`} role="alert" style={{ margin: 0 }}>{error}</p>}
        {!d && !error && <DashboardSkeleton />}

        {d && (
          <>
            {/* Key numbers */}
            <section className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Today at a glance">
              <Stat icon={Stethoscope} label="Patients seen today" value={String(d.counts.visits_today)} sub={`${d.counts.visits_month} visits this month`} />
              <Stat icon={CalendarCheck} label="Appointments today" value={String(d.appointmentsToday.length)} sub={d.appointmentsToday.length ? `Next: ${time12(d.appointmentsToday[0].time)}` : "Nothing booked"} />
              <Stat
                icon={Globe}
                label="Website requests"
                value={String(d.counts.requests)}
                sub={d.counts.requests ? "Waiting to be confirmed" : "All caught up"}
                tone={d.counts.requests > 0 ? "warn" : "ok"}
                href="/tools/appointments"
              />
              <Stat icon={UserRound} label="New patients (month)" value={String(d.counts.new_patients_month)} sub={`${d.counts.returning_month} follow-up visits`} />
            </section>

            {/* Money */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <Panel className="lg:col-span-2" title="Billed by month" hint="Last 6 months, by receipt date" action={{ href: "/tools/sales", label: "Sales" }}>
                <MonthChart rows={d.monthly} />
              </Panel>
              <Panel title={monthLong(d.today.slice(0, 7))} hint="This month's money">
                <div className="flex flex-col gap-4">
                  <Money icon={IndianRupee} label="Billed" value={rupees(d.sales.billed)} />
                  <div>
                    <Money icon={Wallet} label="Received" value={rupees(d.sales.received)} />
                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={collected} aria-valuemin={0} aria-valuemax={100} aria-label="Share of billed amount received">
                      <div className="h-full rounded-full" style={{ width: `${collected}%`, background: GREEN }} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{d.sales.billed > 0 ? `${collected}% of billed amount collected` : "No receipts this month yet"}</p>
                  </div>
                  <Money icon={AlertCircle} label="Balance due (all receipts)" value={rupees(d.sales.outstanding)} warn={d.sales.outstanding > 0} />
                  <Money icon={Ear} label="Hearing aids sold" value={String(d.sales.aids)} />
                </div>
              </Panel>
            </section>

            {/* Today */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <Panel title="Today's appointments" action={{ href: "/tools/appointments", label: "All appointments" }}>
                {d.appointmentsToday.length === 0 ? <Empty icon={CalendarDays} text="No appointments today." /> : (
                  <ul className="flex flex-col divide-y">
                    {d.appointmentsToday.map(a => (
                      <li key={a.id} className="flex items-center gap-3 py-2.5">
                        <span className="flex h-9 w-[4.25rem] shrink-0 items-center justify-center rounded-lg bg-accent text-[12.5px] font-bold tabular-nums text-accent-foreground">{time12(a.time)}</span>
                        <div className="min-w-0 flex-1">
                          {a.patient_id
                            ? <a href={`/tools/patients/${a.patient_id}`} className="block truncate text-sm font-semibold hover:underline">{a.name}</a>
                            : <span className="block truncate text-sm font-semibold">{a.name}</span>}
                          {a.purpose && <span className="block truncate text-xs text-muted-foreground">{a.purpose}</span>}
                        </div>
                        <Badge variant={a.status === "requested" ? "outline" : "secondary"} className={cn(a.status === "requested" && "border-amber-300 bg-amber-50 text-amber-800")}>
                          {STATUS_LABEL[a.status] ?? a.status}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Follow-ups due" hint="Review date within 7 days, or already passed">
                {d.followUps.length === 0 ? <Empty icon={Clock} text="Nobody is due for review. Set a next review date on the audiogram." /> : (
                  <ul className="flex flex-col divide-y">
                    {d.followUps.map(f => {
                      const late = f.review < d.today
                      return (
                        <li key={f.patient_id} className="flex items-center gap-3 py-2.5">
                          <Avatar name={f.name} />
                          <div className="min-w-0 flex-1">
                            <a href={`/tools/patients/${f.patient_id}`} className="block truncate text-sm font-semibold hover:underline">{f.name}</a>
                            <span className="block truncate text-xs text-muted-foreground">{f.phone || "No phone"}{f.op_no ? ` · OP ${f.op_no}` : ""}</span>
                          </div>
                          <Badge variant="outline" className={cn("whitespace-nowrap", late ? "border-red-200 bg-red-50 text-red-700" : "border-amber-300 bg-amber-50 text-amber-800")}>
                            {late ? "Overdue" : "Due"} {showDate(f.review)}
                          </Badge>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </Panel>
            </section>

            {/* Hearing summary and brands */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              <Panel title="Hearing loss: degree" hint={`Worse ear, latest visit of ${d.hearing.patients} patient${d.hearing.patients === 1 ? "" : "s"}`}>
                <Bars rows={Object.entries(d.hearing.degree).map(([k, v]) => ({ key: k, label: k.replace(/ hearing loss$/, ""), value: v, text: String(v), tip: `${k}: ${v} patient${v === 1 ? "" : "s"}` }))} />
              </Panel>
              <Panel title="Hearing loss: type" hint="From the air-bone gap (needs BC at 500, 1K, 2K Hz)">
                <Bars rows={Object.entries(d.hearing.type).map(([k, v]) => ({ key: k, label: k, value: v, text: String(v), tip: `${k}: ${v} patient${v === 1 ? "" : "s"}` }))} />
              </Panel>
              <Panel title="Hearing aids by brand" hint="Units sold, last 12 months" action={{ href: "/tools/stock", label: "Stock" }}>
                {d.brands.length === 0 ? <Empty icon={Package} text="No hearing aids sold in the last 12 months." /> : (
                  <Bars rows={d.brands.map(b => ({ key: b.brand, label: b.brand, value: b.units, text: String(b.units), sub: compact(b.amount), tip: `${b.brand}: ${b.units} sold, ${rupees(b.amount)}` }))} />
                )}
              </Panel>
            </section>

            <Panel title="Warranties ending soon" hint="Hearing aid warranties ending in the next 60 days">
              {d.warranties.length === 0 ? <Empty icon={ShieldCheck} text="No warranties end in the next 60 days." /> : (
                <ul className="grid gap-x-8 sm:grid-cols-2">
                  {d.warranties.map(w => (
                    <li key={`${w.bill_id}${w.serial}`} className="flex items-center gap-3 border-b py-2.5">
                      <Avatar name={w.name} />
                      <div className="min-w-0 flex-1">
                        <a href={w.patient_id ? `/tools/patients/${w.patient_id}` : `/tools/sales/${w.bill_id}`} className="block truncate text-sm font-semibold hover:underline">{w.name}</a>
                        <span className="block truncate text-xs text-muted-foreground">{w.aid}{w.serial ? ` · ${w.serial}` : ""}</span>
                      </div>
                      <Badge variant="outline" className="whitespace-nowrap border-amber-300 bg-amber-50 text-amber-800">Ends {showDate(w.expires)}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </>
        )}
      </main>
    </div>
  )
}

function Action({ href, icon: Icon, label, primary }: { href: string; icon: LucideIcon; label: string; primary?: boolean }) {
  return (
    <a
      href={href}
      className={cn(
        "inline-flex h-9 items-center gap-2 rounded-lg px-3.5 text-[13px] font-semibold transition-colors",
        primary ? "bg-primary text-primary-foreground hover:bg-primary/90" : "border bg-card text-foreground hover:bg-accent",
      )}
    >
      <Icon className="h-4 w-4" />
      {label}
    </a>
  )
}

function Stat({ icon: Icon, label, value, sub, tone, href }: { icon: LucideIcon; label: string; value: string; sub?: string; tone?: "ok" | "warn"; href?: string }) {
  const body = (
    <div className={cn("flex h-full flex-col gap-3 rounded-2xl border bg-card p-4 shadow-sm transition-shadow", href && "hover:shadow-md")}>
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] font-medium text-muted-foreground">{label}</span>
        <span className={cn("flex h-8 w-8 items-center justify-center rounded-lg", tone === "warn" ? "bg-amber-100 text-amber-700" : "bg-accent text-accent-foreground")}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <div>
        <div className="text-[30px] font-bold leading-none tabular-nums" style={{ fontFamily: "var(--ag-display), system-ui, sans-serif" }}>{value}</div>
        {sub && <div className={cn("mt-1.5 text-xs", tone === "warn" ? "font-medium text-amber-700" : "text-muted-foreground")}>{sub}</div>}
      </div>
    </div>
  )
  return href ? <a href={href} className="block">{body}</a> : body
}

function Panel({ title, hint, action, className, children }: { title: string; hint?: string; action?: { href: string; label: string }; className?: string; children: React.ReactNode }) {
  return (
    <section className={cn("flex min-w-0 flex-col rounded-2xl border bg-card shadow-sm", className)}>
      <div className="flex items-start justify-between gap-3 px-5 pb-1 pt-4">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold leading-tight">{title}</h2>
          {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
        </div>
        {action && (
          <a href={action.href} className="inline-flex shrink-0 items-center gap-0.5 text-xs font-semibold text-primary hover:underline">
            {action.label}
            <ArrowUpRight className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
      <div className="flex-1 px-5 pb-4 pt-3">{children}</div>
    </section>
  )
}

function Money({ icon: Icon, label, value, warn }: { icon: LucideIcon; label: string; value: string; warn?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", warn ? "bg-amber-100 text-amber-700" : "bg-accent text-accent-foreground")}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1 text-[13px] text-muted-foreground">{label}</div>
      <div className={cn("text-[17px] font-bold tabular-nums", warn && "text-amber-700")}>{value}</div>
    </div>
  )
}

function Avatar({ name }: { name: string }) {
  const ini = name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join("") || "?"
  return <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-[12px] font-bold text-accent-foreground">{ini}</span>
}

function Empty({ icon: Icon, text }: { icon: LucideIcon; text: string }) {
  return (
    <div className="flex flex-col items-center gap-2 py-6 text-center">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground"><Icon className="h-5 w-5" /></span>
      <p className="max-w-[26ch] text-sm text-muted-foreground">{text}</p>
    </div>
  )
}

// Six monthly columns. The amount is printed above each column, so the chart also reads as a table.
function MonthChart({ rows }: { rows: { month: string; billed: number; received: number }[] }) {
  const max = Math.max(1, ...rows.map(r => r.billed))
  const [hover, setHover] = useState<string | null>(null)
  const empty = rows.every(r => r.billed === 0)
  return (
    <div>
      <div className="flex h-56 items-end gap-2 sm:gap-4" role="table" aria-label="Billed by month">
        {rows.map((r, i) => {
          const h = (r.billed / max) * 100
          const on = hover === r.month
          const current = i === rows.length - 1
          return (
            <div
              key={r.month}
              role="row"
              className="flex h-full min-w-0 flex-1 flex-col justify-end gap-1.5"
              title={`${monthLong(r.month)}: billed ${rupees(r.billed)}, received ${rupees(r.received)}`}
              onMouseEnter={() => setHover(r.month)}
              onMouseLeave={() => setHover(null)}
            >
              <span role="cell" className={cn("text-center text-[11.5px] font-semibold tabular-nums", r.billed ? "text-foreground" : "text-muted-foreground")}>{r.billed ? compact(r.billed) : "—"}</span>
              <div className="relative flex min-h-[3px] flex-1 items-end">
                <div
                  className="w-full rounded-t-md transition-[filter,opacity]"
                  style={{ height: `${Math.max(h, r.billed ? 2 : 0)}%`, background: GREEN, opacity: current || on ? 1 : 0.62, filter: on ? "brightness(0.9)" : undefined }}
                />
              </div>
            </div>
          )
        })}
      </div>
      <div className="mt-2 flex gap-2 border-t pt-2 sm:gap-4">
        {rows.map((r, i) => (
          <span key={r.month} className={cn("min-w-0 flex-1 text-center text-xs", i === rows.length - 1 ? "font-semibold text-foreground" : "text-muted-foreground")}>{monthShort(r.month)}</span>
        ))}
      </div>
      {empty && <p className="mt-3 text-center text-xs text-muted-foreground">No receipts yet. Totals appear here as you bill.</p>}
    </div>
  )
}

// One series of horizontal bars: the value is always printed, so the chart reads as a table too.
function Bars({ rows }: { rows: { key: string; label: string; value: number; text: string; sub?: string; tip: string }[] }) {
  const max = Math.max(1, ...rows.map(r => r.value))
  const [hover, setHover] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-1" role="table">
      {rows.map(r => (
        <div
          key={r.key}
          role="row"
          title={r.tip}
          onMouseEnter={() => setHover(r.key)}
          onMouseLeave={() => setHover(null)}
          className={cn("grid grid-cols-[minmax(76px,118px)_minmax(0,1fr)_auto] items-center gap-3 rounded-md px-1.5 py-1.5 text-[13px]", hover === r.key && "bg-accent")}
        >
          <span role="rowheader" className="truncate">{r.label}</span>
          <span role="presentation" className="h-2.5 overflow-hidden rounded-full bg-muted">
            {r.value > 0 && <span className="block h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: GREEN }} />}
          </span>
          <span role="cell" className="min-w-[2rem] whitespace-nowrap text-right font-bold tabular-nums">
            {r.text}
            {r.sub && <span className="ml-1.5 font-normal text-muted-foreground">{r.sub}</span>}
          </span>
        </div>
      ))}
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map(i => <div key={i} className="h-[116px] animate-pulse rounded-2xl border bg-card" />)}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="h-72 animate-pulse rounded-2xl border bg-card lg:col-span-2" />
        <div className="h-72 animate-pulse rounded-2xl border bg-card" />
      </div>
    </div>
  )
}
