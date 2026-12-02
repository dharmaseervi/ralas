import { NextResponse } from "next/server"
import { query, transaction } from "@/lib/records/db"
import { HttpError, errorResponse, readJson, requireSameOrigin, requireStaff } from "@/lib/records/auth"
import { money, parseMode } from "@/lib/records/billing"

const UUID = /^[0-9a-f-]{36}$/i

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireStaff()
    const { id } = await params
    if (!UUID.test(id)) throw new HttpError(404, "Receipt not found.")
    const [bill] = await query(
      `select b.*, s.name as created_by_name, p.op_no, p.age, p.sex, p.address
         from bills b
         left join staff s on s.id = b.created_by
         left join patients p on p.id = b.patient_id
        where b.id = $1`,
      [id],
    )
    if (!bill) throw new HttpError(404, "Receipt not found.")
    return NextResponse.json({ bill })
  } catch (e) {
    return errorResponse(e)
  }
}

// { payment: { amount, mode } } records a later payment; { cancel: true } (admin) cancels the
// receipt and puts its hearing aids back in stock.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request)
    const me = await requireStaff()
    const { id } = await params
    if (!UUID.test(id)) throw new HttpError(404, "Receipt not found.")
    const body = await readJson(request, 2_000)

    if (body.cancel === true) {
      if (me.role !== "admin") throw new HttpError(403, "Only an admin can cancel a receipt.")
      await transaction(async c => {
        const { rows } = await c.query("update bills set cancelled = true where id = $1 and not cancelled returning id", [id])
        if (!rows[0]) throw new HttpError(409, "This receipt is already cancelled.")
        await c.query("update stock_items set status = 'in_stock', bill_id = null where bill_id = $1", [id])
      })
      return NextResponse.json({ ok: true })
    }

    const p = (body.payment ?? {}) as Record<string, unknown>
    const amount = money(Number(p.amount))
    if (!Number.isFinite(amount) || amount <= 0) throw new HttpError(400, "Enter the amount received.")
    await transaction(async c => {
      const { rows } = await c.query<{ total: number; paid: number; cancelled: boolean }>(
        "select total, paid, cancelled from bills where id = $1 for update",
        [id],
      )
      const bill = rows[0]
      if (!bill) throw new HttpError(404, "Receipt not found.")
      if (bill.cancelled) throw new HttpError(409, "This receipt is cancelled.")
      const balance = money(bill.total - bill.paid)
      if (amount > balance) throw new HttpError(400, `Only ₹${balance.toLocaleString("en-IN")} is due on this receipt.`)
      const entry = { amount, mode: parseMode(p.mode), at: new Date().toISOString(), by: me.name }
      await c.query("update bills set paid = paid + $2, payments = payments || $3::jsonb where id = $1", [
        id, amount, JSON.stringify([entry]),
      ])
    })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
