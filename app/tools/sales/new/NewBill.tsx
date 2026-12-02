"use client"

import { useEffect, useMemo, useState } from "react"
import ToolsHeader from "../../ToolsHeader"
import css from "../../audiogram/audiogram.module.css"
import { rupees } from "../../patients/format"
import { ACCESSORIES, type Item, PAYMENT_MODES, SERVICES } from "../catalog"
import { BRANDS, STYLES } from "../../stock/StockPage"

type Patient = { id: string; name: string; phone: string; op_no: string }
type StockItem = { id: string; brand: string; model: string; style: string; serial_no: string; price: number }

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())
const blank = (kind: Item["kind"], over: Partial<Item> = {}): Item => ({
  kind, description: "", brand: "", model: "", serial: "", ear: "", qty: 1, price: 0, warrantyMonths: kind === "hearing_aid" ? 24 : 0, stockId: null, ...over,
})

export default function NewBill() {
  const [patient, setPatient] = useState<Patient | null>(null)
  const [walkInName, setWalkInName] = useState("")
  const [walkInPhone, setWalkInPhone] = useState("")
  const [search, setSearch] = useState("")
  const [results, setResults] = useState<Patient[]>([])
  const [date, setDate] = useState(today())
  const [items, setItems] = useState<Item[]>([])
  const [stock, setStock] = useState<StockItem[]>([])
  const [discount, setDiscount] = useState("")
  const [paid, setPaid] = useState("")
  const [mode, setMode] = useState("Cash")
  const [notes, setNotes] = useState("")
  const [error, setError] = useState("")
  const [busy, setBusy] = useState(false)

  // ?patient=<id> (from a patient's page) preselects that patient.
  useEffect(() => {
    const pid = new URLSearchParams(window.location.search).get("patient")
    if (pid) {
      fetch(`/api/records/patients/${pid}`).then(r => r.json()).then(d => { if (d.patient) setPatient(d.patient) }).catch(() => {})
    }
    fetch("/api/stock?status=in_stock").then(r => r.json()).then(d => setStock(d.items ?? [])).catch(() => {})
  }, [])

  useEffect(() => {
    if (patient || search.trim().length < 2) { setResults([]); return }
    const ctrl = new AbortController()
    const t = setTimeout(() => {
      fetch(`/api/records/patients?q=${encodeURIComponent(search)}`, { signal: ctrl.signal })
        .then(r => r.json()).then(d => setResults((d.patients ?? []).slice(0, 6))).catch(() => {})
    }, 250)
    return () => { clearTimeout(t); ctrl.abort() }
  }, [search, patient])

  const usedStock = new Set(items.map(i => i.stockId).filter(Boolean))
  const available = stock.filter(s => !usedStock.has(s.id))
  const subtotal = useMemo(() => items.reduce((a, i) => a + i.qty * (Number(i.price) || 0), 0), [items])
  const total = Math.max(0, subtotal - (Number(discount) || 0))

  const update = (idx: number, patch: Partial<Item>) => setItems(list => list.map((it, i) => (i === idx ? { ...it, ...patch } : it)))
  const remove = (idx: number) => setItems(list => list.filter((_, i) => i !== idx))

  const submit = async () => {
    setError("")
    if (!patient && !walkInName.trim()) { setError("Choose a patient or enter a name."); return }
    if (items.length === 0) { setError("Add at least one item."); return }
    setBusy(true)
    try {
      const r = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId: patient?.id ?? null,
          patientName: walkInName,
          patientPhone: walkInPhone,
          date,
          items: items.map(i => ({ ...i, price: Number(i.price) || 0 })),
          discount: Number(discount) || 0,
          paid: Number(paid) || 0,
          mode,
          notes,
        }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.status === 401) { setError("Your sign-in expired. Sign in again in a new tab, then press Save receipt."); return }
      if (!r.ok) throw new Error(d.error ?? "Could not save the receipt.")
      window.location.href = `/tools/sales/${d.id}`
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const money = (v: string) => v.replace(/[^\d.]/g, "")

  return (
    <div className={css.root}>
      <ToolsHeader active="sales" />
      <main className={css.main} style={{ maxWidth: 960 }}>
        <div className={css.pageHead}>
          <a href="/tools/sales" className={css.btn} style={{ textDecoration: "none" }}>← Receipts</a>
          <h1 className={css.pageTitle} style={{ marginLeft: 6 }}>New receipt</h1>
        </div>

        <section className={css.card}>
          <div className={css.cardHead}><span className={css.cardTitle}>Patient</span></div>
          <div className={css.cardBody}>
            {patient ? (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <b>{patient.name}</b>
                  <div className={css.muted}>{[patient.op_no && `OP ${patient.op_no}`, patient.phone].filter(Boolean).join(" · ") || "Saved patient"}</div>
                </div>
                <button className={css.btn} onClick={() => setPatient(null)}>Change</button>
              </div>
            ) : (
              <>
                <label className={css.field}>
                  <span className={css.label}>Find a saved patient</span>
                  <input className={css.input} type="search" value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, OP No. or phone" autoComplete="off" />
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
                    <span className={css.label}>Or walk-in name</span>
                    <input className={css.input} value={walkInName} onChange={e => setWalkInName(e.target.value)} autoComplete="off" />
                  </label>
                  <label className={`${css.field} ${css.span2}`}>
                    <span className={css.label}>Phone</span>
                    <input className={css.input} type="tel" value={walkInPhone} onChange={e => setWalkInPhone(e.target.value)} autoComplete="off" />
                  </label>
                </div>
              </>
            )}
            <label className={css.field} style={{ maxWidth: 220 }}>
              <span className={css.label}>Receipt date</span>
              <input className={css.input} type="date" value={date} onChange={e => setDate(e.target.value)} />
            </label>
          </div>
        </section>

        <section className={css.card}>
          <div className={css.cardHead}>
            <span className={css.cardTitle}>Items</span>
            <span className={css.cardHint}>Hearing aids from stock are marked sold when you save</span>
          </div>
          <div className={css.cardBody}>
            {items.map((it, idx) => (
              <ItemEditor key={idx} it={it} onChange={p => update(idx, p)} onRemove={() => remove(idx)} />
            ))}
            {items.length === 0 && <p className={css.note} style={{ margin: 0 }}>Add what the patient is paying for.</p>}

            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <select
                className={css.input}
                style={{ width: "auto", maxWidth: "100%" }}
                value=""
                onChange={e => {
                  const s = available.find(x => x.id === e.target.value)
                  if (s) setItems(l => [...l, blank("hearing_aid", { brand: s.brand, model: s.model, description: s.style, serial: s.serial_no, price: s.price, stockId: s.id })])
                }}
                aria-label="Add a hearing aid from stock"
              >
                <option value="">+ Hearing aid from stock ({available.length})</option>
                {available.map(s => (
                  <option key={s.id} value={s.id}>{s.brand} {s.model}{s.serial_no ? ` · ${s.serial_no}` : ""} · {rupees(s.price)}</option>
                ))}
              </select>
              <button type="button" className={css.btn} onClick={() => setItems(l => [...l, blank("hearing_aid")])}>+ Hearing aid (not in stock list)</button>
              <select className={css.input} style={{ width: "auto" }} value="" onChange={e => { if (e.target.value) setItems(l => [...l, blank("service", { description: e.target.value === "_other" ? "" : e.target.value })]) }} aria-label="Add a service">
                <option value="">+ Service</option>
                {SERVICES.map(s => <option key={s}>{s}</option>)}
                <option value="_other">Other service…</option>
              </select>
              <select className={css.input} style={{ width: "auto" }} value="" onChange={e => { if (e.target.value) setItems(l => [...l, blank("accessory", { description: e.target.value === "_other" ? "" : e.target.value })]) }} aria-label="Add an accessory">
                <option value="">+ Accessory</option>
                {ACCESSORIES.map(s => <option key={s}>{s}</option>)}
                <option value="_other">Other accessory…</option>
              </select>
            </div>
          </div>
        </section>

        <section className={css.card}>
          <div className={css.cardHead}><span className={css.cardTitle}>Payment</span></div>
          <div className={css.cardBody}>
            <div className={css.grid}>
              <label className={css.field}>
                <span className={css.label}>Discount (₹)</span>
                <input className={css.input} inputMode="decimal" value={discount} onChange={e => setDiscount(money(e.target.value))} placeholder="0" />
              </label>
              <label className={css.field}>
                <span className={css.label}>Paid now (₹)</span>
                <input className={css.input} inputMode="decimal" value={paid} onChange={e => setPaid(money(e.target.value))} placeholder="0" />
              </label>
              <label className={css.field}>
                <span className={css.label}>Payment mode</span>
                <select className={css.input} value={mode} onChange={e => setMode(e.target.value)}>
                  {PAYMENT_MODES.map(m => <option key={m}>{m}</option>)}
                </select>
              </label>
              <div className={css.field}>
                <span className={css.label}>&nbsp;</span>
                <button type="button" className={css.btn} onClick={() => setPaid(String(total))} disabled={total <= 0}>Paid in full</button>
              </div>
              <label className={`${css.field} ${css.span4}`}>
                <span className={css.label}>Notes (printed on the receipt)</span>
                <input className={css.input} value={notes} onChange={e => setNotes(e.target.value)} placeholder="e.g. Trial period 7 days" />
              </label>
            </div>
            <div className={css.totals}>
              <span>Subtotal</span><b>{rupees(subtotal)}</b>
              {Number(discount) > 0 && <><span>Discount</span><b>− {rupees(Number(discount))}</b></>}
              <span>Total</span><b style={{ fontSize: 20 }}>{rupees(total)}</b>
              <span>Balance after this payment</span><b>{rupees(Math.max(0, total - (Number(paid) || 0)))}</b>
            </div>
            {error && <p className={`${css.check} ${css.checkerror}`} role="alert" style={{ margin: 0 }}>{error}</p>}
            <div>
              <button className={`${css.btn} ${css.btnPrimary}`} onClick={submit} disabled={busy} style={{ padding: "11px 18px" }}>
                {busy ? "Saving…" : "Save receipt"}
              </button>
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

function ItemEditor({ it, onChange, onRemove }: { it: Item; onChange: (p: Partial<Item>) => void; onRemove: () => void }) {
  const fromStock = !!it.stockId
  const kindLabel = it.kind === "hearing_aid" ? "Hearing aid" : it.kind === "service" ? "Service" : "Accessory"
  return (
    <div className={css.itemBox}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span className={css.badge}>{kindLabel}{fromStock ? " · from stock" : ""}</span>
        <div style={{ flex: 1 }} />
        <button type="button" className={css.btn} onClick={onRemove} aria-label="Remove item">Remove</button>
      </div>
      <div className={css.grid}>
        {it.kind === "hearing_aid" ? (
          <>
            <label className={css.field}>
              <span className={css.label}>Brand</span>
              <input className={css.input} list="bill-brands" value={it.brand} onChange={e => onChange({ brand: e.target.value })} disabled={fromStock} />
              <datalist id="bill-brands">{BRANDS.map(b => <option key={b} value={b} />)}</datalist>
            </label>
            <label className={css.field}>
              <span className={css.label}>Model</span>
              <input className={css.input} value={it.model} onChange={e => onChange({ model: e.target.value })} disabled={fromStock} />
            </label>
            <label className={css.field}>
              <span className={css.label}>Style</span>
              <select className={css.input} value={it.description} onChange={e => onChange({ description: e.target.value })} disabled={fromStock}>
                <option value="">—</option>
                {STYLES.map(s => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label className={css.field}>
              <span className={css.label}>Serial no.</span>
              <input className={css.input} value={it.serial} onChange={e => onChange({ serial: e.target.value })} disabled={fromStock} />
            </label>
            <label className={css.field}>
              <span className={css.label}>Ear</span>
              <select className={css.input} value={it.ear} onChange={e => onChange({ ear: e.target.value as Item["ear"] })}>
                <option value="">—</option><option>Right</option><option>Left</option><option>Both</option>
              </select>
            </label>
            <label className={css.field}>
              <span className={css.label}>Warranty (months)</span>
              <input className={css.input} inputMode="numeric" value={it.warrantyMonths || ""} onChange={e => onChange({ warrantyMonths: Number(e.target.value.replace(/\D/g, "")) || 0 })} />
            </label>
          </>
        ) : (
          <label className={`${css.field} ${css.span2}`}>
            <span className={css.label}>Description</span>
            <input className={css.input} value={it.description} onChange={e => onChange({ description: e.target.value })} />
          </label>
        )}
        {!fromStock && (
          <label className={css.field}>
            <span className={css.label}>Qty</span>
            <input className={css.input} inputMode="numeric" value={it.qty} onChange={e => onChange({ qty: Math.max(1, Number(e.target.value.replace(/\D/g, "")) || 1) })} />
          </label>
        )}
        <label className={css.field}>
          <span className={css.label}>Price (₹{it.qty > 1 ? " each" : ""})</span>
          <input className={css.input} inputMode="decimal" value={it.price || ""} onChange={e => onChange({ price: Number(e.target.value.replace(/[^\d.]/g, "")) || 0 })} />
        </label>
      </div>
    </div>
  )
}
