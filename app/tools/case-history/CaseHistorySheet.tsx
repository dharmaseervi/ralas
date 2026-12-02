import { calcPTA, degree, formatPTA } from "../audiogram/clinical"
import { SYMPTOM_GROUPS, symptomAnswer } from "../audiogram/symptoms"
import { type Signer, type ToolState, formatDate } from "../audiogram/state"
import css from "../audiogram/audiogram.module.css"

const dash = (v: string | undefined) => (v && v.trim() ? v.trim() : "—")
const shortDegree = (d: string) => d.replace(/ hearing loss$/, "").replace(/^Normal hearing$/, "Normal")

function Box({ children, on }: { children: React.ReactNode; on?: boolean }) {
  return <span className={`${css.chBox} ${on ? css.chBoxOn : ""}`}>{children}</span>
}

// One printable case-history sheet: letterhead, patient, symptoms checklist, history, summary, signature.
export default function CaseHistorySheet({ s, signer }: { s: ToolState; signer: Signer | null }) {
  const ageSex = [s.age.trim(), s.sex].filter(Boolean).join(" / ")
  const pta = { r: calcPTA(s.audio, "r"), l: calcPTA(s.audio, "l") }
  const hasAudio = pta.r.status === "ok" || pta.l.status === "ok"
  const summary = hasAudio || [s.diagR, s.diagL, s.rec, s.nextReview].some(v => v.trim())

  return (
    <article className={css.ch}>
      <header className={css.lh}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/ralas-logo-mark.png" alt="" className={css.lhLogo} />
        <div>
          <div className={css.lhKn}>ರಾಲಾಸ್ ವಾಕ್ ಮತ್ತು ಶ್ರವಣ ಕ್ಲಿನಿಕ್</div>
          <div className={css.lhEn}>Ralas Speech And Hearing Clinic</div>
        </div>
      </header>

      <div className={css.chTitle}>
        <span>CASE HISTORY</span>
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
        <div className={`${css.chText} ${css.chTextTall}`}>{s.complaint.trim() || ""}</div>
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
                  {g.opts.map(o => {
                    const label = o === "+" ? "Yes" : o === "-" ? "No" : o
                    return <Box key={o} on={ans === o}>{label}</Box>
                  })}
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
        <div className={css.chLines}>
          <div><div className={css.chLabel}>ENT findings</div><div className={css.chText}>{s.entFindings.trim()}</div></div>
          <div><div className={css.chLabel}>Medical / surgical history</div><div className={css.chText}>{s.medHistory.trim()}</div></div>
          <div><div className={css.chLabel}>Family history</div><div className={css.chText}>{s.familyHistory.trim()}</div></div>
        </div>
      </section>

      {summary && (
        <section className={css.chSection}>
          <h2 className={css.chH}>Audiological summary</h2>
          <table className={css.chTable}>
            <thead>
              <tr><th>Ear</th><th>PTA (dB HL)</th><th>Degree</th><th>Diagnosis</th></tr>
            </thead>
            <tbody>
              {(["r", "l"] as const).map(e => (
                <tr key={e}>
                  <td style={{ fontWeight: 700, color: e === "r" ? "#c62828" : "#1d4ed8" }}>{e === "r" ? "Right" : "Left"}</td>
                  <td>{pta[e].status === "ok" ? formatPTA(pta[e]) : "—"}</td>
                  <td>{pta[e].status === "ok" ? shortDegree(degree(pta[e])) : "—"}</td>
                  <td style={{ textAlign: "left" }}>{dash(e === "r" ? s.diagR : s.diagL)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {(s.rec.trim() || s.nextReview) && (
            <div className={css.chGrid} style={{ marginTop: 6 }}>
              {s.rec.trim() && <div className={`${css.chCell} ${css.chSpan3}`}><div className={css.chLabel}>Recommendation</div><div className={css.chValue} style={{ whiteSpace: "pre-wrap", fontWeight: 500 }}>{s.rec.trim()}</div></div>}
              {s.nextReview && <div className={css.chCell}><div className={css.chLabel}>Next review</div><div className={css.chValue}>{formatDate(s.nextReview)}</div></div>}
            </div>
          )}
        </section>
      )}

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
    </article>
  )
}
