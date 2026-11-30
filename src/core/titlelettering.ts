import { colorRgb } from './color'
import type { Picture } from './graphics'
import type { RomProject } from './rom'
import { claimSpace, releaseSpace } from './space'
import { keyLevels, levelKey, medianCut, nearest, readImage, toLevels, word } from './splash'
import { readTitlePicture, titlePictureFromImage, titlePicturePalette, withTitlePicture } from './titlepicture'

// The "NHL HOCKEY 94" lettering of NHL 94's title screen (TitleImg, $5394E), or a league's own in its place, sliding in
// as the original does (Match Viewer, 2026-11-29):
// - TitleScreen draws it with `movea.l #TitleImg,a0` ($FF1D4, the operand at $FF1D6) and dobitmap with d5 = 8: line 3
//   of the image's own four-line palette is copied to the screen's, so its 15 colours go at the palette's offset $60.
// - 30 x 6 cells at column 1, row $E (rows 14-19), on plane B inside the slide-in's line scroll (screen lines 0-177).
//   Each map word is in palette line 3 with the priority bit clear: dobitmap XORs each with printz's attribute, which
//   sets the priority (a cell with it set in the map would come out behind the picture). Colour 0 shows the picture.
// - Tiles: the picture's, the shield's 40, the NHLPA logo's 39, the lettering's and the credits' font (94) stay below
//   $500: even a picture with all 896 squares different leaves room for 180, all a lettering can have.
// - Palette row 3 is the lettering's: a title picture's squares drawn in it take its colours, so a picture that has some
//   is fitted again when the colours change. "No NHL Hockey 94" (version 2) keeps a copy of them in the shield's row 3,
//   kept in step here.

export const LETTERING_WIDTH = 240
export const LETTERING_HEIGHT = 48
const ACROSS = 30
const DOWN = 6
const COLOURS = 16
const ROW3 = 3 * COLOURS
const POINTER = 0xff1d4
const ORIGINAL = 0x5394e
const ORIGINAL_TILES = 151
const SHIELD = 0xff17c
const LINE3 = 3 << 13

const u16 = (rom: Uint8Array, at: number) => (rom[at] << 8) | rom[at + 1]
const u32 = (rom: Uint8Array, at: number) => ((rom[at] << 24) | (rom[at + 1] << 16) | (rom[at + 2] << 8) | rom[at + 3]) >>> 0
const put16 = (rom: Uint8Array, at: number, value: number) => rom.set([(value >> 8) & 0xff, value & 0xff], at)
const put32 = (rom: Uint8Array, at: number, value: number) => rom.set([(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff], at)

export class TitleLetteringError extends Error {}

// Where the lettering is, if the title code and the lettering are laid out as the original game's (NHL 94 only).
function found(project: Pick<RomProject, 'game' | 'bytes'>): { at: number; tiles: number; map: number[]; palette: number[] } | null {
  if (project.game.platform !== 'genesis' || project.game.edition === 95) return null
  const rom = project.bytes
  if (rom.length < POINTER + 6 || u16(rom, POINTER) !== 0x207c) return null
  const at = u32(rom, POINTER + 2)
  const image = at + 10 <= rom.length ? readImage(rom, at) : null
  if (!image || image.width !== ACROSS || image.height !== DOWN || image.tiles & 0x8000 || image.palette.length < 64) return null
  return { at, tiles: image.tiles, map: image.map, palette: image.palette }
}
const length = (rom: Uint8Array, at: number) => u32(rom, at + 4) + 4 + ACROSS * DOWN * 2

export interface TitleLettering {
  // 240 x 48, each pixel 48 + its colour (palette row 3), or 0 where the picture shows through.
  picture: Picture
  // 64 colours, row 3 the lettering's.
  palette: number[]
  original: boolean
}

export function readTitleLettering(project: Pick<RomProject, 'game' | 'bytes'>): TitleLettering | null {
  const f = found(project)
  if (!f) return null
  const rom = project.bytes
  const picture: Picture = { width: LETTERING_WIDTH, height: LETTERING_HEIGHT, pixels: new Uint8Array(LETTERING_WIDTH * LETTERING_HEIGHT) }
  f.map.forEach((entry, cell) => {
    const tile = entry & 0x7ff
    if (tile >= f.tiles) return
    const [left, top] = [(cell % ACROSS) * 8, Math.floor(cell / ACROSS) * 8]
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const [fx, fy] = [entry & 0x800 ? 7 - x : x, entry & 0x1000 ? 7 - y : y]
        const byte = rom[f.at + 10 + tile * 32 + fy * 4 + (fx >> 1)] ?? 0
        const colour = fx & 1 ? byte & 15 : byte >> 4
        if (colour) picture.pixels[(top + y) * LETTERING_WIDTH + left + x] = ROW3 + colour
      }
    }
  })
  const palette = new Array<number>(64).fill(0)
  for (let i = 1; i < COLOURS; i++) palette[ROW3 + i] = f.palette[ROW3 + i]
  return { picture, palette, original: f.at === ORIGINAL && f.tiles === ORIGINAL_TILES }
}

