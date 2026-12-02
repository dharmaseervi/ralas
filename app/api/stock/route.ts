import { NextResponse } from "next/server"
import { query, transaction } from "@/lib/records/db"
import { HttpError, errorResponse, readJson, requireSameOrigin, requireStaff } from "@/lib/records/auth"
import { money } from "@/lib/records/billing"

export async function GET(request: Request) {
  try {
    await requireStaff()
    const url = new URL(request.url)
    const status = url.searchParams.get("status") ?? "in_stock"
    const q = (url.searchParams.get("q") ?? "").trim().slice(0, 80).replace(/[\\%_]/g, m => "\\" + m)
    const items = await query(
      `select s.id, s.brand, s.model, s.style, s.serial_no, s.price, s.status, s.notes, s.created_at,
              b.id as bill_id, b.bill_no, b.patient_name, b.bill_date
         from stock_items s left join bills b on b.id = s.bill_id
        where ($1 = 'all' or s.status = $1)
          and ($2 = '' or s.brand ilike '%' || $2 || '%' or s.model ilike '%' || $2 || '%' or s.serial_no ilike '%' || $2 || '%')
        order by s.status, s.brand, s.model, s.created_at desc
        limit 500`,
      [status, q],
    )
    return NextResponse.json({ items })
  } catch (e) {
    return errorResponse(e)
  }
}

// Adds one stock line per serial number (or a single line when no serials are given).
export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const me = await requireStaff()
    const body = await readJson(request, 20_000)
    const brand = String(body.brand ?? "").trim().slice(0, 60)
    const model = String(body.model ?? "").trim().slice(0, 80)
    const style = String(body.style ?? "").trim().slice(0, 30)
    const notes = String(body.notes ?? "").trim().slice(0, 200)
    const price = money(Number(body.price ?? 0))
    if (!brand || !model) throw new HttpError(400, "Enter the brand and model.")
    if (!Number.isFinite(price) || price < 0 || price > 10_000_000) throw new HttpError(400, "Enter a valid price.")
    const serials = (Array.isArray(body.serials) ? body.serials : [])
      .map(s => String(s).trim().slice(0, 60))
      .filter(Boolean)
    if (serials.length > 100) throw new HttpError(400, "Add at most 100 serial numbers at a time.")
    if (new Set(serials.map(s => s.toLowerCase())).size !== serials.length) throw new HttpError(400, "A serial number is listed twice.")

    const added = await transaction(async c => {
      if (serials.length) {
        const { rows } = await c.query<{ serial_no: string }>(
          "select serial_no from stock_items where lower(serial_no) = any($1)",
          [serials.map(s => s.toLowerCase())],
        )
        if (rows.length) throw new HttpError(409, `Already in stock records: ${rows.map(r => r.serial_no).join(", ")}`)
      }
      const list = serials.length ? serials : [""]
      for (const serial of list) {
        await c.query(
          `insert into stock_items (brand, model, style, serial_no, price, notes, created_by)
           values ($1, $2, $3, $4, $5, $6, $7)`,
          [brand, model, style, serial, price, notes, me.id],
        )
      }
      return list.length
    })
    return NextResponse.json({ added })
  } catch (e) {
    return errorResponse(e)
  }
}
