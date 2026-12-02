// "2026-12-02" → "02/12/2026" (the clinic's paper format). Timestamps use the local date.
export function showDate(value: string | null | undefined) {
  if (!value) return "—"
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  const d = new Date(value)
  if (isNaN(d.getTime())) return "—"
  return d.toLocaleDateString("en-GB")
}

export const rupees = (n: number | null | undefined) =>
  `₹${Number(n ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`

export const receiptNo = (n: number) => `R-${String(n).padStart(4, "0")}`

export const ageSex =(age?: string, sex?: string) => [age?.trim(), sex].filter(Boolean).join(" / ") || "—"
