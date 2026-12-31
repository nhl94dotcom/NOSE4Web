import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { pictureToImage } from '../src/core/graphics'
import { buildRom, openRom } from '../src/core/rom'
import { colorRgb } from '../src/core/color'
import { readTitlePicture, titleLogoAt, titlePictureColours, titlePictureBytes, titlePictureFromImage, titlePicturePalette, titlePictureWithLogo, withOriginalTitlePicture, withTitlePicture, withTitlePictureBytes } from '../src/core/titlepicture'

// The Genesis title screen's picture (titlepicture.ts), NHL 94 and NHL '95.

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const readU32 = (b: Uint8Array, at: number) => ((b[at] << 24) | (b[at + 1] << 16) | (b[at + 2] << 8) | b[at + 3]) >>> 0

for (const [name, pointers, original] of [
  ['nhl94.bin', [0xff10c, 0xff13e], 0x4e45c],
  ['NHL95/NHL_95.bin', [0xa1374, 0xa13a6], 0x18daa8],
] as const) {
  describe.skipIf(!existsSync(path(name)))(`the title screen picture on ${name}`, () => {
    it('reads the original, puts its own export back looking the same, and puts the original back byte for byte', () => {
      const project = openRom(new Uint8Array(readFileSync(path(name))))
      const title = readTitlePicture(project)!
      expect(title.original).toBe(true)
      expect([title.picture.width, title.picture.height]).toEqual([256, 224])
      const rgba = pictureToImage(title.picture, title.palette)
      const made = titlePictureFromImage(project, rgba, 256, 224, titlePicturePalette(project)!)
      const on = withTitlePicture(project, made)
      // Both pointers to the new picture, in free room.
      const at = readU32(on.bytes, pointers[0] + 2)
      expect(readU32(on.bytes, pointers[1] + 2)).toBe(at)
      expect(at).not.toBe(original)
      const again = readTitlePicture(openRom(buildRom(on)))!
      expect(again.original).toBe(false)
      // Every pixel the same colour as the original's.
      const after = pictureToImage(again.picture, again.palette)
      let differ = 0
      for (let i = 0; i < 256 * 224; i++) if (after[i * 4] !== rgba[i * 4] || after[i * 4 + 1] !== rgba[i * 4 + 1] || after[i * 4 + 2] !== rgba[i * 4 + 2]) differ++
      expect(differ).toBe(0)
      // Row 3 and row 1's fixed colours stay the ROM's.
      const fixed = titlePicturePalette(project)!
      expect(again.palette.slice(48, 64)).toEqual(fixed.slice(48, 64))
      expect(again.palette[17]).toBe(fixed[17])
      expect(again.palette[29]).toBe(fixed[29])
      // Its bytes for a project file go back in the same.
      const bytes = titlePictureBytes(on)!
      expect(titlePictureBytes(withTitlePictureBytes(project, bytes))).toEqual(bytes)
      const back = withOriginalTitlePicture(on)
      expect(Buffer.compare(Buffer.from(back.bytes.subarray(0, project.bytes.length)), Buffer.from(project.bytes))).toBe(0)
      expect(readTitlePicture(back)!.original).toBe(true)
    })

    it('fits a photo-like picture of any size, setting only the colours there are for it', () => {
      const project = openRom(new Uint8Array(readFileSync(path(name))))
      const [w, h] = [640, 360]
      const rgba = new Uint8ClampedArray(w * h * 4)
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba.set([(x * 255) / w, (y * 255) / h, ((x ^ y) & 255), 255], (y * w + x) * 4)
      const fixed = titlePicturePalette(project)!
      const made = titlePictureFromImage(project, rgba, w, h, fixed)
      expect(made.colours).toBeGreaterThan(titlePictureColours(project))
      expect(made.palette[0]).toBe(0)
      // Rows 0 and 2 are the picture's (15 each) and so is some of row 1, whose 1 and 13 stay the ROM's, as row 3 does.
      const set = made.palette.slice(16, 32).filter((colour, i) => colour !== fixed[16 + i])
      expect(set.length).toBeGreaterThan(0)
      expect(set.length).toBeLessThanOrEqual(titlePictureColours(project) - 30)
      expect([made.palette[17], made.palette[29]]).toEqual([fixed[17], fixed[29]])
      expect(made.palette.slice(48, 64)).toEqual(fixed.slice(48, 64))
      const title = readTitlePicture(withTitlePicture(project, made))!
      expect(title.original).toBe(false)
    })
  })
}

// Many league ROMs print the credits in row 1's colours 14 and 15 (their colour table at $FF210 is 0EF0): a picture
// keeps 14 as the ROM has it there, as it does the original's 1 and 13 (found 2026-12-13: 14 was the picture's).
it.skipIf(!existsSync(path('nhl94.bin')))('keeps the colours the credits use', () => {
  const project = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const [w, h] = [320, 240]
  const rgba = new Uint8ClampedArray(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rgba.set([(x * 255) / w, (y * 255) / h, (x ^ y) & 255, 255], (y * w + x) * 4)
  const fixed = titlePicturePalette(project)!
  expect(titlePictureFromImage(project, rgba, w, h, fixed).palette[16 + 14]).not.toBe(fixed[16 + 14])
  const bytes = project.bytes.slice()
  bytes.set([0x0e, 0xf0], 0xff210)
  const league = { ...project, bytes }
  expect(titlePictureColours(league)).toBe(titlePictureColours(project) - 1)
  const made = titlePictureFromImage(league, rgba, w, h, fixed)
  expect([made.palette[16 + 14], made.palette[16 + 15]]).toEqual([fixed[16 + 14], fixed[16 + 15]])
})

// A logo painted into the picture where the shield is: its solid pixels in a colour near its own, its see-through ones
// the picture as it was; one too large refused (a league's request, 2026-11-30).
it.skipIf(!existsSync(path('nhl94.bin')))('paints a logo into the title picture', () => {
  const project = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const before = readTitlePicture(project)!
  // 40 x 40: a yellow square with a see-through hole in the middle.
  const [w, h] = [40, 40]
  const rgba = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (x < 10 || x >= 30 || y < 10 || y >= 30) rgba.set([255, 255, 0, 255], (y * w + x) * 4)
  const { x: lx, y: ly } = titleLogoAt('shield', w)
  expect([lx, ly]).toEqual([12, 8])
  const after = readTitlePicture(withTitlePicture(project, titlePictureWithLogo(project, { rgba, width: w, height: h }, 'shield')))!
  const rgb = (t: typeof after, x: number, y: number) => colorRgb(t.palette[t.picture.pixels[y * 256 + x]])
  const [r, g, b] = rgb(after, lx + 2, ly + 2)
  expect(r).toBeGreaterThan(180)
  expect(g).toBeGreaterThan(180)
  expect(b).toBeLessThan(80)
  // The hole shows the picture (as near as the fitted colours give it).
  const [was, now] = [rgb(before, lx + 20, ly + 20), rgb(after, lx + 20, ly + 20)]
  expect(was.reduce((s, v, i) => s + Math.abs(v - now[i]), 0)).toBeLessThan(120)
  expect(() => titlePictureWithLogo(project, { rgba: new Uint8Array(250 * 10 * 4), width: 250, height: 10 }, 'centre')).toThrow(/at most 240 by 176/)
})

it.skipIf(!existsSync(path('NHL94.smc')))('is not offered on the SNES', () => {
  expect(readTitlePicture(openRom(new Uint8Array(readFileSync(path('NHL94.smc')))))).toBeNull()
})
