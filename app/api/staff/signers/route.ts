import { NextResponse } from "next/server"
import { query } from "@/lib/records/db"
import { errorResponse, requireStaff } from "@/lib/records/auth"

// Staff who can sign reports (active, with a saved signature), for the report's signature block.
export async function GET() {
  try {
    await requireStaff()
    const signers = await query(
      "select id, name, rci_reg, signature from staff where active and signature <> '' order by name",
    )
    return NextResponse.json({ signers })
  } catch (e) {
    return errorResponse(e)
  }
}
