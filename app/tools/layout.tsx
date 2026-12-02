import type { Metadata } from "next"
import AppShell from "./AppShell"
import { Inter, Noto_Sans_Kannada, Space_Grotesk } from "next/font/google"

const sans = Inter({ subsets: ["latin"], variable: "--ag-sans" })
const display = Space_Grotesk({ subsets: ["latin"], weight: ["500", "700"], variable: "--ag-display" })
const kannada = Noto_Sans_Kannada({ subsets: ["kannada"], weight: ["700"], variable: "--ag-kn" })

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  // Stops iOS Safari turning numbers into links (breaks hydration and prints blue).
  formatDetection: { telephone: false, date: false, address: false, email: false },
}

export default function ToolsLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${sans.variable} ${display.variable} ${kannada.variable}`}><AppShell>{children}</AppShell></div>
}