// The lettering's bytes (TitleImg's layout) from a picture as readTitleLettering gives it (pixels 0 or 49-63) and its
// row 3's colours: each 8 x 8 square once, turned or not.
export function titleLetteringBytes(picture: Picture, palette: number[]): Uint8Array {
  if (picture.width !== LETTERING_WIDTH || picture.height !== LETTERING_HEIGHT) throw new TitleLetteringError(`The lettering is ${LETTERING_WIDTH} by ${LETTERING_HEIGHT} pixels.`)
  const known = new Map<string, number>()
  const tiles: Uint8Array[] = []
  const map = Array.from({ length: ACROSS * DOWN }, (_, cell) => {
    const [cx, cy] = [(cell % ACROSS) * 8, Math.floor(cell / ACROSS) * 8]
    const tile = new Uint8Array(64)
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) tile[y * 8 + x] = picture.pixels[(cy + y) * LETTERING_WIDTH + cx + x] & 15
    for (const [h, v] of [
      [false, false],
      [true, false],
      [false, true],
      [true, true],
    ] as const) {
      const turned = Array.from({ length: 64 }, (_, i) => tile[(v ? 7 - (i >> 3) : i >> 3) * 8 + (h ? 7 - (i & 7) : i & 7)]).join(',')
      const index = known.get(turned)
      if (index !== undefined) return LINE3 | (v ? 0x1000 : 0) | (h ? 0x800 : 0) | index
    }
    known.set(tile.join(','), tiles.length)
    tiles.push(tile)
    return LINE3 | (tiles.length - 1)
  })
  const paletteAt = 10 + tiles.length * 32
  const sizeAt = paletteAt + 128
  const bytes = new Uint8Array(sizeAt + 4 + map.length * 2)
  put32(bytes, 0, paletteAt)
  put32(bytes, 4, sizeAt)
  put16(bytes, 8, tiles.length)
  tiles.forEach((tile, t) => {
    for (let i = 0; i < 64; i++) bytes[10 + t * 32 + (i >> 1)] |= i & 1 ? tile[i] : tile[i] << 4
  })
  for (let i = 1; i < COLOURS; i++) put16(bytes, paletteAt + (ROW3 + i) * 2, palette[ROW3 + i] ?? 0)
  put16(bytes, sizeAt, ACROSS)
  put16(bytes, sizeAt + 2, DOWN)
  map.forEach((entry, i) => put16(bytes, sizeAt + 4 + i * 2, entry))
  return bytes
}

