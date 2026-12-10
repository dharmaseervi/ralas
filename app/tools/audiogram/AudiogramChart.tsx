import { AudioMap, EAR_COLOR, Ear, FREQS, TrueReading, trueThreshold } from "./clinical"

// ASHA (1990): one octave spans the same distance as 20 dB.
const OCT = 50
const PW = OCT * 6 // 125 → 8000 Hz
const PH = (OCT / 20) * 130 // -10 → 120 dB HL
const L = 38, R = 12, T = 12, B = 34
export const CHART_W = L + PW + R
export const CHART_H = T + PH + B

const x = (f: number) => L + Math.log2(f / 125) * OCT
const y = (db: number) => T + ((db + 10) / 130) * PH

const OCTAVES = [125, 250, 500, 1000, 2000, 4000, 8000]
const MID_OCTAVES = [750, 1500, 3000, 6000]
const LEVELS = Array.from({ length: 14 }, (_, i) => -10 + i * 10)
const FONT = "Arial, Helvetica, sans-serif"
// Bone-conduction symbols sit beside the frequency line (right ear to the left, left ear to the right),
// far enough that the AC circle / cross never hides them.
const BC_OFFSET = 10
const GAP = 7.5
// The dashed BC line joins the upper tips of the BC symbols (the open end, nearest the frequency
// line), so it touches every symbol and stays on or above the AC line instead of drifting below it.
const BC_TIP_X = 3.5
const BC_TIP_Y = 5.5

type Pt = { x: number; y: number; nr: boolean; masked: boolean }

function points(audio: AudioMap, ear: Ear, mode: "ac" | "bc"): Pt[] {
  const dx = mode === "bc" ? (ear === "r" ? -BC_OFFSET : BC_OFFSET) : 0
  return FREQS.flatMap(f => {
    const t: TrueReading | null = trueThreshold(audio, ear, mode, f)
    return t ? [{ x: x(f) + dx, y: y(t.db), nr: t.nr, masked: t.masked }] : []
  })
}

// Responses are joined in frequency order; a no-response symbol is never joined (ASHA).
function segments(pts: Pt[]) {
  const segs: [Pt, Pt][] = []
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i]
    if (!a.nr && !b.nr) segs.push([a, b])
  }
  return segs
}

function Line({ a, b, color, dashed, gap = GAP }: { a: Pt; b: Pt; color: string; dashed: boolean; gap?: number }) {
  const dx = b.x - a.x, dy = b.y - a.y
  const len = Math.hypot(dx, dy)
  if (len <= gap * 2) return null
  const ux = dx / len, uy = dy / len
  return (
    <line
      x1={a.x + ux * gap} y1={a.y + uy * gap}
      x2={b.x - ux * gap} y2={b.y - uy * gap}
      stroke={color} strokeWidth={dashed ? 1.3 : 1.6}
      strokeDasharray={dashed ? "4 3" : undefined}
    />
  )
}

export function Symbol({ ear, mode, masked, cx, cy, color, width = 1.7 }: {
  ear: Ear; mode: "ac" | "bc"; masked: boolean; cx: number; cy: number; color: string; width?: number
}) {
  const common = { fill: "none", stroke: color, strokeWidth: width, strokeLinejoin: "round" as const, strokeLinecap: "round" as const }
  if (mode === "ac" && ear === "r" && !masked) return <circle cx={cx} cy={cy} r={5.2} {...common} fill="#fff" />
  if (mode === "ac" && ear === "l" && !masked) {
    return <path d={`M${cx - 4.6} ${cy - 4.6}L${cx + 4.6} ${cy + 4.6}M${cx + 4.6} ${cy - 4.6}L${cx - 4.6} ${cy + 4.6}`} {...common} />
  }
  if (mode === "ac" && ear === "r") return <path d={`M${cx} ${cy - 6}L${cx + 5.6} ${cy + 4}L${cx - 5.6} ${cy + 4}Z`} {...common} fill="#fff" />
  if (mode === "ac") return <rect x={cx - 4.6} y={cy - 4.6} width={9.2} height={9.2} {...common} fill="#fff" />
  // Bone conduction: the open side faces the frequency line.
  if (ear === "r" && !masked) return <path d={`M${cx + 3.5} ${cy - 5.5}L${cx - 3.5} ${cy}L${cx + 3.5} ${cy + 5.5}`} {...common} />
  if (ear === "l" && !masked) return <path d={`M${cx - 3.5} ${cy - 5.5}L${cx + 3.5} ${cy}L${cx - 3.5} ${cy + 5.5}`} {...common} />
  if (ear === "r") return <path d={`M${cx + 3} ${cy - 6}H${cx - 2.5}V${cy + 6}H${cx + 3}`} {...common} />
  return <path d={`M${cx - 3} ${cy - 6}H${cx + 2.5}V${cy + 6}H${cx - 3}`} {...common} />
}

// Arrow from the lower part of the symbol, 45° down and outward: left for right ear, right for left ear.
export function NoResponseArrow({ ear, cx, cy, color }: { ear: Ear; cx: number; cy: number; color: string }) {
  const s = ear === "r" ? -1 : 1
  const x1 = cx + s * 3.5, y1 = cy + 4
  const x2 = cx + s * 11, y2 = cy + 11.5
  return (
    <path
      d={`M${x1} ${y1}L${x2} ${y2}M${x2 - s * 5} ${y2}L${x2} ${y2}L${x2} ${y2 - 5}`}
      fill="none" stroke={color} strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round"
    />
  )
}

