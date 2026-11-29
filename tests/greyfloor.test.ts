import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { readU16, readU32 } from '../src/core/bytes'
import { drawGenesisRink, importGenesisRink } from '../src/core/genesisrink'
import { pictureToImage } from '../src/core/graphics'
import { readGreyFloor, refreshGreyFloor, withGreyFloor } from '../src/core/greyfloor'
import { buildRom, openRom } from '../src/core/rom'

// The benches' floor in a rink colour (NHL 94), drawn by the game as sprites over the see-through floor (Match
// Viewer, 2026-11-29: the build 04763CAD passed in three games).

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const PLAY_AT = 180
const REVERSE_AT = 326
const TILES_AT = 472

// Every floor sprite's pixels, drawn where the game draws them, are on see-through pixels of the bench squares.
function checkOnFloor(rom: Uint8Array, at: number) {
  let pixels = 0
  for (const [view, list] of [
    ['play', PLAY_AT],
    ['reverse', REVERSE_AT],
  ] as const) {
    const { picture } = drawGenesisRink(rom, undefined, undefined, view)!
    const cols = view === 'play' ? [4, 5] : [42, 43]
    for (let s = 0; s < readU16(rom, at + list); s++) {
      const e = at + list + 2 + s * 12
      const [x, y, size, attr] = [readU16(rom, e), readU16(rom, e + 2), readU16(rom, e + 4) >> 8, readU16(rom, e + 6)]
      const [across, down] = [((size >> 2) & 3) + 1, (size & 3) + 1]
      expect([readU16(rom, e + 8), readU16(rom, e + 10)]).toEqual([across * 8, down * 8])
      for (let sx = 0; sx < across * 8; sx++) {
        for (let sy = 0; sy < down * 8; sy++) {
          const ux = attr & 0x800 ? across * 8 - 1 - sx : sx
          const t = (attr & 0x7ff) - 0x680 + (ux >> 3) * down + (sy >> 3)
          const b = rom[at + TILES_AT + 2 + t * 32 + (sy & 7) * 4 + ((ux & 7) >> 1)]
          if (!(ux & 1 ? b & 15 : b >> 4)) continue
          pixels++
          expect(picture.pixels[(y + sy) * picture.width + x + sx]).toBe(0)
          expect(cols).toContain((x + sx) >> 3)
        }
      }
    }
  }
  return pixels
}

it.skipIf(!existsSync(path('nhl94.bin')))("draws the benches' floor in a rink colour, and takes it out again", () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  expect(readGreyFloor(p)).toBeNull()
  // Rink colour 5 is $AAA in the original game, the light grey Match Viewer played.
  expect(p.rinkPalette[5]).toBe(0xaaa)
  const bytes = withGreyFloor(p.bytes, 5)
  expect(readGreyFloor({ ...p, bytes })).toBe(5)
  // The two hooks: setvideo's jsr Crowd_Noise and setupice's bsr.w setupTeamBlocksMap / move.w d4,(ExtraChars).w.
  const at = readU32(bytes, 0x15f02)
  expect(at & 1).toBe(0)
  expect(readU16(bytes, 0x15f00)).toBe(0x4eb9)
  expect([readU16(bytes, 0x16afa), readU32(bytes, 0x16afc), readU16(bytes, 0x16b00)]).toEqual([0x4eb9, at + 128, 0x4e71])
  // The code calls the game's own routines first.
  expect([readU16(bytes, at), readU32(bytes, at + 2)]).toEqual([0x4eb9, 0xf6ebe])
  expect([readU16(bytes, at + 128), readU32(bytes, at + 130)]).toEqual([0x4eb9, 0x16d18])
  // The original game's benches: 6 sprites a view, 20 tiles (the reverse rink's the play rink's, flipped).
  expect([readU16(bytes, at + PLAY_AT), readU16(bytes, at + REVERSE_AT), readU16(bytes, at + TILES_AT)]).toEqual([6, 6, 20 * 8 - 1])
  expect(checkOnFloor(bytes, at)).toBeGreaterThan(900)
  // Another colour, in place; then out: the ROM as it was, but for the room it had taken.
  const other = withGreyFloor(bytes, 20)
  expect(readU32(other, 0x15f02)).toBe(at)
  expect(readGreyFloor({ ...p, bytes: other })).toBe(20)
  expect(readU16(other, at + PLAY_AT + 2 + 6) >> 13).toBe(1)
  const out = withGreyFloor(bytes, null)
  expect(readGreyFloor({ ...p, bytes: out })).toBeNull()
  expect(Array.from(out.subarray(0x15f00, 0x15f06))).toEqual(Array.from(p.bytes.subarray(0x15f00, 0x15f06)))
  expect(Array.from(out.subarray(0x16afa, 0x16b02))).toEqual(Array.from(p.bytes.subarray(0x16afa, 0x16b02)))
  expect(() => withGreyFloor(bytes, 16)).toThrow()
  // A ROM from the first build, without the colour word: the colour read from the sprites and tiles.
  const first = bytes.slice()
  first[at + 178] = first[at + 179] = 0
  expect(readGreyFloor({ ...p, bytes: first })).toBe(5)
  expect(readGreyFloor({ ...p, bytes: (() => { const b = withGreyFloor(bytes, 20); b[at + 178] = b[at + 179] = 0; return b })() })).toBe(20)
})

