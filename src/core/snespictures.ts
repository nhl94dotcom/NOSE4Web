import { readU16LE, reorderEntries, writeU16LE } from './bytes'
import { colorRgb, nearestColorWord, SNES_COLORS } from './color'
import type { Picture } from './graphics'
import { HuffmanError, isHuffman, packHuffman, unpackHuffman } from './huffman'
import { isLz, LzError, packLz, unpackLz } from './lz'
import { findCode, findSnesTeamTable, loRomAddress, loRomBank, loRomOffset } from './snes'

// The SNES game's team pictures: each team's logo, shown on the matchup,
// setup and player card screens, and its centre ice logo. What the editor
// knows of them comes from the SNES disassembly NHL94SNES
// (github.com/abdulahmad/NHL94SNES) and the TileViewer of NHL94SNESVault
// (github.com/Mhopkinsinc/NHL94SNESVault).
//
//   The logos are one set of sprite frames, a frame a team in team order,
//   then the NHL's and the NHLPA's, packed
//   together (see huffman.ts). The game unpacks the set into a buffer that
//   holds the original's size and no more. A frame is drawn from 16 x 16 and
//   8 x 8 pieces in the team's own 16 colours, colour 0 see-through, from a
//   table of a long address for each team.
//   A centre ice logo is a map of 8 x 8 tiles, its own packed tiles (four
//   bits a pixel) and the map, from a table of two long addresses for each
//   team. It is drawn in colours of the rink.
//
// ROMs rebuilt with more teams (NHL94SNES-SA1's 2 MB build) keep the logo
// frames unpacked in the ROM, which the game draws from in place, through a
// table of 32-bit distances from the table; their own logos are in free banks
// and some teams share another's. Their centre ice logos may be packed in the
// game's LZ format instead (see lz.ts).

export interface SnesPictureEdits {
  logos: Record<number, { picture: Picture; palette: number[] }>
  centreIce: Record<number, Picture>
}

export const NO_SNES_PICTURE_EDITS: SnesPictureEdits = { logos: {}, centreIce: {} }

// The code that loads each table; see findCode. The logos are drawn from
// the set at LOGO_SOURCE: in the original game a buffer in work memory, which
// LOGO_SET_LOADER fills; in a rebuilt ROM the set in the ROM itself.
const LOGO_SOURCE = 'a9(..)008512a9(....)8510a90024'
const LOGO_SET_LOADER = 'a9(..)00850ea9(....)850ca97f008512a90078851022'
const LOGO_PALETTE_LOADER = '0a0aaabf......850ebf(....)(..)850ca0..00a2100022'
const CENTRE_ICE_LOADER = 'ad....0a0a0aaabf(....)(..)850cbf......850ea97f008512a900008510'
// The SA-1 build's: each team's own centre ice colours (IcePalettes) and
// whether it has them (IceTitleColours, 16 bytes a team, the first 0 for no).
const ICE_COLOUR_LOADER = 'ad....0a0a0a0aaabf(....)(..)29ff00f0..8a0aaaa9..00850ea9....850ca00200bf(....)(..)'
const RINK_PALETTE_LOADER = 'a2fe00bf(....)(..)9f'

const COLOURS = 16
const FRAME_HEADER = 0x16
const PIECE = 7
const TILE = 32
const BLOCK = 16
const MOST_TILES = 36
// A piece's attribute byte: drawn mirrored left to right, and upside down.
const FLIP_H = 0x40
const FLIP_V = 0x80
// A logo is drawn in a box of 6 x 6 tiles. Exported logos are pictures of
// this size, with the logo's own (0, 0) this far in: every original logo
// fits, with room around it.
export const LOGO_SIZE = 56
const LOGO_ORIGIN = 4
// Video memory takes the first part of a frame's tiles from tile 0, in rows
// of 16, and the rest from the row after; a 16 x 16 piece at tile t also
// uses t + 1, t + 16 and t + 17. See snesSpriteFrame.
const VRAM_ROW = 16
// LoadFrameTiles (FindCachedFrame.asm) gives a logo's frame room in the
// sprite tile cache by its tile count, in units of four tiles: up to 8 units
// a run of two tile rows, two columns a unit wide; 9 a chain of two whole rows
// and two columns of the two rows after. It copies the first part of the
// tiles from the start of that room on, and the second part to the row after
// the first part's whole rows. Tiles placed outside the room land on other
// sprites' tiles in the cache, which show stray blocks, and are themselves
// written over (as the original logos never are).
const UNIT = 4
const RUN_UNITS = 8

interface Tables {
  logoSet: number
  // Where the game reads the set: in work memory, unpacked from logoSet, or
  // in the ROM at this address, the set being at logoSet.
  logoSetInRom: number | null
  logoPalettes: number
  centreIce: number
  rinkPalette: number
}

const long = (rom: Uint8Array, at: number) => loRomOffset(rom[at + 2], readU16LE(rom, at))

function findTables(rom: Uint8Array): Tables | null {
  const source = findCode(rom, LOGO_SOURCE)
  const inRom = source !== null && source.groups[0] !== 0x7e && source.groups[0] !== 0x7f && source.groups[1] >= 0x8000
  const set = inRom ? source : findCode(rom, LOGO_SET_LOADER)
  const palettes = findCode(rom, LOGO_PALETTE_LOADER)
  const ice = findCode(rom, CENTRE_ICE_LOADER)
  const rink = findCode(rom, RINK_PALETTE_LOADER)
  if (!set || !palettes || !ice || !rink) return null
  const at = (bank: number, address: number) => (address >= 0x8000 ? loRomOffset(bank, address) : -1)
  const tables = {
    logoSet: at(set.groups[0], set.groups[1]),
    logoSetInRom: inRom ? (set.groups[0] << 16) | set.groups[1] : null,
    logoPalettes: at(palettes.groups[1], palettes.groups[0]),
    centreIce: at(ice.groups[1], ice.groups[0]),
    rinkPalette: at(rink.groups[1], rink.groups[0]),
  }
  const places = [tables.logoSet, tables.logoPalettes, tables.centreIce, tables.rinkPalette]
  return places.every((offset) => offset >= 0 && offset < rom.length) ? tables : null
}

// What a ROM's pictures are, read once for each ROM.
interface Contents {
  tables: Tables
  // Where the logo frames are: the set unpacked from the ROM, or the ROM
  // itself; and where in it each team's frame is.
  frames: Uint8Array
  frameAt: number[]
  // The unpacked set, for the original game's way.
  set: Uint8Array | null
  // Where each team's palette is, and each team's centre ice tiles and map.
  palettes: number[]
  iceTiles: number[]
  iceMaps: number[]
  // In the SA-1 build, where each team's own centre ice colours are, for a
  // team that has them; -1 for one drawn in the rink's.
  iceOwn: number[]
  // And where its row of IceTitleColours is, for a team that has them.
  iceTitle: number[]
}

// Read once for each ROM the project holds. A ROM being written to is read
// afresh, and not remembered, as what it holds is about to change.
const contents = new WeakMap<Uint8Array, Contents | null>()

