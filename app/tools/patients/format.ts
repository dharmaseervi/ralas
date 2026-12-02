// "2026-12-02" → "02/12/2026" (the clinic's paper format). Timestamps use the local date.
export function showDate(value: string | null | undefined) {
  if (!value) return "—"
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  const d = new Date(value)
  if (isNaN(d.getTime())) return "—"
  return d.toLocaleDateString("en-GB")
}

export const ageSex = (age?: string, sex?: string) => [age?.trim(), sex].filter(Boolean).join(" / ") || "—"
