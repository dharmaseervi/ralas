import type { PoolClient } from "pg"
import { digitsOnly } from "./db"
import { HttpError } from "./auth"

// Patient fields are copied from the visit form so the latest details show in the records list.
export function patientFields(data: Record<string, unknown>) {
  const str = (k: string, max = 200) => String(data[k] ?? "").trim().slice(0, max)
  const name = str("name")
  if (!name) throw new HttpError(400, "Enter the patient's name before saving.")
  const phone = str("phone", 40)
  return {
    op_no: str("op", 40),
    name,
    age: str("age", 40),
    sex: str("sex", 20),
    phone,
    phone_digits: digitsOnly(phone),
    address: str("address", 300),
  }
}

export function visitDate(data: Record<string, unknown>) {
  const d = String(data.date ?? "")
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null
}

// A blank field on the form never wipes what is already on file.
export async function updatePatient(c: PoolClient, id: string, f: ReturnType<typeof patientFields>) {
  await c.query(
    `update patients set
        op_no = coalesce(nullif($2, ''), op_no),
        name = $3,
        age = coalesce(nullif($4, ''), age),
        sex = coalesce(nullif($5, ''), sex),
        phone = coalesce(nullif($6, ''), phone),
        phone_digits = coalesce(nullif($7, ''), phone_digits),
        address = coalesce(nullif($8, ''), address),
        updated_at = now()
      where id = $1`,
    [id, f.op_no, f.name, f.age, f.sex, f.phone, f.phone_digits, f.address],
  )
}
