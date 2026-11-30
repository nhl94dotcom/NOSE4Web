import { useEffect, useRef, useState } from 'react'
import type { Fan } from './core/crowdfans'
import { pictureToImage, type Picture } from './core/graphics'

interface Props {
  picture: Picture
  palette: number[]
  fans: Fan[]
  scale: number
  label: string
  // Squares to outline in yellow (top left corners, 8 by 8).
  marks?: { x: number; y: number }[]
  onToggle: (fan: number) => void
  // A box dragged over the picture: the fans it touches, to hide (or, with Shift held, to show).
  onArea?: (fans: number[], hide: boolean) => void
}

// How far the pointer must move, in the picture's pixels, before a press is a drag and not a click.
const DRAG = 3

// A picture with the fans in the stands (crowdfans.ts) drawn over it as boxes: a shown fan's in a solid line, a
// hidden one's dashed and crossed. Clicking a box hides or shows that fan; dragging a box over the picture hides every
// fan it touches (a league user found clicking each of a hundred fans too slow, and some boxes under others, 2026-11-30).
export function FansPicture({ picture, palette, fans, scale, label, marks = [], onToggle, onArea }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [drag, setDrag] = useState<{ x0: number; y0: number; x1: number; y1: number; show: boolean } | null>(null)
  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const own = document.createElement('canvas')
    own.width = picture.width
    own.height = picture.height
    const ownContext = own.getContext('2d')
    if (!ownContext) return
    const image = ownContext.createImageData(picture.width, picture.height)
    image.data.set(pictureToImage(picture, palette))
    ownContext.putImageData(image, 0, 0)
    context.imageSmoothingEnabled = false
    context.clearRect(0, 0, picture.width * scale, picture.height * scale)
    context.drawImage(own, 0, 0, picture.width * scale, picture.height * scale)
    context.lineWidth = 2
    for (const fan of fans) {
      const [x, y, w, h] = [fan.x * scale + 1, fan.y * scale + 1, fan.width * scale - 2, fan.height * scale - 2]
      if (fan.hidden) {
        context.strokeStyle = 'rgba(255, 40, 40, 0.95)'
        context.setLineDash([3, 3])
        context.strokeRect(x, y, w, h)
        context.setLineDash([])
        context.beginPath()
        context.moveTo(x, y)
        context.lineTo(x + w, y + h)
        context.moveTo(x + w, y)
        context.lineTo(x, y + h)
        context.stroke()
      } else {
        context.strokeStyle = fan.partly ? 'rgba(255, 150, 0, 0.95)' : 'rgba(0, 230, 255, 0.95)'
        context.strokeRect(x, y, w, h)
      }
    }
    context.strokeStyle = 'rgba(255, 220, 0, 0.95)'
    for (const p of marks) context.strokeRect((p.x - 1) * scale, (p.y - 1) * scale, 10 * scale, 10 * scale)
    if (drag && isDrag(drag)) {
      const box = area(drag)
      context.fillStyle = drag.show ? 'rgba(0, 230, 255, 0.2)' : 'rgba(255, 40, 40, 0.2)'
      context.fillRect(box.x * scale, box.y * scale, box.w * scale, box.h * scale)
      context.strokeStyle = drag.show ? 'rgba(0, 230, 255, 0.95)' : 'rgba(255, 40, 40, 0.95)'
      context.strokeRect(box.x * scale, box.y * scale, box.w * scale, box.h * scale)
    }
  }, [picture, palette, fans, scale, marks, drag])

  // The pointer's place in the picture's pixels.
  const at = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return [((e.clientX - box.left) / box.width) * picture.width, ((e.clientY - box.top) / box.height) * picture.height]
  }
  const click = (x: number, y: number) => {
    // The smallest box under the pointer.
    let best = -1
    fans.forEach((fan, n) => {
      if (x < fan.x || y < fan.y || x >= fan.x + fan.width || y >= fan.y + fan.height) return
      if (best < 0 || fan.width * fan.height < fans[best].width * fans[best].height) best = n
    })
    if (best >= 0) onToggle(best)
  }

  return (
    <canvas
      ref={canvas}
      width={picture.width * scale}
      height={picture.height * scale}
      aria-label={label}
      style={{ cursor: 'crosshair', touchAction: 'none' }}
      onPointerDown={(e) => {
        const [x, y] = at(e)
        e.currentTarget.setPointerCapture(e.pointerId)
        setDrag({ x0: x, y0: y, x1: x, y1: y, show: e.shiftKey })
      }}
      onPointerMove={(e) => {
        if (!drag) return
        const [x, y] = at(e)
        setDrag({ ...drag, x1: x, y1: y })
      }}
      onPointerUp={(e) => {
        if (!drag) return
        const [x, y] = at(e)
        const done = { ...drag, x1: x, y1: y }
        setDrag(null)
        if (!isDrag(done) || !onArea) return click(done.x0, done.y0)
        const box = area(done)
        const touched = fans.flatMap((fan, n) =>
          fan.x < box.x + box.w && fan.x + fan.width > box.x && fan.y < box.y + box.h && fan.y + fan.height > box.y ? [n] : [],
        )
        if (touched.length > 0) onArea(touched, !done.show)
      }}
      onPointerCancel={() => setDrag(null)}
    />
  )
}

const isDrag = (d: { x0: number; y0: number; x1: number; y1: number }) => Math.abs(d.x1 - d.x0) >= DRAG || Math.abs(d.y1 - d.y0) >= DRAG
const area = (d: { x0: number; y0: number; x1: number; y1: number }) => ({
  x: Math.min(d.x0, d.x1),
  y: Math.min(d.y0, d.y1),
  w: Math.abs(d.x1 - d.x0),
  h: Math.abs(d.y1 - d.y0),
})
