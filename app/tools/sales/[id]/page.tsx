import type { Metadata } from "next"
import Receipt from "./Receipt"

export const metadata: Metadata = {
  title: { absolute: "Receipt — Ralas Speech and Hearing Clinic" },
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <Receipt id={id} />
}
