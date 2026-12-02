import type { Metadata } from "next"
import AppointmentsPage from "./AppointmentsPage"

export const metadata: Metadata = {
  title: { absolute: "Appointments — Ralas Speech and Hearing Clinic" },
}

export default function Page() {
  return <AppointmentsPage />
}
