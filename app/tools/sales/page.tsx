import type { Metadata } from "next"
import SalesList from "./SalesList"

export const metadata: Metadata = {
  title: { absolute: "Sales — Ralas Speech and Hearing Clinic" },
}

export default function Page() {
  return <SalesList />
}
