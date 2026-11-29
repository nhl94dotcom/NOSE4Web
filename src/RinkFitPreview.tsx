import { useEffect, useRef } from 'react'

export interface FitBox {
  x: number
  y: number
  // 'swap': a square Make it fit would swap (yellow); 'kept': one kept exact (green); 'chosen': one chosen to merge
  // (blue); 'hint': one that differs least from another (tinted, to make repeats easy to spot).
  // 'none': a square that takes none of the rink's room, so choosing it frees nothing (dimmed).
  kind: 'swap' | 'kept' | 'chosen' | 'hint' | 'none'
}

interface Props {
  // The picture as it would go in (or the picture itself), as RGBA.
  rgba: Uint8ClampedArray | Uint8Array
  width: number
  height: number
  scale: number
  boxes: FitBox[]
  label: string
  // The top left corner (in the picture's pixels) of the 8 by 8 square clicked.
  onSquare: (at: { x: number; y: number }) => void
}

const STROKES: Record<Exclude<FitBox['kind'], 'hint' | 'none'>, string> = { swap: 'rgb(255, 220, 0)', kept: 'rgb(40, 220, 90)', chosen: 'rgb(0, 150, 255)' }

// Make it fit's preview of a rink picture (GenesisRinkPicture.tsx), scaled up so that each square of 8 by 8 pixels can
// be clicked, with the squares it would swap, keep or merge outlined.
export function RinkFitPreview({ rgba, width, height, scale, boxes, label, onSquare }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const context = canvas.current?.getContext('2d')
    if (!context) return
    const own = document.createElement('canvas')
    own.width = width
    own.height = height
    const ownContext = own.getContext('2d')
    if (!ownContext) return
    const image = ownContext.createImageData(width, height)
    image.data.set(rgba.subarray(0, width * height * 4))
    ownContext.putImageData(image, 0, 0)
    context.imageSmoothingEnabled = false
    context.clearRect(0, 0, width * scale, height * scale)
    context.drawImage(own, 0, 0, width * scale, height * scale)
    context.fillStyle = 'rgba(255, 0, 200, 0.35)'
    for (const b of boxes) if (b.kind === 'hint') context.fillRect(b.x * scale, b.y * scale, 8 * scale, 8 * scale)
    context.fillStyle = 'rgba(0, 0, 0, 0.55)'
    for (const b of boxes) if (b.kind === 'none') context.fillRect(b.x * scale, b.y * scale, 8 * scale, 8 * scale)
    context.lineWidth = 2
    for (const b of boxes) {
      if (b.kind === 'hint' || b.kind === 'none') continue
      context.strokeStyle = STROKES[b.kind]
      context.strokeRect(b.x * scale + 1, b.y * scale + 1, 8 * scale - 2, 8 * scale - 2)
    }
  }, [rgba, width, height, scale, boxes])

  return (
    <canvas
      ref={canvas}
      width={width * scale}
      height={height * scale}
      aria-label={label}
      style={{ cursor: 'pointer' }}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect()
        const [x, y] = [((e.clientX - box.left) / box.width) * width, ((e.clientY - box.top) / box.height) * height]
        if (x >= 0 && y >= 0 && x < width && y < height) onSquare({ x: Math.floor(x / 8) * 8, y: Math.floor(y / 8) * 8 })
      }}
    />
  )
}
