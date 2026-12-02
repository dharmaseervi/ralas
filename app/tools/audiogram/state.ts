import { AudioMap, REFLEX_FREQS, emptyAudio } from "./clinical"

export const REFLEX_COLS = ["r-ipsi", "r-contra", "l-ipsi", "l-contra"] as const
export type ReflexMap = Record<string, Record<number, string>>

export const WEBER_KEYS: Record<number, "wb250" | "wb500" | "wb1k" | "wb2k"> = {
  250: "wb250", 500: "wb500", 1000: "wb1k", 2000: "wb2k",
}

export interface ToolState {
  op: string; date: string; caseType: string; patientType: string
  name: string; age: string; sex: string; phone: string; address: string
  refBy: string; occupation: string; complaint: string; testMethod: string
  symptoms: string[]
  progression: string; duration: string; onset: string; earFavoured: string
  entFindings: string; medHistory: string; familyHistory: string
  audio: AudioMap
  srtR: string; srtL: string; sdsR: string; sdsL: string
  mclR: string; mclL: string; uclR: string; uclL: string
  spinR: string; spinL: string
  wb250: string; wb500: string; wb1k: string; wb2k: string
  reflex: ReflexMap
  tyR: string; tyL: string
  tyREcv: string; tyRMep: string; tyRSc: string; tyRGrad: string
  tyLEcv: string; tyLMep: string; tyLSc: string; tyLGrad: string
  tinPitch: string; tinLoud: string; tinRI: string
  thi: string; dhi: string; hhi: string
  diagR: string; diagL: string; rec: string; comments: string
}

export type StringField = { [K in keyof ToolState]: ToolState[K] extends string ? K : never }[keyof ToolState]

export interface Audiologist { name: string; reg: string }

export const today = () => {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function emptyReflex(): ReflexMap {
  return Object.fromEntries(REFLEX_COLS.map(c => [c, Object.fromEntries(REFLEX_FREQS.map(f => [f, ""]))]))
}

export function initialState(): ToolState {
  return {
    op: "", date: today(), caseType: "New Case", patientType: "Outpatient",
    name: "", age: "", sex: "", phone: "", address: "", refBy: "", occupation: "",
    complaint: "", testMethod: "Conventional",
    symptoms: [],
    progression: "", duration: "", onset: "", earFavoured: "",
    entFindings: "", medHistory: "", familyHistory: "",
    audio: emptyAudio(),
    srtR: "", srtL: "", sdsR: "", sdsL: "", mclR: "", mclL: "", uclR: "", uclL: "",
    spinR: "", spinL: "",
    wb250: "", wb500: "", wb1k: "", wb2k: "",
    reflex: emptyReflex(),
    tyR: "", tyL: "",
    tyREcv: "", tyRMep: "", tyRSc: "", tyRGrad: "",
    tyLEcv: "", tyLMep: "", tyLSc: "", tyLGrad: "",
    tinPitch: "", tinLoud: "", tinRI: "",
    thi: "", dhi: "", hhi: "",
    diagR: "", diagL: "", rec: "", comments: "",
  }
}

const STATE_KEY = "ralas-audio-v4"
const AUDIOLOGIST_KEY = "ralas-audiologist"

// Merges saved data over a fresh state so older saves (missing newer fields) still load,
// and anything of the wrong type is ignored.
export function mergeState(d: Record<string, unknown>): ToolState {
  const base = initialState()
  const audio = emptyAudio()
  const srcAudio = (d.audio ?? {}) as Record<string, Record<string, unknown>>
  for (const k of Object.keys(audio)) {
    for (const f of Object.keys(audio[k])) {
      const v = srcAudio[k]?.[f]
      if (typeof v === "string") audio[k][+f] = v
    }
  }
  const reflex = emptyReflex()
  const srcReflex = (d.reflex ?? {}) as Record<string, Record<string, unknown>>
  for (const k of Object.keys(reflex)) {
    for (const f of Object.keys(reflex[k])) {
      const v = srcReflex[k]?.[f]
      if (typeof v === "string") reflex[k][+f] = v
    }
  }
  const merged = { ...base }
  for (const k of Object.keys(base) as (keyof ToolState)[]) {
    if (typeof base[k] === "string" && typeof d[k] === "string") (merged[k] as string) = d[k] as string
  }
  const symptoms = Array.isArray(d.symptoms) ? d.symptoms.filter((x): x is string => typeof x === "string") : []
  return { ...merged, audio, reflex, symptoms }
}

export function loadState(): ToolState | null {
  try {
    const raw = localStorage.getItem(STATE_KEY)
    return raw ? mergeState(JSON.parse(raw)) : null
  } catch {
    return null
  }
}

// Which saved record the open form belongs to, and what it looked like when last saved.
export type RecordLink = {
  patientId: string | null
  visitId: string | null
  savedSnap: string | null
  savedAt: string | null
  savedBy: string | null
}
export const noRecord = (): RecordLink => ({ patientId: null, visitId: null, savedSnap: null, savedAt: null, savedBy: null })
const RECORD_KEY = "ralas-audio-record"

export function loadRecord(): RecordLink {
  try {
    const d = JSON.parse(localStorage.getItem(RECORD_KEY) ?? "null")
    return d && typeof d === "object" ? { ...noRecord(), ...d } : noRecord()
  } catch {
    return noRecord()
  }
}

export function saveRecord(r: RecordLink) {
  try { localStorage.setItem(RECORD_KEY, JSON.stringify(r)) } catch {}
}

export function hasContent(s: ToolState) {
  return !!s.name.trim() || Object.values(s.audio).some(row => Object.values(row).some(v => v.trim()))
}

export function saveState(s: ToolState) {
  try { localStorage.setItem(STATE_KEY, JSON.stringify(s)) } catch {}
}

export function loadAudiologist(): Audiologist {
  try {
    const d = JSON.parse(localStorage.getItem(AUDIOLOGIST_KEY) ?? "{}")
    return { name: d.name ?? "", reg: d.reg ?? "" }
  } catch {
    return { name: "", reg: "" }
  }
}

export function saveAudiologist(a: Audiologist) {
  try { localStorage.setItem(AUDIOLOGIST_KEY, JSON.stringify(a)) } catch {}
}

export function formatDate(d: string) {
  if (!d) return "—"
  const [y, m, day] = d.split("-")
  if (!y || !m || !day) return d
  return `${day}/${m}/${y}`
}

export function pdfFileName(s: ToolState) {
  const name = (s.name.trim() || "Patient").replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "")
  return `Audiogram_${name}_${s.date || today()}`
}
