// The Genesis game's Stanley Cup screen (PlayoffScreen, the playoff tree, shown in every round): its background, and
// the cup in the middle of the tree, each the original's or the league's own.
//
// The background is EASportsBGMap ($54E24), the Game Setup background's format (menupicture.ts) with its tiles packed.
// Seven places draw it ($870E, $9C52, $9C84, $173D8, $FB0EA, $FC99C, $FCD4C: the matchup screen and others), so a
// picture of the league's own goes in free room with only the Stanley Cup screen's pointer ($173D8) changed. How many
// tiles it can have is playofftree.ts's (661 in retail; the 30-team ROMs' banners leave 502).
//
// Its colours, from the code and as Match Viewer measured them in retail:
// - The screen loads the picture's palette rows 0 and 1 (d5 = 3), then moves them: row 0 to row 3 of the console's,
//   row 1 to its row 2 (it stays in row 1 too), and the cup's 16 colours to row 0.
// - The background draws in row 0 only. "Press [ or ] to page" draws with its colours 1 and 2. So a picture has
//   colours 3 to 15, and 1 and 2 as they are.
// - The team banners, the small font and the arrows draw with row 1, and the banner of the team being played as blinks
//   in its copy, row 2. So all of row 1 is kept. (rom.ts keeps its colour 11 with the arena's.)
// - Colour 0 of the console's row 0 is the backdrop, so what is see-through in the background shows the cup's colour
//   0, not the picture's. It is there for a picture to use; and a new cup keeps it, so the background does not change.
//
// The cup is StanleyCupSprite ($F3098): the palette's and the frame list's offsets, 144 tiles, not packed. Only this
// screen draws it: PlayoffScreen loads its palette and tiles ($173F6), and DrawPlayoffSprite, which only PlayoffScreen
// calls, its frame 1 ($FED32): ten sprites, 64 x 144 pixels. The splash screen's first picture is right after it, read
// by an address of its own ($FEDD4), so a new cup goes in free room too, and the original's bytes are left as they are.

import type { Picture } from './graphics'
import { writeGraphics } from './graphics'
import { isGenesis94 } from './games'
import { unpackTiles } from './genesisunpack'
import { merged, packed, shared, type Tile } from './menupicture'
import { CUP_TILES, ownTreeBackground, sharedBackground, treeBackgroundRoom, TREE_BACKGROUND_AT, treeCodeInPlace, TREE_CUP_AT } from './playofftree'
import type { RomProject } from './rom'
import { claimSpace, releaseSpace } from './space'
import { fitted, keyLevels, levelKey, medianCut, nearest, readImage, SPLASH_HEIGHT, SPLASH_WIDTH, toLevels, word, type Rgb } from './splash'

const ORIGINAL_CUP = 0xf3098
export const CUP_WIDTH = 64
export const CUP_HEIGHT = 144
export const CUP_COLOURS = 15
const ACROSS = 40
const DOWN = 28
const CELLS = ACROSS * DOWN
const COLOURS = 16
const TILE = 32
// The picture's colours in row 0 that stay as they are, and those it may set.
const TEXT = [1, 2]
const FREE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
export const CUP_BACKGROUND_COLOURS = FREE.length
// The index see-through pixels are drawn with, after the palette's four rows: the cup's colour 0.
const BACKDROP = 4 * COLOURS
// The palette row each row a map may name is from, as the screen moves them (the cells are drawn with row 3 flipped in).
const ROW_OF = [0, 1, 1]

const u16 = (rom: Uint8Array, at: number) => (rom[at] << 8) | rom[at + 1]
const u32 = (rom: Uint8Array, at: number) => ((rom[at] << 24) | (rom[at + 1] << 16) | (rom[at + 2] << 8) | rom[at + 3]) >>> 0
const put16 = (rom: Uint8Array, at: number, value: number) => rom.set([(value >> 8) & 0xff, value & 0xff], at)
const put32 = (rom: Uint8Array, at: number, value: number) => rom.set([(value >>> 24) & 0xff, (value >>> 16) & 0xff, (value >>> 8) & 0xff, value & 0xff], at)
const wordKey = (w: number) => levelKey([(w >> 1) & 7, (w >> 5) & 7, (w >> 9) & 7])
const NOT_AS_EXPECTED = "This ROM's Stanley Cup screen is not as the original game has it"

