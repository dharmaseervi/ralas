import { NextResponse } from "next/server"
import { digitsOnly, query } from "@/lib/records/db"
import { errorResponse, requireStaff } from "@/lib/records/auth"

// Search by name (anywhere in it), OP number (starts with) or phone digits. Empty search lists recent patients.
export async function GET(request: Request) {
  try {
    await requireStaff()
    const q = (new URL(request.url).searchParams.get("q") ?? "").trim().slice(0, 80)
    const digits = digitsOnly(q)
    const patients = await query(
      `select p.id, p.op_no, p.name, p.age, p.sex, p.phone, p.updated_at,
              (select count(*)::int from visits v where v.patient_id = p.id) as visits,
              (select max(coalesce(v.visit_date, v.created_at::date)) from visits v where v.patient_id = p.id) as last_visit
         from patients p
        where $1 = ''
           or p.name ilike '%' || $1 || '%'
           or p.op_no ilike $1 || '%'
           or (length($2) >= 3 and p.phone_digits like '%' || $2 || '%')
        order by p.updated_at desc
        limit 50`,
      [q.replace(/[\\%_]/g, m => "\\" + m), digits],
    )
    return NextResponse.json({ patients })
  } catch (e) {
    return errorResponse(e)
  }
}
