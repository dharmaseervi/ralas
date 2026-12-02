"use client"

import { useCallback, useEffect, useState } from "react"
import ToolsHeader from "../ToolsHeader"
import css from "../audiogram/audiogram.module.css"
import { receiptNo, rupees, showDate } from "../patients/format"

export const BRANDS = ["Oticon", "Signia", "Widex", "Phonak", "ReSound", "Starkey", "Unitron", "Bernafon"]
export const STYLES = ["BTE", "RIC / RITE", "ITE", "ITC", "CIC", "IIC"]

type Item = {
  id: string; brand: string; model: string; style: string; serial_no: string; price: number; status: "in_stock" | "sold"
  notes: string; created_at: string; bill_id: string | null; bill_no: number | null; patient_name: string | null; bill_date: string | null
}

export default function StockPage() {
  const [status, setStatus] = useState<"in_stock" | "sold" | "all">("in_stock")
  const [q, setQ] = useState("")
  const [items, setItems] = useState<Item[] | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(async () => {
    const r = await fetch(`/api/stock?status=${status}&q=${encodeURIComponent(q)}`)
    if (r.status === 401) { window.location.href = "/tools/login?next=/tools/stock"; return }
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setMsg({ ok: false, text: d.error ?? "Could not load stock." }); return }
    setItems(d.items)
  }, [status, q])

  useEffect(() => {
    const t = setTimeout(load, 250)
    return () => clearTimeout(t)
  }, [load])

  const call = async (url: string, method: string, body?: unknown) => {
    const r = await fetch(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(d.error ?? "Something went wrong.")
    return d
  }

  const inStock = items?.filter(i => i.status === "in_stock") ?? []
  const stockValue = inStock.reduce((a, i) => a + i.price, 0)

  return (
    <div className={css.root}>
      <ToolsHeader active="stock" />
      <main className={css.main}>
        <div className={css.pageHead}>
          <h1 className={css.pageTitle}>Hearing aid stock</h1>
        </div>

        {msg && <p className={`${css.check} ${msg.ok ? css.checkinfo : css.checkerror}`} role="status" style={{ margin: 0 }}>{msg.text}</p>}

        <AddStock
          onAdd={async b => {
            try {
              const d = await call("/api/stock", "POST", b)
              setMsg({ ok: true, text: `Added ${d.added} item${d.added === 1 ? "" : "s"} to stock.` })
              await load()
              return true
            } catch (e) {
              setMsg({ ok: false, text: (e as Error).message })
              return false
            }
          }}
        />

        <section className={css.card}>
          <div className={css.cardHead}>
            <div className={css.tabs} role="tablist">
              {(["in_stock", "sold", "all"] as const).map(s => (
                <button key={s} role="tab" aria-selected={status === s} className={`${css.tab} ${status === s ? css.tabOn : ""}`} onClick={() => setStatus(s)}>
                  {s === "in_stock" ? "In stock" : s === "sold" ? "Sold" : "All"}
                </button>
              ))}
            </div>
            <input className={`${css.input} ${css.search}`} type="search" placeholder="Search brand, model or serial" value={q} onChange={e => setQ(e.target.value)} aria-label="Search stock" />
            {status !== "sold" && items && <span className={css.cardHint}>{inStock.length} in stock · {rupees(stockValue)}</span>}
          </div>
          <div className={css.list}>
            {items === null && <div className={css.empty2}>Loading…</div>}
            {items?.length === 0 && <div className={css.empty2}>{status === "in_stock" ? "Nothing in stock yet. Add hearing aids above." : "Nothing here."}</div>}
            {items?.map(i => (
              <StockRow
                key={i.id}
                item={i}
                onPrice={async price => {
                  try { await call(`/api/stock/${i.id}`, "PATCH", { price }); await load(); setMsg({ ok: true, text: "Price updated." }) }
                  catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
                }}
                onRemove={async () => {
                  try { await call(`/api/stock/${i.id}`, "DELETE"); await load(); setMsg({ ok: true, text: "Removed from stock." }) }
                  catch (e) { setMsg({ ok: false, text: (e as Error).message }) }
                }}
              />
            ))}
          </div>
        </section>
      </main>
    </div>
  )
}