// ---------------------------------------------------------------- the cup

interface CupBlock {
  at: number
  // Its 16 colours, where they are, and where its ten sprites' tiles are in the picture: each tile's left and top.
  palette: number[]
  paletteAt: number
  places: { left: number; top: number }[]
  length: number
}

// The cup at `at`, or null where it is not laid out as the original's: 144 tiles, each in one place of 64 x 144 pixels.
function cupBlock(rom: Uint8Array, at: number): CupBlock | null {
  if (at + 10 + CUP_TILES * TILE > rom.length || u16(rom, at + 8) !== CUP_TILES) return null
  const paletteAt = at + u32(rom, at)
  const frames = at + u32(rom, at + 4)
  if (paletteAt + COLOURS * 2 > rom.length || frames + 6 > rom.length) return null
  const [from, to] = [frames + u16(rom, frames + 2), frames + u16(rom, frames + 4)]
  if (to <= from || to > rom.length || (to - from) % 8 !== 0) return null
  const places: { left: number; top: number }[] = []
  const taken = new Set<number>()
  for (let piece = from; piece < to; piece += 8) {
    const [x, y, first, attributes] = [u16(rom, piece), u16(rom, piece + 2), u16(rom, piece + 4), u16(rom, piece + 6)]
    const [wide, high] = [((attributes >> 2) & 3) + 1, (attributes & 3) + 1]
    // Drawn plainly, in row 0.
    if ((attributes & 0x7800) !== 0 || x % 8 !== 0 || y % 8 !== 0 || x + wide * 8 > CUP_WIDTH || y + high * 8 > CUP_HEIGHT) return null
    // A sprite's tiles run down its columns.
    for (let column = 0; column < wide; column++) {
      for (let row = 0; row < high; row++) {
        const tile = first + column * high + row
        const place = { left: x + column * 8, top: y + row * 8 }
        if (tile >= CUP_TILES || places[tile] || taken.has(place.top * CUP_WIDTH + place.left)) return null
        taken.add(place.top * CUP_WIDTH + place.left)
        places[tile] = place
      }
    }
  }
  if (taken.size !== CUP_TILES) return null
  const palette = Array.from({ length: COLOURS }, (_, i) => u16(rom, paletteAt + i * 2))
  return { at, palette, paletteAt, places, length: Math.max(to, paletteAt + COLOURS * 2, at + 10 + CUP_TILES * TILE) - at }
}

function cup(rom: Uint8Array): CupBlock | null {
  if (!treeCodeInPlace(rom)) return null
  const at = u32(rom, TREE_CUP_AT[0])
  return TREE_CUP_AT.every((operand) => u32(rom, operand) === at) ? cupBlock(rom, at) : null
}

export interface CupPicture {
  picture: Picture
  palette: number[]
  original: boolean
}

// The cup as it is in this ROM, or null where the code or the cup is not as the original game has them.
export function readCup(rom: Uint8Array): CupPicture | null {
  const block = cup(rom)
  if (!block) return null
  const picture: Picture = { width: CUP_WIDTH, height: CUP_HEIGHT, pixels: new Uint8Array(CUP_WIDTH * CUP_HEIGHT) }
  block.places.forEach(({ left, top }, tile) => {
    for (let i = 0; i < 64; i++) {
      const byte = rom[block.at + 10 + tile * TILE + (i >> 1)]
      picture.pixels[(top + (i >> 3)) * CUP_WIDTH + left + (i & 7)] = i & 1 ? byte & 15 : byte >> 4
    }
  })
  return { picture, palette: block.palette, original: block.at === ORIGINAL_CUP }
}

