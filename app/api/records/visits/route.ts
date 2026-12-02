import { NextResponse } from "next/server"
import { query, transaction } from "@/lib/records/db"
import { HttpError, errorResponse, readJson, requireSameOrigin, requireStaff } from "@/lib/records/auth"
import { patientFields, updatePatient, visitDate } from "@/lib/records/patients"

const UUID = /^[0-9a-f-]{36}$/i

// Saves the open form. With visitId it updates that visit; with patientId it adds a visit to that
// patient; with neither it creates a patient — unless the OP number or phone matches someone on
// file, in which case it answers 409 with the matches so the user can choose (forceNew skips this).
export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const me = await requireStaff()
    const body = await readJson(request)
    const data = body.data
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new HttpError(400, "Nothing to save.")
    const record = data as Record<string, unknown>
    const fields = patientFields(record)
    const date = visitDate(record)
    const visitId = typeof body.visitId === "string" && UUID.test(body.visitId) ? body.visitId : null
    const patientId = typeof body.patientId === "string" && UUID.test(body.patientId) ? body.patientId : null

    if (!visitId && !patientId && body.forceNew !== true) {
      const matches = await query(
        `select id, op_no, name, age, sex, phone,
                (select max(coalesce(v.visit_date, v.created_at::date)) from visits v where v.patient_id = p.id) as last_visit
           from patients p
          where ($1 <> '' and op_no = $1) or ($2 <> '' and length($2) >= 6 and phone_digits = $2)
          order by updated_at desc limit 5`,
        [fields.op_no, fields.phone_digits],
      )
      if (matches.length) return NextResponse.json({ matches }, { status: 409 })
    }

    const saved = await transaction(async c => {
      if (visitId) {
        const { rows } = await c.query<{ patient_id: string }>(
          `update visits set data = $2, visit_date = $3, updated_by = $4, updated_at = now()
            where id = $1 returning patient_id`,
          [visitId, record, date, me.id],
        )
        if (!rows[0]) throw new HttpError(404, "This visit was deleted. Save it as a new visit instead.")
        await updatePatient(c, rows[0].patient_id, fields)
        return { patientId: rows[0].patient_id, visitId }
      }
      let pid = patientId
      if (pid) {
        const { rows } = await c.query("select 1 from patients where id = $1", [pid])
        if (!rows[0]) throw new HttpError(404, "That patient no longer exists.")
        await updatePatient(c, pid, fields)
      } else {
        const { rows } = await c.query<{ id: string }>(
          `insert into patients (op_no, name, age, sex, phone, phone_digits, address, created_by)
           values ($1, $2, $3, $4, $5, $6, $7, $8) returning id`,
          [fields.op_no, fields.name, fields.age, fields.sex, fields.phone, fields.phone_digits, fields.address, me.id],
        )
        pid = rows[0].id
      }
      const { rows } = await c.query<{ id: string }>(
        `insert into visits (patient_id, visit_date, data, created_by, updated_by)
         values ($1, $2, $3, $4, $4) returning id`,
        [pid, date, record, me.id],
      )
      return { patientId: pid, visitId: rows[0].id }
    })
    return NextResponse.json({ ...saved, savedBy: me.name, savedAt: new Date().toISOString() })
  } catch (e) {
    return errorResponse(e)
  }
}
