"use client"

import { useCallback, useEffect, useState } from "react"
import ToolsHeader, { type Me } from "../../ToolsHeader"
import css from "../../audiogram/audiogram.module.css"
import { receiptNo, rupees, showDate } from "../../patients/format"
import { type Item, PAYMENT_MODES, itemDetail, itemTitle } from "../catalog"

type Payment = { amount: number; mode: string; at: string; by: string }
type Bill = {
  id: string; bill_no: number; bill_date: string; patient_id: string | null; patient_name: string; patient_phone: string
  op_no: string | null; age: string | null; sex: string | null; address: string | null
  items: Item[]; subtotal: number; discount: number; total: number; paid: number; payments: Payment[]
  notes: string; cancelled: boolean; created_by_name: string | null
}

const addMonths = (date: string, months: number) => {
  const d = new Date(`${date}T00:00:00`)
  d.setMonth(d.getMonth() + months)
  return d.toLocaleDateString("en-GB")
}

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

  const print = () => {
    const prev = document.title
    if (bill) document.title = `Receipt_${receiptNo(bill.bill_no)}_${bill.patient_name.replace(/\s+/g, "_")}`
    window.addEventListener("afterprint", () => { document.title = prev }, { once: true })
    window.print()
  }

  return (
    <div className={css.root}>
      <ToolsHeader active="sales" onMe={setMe} />
      <main className={css.main} style={{ maxWidth: 900 }}>
        <div className={`${css.pageHead} ${css.noPrint}`}>
          <a href="/tools/sales" className={css.btn} style={{ textDecoration: "none" }}>← Receipts</a>
          <div style={{ flex: 1 }} />
          {bill?.patient_id && <a href={`/tools/patients/${bill.patient_id}`} className={css.btn} style={{ textDecoration: "none" }}>Patient record</a>}
          {bill && <button className={`${css.btn} ${css.btnPrimary}`} onClick={print}>Print receipt</button>}
        </div>

        {error && <p className={`${css.check} ${css.checkerror} ${css.noPrint}`} role="alert" style={{ margin: 0 }}>{error}</p>}

        {bill && (
          <article className={css.receipt}>
            <header className={css.lh}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/ralas-logo-mark.png" alt="" className={css.lhLogo} />
              <div>
                <div className={css.lhKn}>ರಾಲಾಸ್ ವಾಕ್ ಮತ್ತು ಶ್ರವಣ ಕ್ಲಿನಿಕ್</div>
                <div className={css.lhEn}>Ralas Speech And Hearing Clinic</div>
              </div>
            </header>
            <div className={css.receiptTitle}>
              <b>{bill.cancelled ? "CANCELLED RECEIPT" : "PAYMENT RECEIPT"}</b>
              <span>{receiptNo(bill.bill_no)} · {showDate(bill.bill_date)}</span>
            </div>
            <div className={css.receiptParty}>
              <div><span className={css.ptLabel}>Received from</span><div className={css.ptValue}>{bill.patient_name}</div></div>
              <div><span className={css.ptLabel}>Phone</span><div className={css.ptValue}>{bill.patient_phone || "—"}</div></div>
              <div><span className={css.ptLabel}>OP No.</span><div className={css.ptValue}>{bill.op_no || "—"}</div></div>
            </div>

            <table className={css.receiptTable}>
              <thead>
                <tr><th style={{ textAlign: "left" }}>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr>
              </thead>
              <tbody>
                {bill.items.map((it, i) => (
                  <tr key={i}>
                    <td style={{ textAlign: "left" }}>
                      <b>{itemTitle(it)}</b>
                      {itemDetail(it) && <div className={css.receiptDetail}>{itemDetail(it)}</div>}
                      {it.kind === "hearing_aid" && it.warrantyMonths > 0 && (
                        <div className={css.receiptDetail}>Warranty until {addMonths(bill.bill_date, it.warrantyMonths)}</div>
                      )}
                    </td>
                    <td>{it.qty}</td>
                    <td>{rupees(it.price)}</td>
                    <td>{rupees(it.qty * it.price)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className={css.totals} style={{ marginTop: 10 }}>
              <span>Subtotal</span><b>{rupees(bill.subtotal)}</b>
              {bill.discount > 0 && <><span>Discount</span><b>− {rupees(bill.discount)}</b></>}
              <span>Total</span><b style={{ fontSize: 17 }}>{rupees(bill.total)}</b>
              <span>Paid</span><b>{rupees(bill.paid)}</b>
              <span>Balance due</span><b>{rupees(balance)}</b>
            </div>

            {bill.payments.length > 0 && (
              <div className={css.receiptDetail} style={{ marginTop: 10 }}>
                Payments: {bill.payments.map(p => `${rupees(p.amount)} by ${p.mode} on ${new Date(p.at).toLocaleDateString("en-GB")}`).join("; ")}
              </div>
            )}
            {bill.notes && <p className={css.receiptDetail} style={{ marginTop: 8 }}>Note: {bill.notes}</p>}

            <div className={css.receiptSign}>
              <div className={css.sigLine}>Authorised signatory</div>
            </div>
            <footer className={css.band} style={{ margin: "18px 0 0" }}>
              #121, 2nd Floor, 6th &lsquo;C&rsquo; Main Road, Near Sapna Book House, Jayanagar 4th Block, Bangalore – 560011
              <br />
              Email: ralasspeechandhearingclinic@gmail.com &nbsp;|&nbsp; Website: www.ralas.co.in &nbsp;|&nbsp; Mob.: 63666 38452
            </footer>
          </article>
        )}

        {bill && !bill.cancelled && (
          <section className={`${css.card} ${css.noPrint}`}>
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