export interface CupImage {
  // 64 x 144 colour indices, 0 see-through, and colours 1 to 15 (0 is the ROM's to keep).
  pixels: Uint8Array
  palette: number[]
  // How many colours the picture had in the console's levels, and how many it was given.
  colours: number
  kept: number
}

// The picture made for the cup: fitted inside 64 x 144 pixels, see-through round it and where it is see-through
// itself, in up to 15 colours.
export function cupFromImage(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number): CupImage {
  const scale = Math.min(CUP_WIDTH / width, CUP_HEIGHT / height)
  const w = Math.max(1, Math.round(width * scale))
  const h = Math.max(1, Math.round(height * scale))
  const left = Math.floor((CUP_WIDTH - w) / 2)
  // It stands at the bottom, as the original's does.
  const top = CUP_HEIGHT - h
  const keys = new Int32Array(CUP_WIDTH * CUP_HEIGHT).fill(-1)
  const SAMPLES = 3
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const sum = [0, 0, 0]
      let seen = 0
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const ix = Math.min(width - 1, Math.floor(((x + (sx + 0.5) / SAMPLES) * width) / w))
          const iy = Math.min(height - 1, Math.floor(((y + (sy + 0.5) / SAMPLES) * height) / h))
          const p = (iy * width + ix) * 4
          for (let c = 0; c < 3; c++) sum[c] += rgba[p + c] * rgba[p + 3]
          seen += rgba[p + 3]
        }
      }
      // Half see-through or more is see-through; the rest is its colour, not mixed with anything behind it.
      if (seen >= (SAMPLES * SAMPLES * 255) / 2) keys[(top + y) * CUP_WIDTH + left + x] = levelKey(toLevels(sum.map((v) => v / seen) as Rgb))
    }
  }
  const counts = new Map<number, number>()
  for (const key of keys) if (key >= 0) counts.set(key, (counts.get(key) ?? 0) + 1)
  if (counts.size === 0) throw new Error('The picture is see-through all over, so there would be no cup.')
  const chosen = [...new Set(counts.size > CUP_COLOURS ? medianCut(counts, CUP_COLOURS) : counts.keys())]
  const palette = new Array<number>(COLOURS).fill(0)
  chosen.forEach((key, i) => (palette[i + 1] = word(keyLevels(key))))
  return { pixels: Uint8Array.from(keys, (key) => (key < 0 ? 0 : nearest(key, chosen) + 1)), palette, colours: counts.size, kept: chosen.length }
}

// The project with the cup showing `made`, its layout and its colour 0 as the ROM's cup has them.
export function withCup(project: RomProject, made: CupImage): RomProject {
  const block = cup(project.bytes)
  if (!block) throw new Error(`${NOT_AS_EXPECTED}, so its cup cannot be changed.`)
  const bytes = project.bytes.slice(block.at, block.at + block.length)
  for (let i = 1; i < COLOURS; i++) put16(bytes, block.paletteAt - block.at + i * 2, made.palette[i])
  block.places.forEach(({ left, top }, tile) => {
    const pixels = new Uint8Array(64)
    for (let i = 0; i < 64; i++) pixels[i] = made.pixels[(top + (i >> 3)) * CUP_WIDTH + left + (i & 7)]
    bytes.set(packed(pixels), 10 + tile * TILE)
  })
  return withCupBytes(project, bytes)
}

// The cup of the league's own, as its bytes, for a project file; null for the original's.
export function cupBytes(rom: Uint8Array): Uint8Array | null {
  const block = cup(rom)
  return !block || block.at === ORIGINAL_CUP ? null : rom.slice(block.at, block.at + block.length)
}

// The project with the cup given as its bytes: in the room of one of the league's own already there, else in free room.
export function withCupBytes(project: RomProject, bytes: Uint8Array): RomProject {
  const old = cup(project.bytes)
  if (!old) throw new Error(`${NOT_AS_EXPECTED}, so its cup cannot be changed.`)
  if (cupBlock(bytes, 0)?.length !== bytes.length) throw new Error('The saved cup cannot be read.')
  const put = putBlock(project.bytes, bytes, old.at === ORIGINAL_CUP ? null : old, 'cup')
  for (const operand of TREE_CUP_AT) put32(put.rom, operand, put.at)
  return { ...project, bytes: put.rom }
}

