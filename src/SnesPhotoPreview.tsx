import { useMemo, useState } from 'react'
import { withSeeThroughBackground, type RgbaImage } from './core/background'
import { SNES_COLORS } from './core/color'
import type { Picture } from './core/graphics'
import { dottedPhoto, squareImage, tonedPhoto } from './core/photos'
import { PictureView } from './GraphicsEditor'

interface Props {
  name: string
  image: RgbaImage
  palette: number[]
  // The palette as red, green, blue.
  rgbs: number[][]
  onUse: (picture: Picture) => void
  onCancel: () => void
}

// An imported SNES photo as it would look in the game's few colours, before it goes in.
export function SnesPhotoPreview({ name, image, palette, rgbs, onUse, onCancel }: Props) {
  const [dots, setDots] = useState(false)
  const [brightness, setBrightness] = useState(0)
  const [contrast, setContrast] = useState(0)
  const [clear, setClear] = useState(true)
  const cleared = useMemo(() => withSeeThroughBackground(image), [image])
  const square = useMemo(() => {
    const from = clear && cleared ? cleared.image : image
    return squareImage(from.rgba, from.width, from.height)
  }, [image, cleared, clear])
  const picture = useMemo(() => (dots ? dottedPhoto(square, rgbs) : tonedPhoto(square, rgbs, { brightness, contrast })), [square, rgbs, dots, brightness, contrast])
  const slider = (label: string, value: number, set: (value: number) => void) => (
    <label>
      {label}{' '}
      <input type="range" min={-100} max={100} step={5} value={value} disabled={dots} aria-label={`${label} of the photo of ${name}`} onChange={(e) => set(Number(e.target.value))} />
    </label>
  )
  return (
    <div role="group" aria-label={`Preview of the photo of ${name}`}>
      <p>
        <b>Preview</b>
      </p>
      <PictureView picture={picture} palette={palette} scale={3} format={SNES_COLORS} />
      <p>
        <select aria-label={`How to colour the photo of ${name}`} value={dots ? 'dots' : 'tones'} onChange={(e) => setDots(e.target.value === 'dots')}>
          <option value="tones">Skin tones</option>
          <option value="dots">Mixed dots</option>
        </select>
      </p>
      <p>{slider('Brightness', brightness, setBrightness)}</p>
      <p>{slider('Contrast', contrast, setContrast)}</p>
      {cleared && (
        <p>
          <label>
            <input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} /> Make the {cleared.colour} background see-through
          </label>
        </p>
      )}
      <p>
        <button onClick={() => onUse(picture)}>Use this photo</button> <button onClick={onCancel}>Cancel</button>
      </p>
    </div>
  )
}
