import type { RgbaImage } from './background'

// Images of any size made to fit a picture the game has at one size. A logo is cut to what is drawn (the see-through
// room around it goes), shrunk keeping its shape, and centred; one smaller than the picture is centred as it is, not
// blown up. Each new pixel is the mix of what it covers. An image a whole number of times the picture's size, such as
// an exported picture enlarged in an editor, shrinks back to exactly what it was.

const opaque = (image: RgbaImage, p: number) => image.rgba[p * 4 + 3] >= 128

// The part of the image at `left`, `top` drawn at `width` by `height`: what each pixel covers, mixed by how much of it.
function shrunk(image: RgbaImage, left: number, top: number, fromWidth: number, fromHeight: number, width: number, height: number): Uint8ClampedArray {
  const out = new Uint8ClampedArray(width * height * 4)
  const spans = (from: number, size: number, count: number) =>
    Array.from({ length: count }, (_, i) => {
      const [start, end] = [from + (i * size) / count, from + ((i + 1) * size) / count]
      const span: { at: number; share: number }[] = []
      for (let at = Math.floor(start); at < end - 1e-9; at++) span.push({ at, share: Math.min(at + 1, end) - Math.max(at, start) })
      return span
    })
  const columns = spans(left, fromWidth, width)
  const rows = spans(top, fromHeight, height)
  const area = (fromWidth / width) * (fromHeight / height)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let [red, green, blue, drawn] = [0, 0, 0, 0]
      for (const row of rows[y]) {
        for (const column of columns[x]) {
          const p = row.at * image.width + column.at
          if (!opaque(image, p)) continue
          const share = row.share * column.share
          red += image.rgba[p * 4] * share
          green += image.rgba[p * 4 + 1] * share
          blue += image.rgba[p * 4 + 2] * share
          drawn += share
        }
      }
      if (drawn < area / 2 - 1e-9) continue
      out.set([Math.round(red / drawn), Math.round(green / drawn), Math.round(blue / drawn), 255], (y * width + x) * 4)
    }
  }
  return out
}

// Where the image is `width` by `height` enlarged a whole number of times, how many; 0 where it is not.
function timesEnlarged(image: RgbaImage, width: number, height: number): number {
  const times = image.width / width
  return Number.isInteger(times) && times > 1 && image.height === height * times ? times : 0
}

// A logo of any size as one of `width` by `height`. `within` is the most of it the logo may fill, where not all.
export function fitLogo(image: RgbaImage, width: number, height: number, within = { width, height }): RgbaImage {
  if (image.width === width && image.height === height && within.width === width && within.height === height) return image
  const whole = within.width === width && within.height === height
  if (whole && timesEnlarged(image, width, height)) {
    return { rgba: shrunk(image, 0, 0, image.width, image.height, width, height), width, height }
  }
  let [left, top, right, bottom] = [image.width, image.height, -1, -1]
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if (!opaque(image, y * image.width + x)) continue
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = y
    }
  }
  if (right < 0) throw new Error('The image is empty: every pixel of it is see-through.')
  const [drawnWidth, drawnHeight] = [right - left + 1, bottom - top + 1]
  const scale = Math.min(1, within.width / drawnWidth, within.height / drawnHeight)
  const [newWidth, newHeight] = [Math.max(1, Math.round(drawnWidth * scale)), Math.max(1, Math.round(drawnHeight * scale))]
  const small = shrunk(image, left, top, drawnWidth, drawnHeight, newWidth, newHeight)
  const rgba = new Uint8ClampedArray(width * height * 4)
  const [atX, atY] = [Math.floor((width - newWidth) / 2), Math.floor((height - newHeight) / 2)]
  for (let y = 0; y < newHeight; y++) rgba.set(small.subarray(y * newWidth * 4, (y + 1) * newWidth * 4), ((atY + y) * width + atX) * 4)
  return { rgba, width, height }
}

// A banner, which fills its picture: shrunk where the image has the banner's shape (within 3%), or else null.
export function fitBanner(image: RgbaImage, width: number, height: number): RgbaImage | null {
  if (image.width === width && image.height === height) return image
  if (image.width < width || image.height < height) return null
  if (Math.abs(image.width / image.height / (width / height) - 1) > 0.03) return null
  return { rgba: shrunk(image, 0, 0, image.width, image.height, width, height), width, height }
}

// Shrinking mixes colours into many more. This brings them down to `count` besides the `fixed` ones (the picture's
// own, such as white and black): the most used, then each time the one that stands furthest from those taken, by how
// much of it there is. Every pixel takes the nearest. `rounded` gives a colour as the console shows it.
export function withFewerColours(image: RgbaImage, count: number, fixed: number[][], rounded: (rgb: number[]) => number[]): RgbaImage {
  const distance = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
  const colours = new Map<string, { rgb: number[]; used: number }>()
  const at = (p: number) => rounded([image.rgba[p * 4], image.rgba[p * 4 + 1], image.rgba[p * 4 + 2]])
  const pixels = image.width * image.height
  for (let p = 0; p < pixels; p++) {
    if (!opaque(image, p)) continue
    const rgb = at(p)
    const known = colours.get(rgb.join())
    if (known) known.used++
    else colours.set(rgb.join(), { rgb, used: 1 })
  }
  const all = [...colours.values()]
  const taken = fixed.map((rgb) => rounded(rgb))
  const own = () => taken.length - fixed.length
  while (own() < count) {
    let best: { rgb: number[]; used: number } | null = null
    let most = 0
    for (const colour of all) {
      const far = taken.length === 0 ? 1 : Math.min(...taken.map((rgb) => distance(rgb, colour.rgb)))
      if (far * colour.used > most) [best, most] = [colour, far * colour.used]
    }
    if (!best) break
    taken.push(best.rgb)
  }
  const rgba = new Uint8ClampedArray(image.rgba)
  for (let p = 0; p < pixels; p++) {
    if (!opaque(image, p)) continue
    const rgb = at(p)
    let nearest = taken[0]
    for (const colour of taken) if (distance(colour, rgb) < distance(nearest, rgb)) nearest = colour
    rgba.set(nearest, p * 4)
  }
  return { ...image, rgba }
}

// What the editor says of an image that was not the picture's size.
export function fittedNote(image: RgbaImage, width: number, height: number): string {
  if (image.width === width && image.height === height) return ''
  if (image.width > width || image.height > height) return `The image was ${image.width} by ${image.height}, so it was shrunk to fit ${width} by ${height}.`
  return `The image was ${image.width} by ${image.height}, smaller than ${width} by ${height}, so it was put in the middle.`
}