// A bench painted after the floor went in: the ROM as built has the floor of the benches as they are then.
it.skipIf(!existsSync(path('nhl94.bin')))('follows the benches as they are when the ROM is built', () => {
  const p = openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const floored = withGreyFloor(p.bytes, 5)
  const d = drawGenesisRink(floored, p.teams[0].palette.slice(0, 16), p.teams[1].palette.slice(16, 32), 'play')!
  const palette = [...p.rinkPalette.slice(0, 32), ...d.palette.slice(32)]
  const px = d.picture.pixels.slice(0, 384 * 680)
  // The visitors' bench's open top (rows 30-31) drawn solid.
  for (let y = 240; y < 256; y++) for (let x = 32; x < 48; x++) px[y * 384 + x] = 5
  const painted = importGenesisRink(floored, 'play', { rgba: pictureToImage({ width: 384, height: 680, pixels: px }, palette), width: 384, height: 680 }, palette, true).rom
  const built = buildRom({ ...p, bytes: painted })
  const at = readU32(built, 0x15f02)
  checkOnFloor(built, at)
  // Both benches painted solid: no floor left to draw on the rink in play, the colour still known, the reverse
  // rink's as it was.
  const solid = d.picture.pixels.slice(0, 384 * 680)
  for (let y = 240; y < 472; y++) for (let x = 32; x < 48; x++) solid[y * 384 + x] = 5
  const allPainted = importGenesisRink(floored, 'play', { rgba: pictureToImage({ width: 384, height: 680, pixels: solid }, palette), width: 384, height: 680 }, palette, true).rom
  const rebuilt = buildRom({ ...p, bytes: allPainted })
  const at2 = readU32(rebuilt, 0x15f02)
  expect([readU16(rebuilt, at2 + PLAY_AT), readU16(rebuilt, at2 + REVERSE_AT)]).toEqual([0, 6])
  expect(readGreyFloor({ ...p, bytes: rebuilt })).toBe(5)
  checkOnFloor(rebuilt, at2)
  // Refreshing a ROM without the floor does nothing.
  const plain = p.bytes.slice()
  refreshGreyFloor(plain)
  expect(Buffer.compare(Buffer.from(plain), Buffer.from(p.bytes))).toBe(0)
})

it.skipIf(!existsSync(path('NHL95/NHL_95.bin')))("is not offered on NHL '95", () => {
  const p = openRom(new Uint8Array(readFileSync(path('NHL95/NHL_95.bin'))))
  expect(readGreyFloor(p)).toBeUndefined()
})
