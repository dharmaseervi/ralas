import { CLINIC_TZ, query } from "./db"

type Booking = { name: string; phone: string; email: string; purpose: string; date: string; time: string; notes: string }

// Website bookings land in the staff appointments list as "requested" until someone confirms them.
// `time` is the website's slot label, e.g. "10:30 AM", which Postgres parses directly.
export async function recordWebsiteBooking(b: Booking) {
  if (!process.env.DATABASE_URL && !process.env.POSTGRES_URL) return false
  const last10 = b.phone.replace(/\D/g, "").slice(-10)
  const [match] = await query<{ id: string }>(
    "select id from patients where length($1) = 10 and right(phone_digits, 10) = $1 order by updated_at desc limit 1",
    [last10],
  )
  const notes = [b.email && `Email: ${b.email}`, b.notes].filter(Boolean).join("\n").slice(0, 500)
  await query(
    `insert into appointments (patient_id, name, phone, starts_at, purpose, notes, status, source)
     values ($1, $2, $3, ($4::date + $5::time) at time zone '${CLINIC_TZ}', $6, $7, 'requested', 'website')`,
    [match?.id ?? null, b.name.slice(0, 120), b.phone.slice(0, 40), b.date, b.time, b.purpose.slice(0, 120), notes],
  )
  return true
}
