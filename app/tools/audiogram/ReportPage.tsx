"use client"

import { forwardRef, useLayoutEffect, useRef } from "react"
import AudiogramChart, { SymbolKey } from "./AudiogramChart"
import {
  EAR_COLOR, EAR_NAME, EARS, Ear, FREQS, KINDS, KIND_SHORT, REFLEX_FREQS, WEBER_FREQS,
  degree, ptaFor, displayThreshold, formatPTA, freqLabel, rowKey, tympDescription,
} from "./clinical"
import { type Signer, ToolState, WEBER_KEYS, formatDate } from "./state"
import css from "./audiogram.module.css"

const dash = (v: string | undefined) => (v && v.trim() ? v.trim() : "—")
const shortDegree = (d: string) => d.replace(/ hearing loss$/, "").replace(/^Normal hearing$/, "Normal")

// "a4": the 210 × 296 mm sheet. "tall": 210 × 309 mm, the shape of A4 inside half-inch margins.
// "compact": only as tall as its content.
type Props = { s: ToolState; signer: Signer | null; shape?: "a4" | "tall" | "compact" }

const ReportPage = forwardRef<HTMLDivElement, Props>(function ReportPage({ s, signer, shape = "a4" }, ref) {
  const innerRef = useRef<HTMLDivElement>(null)

  // Guarantees a single A4 sheet: if long free text overflows, shrink the content to fit.
  useLayoutEffect(() => {
    const inner = innerRef.current
    const page = inner?.parentElement
    if (!inner || !page) return
    inner.style.transform = "none"
    const k = Math.min(1, page.clientHeight / inner.scrollHeight)
    if (k < 1) inner.style.transform = `scale(${k})`
  })

  const pta = { r: ptaFor(s.audio, "r", s.ptaR), l: ptaFor(s.audio, "l", s.ptaL) }
  const rows = KINDS.filter(k => EARS.some(e => FREQS.some(f => (s.audio[rowKey(e, k)]?.[f] ?? "").trim())))
  const shownRows = rows.length ? rows : (["ac-u"] as const)

  const ear = (e: Ear, r: string, l: string) => (e === "r" ? r : l)
  const tympEmpty = [s.tyR, s.tyL, s.tyREcv, s.tyRMep, s.tyRSc, s.tyRGrad, s.tyLEcv, s.tyLMep, s.tyLSc, s.tyLGrad].every(v => !v.trim())
  const reflexEmpty = Object.values(s.reflex).every(col => Object.values(col).every(v => !v.trim()))
  const weberEmpty = WEBER_FREQS.every(f => !s[WEBER_KEYS[f]].trim())
  const tinnitus = [s.tinPitch, s.tinLoud, s.tinRI].some(v => v.trim())
  const handicap = [s.thi, s.dhi, s.hhi].some(v => v.trim())
  const ageSex = [s.age.trim(), s.sex].filter(Boolean).join(" / ")

  return (
    <div
      ref={ref}
      className={`${css.page} ${shape === "tall" ? css.pageTall : shape === "compact" ? css.pageCompact : ""}`}
      data-a4-page={shape === "a4" ? "" : undefined}
    >
      <div ref={innerRef} className={css.pageInner}>
        <header className={css.lh}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ralas-logo-mark.png" alt="" className={css.lhLogo} />
          <div>
            <div className={css.lhKn}>ರಾಲಾಸ್ ವಾಕ್ ಮತ್ತು ಶ್ರವಣ ಕ್ಲಿನಿಕ್</div>
            <div className={css.lhEn}>Ralas Speech And Hearing Clinic</div>
          </div>
        </header>

        <div className={css.titleRow}>
          <div className={css.title}>AUDIOLOGICAL EVALUATION REPORT</div>
          <div className={css.subtitle}>Pure tone audiometry · {s.testMethod || "Conventional"}</div>
        </div>

        <div className={css.pt}>
          <div className={css.ptCell}><div className={css.ptLabel}>Patient name</div><div className={css.ptValue}>{dash(s.name)}</div></div>
          <div className={css.ptCell}><div className={css.ptLabel}>Age / Sex</div><div className={css.ptValue}>{ageSex || "—"}</div></div>
          <div className={css.ptCell}><div className={css.ptLabel}>Date</div><div className={css.ptValue}>{formatDate(s.date)}</div></div>
          <div className={`${css.ptCell} ${css.ptEnd}`}><div className={css.ptLabel}>No.</div><div className={css.ptValue}>{dash(s.op)}</div></div>
          <div className={`${css.ptCell} ${s.complaint.trim() ? "" : css.ptLast}`}><div className={css.ptLabel}>Phone</div><div className={css.ptValue}>{dash(s.phone)}</div></div>
          <div className={`${css.ptCell} ${s.complaint.trim() ? "" : css.ptLast}`}><div className={css.ptLabel}>Referred by</div><div className={css.ptValue}>{dash(s.refBy)}</div></div>
          <div className={`${css.ptCell} ${css.ptWide} ${css.ptEnd} ${s.complaint.trim() ? "" : css.ptLast}`}>
            <div className={css.ptLabel}>Visit</div>
            <div className={css.ptValue}>{[s.caseType, s.patientType].filter(Boolean).join(" · ")}</div>
          </div>
          {s.complaint.trim() && (
            <div className={`${css.ptCell} ${css.ptFull} ${css.ptLast}`}>
              <div className={css.ptLabel}>Chief complaint</div>
              <div className={`${css.ptValue} ${css.ptValueWrap}`}>{s.complaint.trim()}</div>
            </div>
          )}
        </div>

        <div className={`${css.graphs} ${css.push}`}>
          {EARS.map(e => (
            <div key={e} className={css.panel}>
              <div className={`${css.panelHead} ${e === "r" ? css.panelHeadR : css.panelHeadL}`}>
                <span className={css.panelEar} style={{ color: EAR_COLOR[e] }}>{EAR_NAME[e].toUpperCase()} EAR</span>
                <span className={css.panelPta}>
                  PTA {formatPTA(pta[e])}{pta[e].status === "ok" && !pta[e].allNR ? " dB HL" : ""}
                  {pta[e].status === "ok" ? ` · ${degree(pta[e])}` : ""}
                </span>
              </div>
              <AudiogramChart audio={s.audio} ear={e} />
              <table className={css.mini}>
                <thead>
                  <tr>
                    <th className={css.miniLabel}>dB HL</th>
                    {FREQS.map(f => <th key={f}>{freqLabel(f)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {shownRows.map(k => (
                    <tr key={k}>
                      <td className={css.miniLabel} style={{ color: EAR_COLOR[e] }}>{KIND_SHORT[k]}</td>
                      {FREQS.map(f => <td key={f}>{displayThreshold(s.audio[rowKey(e, k)]?.[f]) || "—"}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>

        <div className={css.key}><SymbolKey /></div>

        <div className={`${css.sec} ${css.row2} ${css.push}`}>
          <div>
            <div className={css.secTitle}>PTA &amp; Speech audiometry</div>
            <table className={css.rt}>
              <thead>
                <tr>
                  <th>Ear</th><th>PTA<br />(dB HL)</th><th>Degree</th><th>SRT / SAT<br />(dB HL)</th>
                  <th>SDS<br />(%)</th><th>MCL<br />(dB HL)</th><th>UCL<br />(dB HL)</th><th>SPIN<br />(%)</th>
                </tr>
              </thead>
              <tbody>
                {EARS.map(e => (
                  <tr key={e}>
                    <td className={css.rtEar} style={{ color: EAR_COLOR[e] }}>{EAR_NAME[e]}</td>
                    <td><b>{formatPTA(pta[e])}</b></td>
                    <td>{shortDegree(degree(pta[e]))}</td>
                    <td>{dash(ear(e, s.srtR, s.srtL))}</td>
                    <td>{dash(ear(e, s.sdsR, s.sdsL))}</td>
                    <td>{dash(ear(e, s.mclR, s.mclL))}</td>
                    <td>{dash(ear(e, s.uclR, s.uclL))}</td>
                    <td>{dash(ear(e, s.spinR, s.spinL))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div>
            <div className={css.secTitle}>Audiometric Weber</div>
            {weberEmpty ? (
              <div className={css.empty}>Not tested</div>
            ) : (
              <table className={css.rt}>
                <thead><tr>{WEBER_FREQS.map(f => <th key={f}>{freqLabel(f)} Hz</th>)}</tr></thead>
                <tbody><tr>{WEBER_FREQS.map(f => <td key={f}>{dash(s[WEBER_KEYS[f]])}</td>)}</tr></tbody>
              </table>
            )}
          </div>
        </div>

        <div className={`${css.sec} ${css.row2} ${css.row2Even}`}>
          <div>
            <div className={css.secTitle}>Tympanometry (226 Hz)</div>
            {tympEmpty ? (
              <div className={css.empty}>Not tested</div>
            ) : (
              <table className={css.rt}>
                <thead>
                  <tr><th>Ear</th><th>E.C.V<br />(ml)</th><th>M.E.P<br />(daPa)</th><th>S.C.<br />(ml)</th><th>Gradient</th><th>Type</th></tr>
                </thead>
                <tbody>
                  {EARS.map(e => {
                    const t = ear(e, s.tyR, s.tyL)
                    return (
                      <tr key={e}>
                        <td className={css.rtEar} style={{ color: EAR_COLOR[e] }}>{EAR_NAME[e]}</td>
                        <td>{dash(ear(e, s.tyREcv, s.tyLEcv))}</td>
                        <td>{dash(ear(e, s.tyRMep, s.tyLMep))}</td>
                        <td>{dash(ear(e, s.tyRSc, s.tyLSc))}</td>
                        <td>{dash(ear(e, s.tyRGrad, s.tyLGrad))}</td>
                        <td>{t ? <><b>{t}</b>{tympDescription(t) ? <> · {tympDescription(t)}</> : null}</> : "—"}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
          <div>
            <div className={css.secTitle}>Acoustic reflex threshold (dB HL)</div>
            {reflexEmpty ? (
              <div className={css.empty}>Not tested</div>
            ) : (
              <table className={css.rt}>
                <thead>
                  <tr>
                    <th colSpan={2} style={{ color: EAR_COLOR.r }}>Right</th>
                    <th rowSpan={2}>Freq<br />(Hz)</th>
                    <th colSpan={2} style={{ color: EAR_COLOR.l }}>Left</th>
                  </tr>
                  <tr><th>Ipsi</th><th>Contra</th><th>Ipsi</th><th>Contra</th></tr>
                </thead>
                <tbody>
                  {REFLEX_FREQS.map(f => (
                    <tr key={f}>
                      <td>{dash(s.reflex["r-ipsi"]?.[f])}</td>
                      <td>{dash(s.reflex["r-contra"]?.[f])}</td>
                      <td><b>{freqLabel(f)}</b></td>
                      <td>{dash(s.reflex["l-ipsi"]?.[f])}</td>
                      <td>{dash(s.reflex["l-contra"]?.[f])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {(tinnitus || handicap || s.comments.trim()) && (
          <div className={`${css.sec} ${css.extras}`}>
            {tinnitus && (
              <div>
                <b>Tinnitus evaluation — </b>
                Pitch: {dash(s.tinPitch)} · Loudness: {dash(s.tinLoud)} · Residual inhibition: {dash(s.tinRI)}
              </div>
            )}
            {handicap && (
              <div>
                <b>Handicap indices — </b>
                THI: {dash(s.thi)} · DHI: {dash(s.dhi)} · HHI: {dash(s.hhi)}
              </div>
            )}
            {s.comments.trim() && (
              <div style={{ whiteSpace: "pre-wrap" }}><b>Other evaluation / comments — </b>{s.comments.trim()}</div>
            )}
          </div>
        )}

        <div className={`${css.dx} ${css.push}`}>
          <div>
            <div className={css.dxLine}>
              <span className={css.dxLabel} style={{ color: EAR_COLOR.r }}>Diagnosis — Right</span>
              <span className={css.dxValue}>{s.diagR.trim()}</span>
            </div>
            <div className={css.dxLine}>
              <span className={css.dxLabel} style={{ color: EAR_COLOR.l }}>Diagnosis — Left</span>
              <span className={css.dxValue}>{s.diagL.trim()}</span>
            </div>
            <div className={css.dxLine}>
              <span className={css.dxLabel}>Recommendation</span>
              <span className={css.dxValue}>{s.rec.trim()}</span>
            </div>
          </div>
          <div className={css.sig}>
            {signer?.signature && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={signer.signature} alt="" className={css.sigImage} />
            )}
            <div className={css.sigLine}>Audiologist signature</div>
            {signer?.name && <div style={{ marginTop: 2 }}>{signer.name}</div>}
            {signer?.rci_reg && <div>RCI Reg. No. {signer.rci_reg}</div>}
          </div>
        </div>

        <div className={`${css.footnote} ${css.push}`}>
          PTA: mean of 500, 1000 &amp; 2000 Hz AC thresholds (masked where tested; &ldquo;&gt;&rdquo; includes a no-response). Degree: Clark
          (1981)/ASHA. Symbols: ASHA (1990). NR: no response at the stated maximum output.
        </div>

        <footer className={css.band}>
          #121, 2nd Floor, 6th &lsquo;C&rsquo; Main Road, Near Sapna Book House, Jayanagar 4th Block, Bangalore – 560011
          <br />
          Email: ralasspeechandhearingclinic@gmail.com &nbsp;|&nbsp; Website: www.ralas.co.in &nbsp;|&nbsp; Mob.: 63666 38452
        </footer>
      </div>
    </div>
  )
})

export default ReportPage
