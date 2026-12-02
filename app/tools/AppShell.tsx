"use client"

import { createContext, useContext, useEffect, useState } from "react"
import { usePathname } from "next/navigation"
import {
  CalendarDays, Ear, LayoutDashboard, LogOut, Menu, Package, PanelLeft, Receipt, UserCog, Users,
  type LucideIcon,
} from "lucide-react"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"

export type Me = { id: string; name: string; email: string; role: "admin" | "staff" }
const MeContext = createContext<Me | null>(null)
export const useMe = () => useContext(MeContext)

type Item = { key: string; href: string; label: string; icon: LucideIcon }
const GROUPS: { title: string; items: Item[] }[] = [
  { title: "Overview", items: [{ key: "dashboard", href: "/tools/dashboard", label: "Dashboard", icon: LayoutDashboard }] },
  {
    title: "Clinic",
    items: [
      { key: "audiogram", href: "/tools/audiogram", label: "Audiogram", icon: Ear },
      { key: "patients", href: "/tools/patients", label: "Patients", icon: Users },
      { key: "appointments", href: "/tools/appointments", label: "Appointments", icon: CalendarDays },
    ],
  },
  {
    title: "Business",
    items: [
      { key: "sales", href: "/tools/sales", label: "Sales & receipts", icon: Receipt },
      { key: "stock", href: "/tools/stock", label: "Hearing aid stock", icon: Package },
    ],
  },
]

const sectionOf = (path: string) => {
  const seg = path.split("/")[2] ?? "dashboard"
  return seg === "case-history" ? "patients" : seg
}
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]!.toUpperCase()).join("") || "?"

