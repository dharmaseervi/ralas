import { NextResponse } from "next/server"
import { CLINIC_TZ, query, todayIST } from "@/lib/records/db"
import { errorResponse, requireStaff } from "@/lib/records/auth"
import { type AudioMap, DEGREE_ORDER, EARS, degreeBand, ptaFor, suggestDiagnosis } from "@/app/tools/audiogram/clinical"

const VISIT_DAY = `coalesce(v.visit_date, (v.created_at at time zone '${CLINIC_TZ}')::date)`

export async function GET() {
  try {
    await requireStaff()
    const today = todayIST()
    const month = today.slice(0, 7)

    const [counts] = await query<{
      visits_today: number; visits_month: number; returning_month: number; new_patients_month: number
      requests: number; patients: number
    }>(
      `select
         (select count(*) from visits v where ${VISIT_DAY} = $1)::int as visits_today,
         (select count(*) from visits v where to_char(${VISIT_DAY}, 'YYYY-MM') = $2)::int as visits_month,
         (select count(*) from visits v where to_char(${VISIT_DAY}, 'YYYY-MM') = $2
            and exists (select 1 from visits e where e.patient_id = v.patient_id
                          and coalesce(e.visit_date, (e.created_at at time zone '${CLINIC_TZ}')::date) < ${VISIT_DAY}))::int as returning_month,
         (select count(*) from patients p where to_char(p.created_at at time zone '${CLINIC_TZ}', 'YYYY-MM') = $2)::int as new_patients_month,
         (select count(*) from appointments a where a.status = 'requested' and (a.starts_at at time zone '${CLINIC_TZ}')::date >= $1)::int as requests,
         (select count(*) from patients)::int as patients`,
      [today, month],
    )

    const appointmentsToday = await query(
      `select a.id, a.patient_id, a.name, a.purpose, a.status,
              to_char(a.starts_at at time zone '${CLINIC_TZ}', 'HH24:MI') as time
         from appointments a
        where (a.starts_at at time zone '${CLINIC_TZ}')::date = $1 and a.status not in ('cancelled')
        order by a.starts_at`,
      [today],
    )

    const [sales] = await query<{ billed: number; received: number; aids: number; outstanding: number }>(
      `select
         coalesce(sum(total) filter (where to_char(bill_date, 'YYYY-MM') = $1), 0)::float as billed,
         coalesce(sum(paid) filter (where to_char(bill_date, 'YYYY-MM') = $1), 0)::float as received,
         coalesce(sum((select coalesce(sum((i->>'qty')::int), 0) from jsonb_array_elements(items) i where i->>'kind' = 'hearing_aid'))
                  filter (where to_char(bill_date, 'YYYY-MM') = $1), 0)::int as aids,
         coalesce(sum(total - paid), 0)::float as outstanding
         from bills where not cancelled`,
      [month],
    )

    // Last 6 months including this one, so empty months still show.
    const monthly = await query<{ month: string; billed: number; received: number }>(
      `select to_char(m, 'YYYY-MM') as month,
              coalesce(sum(b.total), 0)::float as billed,
              coalesce(sum(b.paid), 0)::float as received
         from generate_series(date_trunc('month', $1::date) - interval '5 months', date_trunc('month', $1::date), interval '1 month') m
         left join bills b on not b.cancelled and date_trunc('month', b.bill_date) = m
        group by m order by m`,
      [today],
    )

    const brands = await query<{ brand: string; units: number; amount: number }>(
      `select coalesce(nullif(i->>'brand', ''), 'Other') as brand,
              sum((i->>'qty')::int)::int as units,
              sum((i->>'qty')::int * (i->>'price')::numeric)::float as amount
         from bills b, jsonb_array_elements(b.items) i
        where not b.cancelled and i->>'kind' = 'hearing_aid' and b.bill_date > $1::date - interval '12 months'
        group by 1 order by units desc, amount desc`,
      [today],
    )

    // Each patient's latest visit drives follow-ups and the hearing loss summary.
    const latest = await query<{ patient_id: string; name: string; phone: string; op_no: string; data: Record<string, unknown>; day: string }>(
      `select distinct on (v.patient_id) v.patient_id, p.name, p.phone, p.op_no, v.data, ${VISIT_DAY}::text as day
         from visits v join patients p on p.id = v.patient_id
        order by v.patient_id, ${VISIT_DAY} desc, v.created_at desc`,
    )

    const soon = new Date(`${today}T00:00:00Z`)
    soon.setUTCDate(soon.getUTCDate() + 7)
    const soonStr = soon.toISOString().slice(0, 10)
    const followUps = latest
      .map(l => ({ patient_id: l.patient_id, name: l.name, phone: l.phone, op_no: l.op_no, last_visit: l.day, review: String(l.data.nextReview ?? "") }))
      .filter(f => /^\d{4}-\d{2}-\d{2}$/.test(f.review) && f.review <= soonStr)
      .sort((a, b) => a.review.localeCompare(b.review))
      .slice(0, 30)

    const warranties = await query(
      `select b.id as bill_id, b.patient_id, b.patient_name as name, b.patient_phone as phone,
              coalesce(nullif(concat_ws(' ', i->>'brand', i->>'model'), ''), 'Hearing aid') as aid, i->>'serial' as serial,
              (b.bill_date + make_interval(months => (i->>'warrantyMonths')::int))::date::text as expires
         from bills b, jsonb_array_elements(b.items) i
        where not b.cancelled and i->>'kind' = 'hearing_aid' and (i->>'warrantyMonths')::int > 0
          and (b.bill_date + make_interval(months => (i->>'warrantyMonths')::int))::date between $1::date and $1::date + 60
        order by expires`,
      [today],
    )

    const degree: Record<string, number> = Object.fromEntries([...DEGREE_ORDER, "No PTA yet"].map(k => [k, 0]))
    const type: Record<string, number> = { Sensorineural: 0, Conductive: 0, Mixed: 0, "Normal hearing": 0, "Not determined": 0 }
    for (const l of latest) {
      const audio = (l.data.audio ?? {}) as AudioMap
      const typed = (ear: string) => (typeof l.data[ear === "r" ? "ptaR" : "ptaL"] === "string" ? (l.data[ear === "r" ? "ptaR" : "ptaL"] as string) : "")
      const ptas = EARS.map(ear => ({ ear, pta: ptaFor(audio, ear, typed(ear)) })).filter(x => x.pta.status === "ok")
      if (!ptas.length) { degree["No PTA yet"]++; continue }
      const worse = ptas.reduce((a, b) => ((b.pta.status === "ok" ? b.pta.value : 0) > (a.pta.status === "ok" ? a.pta.value : 0) ? b : a))
      if (worse.pta.status !== "ok") continue
      const band = degreeBand(worse.pta.value)
      degree[band]++
      if (band === "Normal") { type["Normal hearing"]++; continue }
      const text = suggestDiagnosis(audio, worse.ear)?.text.toLowerCase() ?? ""
      type[text.includes("mixed") ? "Mixed" : text.includes("conductive") ? "Conductive" : text.includes("sensorineural") ? "Sensorineural" : "Not determined"]++
    }

    return NextResponse.json({
      today, counts, appointmentsToday, sales, monthly, brands, followUps, warranties,
      hearing: { degree, type, patients: latest.length },
    })
  } catch (e) {
    return errorResponse(e)
  }
}
