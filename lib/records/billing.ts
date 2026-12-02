import { HttpError } from "./auth"

export const PAYMENT_MODES = ["Cash", "UPI", "Card", "Bank transfer", "Cheque", "Other"] as const
export const ITEM_KINDS = ["hearing_aid", "service", "accessory"] as const
export const EARS = ["", "Right", "Left", "Both"] as const

export type BillItem = {
  kind: (typeof ITEM_KINDS)[number]
  description: string
  brand: string
  model: string
  serial: string
  ear: (typeof EARS)[number]
  qty: number
  price: number
  warrantyMonths: number
  stockId: string | null
}

const UUID = /^[0-9a-f-]{36}$/i
export const money = (n: number) => Math.round(n * 100) / 100
const str = (v: unknown, max: number) => String(v ?? "").trim().slice(0, max)
const num = (v: unknown) => (typeof v === "number" ? v : Number(v))

export function parseItems(raw: unknown): BillItem[] {
  if (!Array.isArray(raw) || raw.length === 0) throw new HttpError(400, "Add at least one item.")
  if (raw.length > 30) throw new HttpError(400, "A receipt can have at most 30 items.")
  return raw.map((r, i) => {
    const o = (r ?? {}) as Record<string, unknown>
    const kind = ITEM_KINDS.includes(o.kind as BillItem["kind"]) ? (o.kind as BillItem["kind"]) : "service"
    const qty = Math.trunc(num(o.qty ?? 1))
    const price = money(num(o.price))
    const warrantyMonths = Math.trunc(num(o.warrantyMonths ?? 0))
    const item: BillItem = {
      kind,
      description: str(o.description, 120),
      brand: str(o.brand, 60),
      model: str(o.model, 80),
      serial: str(o.serial, 60),
      ear: EARS.includes(o.ear as BillItem["ear"]) ? (o.ear as BillItem["ear"]) : "",
      qty,
      price,
      warrantyMonths: kind === "hearing_aid" ? warrantyMonths : 0,
      stockId: typeof o.stockId === "string" && UUID.test(o.stockId) ? o.stockId : null,
    }
    const line = `Item ${i + 1}`
    // Stock items get their brand, model and serial from the stock record.
    if (!item.stockId && !item.description && !(item.brand || item.model)) throw new HttpError(400, `${line}: enter what was sold.`)
    if (!Number.isFinite(qty) || qty < 1 || qty > 99) throw new HttpError(400, `${line}: quantity must be 1–99.`)
    if (!Number.isFinite(price) || price < 0 || price > 10_000_000) throw new HttpError(400, `${line}: enter a valid price.`)
    if (!Number.isFinite(warrantyMonths) || warrantyMonths < 0 || warrantyMonths > 120) throw new HttpError(400, `${line}: warranty must be 0–120 months.`)
    return item
  })
}

export function parseMoney(v: unknown, label: string, max: number) {
  const n = money(num(v ?? 0))
  if (!Number.isFinite(n) || n < 0) throw new HttpError(400, `${label} must be zero or more.`)
  if (n > max) throw new HttpError(400, `${label} can't be more than ₹${max.toLocaleString("en-IN")}.`)
  return n
}

export function parseMode(v: unknown) {
  return PAYMENT_MODES.includes(v as (typeof PAYMENT_MODES)[number]) ? (v as string) : "Cash"
}

export const itemLabel = (it: Pick<BillItem, "kind" | "description" | "brand" | "model">) =>
  it.kind === "hearing_aid" ? [it.brand, it.model].filter(Boolean).join(" ") || it.description || "Hearing aid" : it.description
