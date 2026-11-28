import { useEffect, useRef } from 'react'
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
}

// A picture with the fans in the stands (crowdfans.ts) drawn over it as boxes: a shown fan's in a solid line, a
// hidden one's dashed and crossed. Clicking a box hides or shows that fan.
export function FansPicture({ picture, palette, fans, scale, label, marks = [], onToggle }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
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
  }, [picture, palette, fans, scale, marks])

  return (
    <canvas
      ref={canvas}
      width={picture.width * scale}
      height={picture.height * scale}
      aria-label={label}
      style={{ cursor: 'pointer' }}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        const [x, y] = [((e.clientX - box.left) / box.width) * picture.width, ((e.clientY - box.top) / box.height) * picture.height]
        // The smallest box under the pointer.
        let best = -1
        fans.forEach((fan, n) => {
          if (x < fan.x || y < fan.y || x >= fan.x + fan.width || y >= fan.y + fan.height) return
          if (best < 0 || fan.width * fan.height < fans[best].width * fans[best].height) best = n
        })
        if (best >= 0) onToggle(best)
      }}
    />
  )
}