function AddStock({ onAdd }: { onAdd: (b: object) => Promise<boolean> }) {
  const [brand, setBrand] = useState("")
  const [model, setModel] = useState("")
  const [style, setStyle] = useState("")
  const [price, setPrice] = useState("")
  const [serials, setSerials] = useState("")
  const [busy, setBusy] = useState(false)
  const list = serials.split(/[\n,]+/).map(s => s.trim()).filter(Boolean)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    if (await onAdd({ brand, model, style, price: Number(price || 0), serials: list })) {
      setSerials("")
    }
    setBusy(false)
  }

  return (
    <section className={css.card}>
      <div className={css.cardHead}>
        <span className={css.cardTitle}>Add to stock</span>
        <span className={css.cardHint}>One line per serial number — each becomes its own stock item</span>
      </div>
      <form className={css.cardBody} onSubmit={submit}>
        <div className={css.grid}>
          <label className={css.field}>
            <span className={css.label}>Brand</span>
            <input className={css.input} list="stock-brands" value={brand} onChange={e => setBrand(e.target.value)} required autoComplete="off" />
            <datalist id="stock-brands">{BRANDS.map(b => <option key={b} value={b} />)}</datalist>
          </label>
          <label className={css.field}>
            <span className={css.label}>Model</span>
            <input className={css.input} value={model} onChange={e => setModel(e.target.value)} placeholder="e.g. Intent 1 miniRITE" required autoComplete="off" />
          </label>
          <label className={css.field}>
            <span className={css.label}>Style</span>
            <select className={css.input} value={style} onChange={e => setStyle(e.target.value)}>
              <option value="">—</option>
              {STYLES.map(s => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label className={css.field}>
            <span className={css.label}>Selling price (₹, each)</span>
            <input className={css.input} inputMode="decimal" value={price} onChange={e => setPrice(e.target.value.replace(/[^\d.]/g, ""))} placeholder="e.g. 85000" />
          </label>
          <label className={`${css.field} ${css.span4}`}>
            <span className={css.label}>Serial numbers {list.length > 0 && `(${list.length})`}</span>
            <textarea className={css.input} rows={2} value={serials} onChange={e => setSerials(e.target.value)} placeholder={"One per line, e.g.\n2203K4567\n2203K4568"} autoComplete="off" />
          </label>
        </div>
        <div>
          <button className={`${css.btn} ${css.btnPrimary}`} disabled={busy}>
            {busy ? "Adding…" : list.length > 1 ? `Add ${list.length} items` : "Add to stock"}
          </button>
        </div>
      </form>
    </section>
  )
}

function StockRow({ item: i, onPrice, onRemove }: { item: Item; onPrice: (p: number) => void; onRemove: () => void }) {
  const [editing, setEditing] = useState(false)
  const [price, setPrice] = useState(String(i.price))
  const [confirm, setConfirm] = useState(false)
  return (
    <div className={css.listRow}>
      <div className={css.rowMain}>
        {i.brand} {i.model}
        <div className={css.muted} style={{ fontWeight: 400 }}>{[i.style, i.serial_no ? `S/N ${i.serial_no}` : "No serial"].filter(Boolean).join(" · ")}</div>
      </div>
      <div className={css.hideNarrow}>{rupees(i.price)}</div>
      <div className={css.hideNarrow}>
        {i.status === "sold" && i.bill_id ? (
          <a href={`/tools/sales/${i.bill_id}`} className={css.muted}>Sold · {receiptNo(i.bill_no!)} · {i.patient_name} · {showDate(i.bill_date)}</a>
        ) : (
          <span className={css.badge}>In stock</span>
        )}
      </div>
      <div className={css.rowActions}>
        {i.status === "in_stock" && (editing ? (
          <form style={{ display: "flex", gap: 6 }} onSubmit={e => { e.preventDefault(); setEditing(false); onPrice(Number(price)) }}>
            <input className={css.input} style={{ width: 110, padding: "6px 9px" }} inputMode="decimal" value={price} onChange={e => setPrice(e.target.value.replace(/[^\d.]/g, ""))} aria-label="New price" />
            <button className={css.btn}>Save</button>
          </form>
        ) : confirm ? (
          <>
            <button className={`${css.btn} ${css.btnDanger}`} onClick={() => { setConfirm(false); onRemove() }}>Remove</button>
            <button className={css.btn} onClick={() => setConfirm(false)}>Keep</button>
          </>
        ) : (
          <>
            <button className={css.btn} onClick={() => setEditing(true)}>Price</button>
            <button className={css.btn} onClick={() => setConfirm(true)}>Remove</button>
          </>
        ))}
      </div>
    </div>
  )
}
