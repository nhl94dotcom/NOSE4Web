import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { colorRgb, cssColor, GENESIS_COLORS, type ColorFormat } from './core/color'
import type { Picture } from './core/graphics'
import {
  fillPoints,
  flipped,
  linePoints,
  mirrored,
  paint,
  pixelAt,
  rectanglePoints,
  samePicture,
  shifted,
  type Point,
} from './core/paint'
import { PaletteEditor } from './Palette'

// Drawing a logo or banner pixel by pixel, in the colours the game gives it.
// Each stroke is handed on when the mouse button is let go, so undo takes back
// one stroke at a time.

type Tool = 'pencil' | 'eraser' | 'fill' | 'picker' | 'line' | 'rectangle' | 'box' | 'copy' | 'stamp'

const TOOLS: { tool: Tool; label: string; key: string }[] = [
  { tool: 'pencil', label: 'Pencil', key: 'p' },
  { tool: 'eraser', label: 'Eraser', key: 'e' },
  { tool: 'fill', label: 'Fill', key: 'f' },
  { tool: 'picker', label: 'Pick a colour', key: 'i' },
  { tool: 'line', label: 'Line', key: 'l' },
  { tool: 'rectangle', label: 'Rectangle', key: 'r' },
  { tool: 'box', label: 'Filled rectangle', key: 'b' },
  { tool: 'copy', label: 'Copy', key: 'c' },
  { tool: 'stamp', label: 'Stamp', key: 's' },
]

// A part of the picture copied, to stamp elsewhere: its pixels row by row, see-through ones too.
interface Copied {
  width: number
  height: number
  pixels: Uint8Array
}

export interface PixelEditorProps {
  title: string
  picture: Picture
  // The colours a pixel's number stands for (16, or 128 for the SNES centre ice).
  palette: number[]
  format?: ColorFormat
  // The colour numbers that may be painted; 0, see-through, always may.
  colours: number[]
  // The colours that can be changed here, with the picture's own palette.
  editable?: { slots: number[]; onChange: (palette: number[]) => void }
  // What the game's limits make of the picture, shown as it is drawn.
  limit?: (picture: Picture) => { text: string; over: boolean } | null
  // Anything a stroke changes besides its own pixels (see squaresInBestRow).
  afterStroke?: (picture: Picture, points: Point[], colour: number) => Picture
  // The same for a change to the whole picture: a flip or a move.
  tidy?: (picture: Picture) => Picture
  // Why the last change was refused, if it was.
  problem?: string
  // The picture shown where the game shows it.
  context?: (picture: Picture) => ReactNode
  // The grid a stamp snaps to (the rink's 8 by 8 squares), if any.
  snap?: number
  // Zoom to start at.
  startZoom?: number
  // Rectangles to outline (in pixels), such as squares an import changed elsewhere.
  marks?: { x: number; y: number; width: number; height: number }[]
  onCommit: (picture: Picture) => void
  onClose: () => void
}