// The project with the original game's cup back, where it is still in the ROM, and the league's one's room given back.
export function withOriginalCup(project: RomProject): RomProject {
  const block = cup(project.bytes)
  if (!block || !cupBlock(project.bytes, ORIGINAL_CUP)) throw new Error("The original game's cup is no longer in this ROM, so it cannot be put back.")
  const next = project.bytes.slice()
  if (block.at !== ORIGINAL_CUP) releaseSpace(next, [{ start: block.at, end: block.at + block.length }])
  for (const operand of TREE_CUP_AT) put32(next, operand, ORIGINAL_CUP)
  return { ...project, bytes: next }
}

// A copy of the ROM with a block put where the old one is, if it fits there, else in free room, the old one's given back.
function putBlock(rom: Uint8Array, bytes: Uint8Array, old: { at: number; length: number } | null, what: string): { rom: Uint8Array; at: number } {
  const next = rom.slice()
  if (old && old.length >= bytes.length) {
    next.set(bytes, old.at)
    return { rom: next, at: old.at }
  }
  if (old) releaseSpace(next, [{ start: old.at, end: old.at + old.length }])
  const claimed = claimSpace(next, bytes.length)
  if (!claimed) throw new Error(`There is no room left in this ROM for the ${what}.`)
  claimed.rom.set(bytes, claimed.at)
  return claimed
}

// --------------------------------------------------------- the background

interface BackgroundBlock {
  at: number
  tiles: Uint8Array
  palette: number[]
  map: number[]
  length: number
}

function backgroundBlock(rom: Uint8Array, at: number): BackgroundBlock | null {
  if (at + 10 > rom.length) return null
  const found = readImage(rom, at)
  if (!found || found.width !== ACROSS || found.height !== DOWN) return null
  const unpacked = unpackTiles(rom, at + 8)
  if (!unpacked) return null
  const length = Math.max(unpacked.end - at, u32(rom, at) + 128, u32(rom, at + 4) + 4 + CELLS * 2)
  return { at, tiles: unpacked.tiles, palette: found.palette, map: found.map, length }
}

const background = (rom: Uint8Array): BackgroundBlock | null => (treeCodeInPlace(rom) ? backgroundBlock(rom, u32(rom, TREE_BACKGROUND_AT)) : null)

// The tiles a background may have in this project, its in-game banners counted as they are drawn now.
export function cupBackgroundRoom(project: RomProject): number | null {
  if (Object.keys(project.graphics.gameBanners).length === 0) return treeBackgroundRoom(project.bytes)
  const rom = project.bytes.slice()
  try {
    writeGraphics(rom, project.game, project.graphics)
  } catch {
    // Banners that do not fit are refused where they are made; the ROM's own are counted.
    return treeBackgroundRoom(project.bytes)
  }
  return treeBackgroundRoom(rom)
}

export interface CupBackground {
  // As the screen shows it: the palette's 64 colours, then the backdrop, the cup's colour 0.
  picture: Picture
  palette: number[]
  // Whether it is the one the other screens have.
  original: boolean
  tiles: number
  room: number
}

