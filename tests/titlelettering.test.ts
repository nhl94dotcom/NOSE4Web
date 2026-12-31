import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { readU32 } from '../src/core/bytes'
import { colorRgb } from '../src/core/color'
import { applyHacks, NO_HACKS } from '../src/core/hacks'
import { openProjectFile, saveProjectFile } from '../src/core/projectfile'
import { buildRom, openRom } from '../src/core/rom'
import { readTitleLettering, titleLetteringBytes, titleLetteringFromImage, titleLetteringSaved, withTitleLettering } from '../src/core/titlelettering'
import { readTitlePicture, titlePictureFromImage, titlePicturePalette, withTitlePicture } from '../src/core/titlepicture'

// NHL 94's title lettering (Match Viewer, 2026-11-29: a league's own goes in TitleImg's layout, 30 x 6 cells in palette
// line 3, its colours at the palette's $60).

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const ROM = path('nhl94.bin')
const open = () => openRom(new Uint8Array(readFileSync(ROM)))
const toRgba = (pixels: Uint8Array, palette: number[]) => {
  const rgba = new Uint8Array(pixels.length * 4)
  pixels.forEach((c, i) => c && rgba.set([...colorRgb(palette[c]), 255], i * 4))
  return rgba
}

it.skipIf(!existsSync(ROM))('reads the original lettering, and a league one goes in and comes out the same', () => {
  const p = open()
  const original = readTitleLettering(p)!
  expect(original.original).toBe(true)
  expect(original.picture.pixels.filter((c) => c !== 0).length).toBeGreaterThan(3000)
  expect(original.picture.pixels.every((c) => c === 0 || (c >= 49 && c < 64))).toBe(true)
  // Written again from what was read: the same picture and colours, from new room, the pointer at $FF1D6 moved.
  const again = withTitleLettering(p, titleLetteringBytes(original.picture, original.palette)).project
  expect(readU32(again.bytes, 0xff1d6)).not.toBe(0x5394e)
  const read = readTitleLettering(again)!
  expect(read.original).toBe(false)
  expect(Array.from(read.picture.pixels)).toEqual(Array.from(original.picture.pixels))
  expect(read.palette).toEqual(original.palette)
  // Every map word in line 3, the priority bit clear (dobitmap's XOR with printz's attribute sets it).
  const at = readU32(again.bytes, 0xff1d6)
  const sizeAt = at + readU32(again.bytes, at + 4)
  for (let i = 0; i < 180; i++) {
    const w = (again.bytes[sizeAt + 4 + i * 2] << 8) | again.bytes[sizeAt + 5 + i * 2]
    expect(w >> 13).toBe(3)
  }
  // Back to the original, its room given back.
  const back = withTitleLettering(again, null).project
  expect(readU32(back.bytes, 0xff1d6)).toBe(0x5394e)
  expect(readTitleLettering(back)!.original).toBe(true)
  expect(Buffer.compare(back.bytes.subarray(0, p.bytes.length), p.bytes)).toBe(0)
})

it.skipIf(!existsSync(ROM))('takes a PNG of its own colours, and fits a title picture drawn in them again', () => {
  let p = open()
  // A title picture with a band in the lettering's reds (row 3).
  const pal = titlePicturePalette(p)!
  const shown = readTitlePicture(p)!
  // Bands of the lettering's seven reds, as the title test ROM had (Match Viewer, C0CE8629): only row 3 has them all.
  const pixels = shown.picture.pixels.map((c, i) => {
    const [x, y] = [i % 256, Math.floor(i / 256)]
    return y >= 120 && y < 168 && x >= 16 && x < 240 ? 49 + (Math.floor(x / 32) % 7) : c
  })
  p = withTitlePicture(p, titlePictureFromImage(p, toRgba(pixels, pal), 256, 224, pal))
  expect(readTitlePicture(p)!.picture.pixels.some((c) => c >= 48)).toBe(true)
  // "No NHL Hockey 94" in too, whose copy of the lettering's colours in the shield's row 3 must follow.
  p = applyHacks(p, { ...NO_HACKS, noTitleLettering: true })
  // A lettering in greens and blues, see-through elsewhere.
  const rgba = new Uint8Array(240 * 48 * 4)
  for (let y = 10; y < 38; y++) for (let x = 20; x < 220; x++) rgba.set(x < 120 ? [0, 200, 0, 255] : [0, 0, 220, 255], (y * 240 + x) * 4)
  const made = titleLetteringFromImage(rgba, 240, 48)
  expect(made.kept).toBe(2)
  const result = withTitleLettering(p, titleLetteringBytes(made.picture, made.palette))
  expect(result.refitted).toBe(true)
  const lettering = readTitleLettering(result.project)!
  expect(lettering.picture.pixels[0]).toBe(0)
  expect(colorRgb(lettering.palette[lettering.picture.pixels[20 * 240 + 30]])[1]).toBeGreaterThan(150)
  // The picture's band now in the new row 3's nearest colour, the rest as it was.
  const after = readTitlePicture(result.project)!
  expect(after.palette.slice(48)).toEqual(lettering.palette.slice(48))
  // The shield's row 3 copy follows.
  const shield = readU32(result.project.bytes, 0xff17e)
  const row3 = shield + readU32(result.project.bytes, shield) + 96
  for (let i = 1; i < 16; i++) expect((result.project.bytes[row3 + i * 2] << 8) | result.project.bytes[row3 + i * 2 + 1]).toBe(lettering.palette[48 + i])
  expect(() => titleLetteringFromImage(rgba, 256, 48)).toThrow()
})

it.skipIf(!existsSync(ROM))('keeps a lettering in a project file', () => {
  const p = open()
  const original = readTitleLettering(p)!
  const pixels = original.picture.pixels.map((c, i) => (i % 240 < 120 ? c : 0))
  const project = withTitleLettering(p, titleLetteringBytes({ ...original.picture, pixels }, original.palette)).project
  const text = saveProjectFile(project, open(), 'Work')
  expect(JSON.parse(text).screens.titleLettering).toBeDefined()
  const back = openProjectFile(open(), text).project
  expect(Array.from(titleLetteringSaved(back)!)).toEqual(Array.from(titleLetteringSaved(project)!))
  expect(Buffer.compare(Buffer.from(buildRom(back)), Buffer.from(buildRom(project)))).toBe(0)
})
