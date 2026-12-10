export type Ear = "r" | "l"
export type Kind = "ac-u" | "ac-m" | "bc-u" | "bc-m"

export const EARS: Ear[] = ["r", "l"]
export const KINDS: Kind[] = ["ac-u", "ac-m", "bc-u", "bc-m"]
export const KIND_LABEL: Record<Kind, string> = {
  "ac-u": "AC Unmasked",
  "ac-m": "AC Masked",
  "bc-u": "BC Unmasked",
  "bc-m": "BC Masked",
}
export const KIND_SHORT: Record<Kind, string> = {
  "ac-u": "AC",
  "ac-m": "AC (M)",
  "bc-u": "BC",
  "bc-m": "BC (M)",
}
export const EAR_NAME: Record<Ear, string> = { r: "Right", l: "Left" }
export const EAR_COLOR: Record<Ear, string> = { r: "#c62828", l: "#1d4ed8" }

export const FREQS = [250, 500, 1000, 2000, 3000, 4000, 6000, 8000]
export const PTA_FREQS = [500, 1000, 2000]
export const REFLEX_FREQS = [500, 1000, 2000, 4000]
export const WEBER_FREQS = [250, 500, 1000, 2000]

export const freqLabel = (f: number) => (f >= 1000 ? `${f / 1000}K` : `${f}`)

// Audio data is keyed "<ear>-<kind>" (e.g. "r-ac-u") → frequency → raw text typed by the audiologist.
export type AudioMap = Record<string, Record<number, string>>
export const rowKey = (ear: Ear, kind: Kind) => `${ear}-${kind}`

export function emptyAudio(): AudioMap {
  const m: AudioMap = {}
  for (const ear of EARS) for (const kind of KINDS) {
    m[rowKey(ear, kind)] = Object.fromEntries(FREQS.map(f => [f, ""]))
  }
  return m
}

export type Reading = { db: number; nr: boolean }
export type Parsed = Reading | { invalid: string } | null

// Accepts "65", "-10", "105NR", "105 nr", "NR105". A bare "NR" is rejected: the
// arrow must sit at the audiometer's maximum output, so the level is required.
export function parseThreshold(raw: string | undefined): Parsed {
  const s = (raw ?? "").trim().toUpperCase().replace(/\s+/g, "")
  if (!s) return null
  if (s === "NR") return { invalid: "add the max level, e.g. 105NR" }
  const m = s.match(/^(-?\d{1,3})(NR)?$/) ?? s.match(/^NR(-?\d{1,3})$/)
  if (!m) return { invalid: "use a number, or e.g. 105NR" }
  const db = Number(m[1])
  if (db < -10 || db > 120) return { invalid: "must be between -10 and 120 dB HL" }
  return { db, nr: s.includes("NR") }
}

export const isReading = (p: Parsed): p is Reading => !!p && !("invalid" in p)

export function reading(audio: AudioMap, ear: Ear, kind: Kind, f: number): Reading | null {
  const p = parseThreshold(audio[rowKey(ear, kind)]?.[f])
  return isReading(p) ? p : null
}

export type TrueReading = Reading & { masked: boolean }

// The masked threshold, when obtained, is the true threshold of the test ear.
export function trueThreshold(audio: AudioMap, ear: Ear, mode: "ac" | "bc", f: number): TrueReading | null {
  const masked = reading(audio, ear, `${mode}-m` as Kind, f)
  if (masked) return { ...masked, masked: true }
  const unmasked = reading(audio, ear, `${mode}-u` as Kind, f)
  return unmasked ? { ...unmasked, masked: false } : null
}

export type PTA =
  | { status: "ok"; value: number; lowerBound: boolean; allNR: boolean }
  | { status: "missing"; missing: number[] }

// Three-frequency PTA (500, 1000, 2000 Hz) of true air-conduction thresholds.
export function calcPTA(audio: AudioMap, ear: Ear): PTA {
  const pts = PTA_FREQS.map(f => ({ f, t: trueThreshold(audio, ear, "ac", f) }))
  const missing = pts.filter(p => !p.t).map(p => p.f)
  if (missing.length) return { status: "missing", missing }
  const vals = pts.map(p => p.t!)
  const value = vals.reduce((a, v) => a + v.db, 0) / vals.length
  return {
    status: "ok",
    value,
    lowerBound: vals.some(v => v.nr),
    allNR: vals.every(v => v.nr),
  }
}

// The PTA shown everywhere: one the audiologist typed ("45", "> 90" or "NR") wins over the
// calculated three-frequency average. Anything else typed is ignored and the calculation is used.
export function parseTypedPTA(typed: string | undefined): PTA | null {
  const t = (typed ?? "").trim()
  if (!t) return null
  if (/^nr$/i.test(t)) return { status: "ok", value: 120, lowerBound: true, allNR: true }
  const m = /^(>\s*)?(\d{1,3}(?:\.\d+)?)$/.exec(t)
  if (!m || Number(m[2]) > 130) return null
  return { status: "ok", value: Number(m[2]), lowerBound: !!m[1], allNR: false }
}