function read(rom: Uint8Array, teamCount: number, remember = true): Contents | null {
  if (remember && contents.has(rom)) return contents.get(rom)!
  let found: Contents | null = null
  try {
    const tables = findTables(rom)
    const set = tables && tables.logoSetInRom === null && isHuffman(rom, tables.logoSet) ? unpackHuffman(rom, tables.logoSet).data : null
    if (tables && (set || tables.logoSetInRom !== null)) {
      const frames = set ?? rom
      const frameAt = Array.from({ length: teamCount }, (_, t) => (set ? setFrameAt(set, t) : romFrameAt(rom, tables, t)))
      const palettes = Array.from({ length: teamCount }, (_, t) => long(rom, tables.logoPalettes + t * 4))
      const iceTiles = Array.from({ length: teamCount }, (_, t) => long(rom, tables.centreIce + t * 8))
      const iceMaps = Array.from({ length: teamCount }, (_, t) => long(rom, tables.centreIce + t * 8 + 4))
      const ok =
        (!set || frameCount(set) >= teamCount) &&
        frameAt.every((p) => p >= 0 && p + FRAME_HEADER <= frames.length && frames[p + 1] & 0x80 && p + frameLength(frames, p) <= frames.length) &&
        palettes.every((p) => p >= 0 && p + COLOURS * 2 <= rom.length) &&
        iceTiles.every((p) => p >= 0 && (isHuffman(rom, p) || isLz(rom, p))) &&
        iceMaps.every((p) => p >= 0 && p + 6 <= rom.length)
      const own = findCode(rom, ICE_COLOUR_LOADER)
      const titleRow = (t: number) => (own ? loRomOffset(own.groups[1], own.groups[0]) + t * COLOURS : -1)
      const iceOwn = Array.from({ length: teamCount }, (_, t) => {
        if (!own || own.groups[0] < 0x8000 || own.groups[2] < 0x8002) return -1
        return rom[titleRow(t)] ? loRomOffset(own.groups[3], own.groups[2] - 2) + t * COLOURS * 2 : -1
      })
      const iceTitle = iceOwn.map((at, t) => (at >= 0 ? titleRow(t) : -1))
      if (ok) found = { tables, frames, frameAt, set, palettes, iceTiles, iceMaps, iceOwn, iceTitle }
    }
  } catch (e) {
    if (!(e instanceof HuffmanError || e instanceof LzError)) throw e
  }
  if (remember) contents.set(rom, found)
  return found
}

export function snesPicturesSupported(rom: Uint8Array, teamCount: number): boolean {
  return read(rom, teamCount) !== null
}

// Where a rebuilt ROM keeps its table of logo frames, which the game draws
// from in place; null for the original game's packed logos.
export function snesLogoTable(rom: Uint8Array, teamCount: number): number | null {
  const c = read(rom, teamCount)
  return c && !c.set ? c.tables.logoSet : null
}

// Gives the teams' pictures new team numbers: team n's become those team
// order[n] has. The ROM's tables are changed in `rom` (read from `from`, the
// ROM as it was): the logo frames' order (in the original game's packed set,
// which is packed again and must still fit; in a rebuilt ROM, the table of
// distances), the logo colours, the centre ice logos, and the SA-1 build's
// own centre ice colours. The edits not yet written go with their teams.
export function snesPicturesInTeamOrder(from: Uint8Array, rom: Uint8Array, teamCount: number, edits: SnesPictureEdits, order: number[]): SnesPictureEdits {
  const c = need(from, teamCount)
  if (c.set) {
    const set = c.set.slice()
    reorderEntries(c.set, set, 0, 4, order)
    const { packedSize } = unpackHuffman(from, c.tables.logoSet)
    const packed = packHuffman(set)
    if (packed.length > roomAt(from, c.tables.logoSet, packedSize) || !sameBank(c.tables.logoSet, packed.length)) {
      throw new SnesPictureRoomError(`The logos are kept packed in a space of their own, and in the new order they need ${packed.length - packedSize} bytes more than it has.`)
    }
    rom.fill(0xff, c.tables.logoSet, c.tables.logoSet + packedSize)
    rom.set(packed, c.tables.logoSet)
  } else {
    reorderEntries(from, rom, c.tables.logoSet, 4, order)
  }
  reorderEntries(from, rom, c.tables.logoPalettes, 4, order)
  reorderEntries(from, rom, c.tables.centreIce, 8, order)
  const own = findCode(from, ICE_COLOUR_LOADER)
  if (own && own.groups[0] >= 0x8000 && own.groups[2] >= 0x8002) {
    reorderEntries(from, rom, loRomOffset(own.groups[1], own.groups[0]), COLOURS, order)
    reorderEntries(from, rom, loRomOffset(own.groups[3], own.groups[2] - 2), COLOURS * 2, order)
  }
  const place = new Map(order.map((was, n) => [was, n]))
  const moved = <T>(record: Record<number, T>): Record<number, T> =>
    Object.fromEntries(Object.entries(record).map(([team, value]) => [place.get(Number(team)) ?? Number(team), value]))
  return { logos: moved(edits.logos), centreIce: moved(edits.centreIce) }
}

function need(rom: Uint8Array, teamCount: number, remember = true): Contents {
  const found = read(rom, teamCount, remember)
  if (!found) throw new Error('This ROM keeps its pictures in a way the editor cannot read.')
  return found
}

// ------------------------------------------------------------------ logos

const frameCount = (set: Uint8Array) => readU16LE(set, 0) / 4
const setFrameAt = (set: Uint8Array, frame: number) => readU16LE(set, frame * 4) | (readU16LE(set, frame * 4 + 2) << 16)
// In a rebuilt ROM: the table's address plus the team's distance, as a long address.
const distanceOf = (rom: Uint8Array, tables: Tables, team: number) => (readU16LE(rom, tables.logoSet + team * 4) | (readU16LE(rom, tables.logoSet + team * 4 + 2) << 16)) >>> 0
function romFrameAt(rom: Uint8Array, tables: Tables, team: number): number {
  const address = (tables.logoSetInRom! + distanceOf(rom, tables, team)) & 0xffffff
  return (address & 0xffff) >= 0x8000 ? loRomOffset(address >> 16, address & 0xffff) : -1
}
// A frame's header, pieces and tiles.
const frameLength = (data: Uint8Array, p: number) => readU16LE(data, p + 0x10) + readU16LE(data, p + 2) * TILE
const signed = (data: Uint8Array, at: number) => (readU16LE(data, at) ^ 0x8000) - 0x8000

function tilePixel(data: Uint8Array, tile: number, x: number, y: number): number {
  const bit = 7 - x
  const low = tile + y * 2
  const high = tile + 16 + y * 2
  return ((data[low] >> bit) & 1) | (((data[low + 1] >> bit) & 1) << 1) | (((data[high] >> bit) & 1) << 2) | (((data[high + 1] >> bit) & 1) << 3)
}

// The frame at `p` as a picture of LOGO_SIZE, placed as the game places it.
function drawLogo(set: Uint8Array, p: number): Picture {
  const picture = { width: LOGO_SIZE, height: LOGO_SIZE, pixels: new Uint8Array(LOGO_SIZE * LOGO_SIZE) }
  const count = set[p]
  const firstPart = readU16LE(set, p + 0x0c) / TILE
  const secondPartAt = secondPartPlace(set, p)
  const tiles = p + readU16LE(set, p + 0x10)
  // The game puts the pieces in the sprite table in order, and an earlier
  // sprite is in front (Match Viewer): where two pieces overlap, the first
  // with a colour there is what shows.
  const drawn = new Uint8Array(LOGO_SIZE * LOGO_SIZE)
  for (let s = 0; s < count; s++) {
    const q = p + FRAME_HEADER + s * PIECE
    const [left, top, first, flags] = [signed(set, q), signed(set, q + 2), set[q + 4], set[q + 5]]
    const size = set[q + 6] === 0xff ? BLOCK : 8
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const fx = flags & 0x40 ? size - 1 - x : x
        const fy = flags & 0x80 ? size - 1 - y : y
        const place = first + (fx >> 3) + (fy >> 3) * VRAM_ROW
        const tile = tiles + (place < secondPartAt ? place : firstPart + place - secondPartAt) * TILE
        const colour = tile + TILE <= set.length ? tilePixel(set, tile, fx & 7, fy & 7) : 0
        const [px, py] = [left + x + LOGO_ORIGIN, top + y + LOGO_ORIGIN]
        if (colour && px >= 0 && py >= 0 && px < LOGO_SIZE && py < LOGO_SIZE && !drawn[py * LOGO_SIZE + px]) {
          picture.pixels[py * LOGO_SIZE + px] = colour
          drawn[py * LOGO_SIZE + px] = 1
        }
      }
    }
  }
  return picture
}

