// Common items so staff don't retype them; prices are entered each time.
export const SERVICES = [
  "Pure tone audiometry",
  "Tympanometry / Immittance",
  "Speech audiometry",
  "OAE screening",
  "BERA",
  "Consultation",
  "Speech therapy session",
  "Hearing aid fitting & programming",
  "Hearing aid service / repair",
  "Ear mould",
]

export const ACCESSORIES = ["Hearing aid batteries", "Charger", "Domes", "Wax guards", "Drying kit", "Remote / streamer"]

export const PAYMENT_MODES = ["Cash", "UPI", "Card", "Bank transfer", "Cheque", "Other"]

export type Item = {
  kind: "hearing_aid" | "service" | "accessory"
  description: string
  brand: string
  model: string
  serial: string
  ear: "" | "Right" | "Left" | "Both"
  qty: number
  price: number
  warrantyMonths: number
  stockId: string | null
}

export const itemTitle = (it: Pick<Item, "kind" | "description" | "brand" | "model">) =>
  it.kind === "hearing_aid" ? [it.brand, it.model].filter(Boolean).join(" ") || "Hearing aid" : it.description

export const itemDetail = (it: Item) =>
  it.kind === "hearing_aid"
    ? [it.description, it.ear && `${it.ear} ear`, it.serial && `S/N ${it.serial}`]
        .filter(Boolean)
        .join(" · ")
    : ""