export function ptaFor(audio: AudioMap, ear: Ear, typed?: string): PTA {
  return parseTypedPTA(typed) ?? calcPTA(audio, ear)
}

export const fmtDb = (v: number) => (Number.isInteger(v) ? `${v}` : v.toFixed(1))

export function formatPTA(p: PTA): string {
  if (p.status !== "ok") return "—"
  if (p.allNR) return "NR"
  return `${p.lowerBound ? "> " : ""}${fmtDb(p.value)}`
}

// Degree of hearing loss — Clark (1981), as adopted by ASHA.
export function degree(p: PTA): string {
  if (p.status !== "ok") return "—"
  const v = p.value
  const prefix = p.lowerBound ? "At least " : ""
  let d: string
  if (v <= 15) d = "Normal hearing"
  else if (v <= 25) d = "Slight hearing loss"
  else if (v <= 40) d = "Mild hearing loss"
  else if (v <= 55) d = "Moderate hearing loss"
  else if (v <= 70) d = "Moderately severe hearing loss"
  else if (v <= 90) d = "Severe hearing loss"
  else d = "Profound hearing loss"
  return prefix ? prefix + d.charAt(0).toLowerCase() + d.slice(1) : d
}

const NORMAL_LIMIT = 15 // Clark (1981) / ASHA upper limit of normal, dB HL
const ABG_LIMIT = 10 // an air-bone gap greater than 10 dB is significant

export const DEGREE_ORDER = ["Normal", "Slight", "Mild", "Moderate", "Moderately severe", "Severe", "Profound"]

// Clark (1981) / ASHA band for a PTA value, matching degree() above.
export function degreeBand(v: number) {
  return v <= 15 ? "Normal" : degreeName(v)
}

function degreeName(v: number) {
  if (v <= 25) return "Slight"
  if (v <= 40) return "Mild"
  if (v <= 55) return "Moderate"
  if (v <= 70) return "Moderately severe"
  if (v <= 90) return "Severe"
  return "Profound"
}

export type Suggestion = { text: string; detail: string; note?: string }

// Degree from the AC PTA; type from the air-bone gap and BC PTA at 500, 1000, 2000 Hz.
export function suggestDiagnosis(audio: AudioMap, ear: Ear): Suggestion | null {
  const ac = calcPTA(audio, ear)
  if (ac.status !== "ok") return null
  const acText = ac.allNR ? "AC no response at 500–2000 Hz" : `AC PTA ${formatPTA(ac)} dB HL`
  if (!ac.lowerBound && ac.value <= NORMAL_LIMIT) return { text: "Normal hearing sensitivity", detail: acText }

  const name = degreeName(ac.value)
  const deg = ac.lowerBound && name !== "Profound" ? `${name} to profound` : name

  const bc = PTA_FREQS.map(f => ({ f, t: trueThreshold(audio, ear, "bc", f) }))
  const missing = bc.filter(b => !b.t).map(b => b.f)
  if (missing.length) {
    return {
      text: `${deg} hearing loss`,
      detail: acText,
      note: `Add BC at ${list(missing)} to suggest the type (conductive, sensorineural or mixed).`,
    }
  }

  const bcNR = bc.filter(b => b.t!.nr).map(b => b.f)
  const bcPta = bc.reduce((a, b) => a + b.t!.db, 0) / bc.length
  const gap = ac.value - bcPta
  const gapText =
    ac.lowerBound && bcNR.length ? "air-bone gap not measurable"
    : bcNR.length ? `air-bone gap ≤ ${fmtDb(gap)} dB`
    : ac.lowerBound ? `air-bone gap ≥ ${fmtDb(gap)} dB`
    : `air-bone gap ${fmtDb(gap)} dB`
  const detail = `${acText} · BC PTA ${bcNR.length ? "> " : ""}${fmtDb(bcPta)} dB HL · ${gapText}`

  // With a no-response value the true gap is only bounded on one side.
  let type: "conductive" | "sensorineural" | "mixed" | null
  if (ac.lowerBound && bcNR.length) type = null
  else if (bcNR.length) type = gap <= ABG_LIMIT ? "sensorineural" : null
  else if (ac.lowerBound) type = gap > ABG_LIMIT ? (bcPta <= NORMAL_LIMIT ? "conductive" : "mixed") : null
  else type = gap <= ABG_LIMIT ? "sensorineural" : bcPta <= NORMAL_LIMIT ? "conductive" : "mixed"

  if (!type) {
    const where = bcNR.length ? `BC at ${list(bcNR)}` : "AC"
    return {
      text: `${deg} hearing loss`,
      detail,
      note: `Type not suggested: ${where} reached the audiometer limit with no response, so the air-bone gap can't be measured.`,
    }
  }

  // Unmasked BC may come from the other cochlea, so a gap measured with it is unconfirmed.
  const unmaskedGap = PTA_FREQS.filter(f => {
    const a = trueThreshold(audio, ear, "ac", f)
    const b = trueThreshold(audio, ear, "bc", f)
    return a && b && !b.masked && !b.nr && a.db - b.db > ABG_LIMIT
  })

  return {
    text: `${deg} ${type} hearing loss`,
    detail,
    note: unmaskedGap.length ? `BC at ${list(unmaskedGap)} is unmasked with an air-bone gap — mask it to confirm the type.` : undefined,
  }
}

