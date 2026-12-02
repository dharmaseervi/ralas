"use client"

import { useCallback, useEffect, useState } from "react"
import ToolsHeader, { type Me } from "../../ToolsHeader"
import css from "../../audiogram/audiogram.module.css"
import SheetOutput from "../../SheetOutput"
import InvoiceSheet, { type Bill } from "../InvoiceSheet"
import { receiptNo, rupees } from "../../patients/format"
import { PAYMENT_MODES } from "../catalog"

export default function Receipt({ id }: { id: string }) {
  const [me, setMe] = useState<Me | null>(null)
  const [bill, setBill] = useState<Bill | null>(null)
  const [error, setError] = useState("")
  const [amount, setAmount] = useState("")
  const [mode, setMode] = useState("Cash")
  const [confirmCancel, setConfirmCancel] = useState(false)

  const load = useCallback(async () => {
    const r = await fetch(`/api/bills/${id}`)
    if (r.status === 401) { window.location.href = `/tools/login?next=/tools/sales/${id}`; return }
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? "Could not load the receipt."); return }
    setBill(d.bill)
  }, [id])

  useEffect(() => { load() }, [load])

  const patch = async (body: object) => {
    setError("")
    const r = await fetch(`/api/bills/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) { setError(d.error ?? "Something went wrong."); return false }
    await load()
    return true
  }

  const balance = bill ? Math.round((bill.total - bill.paid) * 100) / 100 : 0

  return (
    <div className={css.root}>
      <ToolsHeader active="sales" onMe={setMe} />
      <main className={css.main}>
        {error && <p className={`${css.check} ${css.checkerror} ${css.noPrint}`} role="alert" style={{ margin: 0 }}>{error}</p>}

        {!bill && !error && <p className={css.muted}>Loading…</p>}
        {bill && (
          <SheetOutput
            fileName={`Invoice_${receiptNo(bill.bill_no)}_${bill.patient_name.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "")}`}
            subject="Invoice"
            version={JSON.stringify(bill)}
            leading={
              <>
                <a href="/tools/sales" className={css.btn} style={{ textDecoration: "none" }}>← Receipts</a>
                {bill.patient_id && <a href={`/tools/patients/${bill.patient_id}`} className={css.btn} style={{ textDecoration: "none" }}>Patient record</a>}
              </>
            }
          >
            <InvoiceSheet bill={bill} signatory={bill.created_by_name} />
          </SheetOutput>
        )}

        {bill && !bill.cancelled && (
          <section className={`${css.card} ${css.noPrint}`} style={{ width: "100%", maxWidth: "210mm", margin: "0 auto" }}>
            <div className={css.cardHead}>
              <span className={css.cardTitle}>Record a payment</span>
              <span className={css.cardHint}>{balance > 0 ? `${rupees(balance)} still due` : "Fully paid"}</span>
            </div>
            <div className={css.cardBody}>
              {balance > 0 ? (
                <form
                  style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "flex-end" }}
                  onSubmit={async e => {
                    e.preventDefault()
                    if (await patch({ payment: { amount: Number(amount), mode } })) setAmount("")
                  }}
                >
                  <label className={css.field} style={{ width: 160 }}>
                    <span className={css.label}>Amount (₹)</span>
                    <input className={css.input} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value.replace(/[^\d.]/g, ""))} required />
                  </label>
                  <label className={css.field} style={{ width: 160 }}>
                    <span className={css.label}>Mode</span>
                    <select className={css.input} value={mode} onChange={e => setMode(e.target.value)}>
                      {PAYMENT_MODES.map(m => <option key={m}>{m}</option>)}
                    </select>
                  </label>
                  <button className={`${css.btn} ${css.btnPrimary}`}>Add payment</button>
                  <button type="button" className={css.btn} onClick={() => setAmount(String(balance))}>Full balance</button>
                </form>
              ) : (
                <p className={css.note} style={{ margin: 0 }}>Nothing is due on this receipt.</p>
              )}
              {me?.role === "admin" && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                  {confirmCancel ? (
                    <>
                      <span className={css.note}>Cancel this receipt? Hearing aids on it go back into stock.</span>
                      <button className={`${css.btn} ${css.btnDanger}`} onClick={async () => { setConfirmCancel(false); await patch({ cancel: true }) }}>Yes, cancel receipt</button>
                      <button className={css.btn} onClick={() => setConfirmCancel(false)}>Keep it</button>
                    </>
                  ) : (
                    <button className={css.btn} onClick={() => setConfirmCancel(true)}>Cancel receipt</button>
                  )}
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  )
}
