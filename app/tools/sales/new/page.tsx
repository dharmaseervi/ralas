import type { Metadata } from "next"
import NewBill from "./NewBill"

export const metadata: Metadata = {
  title: { absolute: "New receipt — Ralas Speech and Hearing Clinic" },
}

export default function Page() {
  return <NewBill />
}
