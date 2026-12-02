import type { Metadata } from "next"
import StockPage from "./StockPage"

export const metadata: Metadata = {
  title: { absolute: "Stock — Ralas Speech and Hearing Clinic" },
}

export default function Page() {
  return <StockPage />
}
