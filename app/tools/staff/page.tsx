import type { Metadata } from "next"
import StaffPage from "./StaffPage"

export const metadata: Metadata = {
  title: { absolute: "Staff — Ralas Speech and Hearing Clinic" },
}

export default function Page() {
  return <StaffPage />
}