// The background as it is in this ROM, or null where the screen is not as the original game has it.
export function readCupBackground(project: RomProject): CupBackground | null {
  if (!isGenesis94(project.game)) return null
  const rom = project.bytes
  const found = background(rom)
  const trophy = cup(rom)
  const room = cupBackgroundRoom(project)
  if (!found || !trophy || room === null || sharedBackground(rom) === null) return null
  const picture: Picture = { width: SPLASH_WIDTH, height: SPLASH_HEIGHT, pixels: new Uint8Array(SPLASH_WIDTH * SPLASH_HEIGHT).fill(BACKDROP) }
  const tiles = found.tiles.length / TILE
  found.map.forEach((entry, cell) => {
    const tile = entry & 0x7ff
    const row = ROW_OF[(entry >> 13) & 3]
    if (tile >= tiles || row === undefined) return
    const left = (cell % ACROSS) * 8
    const top = Math.floor(cell / ACROSS) * 8
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const fx = entry & 0x800 ? 7 - x : x
        const fy = entry & 0x1000 ? 7 - y : y
        const byte = found.tiles[tile * TILE + fy * 4 + (fx >> 1)]
        const colour = fx & 1 ? byte & 15 : byte >> 4
        if (colour !== 0) picture.pixels[(top + y) * SPLASH_WIDTH + left + x] = row * COLOURS + colour
      }
    }
  })
  return { picture, palette: [...found.palette, trophy.palette[0]], original: ownTreeBackground(rom) === null, tiles, room }
}

export interface CupBackgroundImage {
  palette: number[]
  map: number[]
  tiles: Uint8Array[]
  // How many colours the picture had in the console's levels, how many it was given, and how many tiles before any
  // were merged to fit.
  colours: number
  kept: number
  distinct: number
}

// The picture made for the background: fitted inside the screen, its colours cut to the 13 free ones, with the page
// text's two and the backdrop there to use as they are, and, where more different tiles come out than `room`, the most
// alike merged. `fixed` is the background's palette as readCupBackground gives it, the backdrop last.
export function cupBackgroundFromImage(rgba: Uint8Array | Uint8ClampedArray, width: number, height: number, fixed: number[], room: number): CupBackgroundImage {
  const backdrop = wordKey(fixed[BACKDROP])
  // What is see-through in the picture shows the backdrop.
  const behind = keyLevels(backdrop).map((level) => (level * 255) / 7)
  const solid = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < solid.length; i += 4) {
    const alpha = rgba[i + 3] / 255
    for (let c = 0; c < 3; c++) solid[i + c] = rgba[i + c] * alpha + behind[c] * (1 - alpha)
    solid[i + 3] = 255
  }
  const keys = fitted(solid, width, height)
  const there = [backdrop, ...TEXT.map((i) => wordKey(fixed[i]))]
  const counts = new Map<number, number>()
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1)
  // Colours that are there already need no room of their own.
  const rest = new Map([...counts].filter(([key]) => !there.includes(key)))
  const chosen = [...new Set(rest.size > FREE.length ? medianCut(rest, FREE.length) : rest.keys())].filter((key) => !there.includes(key))
  // The row as the screen has it: the backdrop, the text's two, then the picture's own.
  const row = new Array<number>(COLOURS).fill(-1)
  there.forEach((key, i) => (row[i] = key))
  chosen.forEach((key, i) => (row[FREE[i]] = key))
  const set = row.filter((key) => key >= 0)
  const index = new Map([...counts.keys()].map((key) => [key, nearest(key, set)]))

  const cells = Array.from({ length: CELLS }, (_, cell) => {
    const tile: Tile = new Uint8Array(64)
    const left = (cell % ACROSS) * 8
    const top = Math.floor(cell / ACROSS) * 8
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) tile[y * 8 + x] = index.get(keys[(top + y) * SPLASH_WIDTH + left + x])!
    return { row: 0, tile }
  })
  let made = shared(cells)
  const distinct = made.tiles.length
  if (distinct > room) made = shared(merged(cells, [row], room))

  // Row 0's colours 0 to 2, and the other rows, stay the ROM's.
  const palette = fixed.slice(0, BACKDROP)
  for (const i of FREE) palette[i] = row[i] >= 0 ? word(keyLevels(row[i])) : 0
  return { palette, map: made.map, tiles: made.tiles.map(packed), colours: counts.size, kept: new Set([...index.values()].map((i) => set[i])).size, distinct }
}

