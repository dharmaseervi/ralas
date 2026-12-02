import type { Metadata } from "next"
import PatientDetail from "./PatientDetail"

export const metadata: Metadata = {
  title: { absolute: "Patient — Ralas Speech and Hearing Clinic" },
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <PatientDetail id={id} />
}