export default function AudiogramChart({ audio, ear }: { audio: AudioMap; ear: Ear }) {
  const color = EAR_COLOR[ear]
  const ac = points(audio, ear, "ac")
  const bc = points(audio, ear, "bc")
  const bcLine = bc.map(p => ({ ...p, x: p.x + (ear === "r" ? BC_TIP_X : -BC_TIP_X), y: p.y - BC_TIP_Y }))

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      width="100%"
      style={{ display: "block", height: "auto" }}
      role="img"
      aria-label={`${ear === "r" ? "Right" : "Left"} ear audiogram`}
    >
      <rect x={0} y={0} width={CHART_W} height={CHART_H} fill="#fff" />
      <rect x={L} y={T} width={PW} height={PH} fill="#fff" stroke="#8a949e" strokeWidth={0.9} />

      {LEVELS.map(db => (
        <g key={db}>
          <line x1={L} x2={L + PW} y1={y(db)} y2={y(db)} stroke={db === 0 ? "#7d8790" : "#c3cad1"} strokeWidth={db === 0 ? 0.9 : 0.6} />
          <text x={L - 5} y={y(db) + 3.2} fontSize={9} fill="#3c4650" textAnchor="end" fontFamily={FONT}>{db}</text>
        </g>
      ))}
      {OCTAVES.map(f => (
        <g key={f}>
          <line x1={x(f)} x2={x(f)} y1={T} y2={T + PH} stroke="#c3cad1" strokeWidth={0.6} />
          <text x={x(f)} y={T + PH + 12} fontSize={9} fill="#3c4650" textAnchor="middle" fontFamily={FONT}>
            {f >= 1000 ? `${f / 1000}K` : f}
          </text>
        </g>
      ))}
      {MID_OCTAVES.map(f => (
        <line key={f} x1={x(f)} x2={x(f)} y1={T} y2={T + PH} stroke="#d5dbe0" strokeWidth={0.6} strokeDasharray="3 3" />
      ))}

      <text x={L + PW / 2} y={T + PH + 26} fontSize={8.5} fill="#5b6670" textAnchor="middle" fontFamily={FONT}>Frequency (Hz)</text>
      <text transform={`translate(10 ${T + PH / 2}) rotate(-90)`} fontSize={8.5} fill="#5b6670" textAnchor="middle" fontFamily={FONT}>
        Hearing level (dB HL)
      </text>

      {segments(ac).map(([a, b], i) => <Line key={`a${i}`} a={a} b={b} color={color} dashed={false} />)}
      {/* White halo: an AC line passing behind a BC symbol breaks around it instead of turning it into an arrow. */}
      {bc.map((p, i) => <Symbol key={`bh${i}`} ear={ear} mode="bc" masked={p.masked} cx={p.x} cy={p.y} color="#fff" width={9} />)}
      {/* BC symbols joined by a dashed line, as on the clinic's audiometer printouts. */}
      {segments(bcLine).map(([a, b], i) => <Line key={`b${i}`} a={a} b={b} color={color} dashed gap={0} />)}

      {ac.map((p, i) => (
        <g key={`as${i}`}>
          <Symbol ear={ear} mode="ac" masked={p.masked} cx={p.x} cy={p.y} color={color} />
          {p.nr && <NoResponseArrow ear={ear} cx={p.x} cy={p.y} color={color} />}
        </g>
      ))}
      {/* BC drawn last so it is never hidden under an AC symbol. */}
      {bc.map((p, i) => (
        <g key={`bs${i}`}>
          <Symbol ear={ear} mode="bc" masked={p.masked} cx={p.x} cy={p.y} color={color} />
          {p.nr && <NoResponseArrow ear={ear} cx={p.x} cy={p.y} color={color} />}
        </g>
      ))}
    </svg>
  )
}

const KEY: { ear: Ear; mode: "ac" | "bc"; masked: boolean; label: string }[] = [
  { ear: "r", mode: "ac", masked: false, label: "AC" },
  { ear: "r", mode: "ac", masked: true, label: "AC masked" },
  { ear: "r", mode: "bc", masked: false, label: "BC" },
  { ear: "r", mode: "bc", masked: true, label: "BC masked" },
]

export function SymbolKey() {
  const item = (ear: Ear, mode: "ac" | "bc", masked: boolean, label: string) => (
    <span key={`${ear}${mode}${masked}`} style={{ display: "inline-flex", alignItems: "center", gap: 3, whiteSpace: "nowrap" }}>
      <svg xmlns="http://www.w3.org/2000/svg" width={14} height={14} viewBox="0 0 14 14" style={{ display: "block" }}>
        <Symbol ear={ear} mode={mode} masked={masked} cx={7} cy={7} color={EAR_COLOR[ear]} />
      </svg>
      {label}
    </span>
  )
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: "4px 12px", fontSize: 9.5, color: "#3c4650" }}>
      <b style={{ color: EAR_COLOR.r, fontWeight: 600 }}>Right:</b>
      {KEY.map(k => item("r", k.mode, k.masked, k.label))}
      <b style={{ color: EAR_COLOR.l, fontWeight: 600, marginLeft: 6 }}>Left:</b>
      {KEY.map(k => item("l", k.mode, k.masked, k.label))}
      <span style={{ display: "inline-flex", alignItems: "center", gap: 3, marginLeft: 6, whiteSpace: "nowrap" }}>
        <svg xmlns="http://www.w3.org/2000/svg" width={16} height={14} viewBox="0 0 16 14" style={{ display: "block" }}>
          <NoResponseArrow ear="l" cx={2} cy={1} color="#3c4650" />
        </svg>
        No response
      </span>
    </div>
  )
}
