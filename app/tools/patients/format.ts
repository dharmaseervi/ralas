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

const ONES = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"]
const TENS = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"]
const below100 = (n: number) => (n < 20 ? ONES[n] : `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ""}`)
const below1000 = (n: number) => [n >= 100 ? `${ONES[Math.floor(n / 100)]} Hundred` : "", below100(n % 100)].filter(Boolean).join(" ")

// 191490 → "Rupees One Lakh Ninety One Thousand Four Hundred Ninety Only" (Indian lakh/crore system).
export function rupeesInWords(amount: number) {
  const total = Math.round(Math.max(0, amount) * 100)
  const rupees = Math.floor(total / 100), paise = total % 100
  const parts: string[] = []
  const crore = Math.floor(rupees / 10_000_000), lakh = Math.floor(rupees / 100_000) % 100, thousand = Math.floor(rupees / 1000) % 100, rest = rupees % 1000
  if (crore) parts.push(`${below1000(crore)} Crore`)
  if (lakh) parts.push(`${below100(lakh)} Lakh`)
  if (thousand) parts.push(`${below100(thousand)} Thousand`)
  if (rest) parts.push(below1000(rest))
  const words = parts.length ? parts.join(" ") : "Zero"
  return `Rupees ${words}${paise ? ` and ${below100(paise)} Paise` : ""} Only`
}
