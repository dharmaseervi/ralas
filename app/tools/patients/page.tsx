import type { Metadata } from "next"
import PatientsList from "./PatientsList"

export const metadata: Metadata = {
  title: { absolute: "Patients — Ralas Speech and Hearing Clinic" },
}

export default function Page() {
  return <PatientsList />
}
