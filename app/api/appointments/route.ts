import { NextResponse } from "next/server"
import { CLINIC_TZ, query, todayIST } from "@/lib/records/db"
import { HttpError, errorResponse, readJson, requireSameOrigin, requireStaff } from "@/lib/records/auth"

const UUID = /^[0-9a-f-]{36}$/i
const DATE = /^\d{4}-\d{2}-\d{2}$/
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/

const SELECT = `
  select a.id, a.patient_id, a.name, a.phone, a.purpose, a.status, a.notes, a.source, a.starts_at,
         to_char(a.starts_at at time zone '${CLINIC_TZ}', 'YYYY-MM-DD') as day,
         to_char(a.starts_at at time zone '${CLINIC_TZ}', 'HH24:MI') as time,
         p.op_no
    from appointments a left join patients p on p.id = a.patient_id`

// ?date=YYYY-MM-DD lists that day (India time). ?patient=<id> lists a patient's appointments.
// ?requests=1 lists website requests still waiting to be confirmed.
export async function GET(request: Request) {
  try {
    await requireStaff()
    const url = new URL(request.url)
    const patient = url.searchParams.get("patient")
    if (patient && UUID.test(patient)) {
      return NextResponse.json({ appointments: await query(`${SELECT} where a.patient_id = $1 order by a.starts_at desc limit 50`, [patient]) })
    }
    if (url.searchParams.get("requests")) {
      return NextResponse.json({
        appointments: await query(
          `${SELECT} where a.status = 'requested' and (a.starts_at at time zone '${CLINIC_TZ}')::date >= $1 order by a.starts_at`,
          [todayIST()],
        ),
      })
    }
    const date = DATE.test(url.searchParams.get("date") ?? "") ? url.searchParams.get("date")! : todayIST()
    return NextResponse.json({
      appointments: await query(`${SELECT} where (a.starts_at at time zone '${CLINIC_TZ}')::date = $1 order by a.starts_at`, [date]),
    })
  } catch (e) {
    return errorResponse(e)
  }
}

export async function POST(request: Request) {
  try {
    requireSameOrigin(request)
    const me = await requireStaff()
    const body = await readJson(request, 4_000)
    const date = String(body.date ?? ""), time = String(body.time ?? "")
    if (!DATE.test(date) || !TIME.test(time)) throw new HttpError(400, "Choose a date and time.")
    let name = String(body.name ?? "").trim().slice(0, 120)
    let phone = String(body.phone ?? "").trim().slice(0, 40)
    let patientId = typeof body.patientId === "string" && UUID.test(body.patientId) ? body.patientId : null
    // A typed-in phone that matches a saved patient links the appointment to them.
    if (!patientId) {
      const last10 = phone.replace(/\D/g, "").slice(-10)
      if (last10.length === 10) {
        const [m] = await query<{ id: string }>("select id from patients where right(phone_digits, 10) = $1 order by updated_at desc limit 1", [last10])
        patientId = m?.id ?? null
      }
    }
    if (patientId) {
      const [p] = await query<{ name: string; phone: string }>("select name, phone from patients where id = $1", [patientId])
      if (!p) throw new HttpError(404, "That patient no longer exists.")
      name = p.name
      phone = phone || p.phone
    }
    if (!name) throw new HttpError(400, "Enter the patient's name.")
    const [row] = await query<{ id: string }>(
      `insert into appointments (patient_id, name, phone, starts_at, purpose, notes, status, source, created_by)
       values ($1, $2, $3, ($4::date + $5::time) at time zone '${CLINIC_TZ}', $6, $7, 'booked', 'staff', $8) returning id`,
      [patientId, name, phone, date, time, String(body.purpose ?? "").trim().slice(0, 120), String(body.notes ?? "").trim().slice(0, 500), me.id],
    )
    return NextResponse.json(row)
  } catch (e) {
    return errorResponse(e)
  }
}