// A background as its bytes. With `length`, the palette and the map go at the end of that much room, so that all of it
// is known as the picture's when it is replaced again or given back.
function backgroundBytes(tiles: Uint8Array, palette: number[], map: number[], length = 0): Uint8Array {
  const least = 10 + tiles.length + 128 + 4 + CELLS * 2
  const bytes = new Uint8Array(Math.max(least, length))
  const sizeAt = bytes.length - CELLS * 2 - 4
  const paletteAt = sizeAt - 128
  put32(bytes, 0, paletteAt)
  put32(bytes, 4, sizeAt)
  put16(bytes, 8, tiles.length / TILE)
  bytes.set(tiles, 10)
  palette.slice(0, 64).forEach((colour, i) => put16(bytes, paletteAt + i * 2, colour))
  put16(bytes, sizeAt, ACROSS)
  put16(bytes, sizeAt + 2, DOWN)
  map.forEach((entry, i) => put16(bytes, sizeAt + 4 + i * 2, entry))
  return bytes
}

// The project with the Stanley Cup screen's background showing `made`.
export function withCupBackground(project: RomProject, made: CupBackgroundImage): RomProject {
  const tiles = new Uint8Array(made.tiles.length * TILE)
  made.tiles.forEach((tile, i) => tiles.set(tile, i * TILE))
  return withCupBackgroundBytes(project, backgroundBytes(tiles, made.palette, made.map))
}

// The background of the league's own, as its bytes, for a project file; null for the one the other screens have.
export function cupBackgroundBytes(rom: Uint8Array): Uint8Array | null {
  const found = ownTreeBackground(rom) === null ? null : background(rom)
  return found && backgroundBytes(found.tiles, found.palette, found.map)
}

// The project with the background given as its bytes. Its palette's row 1 is the banners', font's and arrows', so it
// is this ROM's: the one its background has now.
export function withCupBackgroundBytes(project: RomProject, bytes: Uint8Array): RomProject {
  const old = background(project.bytes)
  const room = cupBackgroundRoom(project)
  if (!old || room === null || sharedBackground(project.bytes) === null) throw new Error(`${NOT_AS_EXPECTED}, so its background cannot be changed.`)
  const given = backgroundBlock(bytes, 0)
  if (!given) throw new Error('The saved Stanley Cup screen background cannot be read.')
  const tiles = given.tiles.length / TILE
  if (tiles > room) throw new Error(`The background has ${tiles} different squares; the Stanley Cup screen has room for ${room}.`)
  const palette = [...given.palette.slice(0, COLOURS), ...old.palette.slice(COLOURS)]
  const own = ownTreeBackground(project.bytes) === null ? null : old
  const fits = own !== null && own.length >= backgroundBytes(given.tiles, palette, given.map).length
  const put = putBlock(project.bytes, backgroundBytes(given.tiles, palette, given.map, fits ? own.length : 0), own, 'background')
  put32(put.rom, TREE_BACKGROUND_AT, put.at)
  return { ...project, bytes: put.rom }
}

// The project with the background the other screens have on this one again, the league's own one's room given back.
export function withOriginalCupBackground(project: RomProject): RomProject {
  const rom = project.bytes
  const original = sharedBackground(rom)
  if (!treeCodeInPlace(rom) || original === null || !backgroundBlock(rom, original)) {
    throw new Error("The original game's background is no longer in this ROM, so it cannot be put back.")
  }
  const next = rom.slice()
  const own = ownTreeBackground(rom) === null ? null : background(rom)
  if (own) releaseSpace(next, [{ start: own.at, end: own.at + own.length }])
  put32(next, TREE_BACKGROUND_AT, original)
  return { ...project, bytes: next }
}

// Whether two pictures show the same, whatever their colours' numbers.
export const sameShown = (a: { picture: Picture; palette: number[] }, b: { picture: Picture; palette: number[] }): boolean =>
  a.picture.pixels.length === b.picture.pixels.length &&
  a.picture.pixels.every((pixel, i) => {
    const other = b.picture.pixels[i]
    return (pixel === 0) === (other === 0) && (pixel === 0 || a.palette[pixel] === b.palette[other])
  })
