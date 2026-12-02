import type { Metadata } from "next"
import Dashboard from "./Dashboard"

export const metadata: Metadata = {
  title: { absolute: "Dashboard — Ralas Speech and Hearing Clinic" },
}

export default function Page() {
  return <Dashboard />
}
