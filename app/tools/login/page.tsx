import type { Metadata } from "next"
import { Suspense } from "react"
import LoginForm from "./LoginForm"

export const metadata: Metadata = {
  title: { absolute: "Staff sign in — Ralas Speech and Hearing Clinic" },
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}