// Jerger (1970) tympanogram types.
export const TYMP_TYPES: { value: string; label: string }[] = [
  { value: "A", label: "A — Normal" },
  { value: "As", label: "As — Reduced compliance" },
  { value: "Ad", label: "Ad — Hypercompliant" },
  { value: "B", label: "B — Flat, no peak" },
  { value: "C", label: "C — Negative pressure" },
]
export const tympDescription = (t: string) =>
  TYMP_TYPES.find(x => x.value === t)?.label.split(" — ")[1] ?? ""

export const WEBER_OPTIONS = [
  { value: "", label: "—" },
  { value: "Midline", label: "Midline" },
  { value: "Right", label: "Right" },
  { value: "Left", label: "Left" },
]

export type Check = { level: "error" | "warn" | "info"; text: string }

const list = (fs: number[]) => fs.map(f => freqLabel(f)).join(", ") + " Hz"

// Clinical consistency checks for one ear. They only advise; nothing is blocked.
export function checkEar(audio: AudioMap, ear: Ear, srt?: string): Check[] {
  const out: Check[] = []
  const other: Ear = ear === "r" ? "l" : "r"
  const name = EAR_NAME[ear]

  for (const kind of KINDS) {
    for (const f of FREQS) {
      const p = parseThreshold(audio[rowKey(ear, kind)]?.[f])
      if (p && "invalid" in p) {
        out.push({ level: "error", text: `${KIND_LABEL[kind]} ${freqLabel(f)} Hz: ${p.invalid}. Not plotted.` })
      } else if (p && p.db % 5 !== 0) {
        out.push({ level: "warn", text: `${KIND_LABEL[kind]} ${freqLabel(f)} Hz is ${p.db} dB — thresholds are normally in 5 dB steps.` })
      }
    }
  }

  for (const mode of ["ac", "bc"] as const) {
    const better = FREQS.filter(f => {
      const u = reading(audio, ear, `${mode}-u` as Kind, f)
      const m = reading(audio, ear, `${mode}-m` as Kind, f)
      return u && m && !u.nr && !m.nr && m.db < u.db
    })
    if (better.length) {
      out.push({
        level: "warn",
        text: `${mode.toUpperCase()} masked is better than unmasked at ${list(better)}. Masking cannot improve a threshold — check these values are in the right row.`,
      })
    }
  }

  const bcPoorer = FREQS.filter(f => {
    const ac = trueThreshold(audio, ear, "ac", f)
    const bc = trueThreshold(audio, ear, "bc", f)
    return ac && bc && !ac.nr && !bc.nr && bc.db - ac.db > 10
  })
  if (bcPoorer.length) {
    out.push({ level: "warn", text: `BC is more than 10 dB poorer than AC at ${list(bcPoorer)}. Recheck.` })
  }

  // Interaural attenuation for supra-aural headphones is ~40 dB.
  const acMask = FREQS.filter(f => {
    if (reading(audio, ear, "ac-m", f)) return false
    const test = reading(audio, ear, "ac-u", f)
    const ref = trueThreshold(audio, other, "bc", f) ?? trueThreshold(audio, other, "ac", f)
    return test && ref && !test.nr && !ref.nr && test.db - ref.db >= 40
  })
  if (acMask.length) {
    out.push({
      level: "info",
      text: `AC at ${list(acMask)} is 40 dB or more poorer than the ${EAR_NAME[other].toLowerCase()} ear — masked AC is needed (supra-aural headphones).`,
    })
  }

  const bcMask = FREQS.filter(f => {
    if (reading(audio, ear, "bc-m", f)) return false
    const ac = trueThreshold(audio, ear, "ac", f)
    const bc = reading(audio, ear, "bc-u", f)
    return ac && bc && !ac.nr && !bc.nr && ac.db - bc.db > 10
  })
  if (bcMask.length) {
    out.push({
      level: "info",
      text: `Air-bone gap over 10 dB at ${list(bcMask)} with unmasked BC — masked BC is needed to confirm it is the ${name.toLowerCase()} ear.`,
    })
  }

  const pta = calcPTA(audio, ear)
  if (pta.status === "missing") {
    const any = FREQS.some(f => trueThreshold(audio, ear, "ac", f))
    if (any) out.push({ level: "info", text: `PTA needs AC thresholds at ${list(pta.missing)}.` })
  } else if (srt && srt.trim() !== "" && !pta.lowerBound && !isNaN(Number(srt))) {
    const diff = Math.abs(Number(srt) - pta.value)
    if (diff > 10) {
      out.push({ level: "warn", text: `SRT (${srt}) differs from PTA (${fmtDb(pta.value)}) by ${fmtDb(diff)} dB — they normally agree within ±10 dB.` })
    }
  }

  return out
}

export function displayThreshold(raw: string | undefined): string {
  const p = parseThreshold(raw)
  if (!p) return ""
  if ("invalid" in p) return "?"
  return p.nr ? `${p.db} NR` : `${p.db}`
}