// Where LoadFrameTiles puts a frame's second part: the second row for a frame
// of up to 8 units, otherwise the row after the first part's whole rows. A
// frame an earlier NOSE4Web laid out with a first part longer than a row and
// up to 8 units had it after the first part's rows, which is where it is read
// from, so that saving it again lays it out right.
function secondPartPlace(data: Uint8Array, p: number): number {
  const firstPart = readU16LE(data, p + 0x0c) / TILE
  const units = Math.ceil(readU16LE(data, p + 2) / UNIT)
  if (units <= RUN_UNITS) return firstPart <= VRAM_ROW ? VRAM_ROW : Math.ceil(firstPart / VRAM_ROW) * VRAM_ROW
  return (Math.floor(firstPart / VRAM_ROW) + 1) * VRAM_ROW
}

// Whether the frame at `p` puts tiles outside its room in the sprite tile
// cache, or draws pieces from places it does not load (see UNIT): the stray
// blocks of logos an earlier NOSE4Web laid out.
function frameSpills(data: Uint8Array, p: number): boolean {
  const units = Math.ceil(readU16LE(data, p + 2) / UNIT)
  const firstPart = readU16LE(data, p + 0x0c) / TILE
  const secondPart = readU16LE(data, p + 0x0e) / TILE
  const wholeRows = 2 * Math.floor(units / RUN_UNITS)
  const restColumns = 2 * (units % RUN_UNITS)
  const inRoom = (place: number) => {
    const [row, col] = [Math.floor(place / VRAM_ROW), place % VRAM_ROW]
    if (units <= RUN_UNITS) return row <= 1 && col < 2 * units
    return row < wholeRows || (row < wholeRows + 2 && col < restColumns)
  }
  // The game's own place for the second part, whatever this frame's maker thought.
  const secondAt = units <= RUN_UNITS ? VRAM_ROW : (Math.floor(firstPart / VRAM_ROW) + 1) * VRAM_ROW
  const loaded = new Set<number>()
  for (let i = 0; i < firstPart; i++) loaded.add(i)
  for (let i = 0; i < secondPart; i++) loaded.add(secondAt + i)
  if ([...loaded].some((place) => !inRoom(place))) return true
  for (let s = 0; s < data[p]; s++) {
    const q = p + FRAME_HEADER + s * PIECE
    const place = data[q + 4]
    const needs = data[q + 6] === 0xff ? [place, place + 1, place + VRAM_ROW, place + VRAM_ROW + 1] : [place]
    if (needs.some((each) => !loaded.has(each))) return true
  }
  return false
}

// The teams whose logo frames show stray blocks in the game (see frameSpills).
export function snesLogosThatSpill(rom: Uint8Array, teamCount: number): number[] {
  const c = read(rom, teamCount)
  if (!c) return []
  return c.frameAt.flatMap((p, team) => (frameSpills(c.frames, p) ? [team] : []))
}

const readColours = (rom: Uint8Array, at: number) => Array.from({ length: COLOURS }, (_, i) => readU16LE(rom, at + i * 2))

// A team's logo and its 16 colours, as the user has it.
export function snesLogo(rom: Uint8Array, teamCount: number, edits: SnesPictureEdits, team: number): { picture: Picture; palette: number[] } {
  const edited = edits.logos[team]
  if (edited) return edited
  const c = need(rom, teamCount)
  return { picture: drawLogo(c.frames, c.frameAt[team]), palette: readColours(rom, c.palettes[team]) }
}

// The other teams whose logo colours are kept in the same place as `team`'s.
export function snesLogoColoursSharedWith(rom: Uint8Array, teamCount: number, team: number): number[] {
  const c = need(rom, teamCount)
  return c.palettes.flatMap((p, other) => (other !== team && p === c.palettes[team] ? [other] : []))
}

// A frame's bytes for a logo, drawn from 8 x 8 pieces over where it is not
// see-through, and 16 x 16 pieces where four of those are all filled, which
// take fewer bytes and fewer of the console's sprites. A piece the same as
// one already placed, or its mirror image either way, is drawn from that
// one's tiles, as the original logos do. The grid is placed where the frame
// comes out smallest. It may use at most 36 tiles, as many as the largest of
// the original logos. `like` is the frame it replaces, whose last two header
// words, which the editor does not know the use of, are kept.
// The smallest layout of a logo, and the box its pixels fill. It takes about 50 ms, and a build may lay every team's
// logo out again, so the last hundred are remembered (by their pixels; nothing changes a layout once made).
interface LogoLayout {
  best: Layout
  box: [number, number, number, number]
}
const LAYOUTS_KEPT = 100
const layouts = new Map<string, LogoLayout>()
function bestLayout(picture: Picture): LogoLayout {
  let key = `${picture.width}x${picture.height}:`
  for (const pixel of picture.pixels) key += String.fromCharCode(pixel)
  const made = layouts.get(key) ?? workOutLayout(picture)
  // Put in last, so that the first is the one used longest ago.
  layouts.delete(key)
  layouts.set(key, made)
  if (layouts.size > LAYOUTS_KEPT) layouts.delete(layouts.keys().next().value!)
  return made
}
function workOutLayout(picture: Picture): LogoLayout {
  const at = (x: number, y: number) => (x >= 0 && y >= 0 && x < picture.width && y < picture.height ? picture.pixels[y * picture.width + x] : 0)
  const opaque: [number, number][] = []
  for (let y = 0; y < picture.height; y++) for (let x = 0; x < picture.width; x++) if (at(x, y)) opaque.push([x, y])
  if (opaque.length === 0) throw new Error('The logo is empty: every pixel of it is see-through.')
  const xs = opaque.map(([x]) => x)
  const ys = opaque.map(([, y]) => y)
  const [minX, maxX, minY, maxY] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]

  let best: Layout | null = null
  for (let dy = 0; dy < 8; dy++) {
    for (let dx = 0; dx < 8; dx++) {
      const layout = layOut(at, opaque, minX - dx, minY - dy)
      if (layout && (!best || layout.bytes < best.bytes)) best = layout
    }
  }
  if (!best) {
    throw new Error(
      'The editor could not arrange this logo the way the game stores logos. Moving it a pixel with the arrows, or changing a square or two, usually helps.',
    )
  }
  return { best, box: [minX, maxX, minY, maxY] }
}

// How many different tiles of 8 by 8 a logo takes, laid out as the game
// will have it, against the most it may have; null for an empty logo.
export function snesLogoTiles(picture: Picture): { tiles: number; most: number } | null {
  try {
    const { best } = bestLayout(picture)
    return { tiles: best.first.length + best.second.length, most: MOST_TILES }
  } catch {
    return null
  }
}

