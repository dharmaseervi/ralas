"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Download, Printer, Share2 } from "lucide-react"
import css from "./audiogram/audiogram.module.css"

// Mm → px at 96 dpi, matching how the browser lays out 210 × 297 mm.
const PAGE_W = (210 / 25.4) * 96
const PAGE_H = (297 / 25.4) * 96

type Ready = { url: string; file: File; canShare: boolean }

// Shrinks the content of an A4 sheet so it always fits on one page, never grows it.
export function useFitToPage() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const fit = () => {
      el.style.transform = "none"
      const k = Math.min(1, el.clientHeight / el.scrollHeight)
      if (k < 1) el.style.transform = `scale(${k})`
    }
    fit()
    document.fonts?.ready.then(fit)
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  })
  return ref
}

// Wraps one A4 sheet with Print, Download PDF and Share. Printing always uses a rendered image of
// the sheet, so it is one page and looks the same on any browser and any paper size.
export default function SheetOutput({
  children, fileName, subject, leading, version,
}: {
  children: React.ReactNode
  fileName: string
  subject: string
  leading?: React.ReactNode
  version: string // changes whenever the sheet's content changes
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const sheetRef = useRef<HTMLDivElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const printReady = useRef(false)
  const [scale, setScale] = useState(1)
  const [busy, setBusy] = useState<"" | "pdf" | "share" | "print">("")
  const [error, setError] = useState("")
  const [ready, setReady] = useState<Ready | null>(null)
  const [engine, setEngine] = useState<"blink" | "webkit">("blink")

  useEffect(() => {
    const ua = navigator.userAgent
    setEngine(/AppleWebKit/.test(ua) && !/Chrome\/|Chromium|Edg\/|OPR\/|Android/.test(ua) ? "webkit" : "blink")
  }, [])

  // Fit the sheet into narrow screens.
  useEffect(() => {
    const stage = stageRef.current
    if (!stage) return
    const fit = () => setScale(Math.min(1, stage.clientWidth / PAGE_W))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(stage)
    return () => ro.disconnect()
  }, [])

  const render = useCallback(async () => {
    const el = sheetRef.current
    if (!el) throw new Error("Sheet is not rendered")
    const { toCanvas } = await import("html-to-image")
    await document.fonts?.ready
    const opts = { pixelRatio: 3, backgroundColor: "#ffffff", width: el.offsetWidth, height: el.offsetHeight, style: { transform: "none", boxShadow: "none" } }
    // Safari can drop images on the first foreignObject render; the second pass is reliable.
    await toCanvas(el, opts)
    return toCanvas(el, opts)
  }, [])

  const preparePrint = useCallback(async (isStale: () => boolean = () => false) => {
    const img = imgRef.current
    if (!img) return false
    const canvas = await render()
    if (isStale()) return false
    img.src = canvas.toDataURL("image/jpeg", 0.95)
    await img.decode()
    if (isStale()) return false
    printReady.current = true
    return true
  }, [render])

  // Build the print image ahead of time so Cmd/Ctrl+P also prints one page.
  useEffect(() => {
    printReady.current = false
    imgRef.current?.removeAttribute("src")
    setReady(r => { if (r) URL.revokeObjectURL(r.url); return null })
    let cancelled = false
    const t = setTimeout(() => { preparePrint(() => cancelled).catch(() => {}) }, 600)
    return () => { cancelled = true; clearTimeout(t) }
  }, [version, preparePrint])

  const print = async () => {
    setError("")
    const prev = document.title
    document.title = fileName
    const restore = () => { document.title = prev; window.removeEventListener("afterprint", restore) }
    window.addEventListener("afterprint", restore)
    if (!printReady.current) {
      setBusy("print")
      try { await preparePrint() } catch (e) { console.error(e) } finally { setBusy("") }
    }
    if (!printReady.current) {
      setError("Could not prepare the page for printing. Use Download PDF instead.")
      restore()
      return
    }
    window.print()
  }

  const makePdf = async () => {
    const [canvas, { jsPDF }] = await Promise.all([render(), import("jspdf")])
    const pdf = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true })
    pdf.addImage(canvas.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 210, 297)
    pdf.setProperties({ title: fileName, subject, creator: "Ralas Speech and Hearing Clinic" })
    const blob = pdf.output("blob")
    return { blob, file: new File([blob], `${fileName}.pdf`, { type: "application/pdf" }) }
  }

  const saveFile = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = name
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  }

  const download = async () => {
    setBusy("pdf")
    setError("")
    setReady(null)
    try {
      const { blob, file } = await makePdf()
      // Phones can't be relied on to save a script-started download, so the person taps Save / Share / Open.
      if (window.matchMedia("(pointer: coarse)").matches) {
        setReady({ url: URL.createObjectURL(blob), file, canShare: !!navigator.canShare?.({ files: [file] }) })
      } else saveFile(blob, file.name)
    } catch (e) {
      console.error(e)
      setError("Could not create the PDF on this device. Use Print and choose “Save as PDF” instead.")
    } finally {
      setBusy("")
    }
  }

  const shareReady = async (r: Ready) => {
    try {
      await navigator.share({ files: [r.file], title: r.file.name })
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError("Sharing isn't available here. Use Download or Open instead.")
    }
  }

  const share = async () => {
    setBusy("share")
    setError("")
    setReady(null)
    try {
      const { blob, file } = await makePdf()
      const canShare = !!navigator.canShare?.({ files: [file] })
      if (!canShare) {
        saveFile(blob, file.name)
        setError("This browser can't share files, so the PDF was downloaded. Send it from your Downloads folder.")
        return
      }
      try {
        await navigator.share({ files: [file], title: file.name })
      } catch (e) {
        // Safari may refuse once the PDF took a while to build; a direct tap on the panel always works.
        if ((e as Error).name === "NotAllowedError") setReady({ url: URL.createObjectURL(blob), file, canShare })
        else if ((e as Error).name !== "AbortError") throw e
      }
    } catch (e) {
      console.error(e)
      setError("Could not share the PDF. Use Download instead.")
    } finally {
      setBusy("")
    }
  }

  return (
    <div ref={rootRef} className={css.sheetRoot} data-engine={engine}>
      <div className={`${css.sheetBar} ${css.noPrint}`}>
        {leading}
        <div className="spacer" style={{ flex: 1 }} />
        <button className={css.btn} onClick={print} disabled={!!busy}><Printer size={15} /> {busy === "print" ? "Preparing…" : "Print"}</button>
        <button className={css.btn} onClick={download} disabled={!!busy}><Download size={15} /> {busy === "pdf" ? "Preparing PDF…" : "Download PDF"}</button>
        <button className={`${css.btn} ${css.btnPrimary}`} onClick={share} disabled={!!busy}><Share2 size={15} /> {busy === "share" ? "Preparing…" : "Share"}</button>
      </div>

      {error && <p className={`${css.check} ${css.checkerror} ${css.noPrint}`} role="alert" style={{ margin: 0, width: "100%", maxWidth: "210mm" }}>{error}</p>}
      {ready && (
        <div className={`${css.ready} ${css.noPrint}`} role="status" style={{ width: "100%", maxWidth: "210mm" }}>
          <div className={css.readyText}><b>PDF ready</b><span>{ready.file.name}</span></div>
          <div className={css.readyActions}>
            {ready.canShare && <button className={`${css.btn} ${css.btnPrimary}`} onClick={() => shareReady(ready)}>Save or share</button>}
            <a className={`${css.btn} ${ready.canShare ? "" : css.btnPrimary}`} href={ready.url} download={ready.file.name}>Download</a>
            <a className={css.btn} href={ready.url} target="_blank" rel="noopener">Open</a>
            <button className={css.btn} onClick={() => setReady(null)} aria-label="Close">✕</button>
          </div>
        </div>
      )}

      <div ref={stageRef} className={`${css.sheetStage} ${css.noPrint}`} style={{ height: PAGE_H * scale + 4 }}>
        <div style={{ width: PAGE_W * scale, height: PAGE_H * scale }}>
          <div style={{ width: PAGE_W, height: PAGE_H, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: "top left" }}>
            <div ref={sheetRef} className={css.sheetA4}>{children}</div>
          </div>
        </div>
      </div>

      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={imgRef} alt="" className={css.sheetPrintImg} />
    </div>
  )
}