// Sidebar + top bar around every staff page. Plain <a> links (full page loads) so the audiogram
// tool's "unsaved changes" warning can still fire when leaving it.
export default function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname()
  const bare = path.startsWith("/tools/login")
  const [me, setMe] = useState<Me | null>(null)
  const [collapsed, setCollapsed] = useState(false)
  const [drawer, setDrawer] = useState(false)

  useEffect(() => {
    try { setCollapsed(localStorage.getItem("ralas-sidebar") === "closed") } catch {}
  }, [])

  useEffect(() => {
    if (bare) return
    let cancelled = false
    ;(async () => {
      const r = await fetch("/api/auth/me").catch(() => null)
      if (!r || cancelled) return
      if (r.status === 401) {
        window.location.href = `/tools/login?next=${encodeURIComponent(location.pathname + location.search)}`
        return
      }
      const d = await r.json().catch(() => null)
      if (d?.staff && !cancelled) setMe(d.staff)
    })()
    return () => { cancelled = true }
  }, [bare])

  if (bare) return <>{children}</>

  const toggle = () => {
    const next = !collapsed
    setCollapsed(next)
    try { localStorage.setItem("ralas-sidebar", next ? "closed" : "open") } catch {}
  }
  const signOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" })
    window.location.href = "/tools/login"
  }

  const active = sectionOf(path)
  const groups = [
    ...GROUPS,
    { title: "Account", items: [{ key: "staff", href: "/tools/staff", label: me?.role === "admin" ? "Staff & accounts" : "My account", icon: UserCog }] },
  ]
  const current = groups.flatMap(g => g.items).find(i => i.key === active)

  const nav = (rail: boolean) => (
    <nav className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4" aria-label="Staff navigation">
      {groups.map(g => (
        <div key={g.title} className="flex flex-col gap-1">
          {!rail && <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/45">{g.title}</div>}
          {g.items.map(i => {
            const on = active === i.key
            return (
              <a
                key={i.key}
                href={i.href}
                title={rail ? i.label : undefined}
                aria-current={on ? "page" : undefined}
                className={cn(
                  "group flex items-center gap-3 rounded-lg px-3 py-2.5 text-[14px] font-medium transition-colors",
                  rail && "justify-center px-0",
                  on ? "bg-white text-[#14502a] shadow-sm" : "text-white/75 hover:bg-white/10 hover:text-white",
                )}
              >
                <i.icon className={cn("h-[18px] w-[18px] shrink-0", on ? "text-[#2e9945]" : "text-white/70 group-hover:text-white")} />
                {!rail && <span className="truncate">{i.label}</span>}
              </a>
            )
          })}
        </div>
      ))}
    </nav>
  )

  const brand = (rail: boolean) => (
    <div className={cn("flex items-center gap-3 px-4 py-4", rail && "justify-center px-0")}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/ralas-logo-mark.png" alt="" className="h-9 w-9 shrink-0 rounded-full bg-white" />
      {!rail && (
        <div className="min-w-0 leading-tight">
          <div className="truncate text-[14px] font-bold text-white" style={{ fontFamily: "var(--ag-display), system-ui, sans-serif" }}>Ralas Clinic</div>
          <div className="text-[11px] uppercase tracking-[0.08em] text-white/50">Staff portal</div>
        </div>
      )}
    </div>
  )

  const user = (rail: boolean) => (
    <div className={cn("border-t border-white/10 p-3", rail && "px-2")}>
      <div className={cn("flex items-center gap-3 rounded-lg px-2 py-2", rail && "justify-center px-0")}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-[13px] font-bold text-white">{me ? initials(me.name) : "·"}</span>
        {!rail && (
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[13px] font-semibold text-white">{me?.name ?? "Signing in…"}</div>
            <div className="truncate text-[11.5px] capitalize text-white/50">{me?.role ?? ""}</div>
          </div>
        )}
        <button onClick={signOut} title="Sign out" aria-label="Sign out" className="rounded-md p-2 text-white/70 hover:bg-white/10 hover:text-white">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  )

  return (
    <MeContext.Provider value={me}>
      <div className="clinic-app min-h-screen bg-[#f1f4f2] text-foreground print:block print:min-h-0 print:bg-white">
        {/* Desktop sidebar */}
        <aside
          className={cn(
            "fixed inset-y-0 left-0 z-30 hidden flex-col bg-[#14502a] transition-[width] duration-200 print:hidden lg:flex",
            collapsed ? "w-[4.5rem]" : "w-64",
          )}
        >
          {brand(collapsed)}
          {nav(collapsed)}
          {user(collapsed)}
        </aside>

        {/* Mobile drawer */}
        <Sheet open={drawer} onOpenChange={setDrawer}>
          <SheetContent side="left" className="flex w-72 flex-col gap-0 border-0 bg-[#14502a] p-0 [&>button]:text-white">
            <SheetTitle className="sr-only">Menu</SheetTitle>
            {brand(false)}
            {nav(false)}
            {user(false)}
          </SheetContent>
        </Sheet>

        <div className={cn("transition-[padding] duration-200 print:pl-0", collapsed ? "lg:pl-[4.5rem]" : "lg:pl-64")}>
          <header
            className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-[#dde3e0] bg-white/90 backdrop-blur print:hidden"
            style={{ paddingLeft: "max(16px, env(safe-area-inset-left, 0px))", paddingRight: "max(16px, env(safe-area-inset-right, 0px))" }}
          >
            <button onClick={() => setDrawer(true)} className="rounded-md p-2 text-[#16201b] hover:bg-black/5 lg:hidden" aria-label="Open menu">
              <Menu className="h-5 w-5" />
            </button>
            <button onClick={toggle} className="hidden rounded-md p-2 text-[#5d6b64] hover:bg-black/5 lg:block" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
              <PanelLeft className="h-5 w-5" />
            </button>
            <div className="h-5 w-px bg-[#dde3e0]" />
            <div className="flex min-w-0 items-center gap-2 text-[14px]">
              <span className="text-[#8c9892]">Ralas</span>
              <span className="text-[#c8d0cc]">/</span>
              <span className="truncate font-semibold text-[#16201b]">{current?.label ?? "Staff"}</span>
            </div>
            <div className="ml-auto flex items-center gap-2">
              <a href="/tools/audiogram?new=1" className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1d6b32] px-3 text-[13px] font-semibold text-white hover:bg-[#14502a]">
                <Ear className="h-4 w-4" />
                <span className="hidden sm:inline">New visit</span>
              </a>
            </div>
          </header>
          {children}
        </div>
      </div>
    </MeContext.Provider>
  )
}