export function logoFrame(picture: Picture, like: Uint8Array): Uint8Array {
  const { best, box } = bestLayout(picture)
  const [minX, maxX, minY, maxY] = box
  const { pieces, first, second } = best
  const tiles = [...first, ...second]
  if (tiles.length > MOST_TILES) {
    throw new Error(
      `A logo may have at most ${MOST_TILES} different squares of 8 by 8 pixels, and this would make it ${tiles.length}. ` +
        'Empty squares and exact copies of another square, even flipped, do not count. ' +
        'To make room, erase a square or two near the edge, or make some squares copies of others. ' +
        `A detailed picture that fills all ${LOGO_SIZE} by ${LOGO_SIZE} pixels has ${(LOGO_SIZE / 8) ** 2} squares: ` +
        `shrink it to about ${LOGO_SIZE - 8} by ${LOGO_SIZE - 8} with see-through around it, and plain areas of one colour repeat squares.`,
    )
  }

  const frame = new Uint8Array(best.bytes)
  frame[0] = pieces.length
  frame[1] = 0x80
  writeU16LE(frame, 2, tiles.length)
  ;[minX, maxX, minY, maxY].forEach((value, i) => writeU16LE(frame, 4 + i * 2, (value - LOGO_ORIGIN) & 0xffff))
  writeU16LE(frame, 0x0c, first.length * TILE)
  writeU16LE(frame, 0x0e, second.length * TILE)
  writeU16LE(frame, 0x10, FRAME_HEADER + pieces.length * PIECE)
  frame.set(like.subarray(0x12, FRAME_HEADER), 0x12)
  pieces.forEach((piece, j) => {
    const q = FRAME_HEADER + j * PIECE
    writeU16LE(frame, q, (piece.x - LOGO_ORIGIN) & 0xffff)
    writeU16LE(frame, q + 2, (piece.y - LOGO_ORIGIN) & 0xffff)
    frame[q + 4] = piece.place
    frame[q + 5] = piece.flip
    frame[q + 6] = piece.big ? 0xff : 0
  })
  tiles.forEach((tile, i) => frame.set(tile, FRAME_HEADER + pieces.length * PIECE + i * TILE))
  return frame
}

interface Layout {
  pieces: { x: number; y: number; place: number; flip: number; big: boolean }[]
  first: Uint8Array[]
  second: Uint8Array[]
  bytes: number
}

// The pieces and tiles of a logo on a grid of 8 x 8 cells from (left, top).
// Each different 16 x 16 square (up to 8) is a block, at columns 2i and 2i + 1
// of the first two tile rows; each other different 8 x 8 square a single tile.
// The singles follow the blocks in the first row, then the second, only as
// far as the frame's room in the cache reaches (see UNIT): 2 columns a unit
// for up to 8 units; for 9, the first two rows whole and then the first two
// columns of the third and fourth. The first part is the first row (the first
// three, for 9 units) and the second the row after, as the original logos are.
function layOut(at: (x: number, y: number) => number, opaque: [number, number][], left: number, top: number): Layout | null {
  const filled = new Set<string>()
  for (const [x, y] of opaque) filled.add(`${Math.floor((x - left) / 8)},${Math.floor((y - top) / 8)}`)
  const cells = [...filled].map((key) => key.split(',').map(Number) as [number, number]).sort((a, b) => a[1] - b[1] || a[0] - b[0])

  // The colours of a square of cells from cell (cx, cy), `size` cells across, drawn with `flip`.
  const colours = (cx: number, cy: number, size: number, flip: number) => {
    const span = size * 8
    return Array.from({ length: span * span }, (_, i) => {
      const [x, y] = [flip & FLIP_H ? span - 1 - (i % span) : i % span, flip & FLIP_V ? span - 1 - Math.floor(i / span) : Math.floor(i / span)]
      return at(left + cx * 8 + x, top + cy * 8 + y)
    })
  }
  const tileBytes = (pixels: number[], span: number, ox: number, oy: number) => {
    const tile = new Uint8Array(TILE)
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const colour = pixels[(oy + y) * span + ox + x]
        const bit = 0x80 >> x
        if (colour & 1) tile[y * 2] |= bit
        if (colour & 2) tile[y * 2 + 1] |= bit
        if (colour & 4) tile[16 + y * 2] |= bit
        if (colour & 8) tile[16 + y * 2 + 1] |= bit
      }
    }
    return tile
  }
  const flips = [0, FLIP_H, FLIP_V, FLIP_H | FLIP_V]

  // Squares of four filled cells, none overlapping.
  const taken = new Set<string>()
  const squares: [number, number][] = []
  for (const [cx, cy] of cells) {
    const square = [0, 1, 2, 3].map((q) => `${cx + (q & 1)},${cy + (q >> 1)}`)
    if (square.every((key) => filled.has(key) && !taken.has(key))) {
      squares.push([cx, cy])
      square.forEach((key) => taken.add(key))
    }
  }

  // The different blocks and singles, and each piece by which of them it draws:
  // a block i at place 2i, a quarter q of block i at 2i + (q & 1) + (q >> 1) * 16,
  // single j wherever it is placed below.
  type Source = { block: number; quarter: number } | { single: number }
  const blocks: number[][] = []
  const singles: number[][] = []
  const bigAt = new Map<string, number>()
  const smallAt = new Map<string, Source>()
  const drawn: { x: number; y: number; source: Source; flip: number; big: boolean }[] = []
  const singleCells: [number, number][] = cells.filter(([cx, cy]) => !taken.has(`${cx},${cy}`))
  for (const [cx, cy] of squares) {
    const flip = flips.find((f) => bigAt.has(colours(cx, cy, 2, f).join()))
    if (flip !== undefined) {
      drawn.push({ x: left + cx * 8, y: top + cy * 8, source: { block: bigAt.get(colours(cx, cy, 2, flip).join())!, quarter: 0 }, flip, big: true })
      continue
    }
    if (blocks.length === RUN_UNITS) {
      // No room in the first two rows for another: its cells go as single tiles.
      for (let q = 0; q < 4; q++) singleCells.push([cx + (q & 1), cy + (q >> 1)])
      continue
    }
    const pixels = colours(cx, cy, 2, 0)
    const block = blocks.push(pixels) - 1
    bigAt.set(pixels.join(), block)
    for (let q = 0; q < 4; q++) {
      const quarter = colours(cx + (q & 1), cy + (q >> 1), 1, 0).join()
      if (!smallAt.has(quarter)) smallAt.set(quarter, { block, quarter: q })
    }
    drawn.push({ x: left + cx * 8, y: top + cy * 8, source: { block, quarter: 0 }, flip: 0, big: true })
  }
  for (const [cx, cy] of singleCells) {
    const flip = flips.find((f) => smallAt.has(colours(cx, cy, 1, f).join()))
    if (flip !== undefined) {
      drawn.push({ x: left + cx * 8, y: top + cy * 8, source: smallAt.get(colours(cx, cy, 1, flip).join())!, flip, big: false })
      continue
    }
    const pixels = colours(cx, cy, 1, 0)
    const single = singles.push(pixels) - 1
    smallAt.set(pixels.join(), { single })
    drawn.push({ x: left + cx * 8, y: top + cy * 8, source: { single }, flip: 0, big: false })
  }

  // The places the singles take, in the frame's room.
  const count = blocks.length * UNIT + singles.length
  const units = Math.ceil(count / UNIT)
  const width = units <= RUN_UNITS ? 2 * units : VRAM_ROW
  const free: number[] = []
  for (const row of [0, 1]) for (let col = 2 * blocks.length; col < width; col++) free.push(row * VRAM_ROW + col)
  if (units > RUN_UNITS) {
    const extra = 2 * (units - RUN_UNITS)
    for (const row of [2, 3]) for (let col = 0; col < extra; col++) free.push(row * VRAM_ROW + col)
  }
  // More tiles than the largest room (9 units) cannot be placed; the caller says so by the count.
  while (free.length < singles.length) free.push(4 * VRAM_ROW + free.length)
  const singlePlace = singles.map((_, j) => free[j])
  const placeOf = (source: Source) => ('single' in source ? singlePlace[source.single] : 2 * source.block + (source.quarter & 1) + (source.quarter >> 1) * VRAM_ROW)

  const used = new Map<number, Uint8Array>()
  blocks.forEach((pixels, i) => {
    for (let q = 0; q < 4; q++) used.set(2 * i + (q & 1) + (q >> 1) * VRAM_ROW, tileBytes(pixels, 16, (q & 1) * 8, (q >> 1) * 8))
  })
  singles.forEach((pixels, j) => used.set(singlePlace[j], tileBytes(pixels, 8, 0, 0)))
  const places = [...used.keys()].sort((a, b) => a - b)
  // The first part: the first row, or the first three rows for 9 units; the second the row after.
  const lastFirstRow = units > RUN_UNITS ? 2 : 0
  const first = places.filter((place) => Math.floor(place / VRAM_ROW) <= lastFirstRow)
  const second = places.filter((place) => Math.floor(place / VRAM_ROW) > lastFirstRow)
  return {
    pieces: drawn.map((piece) => ({ x: piece.x, y: piece.y, place: placeOf(piece.source), flip: piece.flip, big: piece.big })),
    first: first.map((place) => used.get(place)!),
    second: second.map((place) => used.get(place)!),
    bytes: FRAME_HEADER + drawn.length * PIECE + places.length * TILE,
  }
}

