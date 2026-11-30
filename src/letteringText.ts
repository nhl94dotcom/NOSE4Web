import { colorRgb } from './core/color'
import type { Picture } from './core/graphics'
import { LETTERING_HEIGHT, LETTERING_WIDTH } from './core/titlelettering'

// Words typed for the title screen's lettering, drawn in its style, as the original "NHL HOCKEY 94" is: tall, narrow
// letters filling the box's height, their red dark at the top, brightest across the middle and dark again at the
// bottom (the original's seven reds, $002 to $00E and back), edged in white inside a black outline, with a black
// shadow down and to the right; in the lettering's colours as they are (palette row 3: the original's 1-7 reds, 8-14
// white to dark grey), each part taking the nearest of them. One line, or two with a line break. Long words are
// squeezed narrower rather than made shorter, down to a third of their width; past that they are made smaller too (a
// league user found the first build's lettering small, 2026-11-30). Drawn by the browser's own bold fonts.

const FONT = '"Arial Black", "Arial Bold", Impact, sans-serif'
// The original lettering's colours, for each part (Genesis colour words): its reds from the brightest.
const FILL = [0x00e, 0x00c, 0x00a, 0x008, 0x006, 0x004, 0x002]
const EDGE = 0xeee
const OUTLINE = 0x000
// The narrowest letters are drawn: a third of their width.
const NARROWEST = 1 / 3

export function letteringFromText(text: string, palette: number[]): Picture {
  const [width, height] = [LETTERING_WIDTH, LETTERING_HEIGHT]
  const lines = text.split('\n').map((line) => line.trim()).filter(Boolean).slice(0, 2)
  const pixels = new Uint8Array(width * height)
  if (lines.length === 0) return { width, height, pixels }
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  // Each line's room: the box less the outline and shadow (3 pixels at each side, 2 more for the shadow).
  const room = { width: width - 8, height: Math.floor((height - 8) / lines.length) - (lines.length - 1) * 2 }
  const measure = (size: number) => {
    context.font = `${size}px ${FONT}`
    const metrics = lines.map((line) => context.measureText(line))
    return { wide: Math.max(...metrics.map((m) => m.width)), tall: Math.max(...metrics.map((m) => m.actualBoundingBoxAscent + m.actualBoundingBoxDescent)) }
  }
  // The size whose letters fill the room's height; then the squeeze across that fits the width; where even the
  // narrowest is too wide, a smaller size.
  let size = room.height * 2
  while (size > 6 && measure(size).tall > room.height) size--
  let squeeze = Math.min(1, room.width / measure(size).wide)
  while (squeeze < NARROWEST && size > 6) {
    size--
    squeeze = Math.min(1, room.width / measure(size).wide)
  }
  context.font = `${size}px ${FONT}`
  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  // Each line's baseline, so that its letters (their own top and bottom, not the font's) sit in the middle of its room:
  // placed by the font's middle, capitals sat high and their tops, edge and outline went off the box (a league user,
  // 2026-11-30: "top gets cut off").
  const metrics = lines.map((line) => context.measureText(line))
  const baselines = metrics.map((m, n) => Math.round(3 + (room.height + 2) * n + (room.height - (m.actualBoundingBoxAscent + m.actualBoundingBoxDescent)) / 2 + m.actualBoundingBoxAscent))
  const rowY = (n: number) => 3 + (room.height + 2) * n + room.height / 2
  // A mask of the text drawn one way: shifted and stroked (stroke 0: filled only).
  const mask = (dx: number, dy: number, stroke: number) => {
    context.setTransform(1, 0, 0, 1, 0, 0)
    context.clearRect(0, 0, width, height)
    context.setTransform(squeeze, 0, 0, 1, (width / 2 - 1 + dx) * (1 - squeeze), 0)
    context.fillStyle = context.strokeStyle = '#fff'
    context.lineWidth = stroke / squeeze
    context.lineJoin = 'round'
    lines.forEach((line, n) => {
      if (stroke) context.strokeText(line, width / 2 - 1 + dx, baselines[n] + dy)
      context.fillText(line, width / 2 - 1 + dx, baselines[n] + dy)
    })
    const data = context.getImageData(0, 0, width, height).data
    return Uint8Array.from({ length: width * height }, (_, i) => (data[i * 4 + 3] >= 128 ? 1 : 0))
  }
  const [fill, edge, outline, shadow] = [mask(0, 0, 0), mask(0, 0, 2), mask(0, 0, 4.5), mask(2, 2, 4.5)]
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
  const [edgeColour, outlineColour] = [nearestOf(EDGE), nearestOf(OUTLINE)]
  // Each line's top and bottom, for its shading.
  const bands = lines.map((_, n) => {
    const rows = [...Array(height).keys()].filter((y) => Math.abs(y - rowY(n)) <= room.height / 2 + 1 && [...Array(width).keys()].some((x) => fill[y * width + x]))
    return rows.length ? { top: Math.min(...rows), bottom: Math.max(...rows) } : { top: 0, bottom: height - 1 }
  })
  for (let y = 0; y < height; y++) {
    const band = bands.find((b) => y >= b.top - 3 && y <= b.bottom + 3) ?? bands[0]
    // Dark at the top and bottom, brightest across the middle.
    const t = (y - band.top) / Math.max(1, band.bottom - band.top)
    const shade = Math.min(FILL.length - 1, Math.max(0, Math.round(Math.abs(t - 0.5) * 2 * (FILL.length - 1))))
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      pixels[i] = fill[i] ? fillColours[shade] : edge[i] ? edgeColour : outline[i] || shadow[i] ? outlineColour : 0
    }
  }
  return { width, height, pixels }
}
