import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SNES_COLORS } from '../src/core/color'
import { pictureToImage } from '../src/core/graphics'
import { colourPhotoFromImage, dottedPhoto, inPhotoColours, squareImage, tonedPhoto } from '../src/core/photos'
import { snesPhotoPalette } from '../src/core/snesphotos'
import { buildRom, openRom } from '../src/core/rom'
import { snesPhotoRgbs, snesPhotosSupported, snesTeamPhotos, withSnesPhoto, withSnesPhotosSwapped } from '../src/core/snesphotos'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const same = (a: { pixels: Uint8Array }, b: { pixels: Uint8Array }) => Buffer.compare(Buffer.from(a.pixels), Buffer.from(b.pixels)) === 0
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { snesRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}

// Pittsburgh's photo colours in the original game: 12 browns, white, black and gold.
const PITTSBURGH = ['000000', 'f7bd9c', 'efad8c', 'de9c7b', 'ce8c63', 'c57b52', 'b56b3a', 'ad5a29', '9c4a19', '8c4210', '7b3a08', '522100', '3a0800', 'e6e6e6', '000000', 'd6b500'].map((hex) =>
  [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16)),
)
const plain = (at: (x: number, y: number) => number[]) => {
  const rgba = new Uint8ClampedArray(48 * 48 * 4)
  for (let i = 0; i < 48 * 48; i++) rgba.set([...at(i % 48, Math.floor(i / 48)), 255], i * 4)
  return squareImage(rgba, 48, 48)
}
const used = (picture: { pixels: Uint8Array }) => [...new Set(picture.pixels)].sort((a, b) => a - b)

describe('an image in the SNES photo colours', () => {
  it('gives a face the browns of its brightness, whether grey, bluish or in colour', () => {
    // Light to dark across, as a cheek in shade, between the lightest brown and the darkest.
    const shade = (x: number) => 200 - x * 3.5
    const faces = { grey: (x: number) => [shade(x), shade(x), shade(x)], bluish: (x: number) => [shade(x) - 15, shade(x), shade(x) + 25], warm: (x: number) => [shade(x) + 25, shade(x) - 5, shade(x) - 30] }
    for (const [name, face] of Object.entries(faces)) {
      const picture = tonedPhoto(plain(face), PITTSBURGH)
      expect(used(picture).every((pixel) => pixel >= 1 && pixel <= 12), name).toBe(true)
      // Darker and darker, without a dot out of step; the dots the old way makes are out of step all over.
      const steps = (p: { pixels: Uint8Array }) => Array.from(p.pixels).filter((pixel, i) => i % 48 > 0 && pixel < p.pixels[i - 1]).length
      expect(steps(picture), name).toBe(0)
      if (name !== 'warm') expect(steps(dottedPhoto(plain(face), PITTSBURGH)), name).toBeGreaterThan(200)
    }
  })

  it('keeps the uniform colours for the uniform, and goes lighter and darker', () => {
    const one = (rgb: number[], look?: { brightness: number; contrast: number }) => used(tonedPhoto(plain(() => rgb), PITTSBURGH, look))
    expect(one([250, 250, 250])).toEqual([13])
    expect(one([2, 2, 2])).toEqual([14])
    expect(one([225, 185, 20])).toEqual([15])
    const [middle] = one([140, 140, 140])
    expect(one([140, 140, 140], { brightness: 30, contrast: 0 })[0]).toBeLessThan(middle)
    expect(one([140, 140, 140], { brightness: -30, contrast: 0 })[0]).toBeGreaterThan(middle)
    expect(one([90, 90, 90], { brightness: 0, contrast: 50 })[0]).toBeGreaterThan(one([90, 90, 90])[0])
    expect(used(tonedPhoto(new Float64Array(48 * 48 * 4), PITTSBURGH))).toEqual([0])
  })
})

