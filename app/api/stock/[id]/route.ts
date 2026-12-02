import { NextResponse } from "next/server"
import { query } from "@/lib/records/db"
import { HttpError, errorResponse, readJson, requireSameOrigin, requireStaff } from "@/lib/records/auth"
import { money } from "@/lib/records/billing"

const UUID = /^[0-9a-f-]{36}$/i

// Only unsold stock can be edited or removed; sold items belong to a receipt.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request)
    await requireStaff()
    const { id } = await params
    if (!UUID.test(id)) throw new HttpError(404, "Stock item not found.")
    const body = await readJson(request, 2_000)
    const price = money(Number(body.price))
    if (!Number.isFinite(price) || price < 0 || price > 10_000_000) throw new HttpError(400, "Enter a valid price.")
    const [row] = await query("update stock_items set price = $2 where id = $1 and status = 'in_stock' returning id", [id, price])
    if (!row) throw new HttpError(409, "Only items still in stock can be changed.")
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request)
    await requireStaff()
    const { id } = await params
    if (!UUID.test(id)) throw new HttpError(404, "Stock item not found.")
    const [row] = await query("delete from stock_items where id = $1 and status = 'in_stock' returning id", [id])
    if (!row) throw new HttpError(409, "Only items still in stock can be removed.")
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