// A picture 240 x 48 (a PNG) as a lettering: see-through pixels (alpha under half) show the title picture, the others
// are cut to at most 15 colours of its own.
export function titleLetteringFromImage(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): { picture: Picture; palette: number[]; colours: number; kept: number } {
  if (width !== LETTERING_WIDTH || height !== LETTERING_HEIGHT) {
    throw new TitleLetteringError(`The lettering must be ${LETTERING_WIDTH} by ${LETTERING_HEIGHT} pixels, as Export as PNG saves it; this one is ${width} by ${height}.`)
  }
  const keys = new Int16Array(width * height).fill(-1)
  const counts = new Map<number, number>()
  for (let i = 0; i < width * height; i++) {
    if (rgba[i * 4 + 3] < 128) continue
    const key = levelKey(toLevels([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]))
    keys[i] = key
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const chosen = counts.size > COLOURS - 1 ? medianCut(counts, COLOURS - 1) : [...counts.keys()]
  const colourOf = new Map([...counts.keys()].map((key) => [key, nearest(key, chosen) + 1]))
  const picture: Picture = { width, height, pixels: Uint8Array.from(keys, (key) => (key < 0 ? 0 : ROW3 + colourOf.get(key)!)) }
  const palette = new Array<number>(64).fill(0)
  chosen.forEach((key, n) => (palette[ROW3 + n + 1] = word(keyLevels(key))))
  return { picture, palette, colours: counts.size, kept: chosen.length }
}

// The shield's palette row 3, where "No NHL Hockey 94" (version 2) keeps a copy of the lettering's.
function shieldRow3(rom: Uint8Array): number | null {
  if (rom.length < SHIELD + 6 || u16(rom, SHIELD) !== 0x207c) return null
  const image = u32(rom, SHIELD + 2)
  return image + 8 <= rom.length ? image + u32(rom, image) + 96 : null
}

// The project with the lettering given as its bytes (titleLetteringBytes, or a project file's), or the original's
// (null). A title picture drawing in row 3 is fitted again to the new colours (`refitted`), unless `refit` is false (a
// project file, whose picture was saved fitted to its lettering).
export function withTitleLettering(project: RomProject, bytes: Uint8Array | null, refit = true): { project: RomProject; refitted: boolean } {
  const f = found(project)
  if (!f) throw new TitleLetteringError("This ROM's title screen is not as the original game has it, so its lettering cannot be changed.")
  const before = readTitlePicture(project)
  const oldRow3 = f.palette.slice(ROW3, ROW3 + COLOURS)
  let next: Uint8Array = project.bytes.slice()
  let at = ORIGINAL
  if (bytes === null) {
    const original = readImage(next, ORIGINAL)
    if (!original || original.tiles !== ORIGINAL_TILES || original.width !== ACROSS || original.height !== DOWN) {
      throw new TitleLetteringError("The original game's lettering is no longer in this ROM, so it cannot be put back.")
    }
    if (f.at !== ORIGINAL) releaseSpace(next, [{ start: f.at, end: f.at + length(next, f.at) }])
  } else if (f.at !== ORIGINAL && length(next, f.at) >= bytes.length) {
    at = f.at
    next.set(bytes, at)
  } else {
    if (f.at !== ORIGINAL) releaseSpace(next, [{ start: f.at, end: f.at + length(next, f.at) }])
    const claimed = claimSpace(next, bytes.length)
    if (!claimed) throw new TitleLetteringError('There is no room left in this ROM for the lettering.')
    next = claimed.rom
    at = claimed.at
    next.set(bytes, at)
  }
  put32(next, POINTER + 2, at)
  let out: RomProject = { ...project, bytes: next }
  const newRow3 = found(out)!.palette.slice(ROW3, ROW3 + COLOURS)
  // The shield's copy, where "No NHL Hockey 94" put one.
  const shield = shieldRow3(next)
  if (shield !== null && oldRow3.every((w, i) => i === 0 || u16(next, shield + i * 2) === w)) newRow3.forEach((w, i) => i > 0 && put16(next, shield + i * 2, w))
  // The title picture's squares in row 3, in the colours they had.
  let refitted = false
  if (refit && before && !before.original && before.picture.pixels.some((c) => c >= ROW3) && newRow3.some((w, i) => i > 0 && w !== oldRow3[i])) {
    const rgba = new Uint8Array(before.picture.width * before.picture.height * 4)
    before.picture.pixels.forEach((c, i) => rgba.set([...colorRgb(before.palette[c]), 255], i * 4))
    out = withTitlePicture(out, titlePictureFromImage(out, rgba, before.picture.width, before.picture.height, titlePicturePalette(out)!))
    refitted = true
  }
  return { project: out, refitted }
}

// The league's own lettering, as its bytes, for a project file; null for the original's.
export function titleLetteringSaved(project: Pick<RomProject, 'game' | 'bytes'>): Uint8Array | null {
  const f = found(project)
  if (!f || f.at === ORIGINAL) return null
  return project.bytes.slice(f.at, f.at + length(project.bytes, f.at))
}
