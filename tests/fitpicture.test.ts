import { describe, expect, it } from 'vitest'
import { snesLogoOfAnySize, snesScoreLogoOfAnySize } from '../src/core/anysizelogos'
import type { RgbaImage } from '../src/core/background'
import { fitBanner, fitLogo, fittedNote, withFewerColours } from '../src/core/fitpicture'
import { blankScoreLogo } from '../src/core/snesscorelogos'
import { snesLogoTiles } from '../src/core/snespictures'

// An image drawn by `paint`: a colour for each pixel, or null for see-through.
function draw(width: number, height: number, paint: (x: number, y: number) => number[] | null): RgbaImage {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const rgb = paint(x, y)
      if (rgb) rgba.set([...rgb, 255], (y * width + x) * 4)
    }
  }
  return { rgba, width, height }
}
const drawnBox = (image: RgbaImage) => {
  const [xs, ys]: number[][] = [[], []]
  for (let p = 0; p < image.width * image.height; p++) {
    if (image.rgba[p * 4 + 3]) {
      xs.push(p % image.width)
      ys.push(Math.floor(p / image.width))
    }
  }
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
const RED = [255, 0, 0]
const BLUE = [0, 0, 255]

describe('images of any size', () => {
  it('leaves one of the right size alone, and brings an enlarged one back exactly', () => {
    const small = draw(48, 32, (x, y) => ((x * 7 + y * 3) % 5 === 0 ? null : (x + y) % 2 ? RED : BLUE))
    expect(fitLogo(small, 48, 32)).toBe(small)
    expect(fittedNote(small, 48, 32)).toBe('')
    const big = draw(48 * 5, 32 * 5, (x, y) => {
      const p = (Math.floor(y / 5) * 48 + Math.floor(x / 5)) * 4
      return small.rgba[p + 3] ? [...small.rgba.subarray(p, p + 3)] : null
    })
    expect([...fitLogo(big, 48, 32).rgba]).toEqual([...small.rgba])
  })

  it('cuts off the room around a logo, shrinks it keeping its shape, and centres it', () => {
    // A 200 by 100 block somewhere in a 500 by 400 image.
    const image = draw(500, 400, (x, y) => (x >= 30 && x < 230 && y >= 250 && y < 350 ? RED : null))
    expect(drawnBox(fitLogo(image, 48, 48))).toEqual([0, 12, 47, 35])
    expect(drawnBox(fitLogo(image, 48, 32))).toEqual([0, 4, 47, 27])
    expect(fittedNote(image, 48, 48)).toBe('The image was 500 by 400, so it was shrunk to fit 48 by 48.')
  })

  it('does not blow a small one up, and refuses an empty one', () => {
    expect(drawnBox(fitLogo(draw(10, 20, () => RED), 48, 48))).toEqual([19, 14, 28, 33])
    expect(() => fitLogo(draw(100, 100, () => null), 48, 48)).toThrow('empty')
  })

  it("takes a banner only in the banner's shape", () => {
    expect(fitBanner(draw(176, 32, () => RED), 88, 16)).toMatchObject({ width: 88, height: 16 })
    expect(fitBanner(draw(48, 48, () => RED), 88, 16)).toBeNull()
    expect(fitBanner(draw(44, 8, () => RED), 88, 16)).toBeNull()
  })

  it('keeps the colours that matter when it brings them down', () => {
    // Mostly red, shading to dark red, with a little blue.
    const image = draw(64, 64, (x, y) => (x < 4 && y < 8 ? BLUE : [255 - (x % 32), 0, 0]))
    const few = withFewerColours(image, 2, [], (rgb) => rgb)
    const left = new Set<string>()
    for (let p = 0; p < 64 * 64; p++) left.add(few.rgba.subarray(p * 4, p * 4 + 3).join())
    expect(left.size).toBe(2)
    expect(left).toContain('0,0,255')
  })

  it('makes a detailed SNES logo small enough for the squares the game allows', () => {
    let state = 1
    const noisy = draw(400, 400, (x, y) => {
      if ((x - 200) ** 2 + (y - 200) ** 2 > 200 ** 2) return null
      state = (state * 1103515245 + 12345) >>> 0
      return Math.floor(x / 9) % 2 === Math.floor(y / 11) % 2 ? [state >>> 24, 80, 200] : [250, (state >>> 20) & 255, 10]
    })
    const made = snesLogoOfAnySize(noisy)
    const used = snesLogoTiles(made.picture)!
    expect(used.tiles).toBeLessThanOrEqual(used.most)
    expect(made.colorsFound).toBeLessThanOrEqual(15)
    expect(made.note).toContain('400 by 400')
  })

  it('makes a score logo of a big one on a white background, without the white', () => {
    const image = draw(300, 300, (x, y) => ((x - 150) ** 2 + (y - 150) ** 2 < 100 ** 2 ? RED : [255, 255, 255]))
    const { picture } = snesScoreLogoOfAnySize(image, blankScoreLogo().palette)
    expect(picture).toMatchObject({ width: 24, height: 16 })
    expect(picture.pixels[0]).toBe(0)
    expect(picture.pixels[6 * 24 + 12]).toBeGreaterThan(5)
  })
})
