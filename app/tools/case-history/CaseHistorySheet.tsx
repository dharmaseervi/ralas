import {
  EARS, EAR_COLOR, EAR_NAME, FREQS, KINDS, KIND_SHORT, REFLEX_FREQS, WEBER_FREQS,
  degree, ptaFor, displayThreshold, formatPTA, freqLabel, rowKey, tympDescription, type Ear,
} from "../audiogram/clinical"
import { SYMPTOM_GROUPS, symptomAnswer } from "../audiogram/symptoms"
import { REFLEX_COLS, type Signer, type ToolState, WEBER_KEYS, formatDate } from "../audiogram/state"
import { useFitToPage } from "../SheetOutput"
import css from "../audiogram/audiogram.module.css"

const dash = (v: string | undefined) => (v && v.trim() ? v.trim() : "—")
const shortDegree = (d: string) => d.replace(/ hearing loss$/, "").replace(/^Normal hearing$/, "Normal")
const REFLEX_NAME: Record<string, string> = { "r-ipsi": "Right ipsilateral", "r-contra": "Right contralateral", "l-ipsi": "Left ipsilateral", "l-contra": "Left contralateral" }

function Box({ children, on }: { children: React.ReactNode; on?: boolean }) {
  return <span className={`${css.chBox} ${on ? css.chBoxOn : ""}`}>{children}</span>
}

