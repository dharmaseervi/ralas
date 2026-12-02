import { NextResponse } from "next/server"
import { CLINIC_TZ, query } from "@/lib/records/db"
import { HttpError, errorResponse, readJson, requireSameOrigin, requireStaff } from "@/lib/records/auth"

const UUID = /^[0-9a-f-]{36}$/i
const STATUSES = ["requested", "booked", "arrived", "done", "cancelled", "no_show"]

// Change status, reschedule ({ date, time }), edit notes, or link to a saved patient.
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireSameOrigin(request)
    await requireStaff()
    const { id } = await params
    if (!UUID.test(id)) throw new HttpError(404, "Appointment not found.")
    const body = await readJson(request, 4_000)

    if (body.status !== undefined) {
      if (!STATUSES.includes(String(body.status))) throw new HttpError(400, "Unknown status.")
      await query("update appointments set status = $2 where id = $1", [id, body.status])
    }
    if (body.date !== undefined || body.time !== undefined) {
      const date = String(body.date ?? ""), time = String(body.time ?? "")
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new HttpError(400, "Choose a date and time.")
      await query(`update appointments set starts_at = ($2::date + $3::time) at time zone '${CLINIC_TZ}' where id = $1`, [id, date, time])
    }
    if (body.notes !== undefined) {
      await query("update appointments set notes = $2 where id = $1", [id, String(body.notes).trim().slice(0, 500)])
    }
    if (body.patientId !== undefined) {
      const pid = typeof body.patientId === "string" && UUID.test(body.patientId) ? body.patientId : null
      await query("update appointments set patient_id = $2 where id = $1", [id, pid])
    }
    const [row] = await query("select id from appointments where id = $1", [id])
    if (!row) throw new HttpError(404, "Appointment not found.")
    return NextResponse.json({ ok: true })
  } catch (e) {
    return errorResponse(e)
  }
}