const framesOf = (set: Uint8Array): Uint8Array[] =>
  Array.from({ length: frameCount(set) }, (_, f) => set.slice(setFrameAt(set, f), f + 1 < frameCount(set) ? setFrameAt(set, f + 1) : set.length))

// A set from its frames.
function joinSet(frames: Uint8Array[]): Uint8Array {
  const count = frames.length
  const size = count * 4 + frames.reduce((sum, frame) => sum + frame.length, 0)
  const out = new Uint8Array(size)
  let at = count * 4
  frames.forEach((frame, f) => {
    writeU16LE(out, f * 4, at & 0xffff)
    writeU16LE(out, f * 4 + 2, at >> 16)
    out.set(frame, at)
    at += frame.length
  })
  return out
}

// A logo and its colours from an image: the image's most used colours, up to
// 15, become the logo's, and the rest are matched to the nearest. Returns how
// many colours the image had, so the caller can say when some were merged.
export function snesLogoFromImage(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
): { picture: Picture; palette: number[]; colorsFound: number } {
  if (width !== LOGO_SIZE || height !== LOGO_SIZE) {
    throw new Error(`A logo is imported as a picture of ${LOGO_SIZE} by ${LOGO_SIZE}, as the editor exports it; this one is ${width} by ${height}.`)
  }
  const counts = new Map<number, number>()
  for (let i = 0; i < width * height; i++) {
    if (rgba[i * 4 + 3] < 128) continue
    const word = nearestColorWord('#' + [0, 1, 2].map((c) => rgba[i * 4 + c].toString(16).padStart(2, '0')).join(''), SNES_COLORS)
    counts.set(word, (counts.get(word) ?? 0) + 1)
  }
  const chosen = [...counts].sort((a, b) => b[1] - a[1]).slice(0, COLOURS - 1).map(([word]) => word)
  const palette = [0, ...chosen]
  while (palette.length < COLOURS) palette.push(0)
  const rgb = chosen.map((word) => colorRgb(word, SNES_COLORS))
  const pixels = new Uint8Array(width * height)
  for (let i = 0; i < pixels.length; i++) {
    if (rgba[i * 4 + 3] < 128) continue
    let best = 0
    let bestDistance = Infinity
    rgb.forEach((c, k) => {
      const d = (c[0] - rgba[i * 4]) ** 2 + (c[1] - rgba[i * 4 + 1]) ** 2 + (c[2] - rgba[i * 4 + 2]) ** 2
      if (d < bestDistance) [best, bestDistance] = [k, d]
    })
    pixels[i] = best + 1
  }
  return { picture: { width, height, pixels }, palette, colorsFound: counts.size }
}

// ------------------------------------------------------------- centre ice

// A centre ice logo's tiles keep a pixel to a nibble, its colour number, the
// left pixel in the high nibble, as NHL94SNESVault's TileViewer reads them.
// Each tile of its map gives a row of the rink's colours, which every team
// shares; the game's BuildRinkMap adds $1400 to each map word as it puts the
// logo on the rink, so the tile is drawn five rows on: the logos use rows 0
// and 1 of their maps, drawn in rows 5 and 6, the colours seen through the
// ice. A picture of it holds the row drawn and the colour of each pixel as
// row * 16 + colour, with colour 0, see-through, as 0 whatever its row.
const unpackPicture = (rom: Uint8Array, at: number) => (isLz(rom, at) ? unpackLz(rom, at) : unpackHuffman(rom, at))

const MAP_HEADER = 6
const TILE_NUMBER = 0x3ff
const PALETTE_SHIFT = 10
const PALETTE_BITS = 7 << PALETTE_SHIFT
const ROWS = 8
const DRAWN_ROWS_ON = 5
const drawnRow = (mapRow: number) => (mapRow + DRAWN_ROWS_ON) % ROWS
const mapRow = (drawn: number) => (drawn - DRAWN_ROWS_ON + ROWS) % ROWS
// The rows a centre ice logo is drawn in, which an imported one may use.
const ICE_ROWS = [drawnRow(0), drawnRow(1)]

interface IceMap {
  width: number
  height: number
  words: number[]
}

function readIceMap(rom: Uint8Array, at: number): IceMap {
  const [width, height] = [readU16LE(rom, at), readU16LE(rom, at + 2)]
  return { width, height, words: Array.from({ length: width * height }, (_, i) => readU16LE(rom, at + MAP_HEADER + i * 2)) }
}

// The rink's colours, all eight rows.
const iceColours = (rom: Uint8Array, c: Contents) => Array.from({ length: ROWS * COLOURS }, (_, i) => readU16LE(rom, c.tables.rinkPalette + i * 2))

// A team's centre ice logo, the colours it is drawn in, and the rows of them
// an imported one may use: in the SA-1 build a team with centre ice colours of
// its own has them in row 5 and uses that row alone, as the title screen,
// which draws the logo too, expects. `rink` is the rink's colours as edited,
// where they have been.
export function snesCentreIce(
  rom: Uint8Array,
  teamCount: number,
  edits: SnesPictureEdits,
  team: number,
  rink?: number[],
): { picture: Picture; palette: number[]; rows: number[]; ownColours: boolean; titleRow: number[] | null } {
  const c = need(rom, teamCount)
  const palette = rink?.length === ROWS * COLOURS ? rink.slice() : iceColours(rom, c)
  const own = c.iceOwn[team]
  if (own >= 0) for (let i = 1; i < COLOURS; i++) palette[ICE_ROWS[0] * COLOURS + i] = readU16LE(rom, own + i * 2)
  const title = c.iceTitle[team]
  return {
    picture: edits.centreIce[team] ?? drawCentreIce(rom, c, team),
    palette,
    rows: own >= 0 ? [ICE_ROWS[0]] : ICE_ROWS,
    ownColours: own >= 0,
    titleRow: title >= 0 ? Array.from(rom.subarray(title, title + COLOURS)) : null,
  }
}

function drawCentreIce(rom: Uint8Array, c: Contents, team: number): Picture {
  const map = readIceMap(rom, c.iceMaps[team])
  const tiles = unpackPicture(rom, c.iceTiles[team]).data
  const picture = { width: map.width * 8, height: map.height * 8, pixels: new Uint8Array(map.width * 8 * map.height * 8) }
  map.words.forEach((word, cell) => {
    const tile = (word & TILE_NUMBER) * TILE
    const row = drawnRow((word & PALETTE_BITS) >> PALETTE_SHIFT)
    const [cx, cy] = [(cell % map.width) * 8, Math.floor(cell / map.width) * 8]
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const fx = word & 0x4000 ? 7 - x : x
        const fy = word & 0x8000 ? 7 - y : y
        const byte = tiles[tile + fy * 4 + (fx >> 1)] ?? 0
        const colour = fx & 1 ? byte & 15 : byte >> 4
        picture.pixels[(cy + y) * picture.width + cx + x] = colour ? row * COLOURS + colour : 0
      }
    }
  })
  return picture
}

const samePixels = (a: Picture, b: Picture) => a.width === b.width && a.height === b.height && a.pixels.every((pixel, i) => pixel === b.pixels[i])