// Contents of one A4 case-history sheet. Shrinks to stay on a single page however much is filled in.
export default function CaseHistorySheet({ s, signer }: { s: ToolState; signer: Signer | null }) {
  const fit = useFitToPage()
  const ageSex = [s.age.trim(), s.sex].filter(Boolean).join(" / ")
  const pta = { r: ptaFor(s.audio, "r", s.ptaR), l: ptaFor(s.audio, "l", s.ptaL) }

  // Threshold rows that have a reading, per ear (at least one so the table is never empty).
  const rows = EARS.flatMap(e => {
    const kinds = KINDS.filter(k => FREQS.some(f => (s.audio[rowKey(e, k)]?.[f] ?? "").trim()))
    return (kinds.length ? kinds : (["ac-u"] as const)).map(k => ({ e, k }))
  })

  const tymp = (e: Ear) => {
    const [ty, ecv, mep, sc, grad] = e === "r" ? [s.tyR, s.tyREcv, s.tyRMep, s.tyRSc, s.tyRGrad] : [s.tyL, s.tyLEcv, s.tyLMep, s.tyLSc, s.tyLGrad]
    const bits = [ty && `Type ${ty}${tympDescription(ty) ? ` (${tympDescription(ty)})` : ""}`, ecv && `ECV ${ecv}`, mep && `MEP ${mep}`, sc && `SC ${sc}`, grad && `Grad ${grad}`].filter(Boolean)
    return bits.join(" · ")
  }
  const tympR = tymp("r"), tympL = tymp("l")
  const reflex = REFLEX_COLS.map(c => {
    const vals = REFLEX_FREQS.map(f => (s.reflex[c]?.[f] ?? "").trim() && `${freqLabel(f)}: ${s.reflex[c][f].trim()}`).filter(Boolean)
    return vals.length ? `${REFLEX_NAME[c]} — ${vals.join(", ")}` : ""
  }).filter(Boolean)
  const weber = WEBER_FREQS.map(f => s[WEBER_KEYS[f]].trim() && `${freqLabel(f)}: ${s[WEBER_KEYS[f]].trim()}`).filter(Boolean)
  const tinnitus = [s.tinPitch && `Pitch ${s.tinPitch}`, s.tinLoud && `Loudness ${s.tinLoud}`, s.tinRI && `RI ${s.tinRI}`].filter(Boolean)
  const handicap = [s.thi && `THI ${s.thi}`, s.dhi && `DHI ${s.dhi}`, s.hhi && `HHI ${s.hhi}`].filter(Boolean)
  const others: [string, string][] = [
    ["Tympanometry — Right", tympR], ["Tympanometry — Left", tympL],
    ["Acoustic reflex", reflex.join("\n")], ["Weber", weber.join(" · ")],
    ["Tinnitus", tinnitus.join(" · ")], ["Handicap scores", handicap.join(" · ")],
  ].filter(([, v]) => v) as [string, string][]

  return (
    <div ref={fit} className={css.sheetFit}>
      <header className={css.lh}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/ralas-logo-mark.png" alt="" className={css.lhLogo} />
        <div>
          <div className={css.lhKn}>ರಾಲಾಸ್ ವಾಕ್ ಮತ್ತು ಶ್ರವಣ ಕ್ಲಿನಿಕ್</div>
          <div className={css.lhEn}>Ralas Speech And Hearing Clinic</div>
        </div>
      </header>

      <div className={css.chTitle}>
        <span>CASE HISTORY &amp; AUDIOLOGICAL FINDINGS</span>
        <span className={css.chTitleSub}>{[s.caseType, s.patientType].filter(Boolean).join(" · ")}</span>
      </div>

      <div className={css.chGrid}>
        <div className={`${css.chCell} ${css.chSpan2}`}><div className={css.chLabel}>Patient name</div><div className={css.chValue}>{dash(s.name)}</div></div>
        <div className={css.chCell}><div className={css.chLabel}>Age / Sex</div><div className={css.chValue}>{ageSex || "—"}</div></div>
        <div className={css.chCell}><div className={css.chLabel}>OP No.</div><div className={css.chValue}>{dash(s.op)}</div></div>
        <div className={css.chCell}><div className={css.chLabel}>Date</div><div className={css.chValue}>{formatDate(s.date)}</div></div>
        <div className={css.chCell}><div className={css.chLabel}>Phone</div><div className={css.chValue}>{dash(s.phone)}</div></div>
        <div className={css.chCell}><div className={css.chLabel}>Referred by</div><div className={css.chValue}>{dash(s.refBy)}</div></div>
        <div className={css.chCell}><div className={css.chLabel}>Occupation</div><div className={css.chValue}>{dash(s.occupation)}</div></div>
        <div className={`${css.chCell} ${css.chSpan4}`}><div className={css.chLabel}>Address</div><div className={css.chValue}>{dash(s.address)}</div></div>
      </div>

      <section className={css.chSection}>
        <h2 className={css.chH}>Chief complaint</h2>
        <div className={css.chText}>{s.complaint.trim()}</div>
      </section>

      <section className={css.chSection}>
        <h2 className={css.chH}>Symptoms <span>R = right ear · L = left ear · B = both</span></h2>
        <div className={css.chSymptoms}>
          {SYMPTOM_GROUPS.map(g => {
            const ans = symptomAnswer(s.symptoms, g)
            return (
              <div key={g.key} className={css.chSymRow}>
                <span>{g.label}</span>
                <span className={css.chOpts}>
                  {g.opts.map(o => <Box key={o} on={ans === o}>{o === "+" ? "Yes" : o === "-" ? "No" : o}</Box>)}
                </span>
              </div>
            )
          })}
        </div>
      </section>

      <section className={css.chSection}>
        <h2 className={css.chH}>History</h2>
        <div className={css.chGrid}>
          <div className={css.chCell}><div className={css.chLabel}>Progression</div><div className={css.chValue}>{dash(s.progression)}</div></div>
          <div className={css.chCell}><div className={css.chLabel}>Duration</div><div className={css.chValue}>{dash(s.duration)}</div></div>
          <div className={css.chCell}><div className={css.chLabel}>Onset</div><div className={css.chValue}>{dash(s.onset)}</div></div>
          <div className={css.chCell}><div className={css.chLabel}>Ear favoured</div><div className={css.chValue}>{dash(s.earFavoured)}</div></div>
        </div>
        <div className={css.chThree}>
          <div><div className={css.chLabel}>ENT findings</div><div className={css.chText}>{s.entFindings.trim()}</div></div>
          <div><div className={css.chLabel}>Medical / surgical</div><div className={css.chText}>{s.medHistory.trim()}</div></div>
          <div><div className={css.chLabel}>Family history</div><div className={css.chText}>{s.familyHistory.trim()}</div></div>
        </div>
      </section>

      <section className={css.chSection}>
        <h2 className={css.chH}>Hearing test readings <span>Thresholds in dB HL · {s.testMethod || "Conventional"}</span></h2>
        <table className={css.chTable}>
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>Ear · Test</th>
              {FREQS.map(f => <th key={f}>{freqLabel(f)}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ e, k }) => (
              <tr key={`${e}${k}`}>
                <td style={{ textAlign: "left", fontWeight: 700, color: EAR_COLOR[e] }}>{EAR_NAME[e]} {KIND_SHORT[k]}</td>
                {FREQS.map(f => <td key={f}>{displayThreshold(s.audio[rowKey(e, k)]?.[f]) || "—"}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
        <table className={css.chTable} style={{ marginTop: 5 }}>
          <thead>
            <tr><th>Ear</th><th>PTA</th><th>Degree</th><th>SRT/SAT</th><th>SDS %</th><th>MCL</th><th>UCL</th><th>SPIN %</th></tr>
          </thead>
          <tbody>
            {EARS.map(e => (
              <tr key={e}>
                <td style={{ fontWeight: 700, color: EAR_COLOR[e] }}>{EAR_NAME[e]}</td>
                <td><b>{pta[e].status === "ok" ? formatPTA(pta[e]) : "—"}</b></td>
                <td>{pta[e].status === "ok" ? shortDegree(degree(pta[e])) : "—"}</td>
                <td>{dash(e === "r" ? s.srtR : s.srtL)}</td>
                <td>{dash(e === "r" ? s.sdsR : s.sdsL)}</td>
                <td>{dash(e === "r" ? s.mclR : s.mclL)}</td>
                <td>{dash(e === "r" ? s.uclR : s.uclL)}</td>
                <td>{dash(e === "r" ? s.spinR : s.spinL)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {others.length > 0 && (
          <div className={css.chOthers}>
            {others.map(([k, v]) => (
              <div key={k} className={css.chCell}><div className={css.chLabel}>{k}</div><div className={css.chValue} style={{ fontWeight: 500, whiteSpace: "pre-line" }}>{v}</div></div>
            ))}
          </div>
        )}
      </section>

      <section className={css.chSection}>
        <h2 className={css.chH}>Impression &amp; plan</h2>
        <div className={css.chGrid}>
          <div className={`${css.chCell} ${css.chSpan2}`}><div className={css.chLabel}>Diagnosis — Right</div><div className={css.chValue} style={{ fontWeight: 500 }}>{dash(s.diagR)}</div></div>
          <div className={`${css.chCell} ${css.chSpan2}`}><div className={css.chLabel}>Diagnosis — Left</div><div className={css.chValue} style={{ fontWeight: 500 }}>{dash(s.diagL)}</div></div>
          <div className={`${css.chCell} ${css.chSpan3}`}><div className={css.chLabel}>Recommendation</div><div className={css.chValue} style={{ fontWeight: 500, whiteSpace: "pre-wrap" }}>{dash(s.rec)}</div></div>
          <div className={css.chCell}><div className={css.chLabel}>Next review</div><div className={css.chValue}>{s.nextReview ? formatDate(s.nextReview) : "—"}</div></div>
          {s.comments.trim() && <div className={`${css.chCell} ${css.chSpan4}`}><div className={css.chLabel}>Comments</div><div className={css.chValue} style={{ fontWeight: 500, whiteSpace: "pre-wrap" }}>{s.comments.trim()}</div></div>}
        </div>
      </section>

      <footer className={css.chSign}>
        <div className={css.chSignBox}>
          {signer?.signature && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={signer.signature} alt="" className={css.sigImage} />
          )}
          <div className={css.sigLine}>{signer?.name || "Audiologist"}</div>
          {signer?.rci_reg && <div className={css.chSignRci}>RCI Reg. No. {signer.rci_reg}</div>}
        </div>
      </footer>
      <div className={css.band} style={{ margin: "10px -12.7mm -12.7mm", padding: "7px 12.7mm 8px" }}>
        #121, 2nd Floor, 6th &lsquo;C&rsquo; Main Road, Near Sapna Book House, Jayanagar 4th Block, Bangalore – 560011 &nbsp;|&nbsp; Mob.: 63666 38452 &nbsp;|&nbsp; www.ralas.co.in
      </div>
    </div>
  )
}
