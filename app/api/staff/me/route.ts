import { NextResponse } from "next/server"
import { query } from "@/lib/records/db"
import { HttpError, errorResponse, readJson, requireSameOrigin, requireStaff } from "@/lib/records/auth"

const SIGNATURE_RE = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/
const MAX_SIGNATURE = 200_000

export async function GET() {
  try {
    const me = await requireStaff()
    const [profile] = await query("select id, email, name, role, rci_reg, signature from staff where id = $1", [me.id])
    return NextResponse.json({ profile })
  } catch (e) {
    return errorResponse(e)
  }
}

// Each person edits their own RCI number and signature.
export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request)
    const me = await requireStaff()
    const body = await readJson(request, MAX_SIGNATURE + 2_000)
    if (body.rci_reg !== undefined) {
      await query("update staff set rci_reg = $2 where id = $1", [me.id, String(body.rci_reg).trim().slice(0, 40)])
    }
    if (body.signature !== undefined) {
      const sig = String(body.signature)
      if (sig && (!SIGNATURE_RE.test(sig) || sig.length > MAX_SIGNATURE)) {
        throw new HttpError(400, "That signature image couldn't be saved. Try drawing it again.")
      }
      await query("update staff set signature = $2 where id = $1", [me.id, sig])
    }
    const [profile] = await query("select id, email, name, role, rci_reg, signature from staff where id = $1", [me.id])
    return NextResponse.json({ profile })
  } catch (e) {
    return errorResponse(e)
  }
}
