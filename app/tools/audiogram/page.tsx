import type { Metadata } from "next"
import { Inter, Noto_Sans_Kannada, Space_Grotesk } from "next/font/google"
import AudiogramTool from "./AudiogramTool"

const sans = Inter({ subsets: ["latin"], variable: "--ag-sans" })
const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--ag-display" })
const kannada = Noto_Sans_Kannada({ subsets: ["kannada"], weight: ["700"], variable: "--ag-kn" })

export const metadata: Metadata = {
  title: { absolute: "Audiogram Tool — Ralas Speech and Hearing Clinic" },
  description: "Internal staff tool for audiological evaluation reports.",
  robots: { index: false, follow: false },
  // Stops iOS Safari turning report numbers into links (breaks hydration and prints blue).
  formatDetection: { telephone: false, date: false, address: false, email: false },
}

export default function AudiogramPage() {
  return (
    <div className={`${sans.variable} ${display.variable} ${kannada.variable}`}>
      <AudiogramTool />
    </div>
  )
}