// How many different squares of 8 by 8 a centre ice logo uses, not counting
// empty ones, against the most the game has room for (its largest logo's).
// A square is the same as another when its colour numbers are, whatever row.
export function snesCentreIceSquares(picture: Picture, most: number): { squares: number; most: number } {
  const seen = new Set<string>()
  for (let top = 0; top < picture.height; top += 8) {
    for (let left = 0; left < picture.width; left += 8) {
      let text = ''
      for (let y = top; y < top + 8; y++) for (let x = left; x < left + 8; x++) text += (picture.pixels[y * picture.width + x] % COLOURS).toString(16)
      if (/[^0]/.test(text)) seen.add(text)
    }
  }
  return { squares: seen.size, most }
}

// The most different squares (not counting empty ones) a centre ice logo may use in this ROM.
export function snesCentreIceMostSquares(rom: Uint8Array, teamCount: number): number {
  const c = need(rom, teamCount)
  return Math.max(...c.iceTiles.map((p) => unpackPicture(rom, p).data.length / TILE)) - 1
}

// The other teams whose centre ice logo is the same one as `team`'s.
export function snesCentreIceSharedWith(rom: Uint8Array, teamCount: number, team: number): number[] {
  const c = need(rom, teamCount)
  return c.iceTiles.flatMap((p, other) => (other !== team && p === c.iceTiles[team] ? [other] : []))
}

// Tiles and map words for a centre ice logo: tile 0 blank, as in the game's,
// and each other different tile once, in whatever row of colours it uses.
// The map's other bits are kept as the game's logo has them.
function iceTilesFor(picture: Picture, map: IceMap): { tiles: Uint8Array; words: number[] } {
  const flags = (map.words.find((w) => w !== 0) ?? 0) & ~(TILE_NUMBER | PALETTE_BITS | 0xc000)
  const tiles: string[] = ['0'.repeat(64)]
  const words = map.words.map((_, cell) => {
    const [cx, cy] = [(cell % map.width) * 8, Math.floor(cell / map.width) * 8]
    let text = ''
    let row = ICE_ROWS[0]
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const value = picture.pixels[(cy + y) * picture.width + cx + x]
        if (value) row = Math.floor(value / COLOURS)
        text += (value % COLOURS).toString(16)
      }
    }
    if (text === tiles[0]) return 0
    let index = tiles.indexOf(text)
    if (index < 0) index = tiles.push(text) - 1
    return index | (mapRow(row) << PALETTE_SHIFT) | flags
  })
  const bytes = new Uint8Array(tiles.length * TILE)
  tiles.forEach((text, t) => {
    for (let i = 0; i < TILE; i++) bytes[t * TILE + i] = parseInt(text.slice(i * 2, i * 2 + 2), 16)
  })
  return { tiles: bytes, words }
}

// Where the SA-1 build gives a team centre ice colours of its own (row 5 of
// the rink's while its logo is drawn, colours 1 to 15), sets them. False for
// a team drawn in the rink's colours. With `titleRow`, sets the team's row of
// IceTitleColours too.
export function withSnesCentreIceColours(rom: Uint8Array, teamCount: number, team: number, colours: number[], titleRow?: number[]): boolean {
  const c = need(rom, teamCount, false)
  const own = c.iceOwn[team]
  if (own < 0) return false
  for (let i = 1; i < COLOURS; i++) writeU16LE(rom, own + i * 2, colours[i] ?? 0)
  // Its first byte must stay other than 0: the rink reads it too, to know the
  // team has colours of its own.
  if (titleRow?.[0]) rom.set(titleRow.slice(0, COLOURS), c.iceTitle[team])
  return true
}

// The title screen draws each team's centre ice logo on its flying pucks in
// one palette of its own (TitlePalette, unpacked once by TitleScreen), not the
// team's colours. A logo whose map has palette bits set, as those of the SA-1
// build's teams with colours of their own do, takes the second half of it,
// colours $70 to $7F (LoadTitleLogo's LogoPalBits), so its pixel numbers 1 to
// 15 show these there. Measured by Match Viewer, the same in the retail,
// Classic and both 2026 ROMs. In the SA-1 build, a team with centre ice
// colours of its own also has a row of IceTitleColours, which TitleIceColours
// reads right after the logo is unpacked: byte 0 is the half ($60 or $70), and
// bytes 1 to 15 the title number each of the team's own colours shows as.
export const SNES_TITLE_OWN_HALF = [0x6b5a, 0x7fff, 0x4a52, 0x2529, 0x5ef7, 0x025b, 0x0f3f, 0x0000, 0x4ca4, 0x3400, 0x0165, 0x6da9, 0x009a, 0x0012, 0x05ff, 0x1dd9]
// Its first half, colours $60 to $6F, which a logo in the rink's first row of
// colours takes, as the original game's mostly are.
export const SNES_TITLE_RINK_HALF = [0x6b5a, 0x0000, 0x7fff, 0x2529, 0x5ef7, 0x009a, 0x0f3f, 0x6da9, 0x05ff, 0x0012, 0x1dd9, 0x7f20, 0x0208, 0x1934, 0x39d2, 0x3117]

// A centre ice logo made for a team with colours of its own. Each colour it
// shows on the rink, with the title colour it shows where it comes from (the
// half of the title's colours its logo takes, and the title number of its
// pixels), is one of the team's, up to 15 of them (the rest matched to the
// nearest). Each pixel takes the one it showed, so on the rink it is
// unchanged, and the team's row of IceTitleColours shows each on the title as
// it was shown there. Each is given the number whose title colour is nearest
// that, so a ROM without the row looks as near as it can. `ownColours`: the
// logo comes from a team with colours of its own, whose title colours are the
// second half, renumbered by `titleRow` (its row of IceTitleColours) where it
// has one. Returns the picture, the colours to set and the row to set.
export function centreIceInOwnColours(
  picture: Picture,
  palette: number[],
  ownColours = false,
  titleRow: number[] | null = null,
): { picture: Picture; colours: number[]; titleRow: number[] } {
  const row = titleRow?.[0] ? titleRow : null
  const own = ownColours || picture.pixels.some((p) => p && Math.floor(p / COLOURS) !== ICE_ROWS[0])
  const half = (row ? row[0] !== 0x60 : own) ? SNES_TITLE_OWN_HALF : SNES_TITLE_RINK_HALF
  // A pixel's rink colour and title number, as one key.
  const keyOf = (p: number) => (palette[p] & 0x7fff) * COLOURS + (row ? row[p % COLOURS] & 15 : p % COLOURS)
  const word = (key: number) => Math.floor(key / COLOURS)
  const titleNumber = (key: number) => key % COLOURS
  const counts = new Map<number, number>()
  for (const p of picture.pixels) if (p) counts.set(keyOf(p), (counts.get(keyOf(p)) ?? 0) + 1)
  const chosen = [...counts].sort((a, b) => b[1] - a[1]).slice(0, COLOURS - 1).map(([key]) => key)
  const distance = (a: number, b: number) => {
    const [x, y] = [colorRgb(a, SNES_COLORS), colorRgb(b, SNES_COLORS)]
    return (x[0] - y[0]) ** 2 + (x[1] - y[1]) ** 2 + (x[2] - y[2]) ** 2
  }
  // The closest pairs of a colour and a number first, each used once.
  const pairs = chosen.flatMap((key, c) => Array.from({ length: COLOURS - 1 }, (_, k) => ({ c, slot: k + 1, d: distance(half[titleNumber(key)], half[k + 1]) })))
  pairs.sort((a, b) => a.d - b.d || a.c - b.c || a.slot - b.slot)
  const slotOfChosen = new Array<number>(chosen.length).fill(0)
  const taken = new Set<number>()
  for (const { c, slot } of pairs) {
    if (slotOfChosen[c] || taken.has(slot)) continue
    slotOfChosen[c] = slot
    taken.add(slot)
  }
  // Numbers no colour of the logo needs keep the title's colour.
  const colours = half.map((w, slot) => (slot === 0 ? 0 : w))
  chosen.forEach((key, c) => (colours[slotOfChosen[c]] = word(key)))
  const newRow = [half === SNES_TITLE_RINK_HALF ? 0x60 : 0x70, ...Array.from({ length: COLOURS - 1 }, (_, k) => k + 1)]
  chosen.forEach((key, c) => (newRow[slotOfChosen[c]] = titleNumber(key)))
  const slotOf = (key: number) => {
    const exact = chosen.indexOf(key)
    if (exact >= 0) return slotOfChosen[exact]
    const far = (other: number) => distance(word(key), word(other)) + distance(half[titleNumber(key)], half[titleNumber(other)])
    let best = 0
    chosen.forEach((other, c) => {
      if (far(other) < far(chosen[best])) best = c
    })
    return slotOfChosen[best]
  }
  const pixels = Uint8Array.from(picture.pixels, (p) => (p ? ICE_ROWS[0] * COLOURS + slotOf(keyOf(p)) : 0))
  return { picture: { width: picture.width, height: picture.height, pixels }, colours, titleRow: newRow }
}

