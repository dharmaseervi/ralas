import { NextResponse } from "next/server"
import { errorResponse, requireStaff } from "@/lib/records/auth"

export async function GET() {
  try {
    return NextResponse.json({ staff: await requireStaff() })
  } catch (e) {
    return errorResponse(e)
  }
}
