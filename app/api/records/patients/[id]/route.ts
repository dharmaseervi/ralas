import { NextResponse } from "next/server"
import { query } from "@/lib/records/db"
import { HttpError, errorResponse, requireStaff } from "@/lib/records/auth"

const UUID = /^[0-9a-f-]{36}$/i

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    await requireStaff()
    const { id } = await params
    if (!UUID.test(id)) throw new HttpError(404, "Patient not found.")
    const [patient] = await query(
      `select p.*, s.name as created_by_name from patients p left join staff s on s.id = p.created_by where p.id = $1`,
      [id],
    )
    if (!patient) throw new HttpError(404, "Patient not found.")
    const visits = await query(
      `select v.id, v.visit_date, v.data, v.created_at, v.updated_at,
              c.name as created_by_name, u.name as updated_by_name
         from visits v
         left join staff c on c.id = v.created_by
         left join staff u on u.id = v.updated_by
        where v.patient_id = $1
        order by coalesce(v.visit_date, v.created_at::date) desc, v.created_at desc`,
      [id],
    )
    return NextResponse.json({ patient, visits })
  } catch (e) {
    return errorResponse(e)
  }
}
