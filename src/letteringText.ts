import { colorRgb } from './core/color'
import type { Picture } from './core/graphics'
import { LETTERING_HEIGHT, LETTERING_WIDTH } from './core/titlelettering'

// Words typed for the title screen's lettering, drawn in its style: letters shading from light red at the top to dark
// red at the bottom, edged in light grey, with a dark shadow down and to the right; in the lettering's colours as they
// are (palette row 3: the original's 1-7 reds, 8-14 white to dark grey), each part taking the nearest of them. One
// line, or two with a line break, made as large as fits the 240 x 48 box. Drawn by the browser's own bold fonts.

const FONT = '"Arial Black", "Arial Bold", Impact, sans-serif'
// The original lettering's colours, for each part (Genesis colour words).
const FILL = [0x00e, 0x00c, 0x00a, 0x008, 0x006]
const EDGE = 0xccc
const SHADOW = 0x222

export function letteringFromText(text: string, palette: number[]): Picture {
  const [width, height] = [LETTERING_WIDTH, LETTERING_HEIGHT]
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 2)
  const pixels = new Uint8Array(width * height)
  if (lines.length === 0) return { width, height, pixels }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  // The largest size whose widest line fits with room for the edge and shadow.
  const room = { width: width - 8, height: Math.floor((height - 6) / lines.length) }
  let size = room.height + 8
  for (; size > 6; size--) {
    context.font = `${size}px ${FONT}`
    const widest = Math.max(...lines.map((line) => context.measureText(line).width))
    const tall = Math.max(...lines.map((line) => context.measureText(line)).map((m) => m.actualBoundingBoxAscent + m.actualBoundingBoxDescent))
    if (widest <= room.width && tall <= room.height) break
  }
  context.font = `${size}px ${FONT}`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  const rowY = (n: number) => Math.round((height - 2) * ((n + 0.5) / lines.length))
  // A mask of the text drawn one way: shifted, stroked or filled.
  const mask = (dx: number, dy: number, stroke: number) => {
    context.clearRect(0, 0, width, height)
    context.fillStyle = context.strokeStyle = '#fff'
    context.lineWidth = stroke
    context.lineJoin = 'round'
    lines.forEach((line, n) => {
      if (stroke) context.strokeText(line, width / 2 - 1 + dx, rowY(n) + dy)
      context.fillText(line, width / 2 - 1 + dx, rowY(n) + dy)
    })
    const data = context.getImageData(0, 0, width, height).data
    return Uint8Array.from({ length: width * height }, (_, i) => (data[i * 4 + 3] >= 128 ? 1 : 0))
  }
  const [fill, edge, shadow] = [mask(0, 0, 0), mask(0, 0, 3), mask(2, 2, 3)]
  // The nearest of the lettering's colours to a colour word.
  const nearestOf = (target: number) => {
    const [r, g, b] = colorRgb(target)
    let [best, bestDistance] = [49, Infinity]
    for (let i = 49; i < 64; i++) {
      const [pr, pg, pb] = colorRgb(palette[i])
      const d = (pr - r) ** 2 + (pg - g) ** 2 + (pb - b) ** 2
      if (d < bestDistance) [best, bestDistance] = [i, d]
    }
    return best
  }
  const fillColours = FILL.map(nearestOf)
  const [edgeColour, shadowColour] = [nearestOf(EDGE), nearestOf(SHADOW)]
  // Each line's top and bottom, for its shading.
  const bands = lines.map((_, n) => {
    const rows = [...Array(height).keys()].filter((y) => Math.abs(y - rowY(n)) <= height / lines.length / 2 && [...Array(width).keys()].some((x) => fill[y * width + x]))
    return { top: Math.min(...rows), bottom: Math.max(...rows) }
  })
  for (let y = 0; y < height; y++) {
    const band = bands.find((b) => y >= b.top - 2 && y <= b.bottom + 2) ?? bands[0]
    const shade = Math.min(FILL.length - 1, Math.max(0, Math.floor(((y - band.top) / Math.max(1, band.bottom - band.top + 1)) * FILL.length)))
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      pixels[i] = fill[i] ? fillColours[shade] : edge[i] ? edgeColour : shadow[i] ? shadowColour : 0
    }
  }
  return { width, height, pixels }
}
