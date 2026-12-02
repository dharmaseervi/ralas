import type { Metadata } from "next"
import CaseHistory from "./CaseHistory"

export const metadata: Metadata = {
  title: { absolute: "Case history — Ralas Speech and Hearing Clinic" },
}

// id is a saved visit's id, or "draft" for the form currently open on the audiogram page.
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <CaseHistory id={id} />
}
