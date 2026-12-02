import { NextResponse } from "next/server"
import { query } from "@/lib/records/db"
import { HttpError, errorResponse, requireSameOrigin, requireStaff } from "@/lib/records/auth"

const UUID = /^[0-9a-f-]{36}$/i

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireStaff()
    const { id } = await params
    if (!UUID.test(id)) throw new HttpError(404, "Visit not found.")
    const [visit] = await query(
      `select v.id, v.patient_id, v.visit_date, v.data, v.updated_at, u.name as updated_by_name
         from visits v left join staff u on u.id = v.updated_by where v.id = $1`,
      [id],
    )
    if (!visit) throw new HttpError(404, "Visit not found.")
    return NextResponse.json({ visit })
  } catch (e) {
    return errorResponse(e)
  }
}

// Admins only, so a mistaken save can be removed but records can't be casually erased.
export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request)
    await requireStaff({ admin: true })
    const { id } = await params
    if (!UUID.test(id)) throw new HttpError(404, "Visit not found.")
    const [gone] = await query<{ patient_id: string }>("delete from visits where id = $1 returning patient_id", [id])
    if (!gone) throw new HttpError(404, "Visit not found.")
    // A patient left with nothing on file (no visits, receipts or appointments) is removed too.
    await query(
      `delete from patients p where p.id = $1
         and not exists (select 1 from visits v where v.patient_id = p.id)
         and not exists (select 1 from bills b where b.patient_id = p.id)
         and not exists (select 1 from appointments a where a.patient_id = p.id)`,
      [gone.patient_id],
    )
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