// A centre ice logo from an image. Each 8 x 8 tile is drawn in whichever of
// the two rows of centre ice colours matches it best, and its pixels in the
// nearest of that row's colours.
export function snesCentreIceFromImage(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  like: { picture: Picture; palette: number[]; rows?: number[] },
): Picture {
  // Another size fits where its squares are no more than the map has room
  // for: the game takes a logo's size from its map, and centres it.
  const cells = (w: number, h: number) => (w / 8) * (h / 8)
  const sameSize = width === like.picture.width && height === like.picture.height
  if (!sameSize && (width % 8 !== 0 || height % 8 !== 0 || cells(width, height) > cells(like.picture.width, like.picture.height))) {
    throw new Error(
      `The centre ice logo is imported as a picture of ${like.picture.width} by ${like.picture.height}, or another size in whole squares of 8 by 8 with no more of them (${cells(like.picture.width, like.picture.height)}); this one is ${width} by ${height}.`,
    )
  }
  const rgb = like.palette.map((word) => colorRgb(word, SNES_COLORS))
  const distance = (k: number, i: number) => (rgb[k][0] - rgba[i * 4]) ** 2 + (rgb[k][1] - rgba[i * 4 + 1]) ** 2 + (rgb[k][2] - rgba[i * 4 + 2]) ** 2
  const nearest = (row: number, i: number) => {
    let best = row * COLOURS + 1
    for (let k = row * COLOURS + 2; k < (row + 1) * COLOURS; k++) if (distance(k, i) < distance(best, i)) best = k
    return best
  }
  const pixels = new Uint8Array(width * height)
  for (let top = 0; top < height; top += 8) {
    for (let left = 0; left < width; left += 8) {
      const cell: number[] = []
      for (let y = top; y < top + 8; y++) for (let x = left; x < left + 8; x++) if (rgba[(y * width + x) * 4 + 3] >= 128) cell.push(y * width + x)
      if (cell.length === 0) continue
      const rows = like.rows ?? ICE_ROWS
      let bestRow = rows[0]
      let bestTotal = Infinity
      for (const row of rows) {
        const total = cell.reduce((sum, i) => sum + distance(nearest(row, i), i), 0)
        if (total < bestTotal) [bestRow, bestTotal] = [row, total]
      }
      for (const i of cell) pixels[i] = nearest(bestRow, i)
    }
  }
  return { width, height, pixels }
}

// ---------------------------------------------------------------- writing

export class SnesPictureRoomError extends Error {}

// The room a packed block has: its own bytes and any unused ($FF) bytes after it.
export function roomAt(rom: Uint8Array, at: number, size: number): number {
  let end = at + size
  while (end < rom.length && rom[end] === 0xff && loRomAddress(end) !== 0x8000) end++
  return end - at
}

export function sameBank(at: number, size: number): boolean {
  return Math.floor(at / 0x8000) === Math.floor((at + size - 1) / 0x8000)
}

// Writes the edited pictures into `rom`. Logos whose frames spill out of their
// room in the game (laid out by an earlier NOSE4Web) are laid out again,
// looking the same, where they fit; otherwise, with no edits, it changes nothing.
export function writeSnesPictures(rom: Uint8Array, teamCount: number, edits: SnesPictureEdits): void {
  const c = read(rom, teamCount, false)
  const spilling = c ? c.frameAt.flatMap((p, team) => (frameSpills(c.frames, p) && !edits.logos[team] ? [team] : [])) : []
  if (c && spilling.length > 0) {
    const relaid = Object.fromEntries(spilling.map((team) => [team, { picture: drawLogo(c.frames, c.frameAt[team]), palette: readColours(rom, c.palettes[team]) }]))
    const copy = rom.slice()
    try {
      writePictures(copy, teamCount, { ...edits, logos: { ...edits.logos, ...relaid } })
      rom.set(copy)
      return
    } catch (e) {
      if (!(e instanceof SnesPictureRoomError)) throw e
    }
  }
  writePictures(rom, teamCount, edits)
}

function writePictures(rom: Uint8Array, teamCount: number, edits: SnesPictureEdits): void {
  const logoTeams = Object.keys(edits.logos).map(Number)
  const iceTeams = Object.keys(edits.centreIce).map(Number)
  if (logoTeams.length === 0 && iceTeams.length === 0) return
  const c = need(rom, teamCount, false)

  if (logoTeams.length > 0) {
    // The game unpacks the set into a buffer as big as the original set, and
    // the packed set must fit where it is. A replaced logo is laid out by the
    // editor; where that does not fit, other logos the editor lays out in
    // fewer bytes than the original are laid out again too, looking the same,
    // until it does.
    if (!c.set) {
      writeRomLogos(rom, c, edits, logoTeams)
      return writeIce(rom, c, edits, iceTeams)
    }
    const unpacked = c.set
    const original = framesOf(unpacked)
    const frames: Uint8Array[] = original.slice()
    // A logo the same as the ROM's keeps the ROM's frame.
    for (const team of logoTeams) {
      const p = c.frameAt[team]
      if (!samePixels(edits.logos[team].picture, drawLogo(unpacked, p)) || frameSpills(unpacked, p)) frames[team] = logoFrame(edits.logos[team].picture, original[team])
    }
    // Where only colours changed, the set is left exactly as it was.
    if (frames.some((frame, f) => frame !== original[f])) {
      const { packedSize } = unpackHuffman(rom, c.tables.logoSet)
      const room = roomAt(rom, c.tables.logoSet, packedSize)
      let set = joinSet(frames)
      let packed = packHuffman(set)
      const fits = () => set.length <= unpacked.length && packed.length <= room && sameBank(c.tables.logoSet, packed.length)
      if (!fits()) {
        const smaller = original
          .map((frame, f) => ({ f, frame: frames[f] !== frame || f >= teamCount ? frame : logoFrame(drawLogo(unpacked, setFrameAt(unpacked, f)), frame) }))
          .filter(({ f, frame }) => frame.length < original[f].length)
          .sort((a, b) => original[b.f].length - b.frame.length - (original[a.f].length - a.frame.length))
        for (const { f, frame } of smaller) {
          frames[f] = frame
          set = joinSet(frames)
          packed = packHuffman(set)
          if (fits()) break
        }
      }
      if (set.length > unpacked.length) {
        const over = set.length - unpacked.length
        throw new SnesPictureRoomError(
          `All the teams' logos share one space in the game's memory, which the original logos fill, and with this change ` +
            `they need ${over} bytes more than it holds: about ${Math.ceil(over / TILE)} ${Math.ceil(over / TILE) === 1 ? 'square' : 'squares'} of 8 by 8 pixels. ` +
            'Make this logo, or another team’s, use fewer different squares: leave more of it see-through, or repeat squares.',
        )
      }
      if (!fits()) {
        throw new SnesPictureRoomError(
          `The logos are kept packed in a space of their own in this ROM, which is full, and this change needs ${packed.length - room} bytes more. ` +
            'Plain areas of one colour pack smallest: fewer colours and less fine detail make a logo take less room.',
        )
      }
      rom.fill(0xff, c.tables.logoSet, c.tables.logoSet + packedSize)
      rom.set(packed, c.tables.logoSet)
    }
    writeLogoColours(rom, c, edits, logoTeams)
  }
  writeIce(rom, c, edits, iceTeams)
}

