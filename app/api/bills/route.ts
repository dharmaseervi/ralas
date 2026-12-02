import { NextResponse } from "next/server"
import { query, todayIST, transaction } from "@/lib/records/db"
import { HttpError, errorResponse, readJson, requireSameOrigin, requireStaff } from "@/lib/records/auth"
import { money, parseItems, parseMode, parseMoney } from "@/lib/records/billing"

const UUID = /^[0-9a-f-]{36}$/i

// Receipts, newest first. Search matches patient name, phone or receipt number; month is "YYYY-MM".
export async function GET(request: Request) {
  try {
    await requireStaff()
    const url = new URL(request.url)
    const raw = (url.searchParams.get("q") ?? "").trim().slice(0, 80)
    const q = raw.replace(/[\\%_]/g, m => "\\" + m)
    const billNo = Number(raw.replace(/^r-?/i, ""))
    const month = /^\d{4}-\d{2}$/.test(url.searchParams.get("month") ?? "") ? url.searchParams.get("month")! : ""
    const patientId = UUID.test(url.searchParams.get("patient") ?? "") ? url.searchParams.get("patient")! : null
    const bills = await query(
      `select b.id, b.bill_no, b.bill_date, b.patient_id, b.patient_name, b.patient_phone, b.items,
              b.total, b.paid, b.cancelled, s.name as created_by_name
         from bills b left join staff s on s.id = b.created_by
        where ($1 = '' or b.patient_name ilike '%' || $1 || '%' or b.patient_phone like '%' || $1 || '%' or b.bill_no = $2)
          and ($3 = '' or to_char(b.bill_date, 'YYYY-MM') = $3)
          and ($4::uuid is null or b.patient_id = $4)
        order by b.bill_date desc, b.bill_no desc
        limit 200`,
      [q, Number.isInteger(billNo) && billNo > 0 ? billNo : -1, month, patientId],
    )
    return NextResponse.json({ bills })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const me = await requireStaff()
    const body = await readJson(request, 60_000)
    const items = parseItems(body.items)
    const date = /^\d{4}-\d{2}-\d{2}$/.test(String(body.date ?? "")) ? String(body.date) : todayIST()
    const notes = String(body.notes ?? "").trim().slice(0, 500)
    const mode = parseMode(body.mode)
    const patientId = typeof body.patientId === "string" && UUID.test(body.patientId) ? body.patientId : null

    const bill = await transaction(async c => {
      let name = String(body.patientName ?? "").trim().slice(0, 120)
      let phone = String(body.patientPhone ?? "").trim().slice(0, 40)
      if (patientId) {
        const { rows } = await c.query<{ name: string; phone: string }>("select name, phone from patients where id = $1", [patientId])
        if (!rows[0]) throw new HttpError(404, "That patient no longer exists.")
        name = rows[0].name
        phone = phone || rows[0].phone
      }
      if (!name) throw new HttpError(400, "Enter the patient's name.")

      // Items picked from stock are locked and marked sold in the same transaction, so two
      // receipts can never sell the same hearing aid.
      for (const it of items) {
        if (!it.stockId) continue
        const { rows } = await c.query<{ brand: string; model: string; style: string; serial_no: string; status: string }>(
          "select brand, model, style, serial_no, status from stock_items where id = $1 for update",
          [it.stockId],
        )
        const s = rows[0]
        if (!s) throw new HttpError(409, "A hearing aid on this receipt was removed from stock.")
        if (s.status !== "in_stock") throw new HttpError(409, `${s.brand} ${s.model} ${s.serial_no} has already been sold.`)
        it.kind = "hearing_aid"
        it.brand = s.brand
        it.model = s.model
        it.serial = s.serial_no
        if (!it.description) it.description = s.style
        it.qty = 1
      }

      const subtotal = money(items.reduce((a, it) => a + it.qty * it.price, 0))
      const discount = parseMoney(body.discount, "Discount", subtotal)
      const total = money(subtotal - discount)
      const paid = parseMoney(body.paid, "Amount paid", total)
      const payments = paid > 0 ? [{ amount: paid, mode, at: new Date().toISOString(), by: me.name }] : []

      const { rows } = await c.query<{ id: string; bill_no: number }>(
        `insert into bills (patient_id, patient_name, patient_phone, bill_date, items, subtotal, discount, total, paid, payments, notes, created_by)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) returning id, bill_no`,
        [patientId, name, phone, date, JSON.stringify(items), subtotal, discount, total, paid, JSON.stringify(payments), notes, me.id],
      )
      for (const it of items) {
        if (it.stockId) await c.query("update stock_items set status = 'sold', bill_id = $2 where id = $1", [it.stockId, rows[0].id])
      }
      return rows[0]
    })
    return NextResponse.json(bill)
  } catch (e) {
    return errorResponse(e)
  }
}
