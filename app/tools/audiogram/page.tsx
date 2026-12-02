import type { Metadata } from "next"
import { Suspense } from "react"
import AudiogramTool from "./AudiogramTool"

export const metadata: Metadata = {
  title: { absolute: "Audiogram Tool — Ralas Speech and Hearing Clinic" },
  description: "Internal staff tool for audiological evaluation reports.",
}

export default function AudiogramPage() {
  return (
    <Suspense>
      <AudiogramTool />
    </Suspense>
  )
}
