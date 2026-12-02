import { useFitToPage } from "../SheetOutput"
import { receiptNo, rupees, rupeesInWords, showDate } from "../patients/format"
import { type Item, itemDetail, itemTitle } from "./catalog"
import css from "../audiogram/audiogram.module.css"

export type Payment = { amount: number; mode: string; at: string; by: string }
export type Bill = {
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

// One full A4 invoice. Shrinks to stay on a single page if there are many lines.
export default function InvoiceSheet({ bill, signatory }: { bill: Bill; signatory?: string | null }) {
  const fit = useFitToPage()
  const balance = Math.round((bill.total - bill.paid) * 100) / 100
  const status = bill.cancelled ? "CANCELLED" : balance <= 0 ? "PAID" : bill.paid > 0 ? "PART PAID" : "UNPAID"
  const statusClass = bill.cancelled ? css.invBad : balance <= 0 ? css.invGood : css.invWarn
  const ageSex = [bill.age?.trim(), bill.sex].filter(Boolean).join(" / ")

  return (
    <div ref={fit} className={css.sheetFit}>
      <div className={css.invTop}>
        <header className={css.lh} style={{ flex: 1, borderBottom: 0, paddingBottom: 0 }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ralas-logo-mark.png" alt="" className={css.lhLogo} />
          <div>
            <div className={css.lhKn}>ರಾಲಾಸ್ ವಾಕ್ ಮತ್ತು ಶ್ರವಣ ಕ್ಲಿನಿಕ್</div>
            <div className={css.lhEn}>Ralas Speech And Hearing Clinic</div>
            <div className={css.invAddr}>#121, 2nd Floor, 6th &lsquo;C&rsquo; Main Road, Near Sapna Book House, Jayanagar 4th Block, Bangalore – 560011</div>
          </div>
        </header>
        <div className={css.invTitleBox}>
          <div className={css.invTitle}>INVOICE</div>
          <span className={`${css.invStatus} ${statusClass}`}>{status}</span>
        </div>
      </div>
      <div className={css.invRule} />

      <div className={css.invMeta}>
        <div className={css.invBox}>
          <div className={css.chLabel}>Billed to</div>
          <div className={css.invName}>{bill.patient_name}</div>
          <div className={css.invLine}>{bill.patient_phone ? `Phone: ${bill.patient_phone}` : "Phone: —"}</div>
          {ageSex && <div className={css.invLine}>{ageSex}</div>}
          {bill.address && <div className={css.invLine}>{bill.address}</div>}
        </div>
        <div className={css.invBox}>
          <div className={css.invKv}><span>Invoice no.</span><b>{receiptNo(bill.bill_no)}</b></div>
          <div className={css.invKv}><span>Date</span><b>{showDate(bill.bill_date)}</b></div>
          <div className={css.invKv}><span>OP No.</span><b>{bill.op_no || "—"}</b></div>
          {bill.created_by_name && <div className={css.invKv}><span>Billed by</span><b>{bill.created_by_name}</b></div>}
        </div>
      </div>

      <div className={css.invTableWrap}>
      <table className={css.invTable}>
        <thead>
          <tr>
            <th style={{ width: 28 }}>#</th>
            <th style={{ textAlign: "left" }}>Description</th>
            <th style={{ width: 44 }}>Qty</th>
            <th style={{ width: 96 }}>Rate</th>
            <th style={{ width: 104 }}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {bill.items.map((it, i) => (
            <tr key={i}>
              <td>{i + 1}</td>
              <td style={{ textAlign: "left" }}>
                <b>{itemTitle(it)}</b>
                {itemDetail(it) && <div className={css.invSub}>{itemDetail(it)}</div>}
                {it.kind === "hearing_aid" && it.warrantyMonths > 0 && (
                  <div className={css.invSub}>Warranty: {it.warrantyMonths} months, until {addMonths(bill.bill_date, it.warrantyMonths)}</div>
                )}
              </td>
              <td>{it.qty}</td>
              <td>{rupees(it.price)}</td>
              <td><b>{rupees(it.qty * it.price)}</b></td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      <div className={css.invBottom}>
        <div className={css.invLeft}>
          <div className={css.chLabel}>Amount in words</div>
          <div className={css.invWords}>{rupeesInWords(bill.total)}</div>
          {bill.payments.length > 0 && (
            <>
              <div className={css.chLabel} style={{ marginTop: 10 }}>Payments received</div>
              <table className={css.invPay}>
                <tbody>
                  {bill.payments.map((p, i) => (
                    <tr key={i}>
                      <td>{new Date(p.at).toLocaleDateString("en-GB")}</td>
                      <td>{p.mode}</td>
                      <td style={{ textAlign: "right" }}>{rupees(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
          {bill.notes && (
            <>
              <div className={css.chLabel} style={{ marginTop: 10 }}>Notes</div>
              <div className={css.invLine} style={{ whiteSpace: "pre-wrap" }}>{bill.notes}</div>
            </>
          )}
        </div>
        <div className={css.invTotals}>
          <div className={css.invKv}><span>Subtotal</span><b>{rupees(bill.subtotal)}</b></div>
          {bill.discount > 0 && <div className={css.invKv}><span>Discount</span><b>− {rupees(bill.discount)}</b></div>}
          <div className={`${css.invKv} ${css.invGrand}`}><span>Total</span><b>{rupees(bill.total)}</b></div>
          <div className={css.invKv}><span>Paid</span><b>{rupees(bill.paid)}</b></div>
          <div className={`${css.invKv} ${balance > 0 ? css.invDue : ""}`}><span>Balance due</span><b>{rupees(balance)}</b></div>
        </div>
      </div>

      <div className={css.invFoot}>
        <p className={css.invTerms}>
          Warranty is as stated against each item. Please keep this invoice for warranty and service claims.
        </p>
        <div className={css.invSign}>
          <div className={css.invSignFor}>For Ralas Speech And Hearing Clinic</div>
          <div className={css.sigLine}>{signatory ? `${signatory} · ` : ""}Authorised signatory</div>
        </div>
      </div>

      <div className={css.band} style={{ margin: "10px -12.7mm -12.7mm", padding: "7px 12.7mm 8px" }}>
        Email: ralasspeechandhearingclinic@gmail.com &nbsp;|&nbsp; Website: www.ralas.co.in &nbsp;|&nbsp; Mob.: 63666 38452
      </div>
      {bill.cancelled && <div className={css.invWatermark} aria-hidden="true">CANCELLED</div>}
    </div>
  )
}