// A team's logo colours, where they are, or, where another team shares them,
// in free space of its own.
function writeLogoColours(rom: Uint8Array, c: Contents, edits: SnesPictureEdits, teams: number[]): void {
  for (const team of teams) {
    const at = c.palettes[team]
    const colours = edits.logos[team].palette.map((word, i) => (i === 0 ? readU16LE(rom, at) : word))
    if (colours.every((word, i) => word === readU16LE(rom, at + i * 2))) continue
    const shared = c.palettes.some((other, t) => t !== team && other === at)
    const to = shared ? freeSpace(rom, COLOURS * 2, keptBanks(rom)) : at
    if (to < 0) {
      throw new SnesPictureRoomError(
        'This logo’s colours are shared with another team, so changing them needs a copy of its own, and the ROM has no free space left for one.',
      )
    }
    colours.forEach((word, i) => writeU16LE(rom, to + i * 2, word))
    if (shared) pointTo(rom, c.tables.logoPalettes + team * 4, to)
  }
}

// A long address in a table: its word and bank.
function pointTo(rom: Uint8Array, entry: number, to: number): void {
  writeU16LE(rom, entry, loRomAddress(to))
  rom[entry + 2] = loRomBank(to, rom[entry + 2] | 0x80)
}

// A rebuilt ROM's logos: each frame where it is if it fits there and no other
// team draws it; otherwise in free space, with the team's distance set to it.
function writeRomLogos(rom: Uint8Array, c: Contents, edits: SnesPictureEdits, teams: number[]): void {
  for (const team of teams) {
    const p = c.frameAt[team]
    const length = frameLength(rom, p)
    if (samePixels(edits.logos[team].picture, drawLogo(rom, p)) && !frameSpills(rom, p)) continue
    const frame = logoFrame(edits.logos[team].picture, rom.slice(p, p + length))
    const shared = c.frameAt.some((other, t) => t !== team && other === p)
    if (!shared) rom.fill(0xff, p, p + length)
    const to = !shared && frame.length <= length ? p : freeSpace(rom, frame.length, keptBanks(rom))
    if (to < 0) throw new SnesPictureRoomError('The logo has grown, and the ROM has no free space left for it. Make it use fewer different squares of 8 by 8 pixels.')
    rom.set(frame, to)
    if (to !== p) {
      const address = (loRomBank(to, 0x80) << 16) | loRomAddress(to)
      const distance = (address - c.tables.logoSetInRom! + 0x1000000) & 0xffffff
      writeU16LE(rom, c.tables.logoSet + team * 4, distance & 0xffff)
      writeU16LE(rom, c.tables.logoSet + team * 4 + 2, distance >> 16)
    }
  }
  writeLogoColours(rom, c, edits, teams)
}

// The banks the editor keeps its pictures out of: those whose free space the
// SNES hacks use, and those of the team data, whose room is the rosters'.
export function keptBanks(rom: Uint8Array): number[] {
  const table = findSnesTeamTable(rom)
  const teams = table ? [table.offset >> 15, rom[table.offset + 2] & 0x7f] : []
  return [...KEPT_BANKS, ...teams.map((bank) => bank | 0x80)]
}

// Each centre ice logo is packed on its own, in the way the ROM packs it,
// with no more tiles than the game has room for after the rink's.
function writeIce(rom: Uint8Array, c: Contents, edits: SnesPictureEdits, iceTeams: number[]): void {
  if (iceTeams.length === 0) return
  const most = Math.max(...c.iceTiles.map((p) => unpackPicture(rom, p).data.length / TILE))
  const written = new Set<number>()
  for (const team of iceTeams) {
    const at = c.iceTiles[team]
    if (written.has(at) || samePixels(edits.centreIce[team], drawCentreIce(rom, c, team))) continue
    written.add(at)
    const old = readIceMap(rom, c.iceMaps[team])
    const picture = edits.centreIce[team]
    const [width, height] = [picture.width / 8, picture.height / 8]
    if (width * height > old.width * old.height) throw new SnesPictureRoomError('This centre ice logo has more squares than its map has room for.')
    // The same map, or one of the picture's size with the same tile flags.
    const flags = old.words.find((word) => word !== 0) ?? 0
    const map = width === old.width && height === old.height ? old : { width, height, words: new Array(width * height).fill(flags) }
    const { tiles, words } = iceTilesFor(picture, map)
    if (tiles.length / TILE > most) {
      const needed = tiles.length / TILE - 1
      throw new SnesPictureRoomError(
        `A centre ice logo may have at most ${most - 1} different squares of 8 by 8 pixels in this ROM, and this would make it ${needed}. ` +
          'Empty squares and exact copies of another square do not count (flipped ones do). ' +
          'To make room, erase a square or two, or make some squares copies of others.',
      )
    }
    const packed = isLz(rom, at) ? packLz(tiles) : packHuffman(tiles)
    const { packedSize } = unpackPicture(rom, at)
    rom.fill(0xff, at, at + packedSize)
    // Where it was, if it fits there; otherwise in free space, with the
    // table pointed there for every team that has this logo.
    const to = packed.length <= roomAt(rom, at, 0) && sameBank(at, packed.length) ? at : freeSpace(rom, packed.length, keptBanks(rom))
    if (to < 0) {
      throw new SnesPictureRoomError(
        `This centre ice logo needs ${packed.length - packedSize} bytes more than it had, and the ROM has no free space left that big. ` +
          'Plain areas of one colour pack smallest: fewer colours and less fine detail make it take less room.',
      )
    }
    rom.set(packed, to)
    c.iceTiles.forEach((tilesAt, other) => {
      if (tilesAt !== at) return
      writeU16LE(rom, c.tables.centreIce + other * 8, loRomAddress(to))
      rom[c.tables.centreIce + other * 8 + 2] = loRomBank(to, rom[c.tables.centreIce + other * 8 + 2])
    })
    // A logo of another size gives the map its size; the game centres it by that.
    writeU16LE(rom, c.iceMaps[team], map.width)
    writeU16LE(rom, c.iceMaps[team] + 2, map.height)
    words.forEach((word, i) => writeU16LE(rom, c.iceMaps[team] + MAP_HEADER + i * 2, word))
  }
}

// Free space the editor may use: unused ($FF) bytes at least this many in a
// row, outside the banks whose free space the game's hacks and its team data
// use ($9B, $9C, $9E, $9F). Taken from the end of the longest run, so what is
// left stays in one piece.
const FREE_RUN = 0x100
const KEPT_BANKS = [0x9b, 0x9c, 0x9e, 0x9f]

export function freeSpace(rom: Uint8Array, size: number, kept: number[]): number {
  let best: { start: number; end: number } | null = null
  for (let bank = 0; bank * 0x8000 < rom.length; bank++) {
    if (kept.includes(bank | 0x80)) continue
    const end = Math.min(rom.length, (bank + 1) * 0x8000)
    let start = -1
    for (let i = bank * 0x8000; i <= end; i++) {
      if (i < end && rom[i] === 0xff) {
        if (start < 0) start = i
        continue
      }
      if (start >= 0 && i - start >= FREE_RUN && (!best || i - start > best.end - best.start)) best = { start, end: i }
      start = -1
    }
  }
  // A byte of the run is left before it, so that whatever comes before keeps an $FF after it.
  return best && best.end - best.start - 1 >= size ? best.end - size : -1
}

