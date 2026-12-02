"use client"

import { useEffect, useRef, useState } from "react"
import css from "../audiogram/audiogram.module.css"

const W = 600, H = 200
const INK = [27, 42, 74] as const

// Draw with mouse, finger or stylus; or upload a photo of a signature on paper, which is turned
// into clean ink on a transparent background so it prints sharply on the report.
export default function SignaturePad({ value, onSave }: { value: string; onSave: (dataUrl: string) => Promise<void> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const last = useRef<{ x: number; y: number } | null>(null)
  const [hasInk, setHasInk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(!value)

  useEffect(() => { if (!value) setEditing(true) }, [value])

  const ctx = () => {
    const c = canvas.current!.getContext("2d")!
    c.lineCap = "round"
    c.lineJoin = "round"
    c.lineWidth = 3
    c.strokeStyle = `rgb(${INK.join(",")})`
    return c
  }

  const point = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }

  const down = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drawing.current = true
    last.current = point(e)
  }
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current || !last.current) return
    const p = point(e)
    const c = ctx()
    c.beginPath()
    c.moveTo(last.current.x, last.current.y)
    c.lineTo(p.x, p.y)
    c.stroke()
    last.current = p
    setHasInk(true)
  }
  const up = () => { drawing.current = false; last.current = null }

  const clear = () => {
    canvas.current!.getContext("2d")!.clearRect(0, 0, W, H)
    setHasInk(false)
  }

  const upload = (file: File) => {
    const img = new Image()
    img.onload = () => {
      const c = canvas.current!.getContext("2d")!
      c.clearRect(0, 0, W, H)
      const k = Math.min(W / img.width, H / img.height)
      const w = img.width * k, h = img.height * k
      c.drawImage(img, (W - w) / 2, (H - h) / 2, w, h)
      const data = c.getImageData(0, 0, W, H)
      for (let i = 0; i < data.data.length; i += 4) {
        const lum = 0.299 * data.data[i] + 0.587 * data.data[i + 1] + 0.114 * data.data[i + 2]
        if (data.data[i + 3] < 10 || lum > 150) {
          data.data[i + 3] = 0
        } else {
          data.data[i] = INK[0]; data.data[i + 1] = INK[1]; data.data[i + 2] = INK[2]
          data.data[i + 3] = 255
        }
      }
      c.putImageData(data, 0, 0)
      setHasInk(true)
      URL.revokeObjectURL(img.src)
    }
    img.src = URL.createObjectURL(file)
  }

  const save = async () => {
    setBusy(true)
    try {
      await onSave(canvas.current!.toDataURL("image/png"))
      setEditing(false)
      clear()
    } finally {
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={value} alt="Your saved signature" style={{ height: 70, maxWidth: "100%", background: "#fff", border: "1px solid var(--border)", borderRadius: 8, padding: 6 }} />
        <button type="button" className={css.btn} onClick={() => setEditing(true)}>Replace signature</button>
        <button type="button" className={css.btn} onClick={() => onSave("")} disabled={busy}>Remove</button>
      </div>
    )
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <canvas
        ref={canvas}
        width={W}
        height={H}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        aria-label="Signature drawing area"
        style={{ width: "100%", maxWidth: 480, aspectRatio: `${W} / ${H}`, background: "#fff", border: "1.5px dashed var(--border-strong)", borderRadius: 10, touchAction: "none", cursor: "crosshair" }}
      />
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <button type="button" className={`${css.btn} ${css.btnPrimary}`} onClick={save} disabled={!hasInk || busy}>{busy ? "Saving…" : "Save signature"}</button>
        <button type="button" className={css.btn} onClick={clear}>Clear</button>
        <label className={css.btn} style={{ cursor: "pointer" }}>
          Upload a photo
          <input type="file" accept="image/*" hidden onChange={e => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = "" }} />
        </label>
        {value && <button type="button" className={css.btn} onClick={() => { clear(); setEditing(false) }}>Cancel</button>}
      </div>
      <p className={css.note} style={{ margin: 0 }}>Sign inside the box with your mouse, finger or stylus — or upload a clear photo of your signature on white paper.</p>
    </div>
  )
}