// Every SNES ROM on this computer: the original game and the 1 MB builds (Huffman), the 2 MB builds, LoROM and
// SA-1 (LZ).
for (const name of ['NHL94.smc', ...(local.snesRoms ?? [])]) {
  describe.skipIf(!existsSync(path(name)))(`SNES player photos in ${name}`, () => {
    const open = () => openRom(new Uint8Array(readFileSync(path(name))))

    it("replaces a player's own photo and a generic one, leaving the others as they were", () => {
      const project = open()
      expect(snesPhotosSupported(project)).toBe(true)
      const before = snesTeamPhotos(project, 0)
      // A gradient with a see-through corner, 64 by 64.
      const rgba = new Uint8ClampedArray(64 * 64 * 4)
      for (let i = 0; i < 64 * 64; i++) rgba.set([(i % 64) * 4, 128, 255 - (i % 64) * 4, i % 64 < 20 && i < 64 * 20 ? 0 : 255], i * 4)
      const picture = colourPhotoFromImage(rgba, 64, 64, snesPhotoRgbs(project, 0))
      expect(picture.pixels[0]).toBe(0)
      expect(picture.pixels[47 * 48 + 47]).not.toBe(0)
      const own = before.findIndex((photo) => !photo.generic)
      const generic = before.findIndex((photo) => photo.generic)
      expect([own, generic].every((slot) => slot >= 0)).toBe(true)
      for (const slot of [own, generic]) {
        const done = withSnesPhoto(project, 0, slot, picture)
        expect(done.bytes.length).toBe(project.bytes.length)
        const reopened = snesTeamPhotos(openRom(buildRom(done)), 0)
        expect(same(reopened[slot].picture, picture)).toBe(true)
        expect(reopened[slot].shared).toBe(0)
        reopened.forEach((photo, i) => {
          if (i !== slot) expect(same(photo.picture, before[i].picture)).toBe(true)
        })
        expect(same(snesTeamPhotos(done, 1)[1].picture, snesTeamPhotos(project, 1)[1].picture)).toBe(true)
      }
    })

    it('brings every exported photo back as it was, without a preview', () => {
      const project = open()
      project.teams.forEach((_, team) => {
        const [rgbs, palette] = [snesPhotoRgbs(project, team), snesPhotoPalette(project, team)]
        for (const photo of snesTeamPhotos(project, team)) {
          const image = pictureToImage(photo.picture, palette, SNES_COLORS)
          const square = squareImage(image, 48, 48)
          expect(inPhotoColours(square, rgbs)).toBe(true)
          expect(Buffer.compare(Buffer.from(pictureToImage(tonedPhoto(square, rgbs), palette, SNES_COLORS)), Buffer.from(image))).toBe(0)
        }
      })
    })

    it('tells the stand-in pictures, which many places share', () => {
      const project = open()
      const generic = snesTeamPhotos(project, 1).filter((photo) => photo.generic)
      expect(generic.length).toBeGreaterThan(0)
      expect(generic.every((photo) => photo.shared >= 8)).toBe(true)
    })

    it("names the other places that show a player's own photo too", () => {
      const project = open()
      // A team with an own photo another place shows too (an All Stars team's). Every ROM here has them but the 32-team
      // LoROM build.
      const team = project.teams.findIndex((_, t) => snesTeamPhotos(project, t).some((photo) => !photo.generic && photo.shared > 0))
      if (name === 'NHL94.smc') expect(team).toBe(1)
      if (name === 'nhl94snes_2026.sfc') return expect(team).toBe(-1)
      expect(team).toBeGreaterThanOrEqual(0)
      const photos = snesTeamPhotos(project, team)
      const shared = photos.filter((photo) => !photo.generic && photo.shared > 0)
      expect(shared.length).toBeGreaterThan(0)
      for (const photo of shared) {
        expect(photo.sharedWith.length).toBe(photo.shared)
        expect(photo.sharedWith.every((other) => other.team !== team || other.slot !== photos.indexOf(photo))).toBe(true)
      }
    })

    it('swaps two places’ photos', () => {
      const project = open()
      const before = snesTeamPhotos(project, 2)
      const after = snesTeamPhotos(withSnesPhotosSwapped(project, 2, 0, 4), 2)
      expect(same(after[0].picture, before[4].picture) && same(after[4].picture, before[0].picture)).toBe(true)
    })
  })
}
