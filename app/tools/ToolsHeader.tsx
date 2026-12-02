"use client"

import { useEffect, useRef } from "react"
import { type Me, useMe } from "./AppShell"

export type { Me }

// The sidebar and top bar now live in AppShell (app/tools/layout.tsx). Pages still render this so
// they can learn who is signed in; it draws nothing itself.
export default function ToolsHeader({ onMe }: { active?: string; onMe?: (me: Me) => void }) {
  const me = useMe()
  const onMeRef = useRef(onMe)
  onMeRef.current = onMe
  useEffect(() => {
    if (me) onMeRef.current?.(me)
  }, [me])
  return null
}