export function PixelEditor({ title, picture, palette, format = GENESIS_COLORS, colours, editable, limit, afterStroke, tidy, problem, context, snap, startZoom, marks, onCommit, onClose }: PixelEditorProps) {
  const [tool, setTool] = useState<Tool>('pencil')
  const [colour, setColour] = useState(colours[0] ?? 1)
  const [zoom, setZoom] = useState(startZoom ?? (picture.width > 64 ? 6 : 8))
  // What Copy took, the rectangle being dragged out, and whether stamps snap to the grid.
  const [copied, setCopied] = useState<Copied | null>(null)
  const [selection, setSelection] = useState<[Point, Point] | null>(null)
  const [snapping, setSnapping] = useState(snap !== undefined)
  const [grid, setGrid] = useState(true)
  const [mirror, setMirror] = useState(false)
  // The picture as drawn so far in a stroke, and where the stroke began and last was.
  const [draft, setDraft] = useState<Picture | null>(null)
  // The stroke in hand. Its picture is kept here as well as in `draft`, so letting go
  // hands on the last of it even before the screen has caught up.
  const stroke = useRef<{ start: Point; last: Point; base: Picture; points: Point[]; drawn: Picture } | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const shown = draft ?? picture
  const painted = tool === 'eraser' ? 0 : colour

  useEffect(() => {
    const context2d = canvas.current?.getContext('2d')
    if (!context2d) return
    const { width, height } = shown
    const rgb = palette.map((word) => colorRgb(word, format))
    context2d.clearRect(0, 0, width * zoom, height * zoom)
    // The picture at its own size, then drawn large in one go (a rectangle a pixel is too slow for the rink).
    const small = document.createElement('canvas')
    small.width = width
    small.height = height
    const smallContext = small.getContext('2d')
    if (smallContext) {
      const data = smallContext.createImageData(width, height)
      shown.pixels.forEach((value, i) => {
        if (value !== 0) data.data.set([...(rgb[value] ?? [255, 0, 255]), 255], i * 4)
      })
      smallContext.putImageData(data, 0, 0)
      context2d.imageSmoothingEnabled = false
      context2d.drawImage(small, 0, 0, width * zoom, height * zoom)
    }
    if (grid && zoom >= 4) {
      for (let x = 0; x <= width; x++) {
        context2d.fillStyle = x % 8 === 0 ? 'rgba(0, 0, 0, 0.45)' : 'rgba(0, 0, 0, 0.12)'
        context2d.fillRect(x * zoom - (x === width ? 1 : 0), 0, 1, height * zoom)
      }
      for (let y = 0; y <= height; y++) {
        context2d.fillStyle = y % 8 === 0 ? 'rgba(0, 0, 0, 0.45)' : 'rgba(0, 0, 0, 0.12)'
        context2d.fillRect(0, y * zoom - (y === height ? 1 : 0), width * zoom, 1)
      }
    }
    if (selection) {
      const [[x0, y0], [x1, y1]] = selection
      const [left, top] = [Math.min(x0, x1), Math.min(y0, y1)]
      context2d.strokeStyle = 'rgba(255, 0, 255, 0.9)'
      context2d.lineWidth = 2
      context2d.strokeRect(left * zoom, top * zoom, (Math.abs(x1 - x0) + 1) * zoom, (Math.abs(y1 - y0) + 1) * zoom)
    }
    if (marks && marks.length > 0) {
      context2d.strokeStyle = 'rgba(255, 220, 0, 0.95)'
      context2d.lineWidth = 2
      for (const m of marks) context2d.strokeRect(m.x * zoom, m.y * zoom, m.width * zoom, m.height * zoom)
    }
  }, [shown, palette, format, zoom, grid, selection, marks])

  const where = (event: React.PointerEvent<HTMLCanvasElement>): Point => {
    const box = event.currentTarget.getBoundingClientRect()
    const scale = box.width / shown.width
    return [Math.floor((event.clientX - box.left) / scale), Math.floor((event.clientY - box.top) / scale)]
  }
  const withMirror = (points: Point[]) => (mirror ? mirrored(picture, points) : points)
  const painting = (base: Picture, points: Point[], value: number) => {
    const all = withMirror(points)
    const next = paint(base, all, value)
    return afterStroke ? afterStroke(next, all, value) : next
  }
  const commit = (next: Picture) => {
    if (!samePicture(next, picture)) onCommit(next)
  }
  const commitWhole = (next: Picture) => commit(tidy ? tidy(next) : next)
  const show = (next: Picture) => {
    if (stroke.current) stroke.current.drawn = next
    setDraft(next)
  }

  // The copied part put down with its top left at `point` (on the grid, when snapping).
  const stamped = (point: Point): Picture => {
    if (!copied) return picture
    const step = snapping && snap ? snap : 1
    const [left, top] = [Math.floor(point[0] / step) * step, Math.floor(point[1] / step) * step]
    const pixels = picture.pixels.slice()
    const points: Point[] = []
    for (let y = 0; y < copied.height; y++) {
      for (let x = 0; x < copied.width; x++) {
        const [px, py] = [left + x, top + y]
        if (px < picture.width && py < picture.height) {
          pixels[py * picture.width + px] = copied.pixels[y * copied.width + x]
          points.push([px, py])
        }
      }
    }
    // As any stroke: what the picture's rules make of it (an SNES logo's squares each in one row).
    const next = { ...picture, pixels }
    return afterStroke ? afterStroke(next, points, copied.pixels.find((v) => v !== 0) ?? colour) : next
  }

  function down(event: React.PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0) return
    const point = where(event)
    if (tool === 'stamp') {
      if (copied) commit(stamped(point))
      return
    }
    if (tool === 'copy') {
      event.currentTarget.setPointerCapture(event.pointerId)
      setSelection([point, point])
      stroke.current = { start: point, last: point, base: picture, points: [point], drawn: picture }
      return
    }
    if (tool === 'picker') {
      const value = pixelAt(picture, point)
      if (value === 0) setTool('eraser')
      else if (colours.includes(value)) setColour(value)
      return
    }
    if (tool === 'fill') {
      commit(painting(picture, fillPoints(picture, point), painted))
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    const first = painting(picture, [point], painted)
    stroke.current = { start: point, last: point, base: picture, points: [point], drawn: first }
    setDraft(first)
  }

  function move(event: React.PointerEvent<HTMLCanvasElement>) {
    const current = stroke.current
    if (!current) return
    const point = where(event)
    if (point[0] === current.last[0] && point[1] === current.last[1]) return
    if (tool === 'copy') {
      current.last = point
      setSelection([current.start, point])
      return
    }
    if (tool === 'pencil' || tool === 'eraser') {
      current.points.push(...linePoints(current.last, point).slice(1))
      current.last = point
      show(painting(current.base, current.points, painted))
    } else {
      current.last = point
      const shape = tool === 'line' ? linePoints(current.start, point) : rectanglePoints(current.start, point, tool === 'box')
      show(painting(current.base, shape, painted))
    }
  }

  function up() {
    const current = stroke.current
    if (!current) return
    stroke.current = null
    if (tool === 'copy') {
      // What the rectangle covers, to stamp with next.
      const clamp = (v: number, most: number) => Math.max(0, Math.min(most - 1, v))
      let [x0, x1] = [current.start[0], current.last[0]].map((v) => clamp(v, picture.width)).sort((a, b) => a - b)
      let [y0, y1] = [current.start[1], current.last[1]].map((v) => clamp(v, picture.height)).sort((a, b) => a - b)
      // Snapping: whole squares, the rectangle grown out to the grid, so that a stamp on the grid repeats squares.
      if (snapping && snap) {
        ;[x0, y0] = [Math.floor(x0 / snap) * snap, Math.floor(y0 / snap) * snap]
        ;[x1, y1] = [Math.min(picture.width, Math.ceil((x1 + 1) / snap) * snap) - 1, Math.min(picture.height, Math.ceil((y1 + 1) / snap) * snap) - 1]
      }
      const [width, height] = [x1 - x0 + 1, y1 - y0 + 1]
      const pixels = new Uint8Array(width * height)
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) pixels[y * width + x] = picture.pixels[(y0 + y) * picture.width + x0 + x]
      setCopied({ width, height, pixels })
      setSelection(null)
      setTool('stamp')
      return
    }
    commit(current.drawn)
    setDraft(null)
  }

  // Working the limit out can take a while (an SNES logo's layout), so it
  // follows the drawing a moment behind rather than holding it up.
  const behind = useDeferredValue(shown)
  const limitShown = useMemo(() => limit?.(behind) ?? null, [limit, behind])
  // The rows of 16 colours the picture uses now, where it has rows.
  const rowsUsed = new Set(Array.from(picture.pixels).flatMap((value) => (value ? [value >> 4] : [])))
  // Past 16 a colour is in a row of 16: the SNES centre ice logo's.
  const name = (value: number) => (palette.length > 16 ? `Row ${value >> 4} colour ${value & 15}` : `Colour ${value}`)
  const swatch = (value: number) => (
    <button
      key={value}
      className={`paint-swatch${value === colour && tool !== 'eraser' ? ' chosen' : ''}`}
      aria-label={name(value)}
      aria-pressed={value === colour && tool !== 'eraser'}
      title={name(value)}
      style={{ background: cssColor(palette[value] ?? 0, format) }}
      onClick={() => {
        setColour(value)
        if (tool === 'eraser' || tool === 'picker') setTool('pencil')
      }}
    />
  )

  return (
    <div
      className="pixel-editor"
      role="group"
      aria-label={`Draw the ${title.toLowerCase()}`}
      onKeyDown={(event) => {
        if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
        const chosen = TOOLS.find((t) => t.key === event.key.toLowerCase())
        if (chosen && !event.ctrlKey && !event.metaKey) setTool(chosen.tool)
      }}
    >
      <p className="paint-tools">
        {TOOLS.map((t) => (
          <button key={t.tool} aria-pressed={tool === t.tool} className={tool === t.tool ? 'chosen' : ''} title={`${t.label} (${t.key.toUpperCase()})`} onClick={() => setTool(t.tool)}>
            {t.label}
          </button>
        ))}
      </p>
      <p className="paint-tools">
        <label>
          <input type="checkbox" checked={mirror} onChange={(e) => setMirror(e.target.checked)} /> Mirror left and right
        </label>{' '}
        <label>
          <input type="checkbox" checked={grid} onChange={(e) => setGrid(e.target.checked)} /> Grid
        </label>{' '}
        {snap !== undefined && (
          <>
            <label>
              <input type="checkbox" checked={snapping} onChange={(e) => setSnapping(e.target.checked)} /> Stamps snap to the {snap} by {snap} squares
            </label>{' '}
          </>
        )}
        {copied && (
          <>
            <span className="note">
              Copied: {copied.width} by {copied.height}. Stamp puts it down where you click (its top left corner); click,
              don't drag.
            </span>{' '}
          </>
        )}
        {!copied && tool === 'stamp' && (
          <>
            <span className="note">Nothing copied yet: choose Copy and drag over a part first, then click to stamp it.</span>{' '}
          </>
        )}
        <label>
          Zoom{' '}
          <select value={zoom} onChange={(e) => setZoom(Number(e.target.value))}>
            {[2, 4, 6, 8, 12, 16].map((z) => (
              <option key={z} value={z}>
                {z}×
              </option>
            ))}
          </select>
        </label>{' '}
        <button onClick={() => commitWhole(flipped(picture, true))}>Flip left to right</button>{' '}
        <button onClick={() => commitWhole(flipped(picture, false))}>Flip upside down</button>{' '}
        <span role="group" aria-label="Move the picture">
          <button aria-label="Move left" title="Move the picture one pixel left" onClick={() => commitWhole(shifted(picture, -1, 0))}>
            ←
          </button>
          <button aria-label="Move right" title="Move the picture one pixel right" onClick={() => commitWhole(shifted(picture, 1, 0))}>
            →
          </button>
          <button aria-label="Move up" title="Move the picture one pixel up" onClick={() => commitWhole(shifted(picture, 0, -1))}>
            ↑
          </button>
          <button aria-label="Move down" title="Move the picture one pixel down" onClick={() => commitWhole(shifted(picture, 0, 1))}>
            ↓
          </button>
        </span>
      </p>
      <div className="paint-colours" role="group" aria-label="Colours to paint with">
        <button
          className={`paint-swatch checkered${tool === 'eraser' ? ' chosen' : ''}`}
          aria-label="See-through"
          aria-pressed={tool === 'eraser'}
          title="See-through (the eraser)"
          onClick={() => setTool('eraser')}
        />
        {palette.length > 16
          ? rowsOf(colours).map((row) => (
              <span key={row} className="paint-row" role="group" aria-label={`Row ${row}`}>
                <span className="note">
                  Row {row}
                  {rowsUsed.has(row) ? ' (the picture uses it)' : ''}:
                </span>
                {colours.filter((value) => value >> 4 === row).map(swatch)}
              </span>
            ))
          : colours.map(swatch)}
      </div>
      <div className="paint-area">
        <div className="paint-canvas checkered">
          <canvas
            ref={canvas}
            width={shown.width * zoom}
            height={shown.height * zoom}
            aria-label={`${title}, drawn large`}
            // Clicking it gives it the keyboard, for the tools' letters.
            tabIndex={0}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            style={{ cursor: tool === 'picker' ? 'copy' : tool === 'stamp' ? 'cell' : 'crosshair', touchAction: 'none' }}
          />
        </div>
        <div className="paint-side">
          <p className="note">As it is in the game:</p>
          <SmallView picture={shown} palette={palette} format={format} />
          {context?.(shown)}
          {limitShown && <p className={limitShown.over ? 'error' : 'note'}>{limitShown.text}</p>}
          {problem && (
            <p className="error" role="alert">
              Edit rejected: {problem}
            </p>
          )}
        </div>
      </div>
      {editable && editable.slots.length > 0 && (
        <>
          <p className="note">The colours of its own, which you can change here:</p>
          <PaletteEditor
            palette={editable.slots.map((slot) => palette[slot])}
            labels={editable.slots.map((slot) => `Colour ${slot}`)}
            format={format}
            onChange={(next) => {
              const out = palette.slice()
              editable.slots.forEach((slot, i) => (out[slot] = next[i]))
              editable.onChange(out)
            }}
          />
        </>
      )}
      <p>
        <button onClick={onClose}>Done drawing</button>{' '}
        <span className="note">Undo, at the top, takes back one stroke at a time.</span>
      </p>
    </div>
  )
}

function SmallView({ picture, palette, format }: { picture: Picture; palette: number[]; format: ColorFormat }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context2d = canvas.current?.getContext('2d')
    if (!context2d) return
    const rgb = palette.map((word) => colorRgb(word, format))
    const data = context2d.createImageData(picture.width, picture.height)
    picture.pixels.forEach((value, i) => {
      if (value !== 0) data.data.set([...(rgb[value] ?? [255, 0, 255]), 255], i * 4)
    })
    context2d.putImageData(data, 0, 0)
  }, [picture, palette, format])
  return <canvas ref={canvas} className="preview checkered" width={picture.width} height={picture.height} style={{ width: picture.width * 2 }} aria-label="Actual size" />
}

const rowsOf = (colours: number[]) => [...new Set(colours.map((value) => value >> 4))]
