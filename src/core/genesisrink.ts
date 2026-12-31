import { readU16, readU32, writeU16 } from './bytes'
import { colorRgb } from './color'
import type { Picture } from './graphics'
import { greyFloorPossible, withGreyFloor } from './greyfloor'
import type { RomProject } from './rom'

// The ice rink of NHL 94 on the Genesis (graphics94.asm's Rinktilelist, IceRink94.map.jim): the whole rink the game
// scrolls over, boards, benches, penalty boxes and ice markings. Its header: a long, the palette's offset from it (two
// lines of 16 colours, the game's palettes 0 and 1: setupIceRinkPal), a long, the map's; then the tile count word (plain
// tiles, bit 15 clear) and the tiles, 32 bytes each; the palette; the map: a word of columns (48), one of rows (113),
// then a word a cell as the video chip has them (bit 15 priority, 13-14 palette line, 12 flipped up and down, 11 left
// and right, the low 11 the tile). updatescroll copies its rows to the screen as the rink scrolls.
//
// Palette lines 2 and 3 are the teams' at play (the home team's and the visitors'): the players on the benches are
// drawn in them (Match Viewer's bench map, 2026-11-20).
//
// Found from setupIceRinkPal: movea.l #Rinktilelist,a0; adda.l (a0),a0; moveq #$F,d0.

const SETUP_PAL = [0x20, 0x7c, -1, -1, -1, -1, 0xd1, 0xd0, 0x70, 0x0f]
const TILE = 32
// Two colours this close (squared distance) are one Genesis colour: under half a step (255 / 7) in each channel, and
// less than one full step in any one.
const NEAR_COLOUR = 3 * 17 ** 2
export const GENESIS_RINK_COLOURS = 64

export interface GenesisRink {
  // Where Rinktilelist is, and its parts.
  at: number
  tilesAt: number
  tileCount: number
  paletteAt: number
  mapAt: number
  width: number
  height: number
  // The map's words, a row after another.
  words: number[]
  // The two lines of the rink's own palette (Genesis colour words).
  palette: number[]
}

export function findGenesisRink(rom: Uint8Array): number | null {
  let found: number | null = null
  for (let at = rom.indexOf(0x20); at >= 0 && at + SETUP_PAL.length <= rom.length; at = rom.indexOf(0x20, at + 1)) {
    if (at & 1 || !SETUP_PAL.every((byte, i) => byte < 0 || rom[at + i] === byte)) continue
    if (found !== null) return null
    found = readU32(rom, at + 2)
  }
  return found
}

// The reverse angle replay's rink (RevRinkTilelist, NHL 94): its own palette, tiles and map, drawn from the other end
// (Match Viewer, 2026-11-27). Found from updatescroll: movea.l #Rinktilelist,a0; btst #4,(sflags4).w; beq.w .0;
// movea.l #RevRinkTilelist,a0.
const UPDATESCROLL = [0x20, 0x7c, -1, -1, -1, -1, 0x08, 0x38, 0x00, 0x04, -1, -1, 0x67, 0x00, 0x00, 0x08, 0x20, 0x7c]
export function findGenesisReverseRink(rom: Uint8Array): number | null {
  const rink = findGenesisRink(rom)
  if (rink === null) return null
  let found: number | null = null
  for (let at = rom.indexOf(0x20); at >= 0 && at + UPDATESCROLL.length + 4 <= rom.length; at = rom.indexOf(0x20, at + 1)) {
    if (at & 1 || !UPDATESCROLL.every((byte, i) => byte < 0 || rom[at + i] === byte) || readU32(rom, at + 2) !== rink) continue
    if (found !== null) return null
    found = readU32(rom, at + UPDATESCROLL.length)
  }
  return found
}

// NHL '95's reverse angle replay has a map of its own over the rink's own tiles (RevRinkTilelist: 48 x 85, no tiles
// or palette; Match Viewer, 2026-11-27). Found from its updatescroll: movea.l #Rinktilelist,a0; adda.l 4(a0),a0; blt;
// btst #4,(sflags4).w; beq.w; movea.l #RevRinkTilelist,a0.
const UPDATESCROLL_95 = [0x20, 0x7c, -1, -1, -1, -1, 0xd1, 0xe8, 0x00, 0x04, 0x6d, 0x00, -1, -1, 0x08, 0x38, 0x00, 0x04, -1, -1, 0x67, 0x00, 0x00, 0x08, 0x20, 0x7c]
function findSharedReverseMap(rom: Uint8Array, rink: number): number | null {
  let found: number | null = null
  for (let at = rom.indexOf(0x20); at >= 0 && at + UPDATESCROLL_95.length + 4 <= rom.length; at = rom.indexOf(0x20, at + 1)) {
    if (at & 1 || !UPDATESCROLL_95.every((byte, i) => byte < 0 || rom[at + i] === byte) || readU32(rom, at + 2) !== rink) continue
    if (found !== null) return null
    found = readU32(rom, at + UPDATESCROLL_95.length)
  }
  return found
}

export type RinkView = 'play' | 'reverse'

export function readGenesisRink(rom: Uint8Array, view: RinkView = 'play'): GenesisRink | null {
  if (view === 'reverse' && findGenesisReverseRink(rom) === null) {
    // NHL '95's: the rink's tiles and palette, its own map.
    const rinkAt = findGenesisRink(rom)
    const rink = rinkAt === null ? null : readGenesisRink(rom, 'play')
    const mapAt = rinkAt === null ? null : findSharedReverseMap(rom, rinkAt)
    if (!rink || mapAt === null || mapAt + 4 > rom.length) return null
    const [width, height] = [readU16(rom, mapAt), readU16(rom, mapAt + 2)]
    if (width !== rink.width || height !== rink.height || mapAt + 4 + width * height * 2 > rom.length) return null
    const words = Array.from({ length: width * height }, (_, i) => readU16(rom, mapAt + 4 + i * 2))
    if (words.some((word) => (word & 0x7ff) >= rink.tileCount)) return null
    return { ...rink, mapAt, words }
  }
  const at = view === 'play' ? findGenesisRink(rom) : findGenesisReverseRink(rom)
  if (at === null || at + 10 > rom.length) return null
  const paletteAt = at + readU32(rom, at)
  const mapAt = at + readU32(rom, at + 4)
  const count = readU16(rom, at + 8)
  // Plain tiles only (the original game's and the league ROMs').
  if (count & 0x8000) return null
  const tilesAt = at + 10
  // The game sends the tiles from where they start, as many as the count says, even past the palette (CDL Season 12
  // counts 456, its last two read from the palette's bytes on).
  if (tilesAt + count * TILE > rom.length || paletteAt + 64 > mapAt || mapAt + 4 > rom.length) return null
  const width = readU16(rom, mapAt)
  const height = readU16(rom, mapAt + 2)
  if (width === 0 || height === 0 || mapAt + 4 + width * height * 2 > rom.length) return null
  const words = Array.from({ length: width * height }, (_, i) => readU16(rom, mapAt + 4 + i * 2))
  if (words.some((word) => (word & 0x7ff) >= count)) return null
  const palette = Array.from({ length: 32 }, (_, i) => readU16(rom, paletteAt + i * 2))
  return { at, tilesAt, tileCount: count, paletteAt, mapAt, width, height, words, palette }
}

// The whole rink as the game draws it, each pixel the number of its colour in the four palette lines (0 where the
// screen's backdrop shows), and the 64 colours: the rink's two lines, then the two teams' (`home` and `away`, 16
// each; grey where not given).
export function drawGenesisRink(rom: Uint8Array, home?: number[], away?: number[], view: RinkView = 'play'): { picture: Picture; palette: number[] } | null {
  const rink = readGenesisRink(rom, view)
  if (!rink) return null
  const width = rink.width * 8
  const picture: Picture = { width, height: rink.height * 8, pixels: new Uint8Array(width * rink.height * 8) }
  rink.words.forEach((word, cell) => {
    const tile = rink.tilesAt + (word & 0x7ff) * TILE
    const line = (word >> 13) & 3
    const [cx, cy] = [(cell % rink.width) * 8, Math.floor(cell / rink.width) * 8]
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const [px, py] = [word & 0x800 ? 7 - x : x, word & 0x1000 ? 7 - y : y]
        const byte = rom[tile + py * 4 + (px >> 1)]
        const colour = px & 1 ? byte & 15 : byte >> 4
        picture.pixels[(cy + y) * width + cx + x] = colour ? line * 16 + colour : 0
      }
    }
  })
  const grey = Array.from({ length: 16 }, (_, i) => (Math.min(7, i >> 1) * 2) * 0x111)
  const palette = [...rink.palette, ...(home ?? grey).slice(0, 16), ...(away ?? grey).slice(0, 16)]
  return { picture, palette }
}

// ------------------------------------------------------------- import
// An edited rink picture (as drawGenesisRink draws it, 384 pixels wide; the rows the game shows in play, 680, or all
// 904) put back into the rink's tiles and map, in place (Match Viewer's reading, 2026-11-27):
// - the tile count stays: the EA logo and the faceoff close-up follow the rink's tiles in video memory, two tiles past
//   its end at most; the reverse rink's must not pass the rink's;
// - the last 24 tiles are the home team's centre ice logo's, loaded over them as a game starts: the cells that show
//   them stay as they are;
// - the replay icon (columns 32-39, rows 85-88) and, on the rink in play, the three stars box (columns 13-18, rows
//   91-94) are read from the map's hidden rows: they stay as they are, and so do the rows the picture leaves out;
// - each cell keeps its priority bit (the boards and glass drawn in front of the players); a cell in a team's palette
//   line (the players on the benches) keeps it, and one in the rink's own two takes whichever of them its pixels fit
//   better (a tie keeps the line it had), so that people drawn where the boards were keep their skin and clothes
//   colours, which only line 1 has (the user's "zombies", 2026-11-28); its pixels are matched to that line's colours;
// - a square that repeats another, turned or not, takes no tile of its own.

export class RinkImportError extends Error {
  // Set where the picture needs more different squares than there is room for: Make it fit can then put it in.
  over = 0
}

export interface RinkImport {
  rom: Uint8Array
  // Tiles the picture needs, and the room there is for it (the count less the centre ice logo's and those kept).
  used: number
  room: number
  // With Make it fit: the squares swapped for the closest ones the rink keeps, the places (8 by 8) that show
  // one, and the pixels that differ from the picture.
  swapped: number
  places: number
  pixels: number
  // Where on this view's picture those places are (each square's top left corner, in pixels).
  at: { x: number; y: number }[]
  // The bench squares of this view moved to the rink's colours (their players' pixels no longer the teams').
  movedToRink: { x: number; y: number }[]
  // The rink colour a picture painted the benches' see-through floor in, now the benches' floor (greyfloor.ts).
  floor?: number
}

// The centre ice logo: the rink's last 24 tiles, which the game fills with the home team's, shown by the same 6 by 4
// cells in every ROM (columns 21-26, rows 44-47 on NHL 94's rink of 113 rows, 42-45 on NHL '95's of 85). Only those
// cells are the logo's: an import used to give another square that matched one of the tiles (plain colour 3) that tile,
// and then took the square for the logo, so that it could not be changed again (found by a test, 2026-12-31).
const CENTRE_TILES = 24
const CENTRE_COLS = [21, 26]
export function isCentreIce(rink: Pick<GenesisRink, 'words' | 'width' | 'height' | 'tileCount'>, cell: number): boolean {
  const [col, row] = [cell % rink.width, Math.floor(cell / rink.width)]
  const top = rink.height === 85 ? 42 : 44
  return (rink.words[cell] & 0x7ff) >= rink.tileCount - CENTRE_TILES && col >= CENTRE_COLS[0] && col <= CENTRE_COLS[1] && row >= top && row < top + 4
}
const SHOWN_ROWS = 85

// The squares of NHL 94's rink drawn in the teams' palette lines in the original game: the benches (the seated players)
// and the penalty boxes (the seat in the teams' colour 14, the floor see-through), on the rink and, mirrored, on the
// reverse angle replay's. A league redraws them in its own colours, and a picture exported from another ROM (the
// original game's, often) shows that ROM's: an import can keep them as the ROM has them (a league user, 2026-11-29:
// the league's penalty boxes and benches lost to a picture drawn on the original game's export).
const BENCH_COLS: Record<RinkView, number[]> = { play: [4, 5], reverse: [42, 43] }
const BENCH_ROWS = [
  [30, 41],
  [47, 58],
]
const BOX_COLS: Record<RinkView, number[]> = { play: [42, 43], reverse: [4, 5] }
const BOX_ROWS = [
  [38, 42],
  [49, 53],
]
// The original game's benches and penalty boxes: each square's see-through pixels (64 of '1' see-through or '0', row
// by row) hashed (32-bit FNV-1a, 8 hex digits), the squares in teamAreaCells' order sorted. Only those squares a
// picture shows as the original game or this ROM has them are held on an import: a league user drew grey penalty
// boxes and found them put back clear by the tick box (2026-11-30).
const ORIGINAL_TEAM_AREAS: Record<RinkView, string> = {
  play:
    '1f21484ac6037216fd9e81a5f0b7425dc7d96ac5218897cec7d96ac58d1c522ec7d96ac58d1c522ec7d96ac58d1c522ec7d96ac58d1c522ec7d96ac58d1c522ec7d96ac58d1c522e9c96df055ea30c45c7d96ac58d1c522e9c96df055ea30c45dc58880553ad785f9c96df055ea30c4552a148d54bb6c1e49c96df052dc70095dce9358ddce9358d1f21484ac6037216fd9e81a5f0b7425dc7d96ac5218897ce9c96df055ea30c45c7d96ac58d1c522e9c96df055ea30c45c7d96ac58d1c522e9c96df055ea30c45c7d96ac58d1c522efe43eb8a9bb7b9fcc7d96ac58d1c522eabee26f2e355b157c7d96ac58d1c522ec7d96ac58d1c522ec7d96ac58d1c522edc58880553ad785f52a148d54bb6c1e4',
  reverse:
    '09753f30c6330f949b26ebb195b595e59df92594c7d96ac5ed0de728c7d96ac5ed0de728c7d96ac5ed0de728c7d96ac5ed0de728c7d96ac5ed0de728c7d96ac549af45459c96df05ed0de728c7d96ac549af45459c96df05ed0de728c7d96ac549af45459c96df05ca354bc3bc2e8b8552a148d59c96df05d1cbb28a2dc70095dce9358ddce9358d09753f30c6330f949b26ebb195b595e549af45459c96df059df92594c7d96ac549af45459c96df05ed0de728c7d96ac549af45459c96df05ed0de728c7d96ac55e08ae5e8f082b44ed0de728c7d96ac533b1331750c23204ed0de728c7d96ac5ed0de728c7d96ac5ed0de728c7d96ac5ed0de728c7d96ac5ca354bc3bc2e8b85d1cbb28a2dc70095',
}
const shapeHash = (shape: string) => {
  let h = 0x811c9dc5
  for (let i = 0; i < shape.length; i++) h = Math.imul(h ^ shape.charCodeAt(i), 0x01000193) >>> 0
  return h.toString(16).padStart(8, '0')
}

// The cells (row by row, `width` across) of the benches and penalty boxes of a view.
export function teamAreaCells(view: RinkView, width: number, boxes = true): Set<number> {
  const cells = new Set<number>()
  for (const [cols, rows] of [
    [BENCH_COLS[view], BENCH_ROWS],
    ...(boxes ? [[BOX_COLS[view], BOX_ROWS] as const] : []),
  ] as const) {
    for (const [first, last] of rows) for (let row = first; row <= last; row++) for (const col of cols) cells.add(row * width + col)
  }
  return cells
}
const KEPT_AREAS: Record<RinkView, { col: [number, number]; row: [number, number] }[]> = {
  play: [
    { col: [32, 39], row: [85, 88] },
    { col: [13, 18], row: [91, 94] },
  ],
  reverse: [{ col: [32, 39], row: [85, 88] }],
}

// Where a picture's new squares are, as the largest groups of them that touch, in pixels: ", most of them at x 88 to 223, y 0 to
// 39 (70 squares) and ...".
function areasOf(cells: number[], width: number): string {
  const left = new Set(cells)
  const groups: number[][] = []
  for (const start of cells) {
    if (!left.has(start)) continue
    left.delete(start)
    const group = [start]
    for (let i = 0; i < group.length; i++) {
      const [col, row] = [group[i] % width, Math.floor(group[i] / width)]
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const [c, r] = [col + dx, row + dy]
          const next = r * width + c
          if (c >= 0 && c < width && left.has(next)) {
            left.delete(next)
            group.push(next)
          }
        }
      }
    }
    groups.push(group)
  }
  const largest = groups.sort((a, b) => b.length - a.length).slice(0, 3).filter((group) => group.length >= Math.max(2, cells.length / 20))
  if (largest.length === 0) return ''
  const describe = (group: number[]) => {
    const cols = group.map((cell) => cell % width)
    const rows = group.map((cell) => Math.floor(cell / width))
    const [x0, x1, y0, y1] = [Math.min(...cols) * 8, Math.max(...cols) * 8 + 7, Math.min(...rows) * 8, Math.max(...rows) * 8 + 7]
    return `x ${x0} to ${x1}, y ${y0} to ${y1} (${group.length} ${group.length === 1 ? 'square' : 'squares'})`
  }
  const texts = largest.map(describe)
  const listed = texts.length === 1 ? texts[0] : `${texts.slice(0, -1).join('; ')} and ${texts[texts.length - 1]}`
  return `, ${largest.reduce((n, group) => n + group.length, 0) === cells.length ? 'at' : 'most of them at'} ${listed}`
}

// A guide for drawing on the rink (board ads and the like), not to be imported: the rows the game shows in play, an
// 8-pixel grid (each square of the grid is one the rink stores), the boards bright (every square within two of the
// ice: the boards all round, the benches, the penalty boxes and the glass at the ends), everything else dimmed, the ice
// (see-through in the export) its own pale blue, and the centre ice logo's block, which an import keeps, red.
// `palette` is the 64 colours the page draws the rink in.
export function genesisRinkGuide(rom: Uint8Array, view: RinkView, palette: number[]): { rgba: Uint8Array; width: number; height: number; boards: number } | null {
  const rink = readGenesisRink(rom, view)
  const drawn = drawGenesisRink(rom, palette.slice(32, 48), palette.slice(48, 64), view)
  if (!rink || !drawn) return null
  const across = rink.width
  const down = Math.min(SHOWN_ROWS, rink.height)
  const [width, height] = [across * 8, down * 8]
  const pixelAt = (x: number, y: number) => drawn.picture.pixels[y * drawn.picture.width + x]
  // The ice: squares mostly see-through or in the ice's own colours.
  const ICE = [0, 1, 2, 8, 9, 10, 11, 13, 15]
  const ice = new Set<number>()
  for (let cell = 0; cell < across * down; cell++) {
    const [cx, cy] = [(cell % across) * 8, Math.floor(cell / across) * 8]
    let n = 0
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) if (ICE.includes(pixelAt(cx + x, cy + y))) n++
    if (n >= 40) ice.add(cell)
  }
  const boards = new Set<number>()
  for (let cell = 0; cell < across * down; cell++) {
    if (ice.has(cell)) continue
    const [col, row] = [cell % across, Math.floor(cell / across)]
    for (let dr = -2; dr <= 2 && !boards.has(cell); dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        if (col + dc >= 0 && col + dc < across && ice.has((row + dr) * across + col + dc)) {
          boards.add(cell)
          break
        }
      }
    }
  }
  const rgba = new Uint8Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = Math.floor(y / 8) * across + Math.floor(x / 8)
      const c = pixelAt(x, y)
      let [r, g, b] = c === 0 ? [200, 235, 255] : colorRgb(palette[c])
      if (isCentreIce(rink, cell)) [r, g, b] = [r * 0.4 + 150, g * 0.4, b * 0.4]
      else if (!boards.has(cell)) [r, g, b] = [r * 0.4, g * 0.4, b * 0.4]
      if (x % 8 === 0 || y % 8 === 0) [r, g, b] = [r * 0.6 + 90, g * 0.6 + 90, b * 0.6 + 90]
      rgba.set([Math.round(r), Math.round(g), Math.round(b), 255], (y * width + x) * 4)
    }
  }
  return { rgba, width, height, boards: boards.size }
}

// A cell of a view's map: its index (row by row), or a point in it (in pixels, such as a square's top left corner).
export type RinkCell = number | { x: number; y: number }

// `fit`: where the picture needs more different squares than there is room for, swap those that differ least from
// another square (weighed by how many places show them) for the closest one, until it fits: with true (Make it fit on
// an import) whichever look least different, the rink's own as well as the picture's new ones, or with 'keep-new' the
// rink's own first, so that a stroke in Edit the rink stays as drawn and room is made from the rink's nearly matching
// squares (NHL '95's rink has no spare room at all; the user found strokes refused, 2026-11-28). `other`: on NHL '95, a
// picture for the other view's map too (which shares the tiles), in place of its own drawing.
// `choice.keep`: cells of this view whose squares stay exactly as the picture has them (wherever else they show, the
// other view's map too); `choice.allow`: where given, only the squares these cells show may be swapped. Where that
// leaves too little room, the import is refused (`over`: how many more squares must go). `choice.hold`: the benches and
// penalty boxes (NHL 94) stay as the ROM has them where the picture shows them as the original game or this ROM has
// them. `choice.floor` (pictures, not strokes): a bench floor painted in a rink colour goes in as the benches' floor.
export function importGenesisRink(
  rom: Uint8Array,
  view: RinkView,
  image: { rgba: Uint8Array | Uint8ClampedArray; width: number; height: number },
  palette: number[],
  fit: boolean | 'keep-new' = false,
  other?: { rgba: Uint8Array | Uint8ClampedArray; width: number; height: number },
  choice: { keep?: Iterable<RinkCell>; allow?: Iterable<RinkCell>; room?: (cells: { x: number; y: number }[]) => void; shared?: number[]; squares?: Map<number, { bytes: Uint8Array; line: number }>; hold?: boolean; floor?: boolean } = {},
): RinkImport {
  const rink = readGenesisRink(rom, view)
  if (!rink || rink.height < SHOWN_ROWS) throw new RinkImportError("This ROM's rink is not laid out as the original game's, so a picture cannot be put in.")
  const fullHeight = rink.height * 8
  const shown = SHOWN_ROWS * 8
  if (image.width !== rink.width * 8 || (image.height !== fullHeight && image.height !== shown)) {
    throw new RinkImportError(`The picture must be ${rink.width * 8} pixels wide and ${shown} or ${fullHeight} tall, as Export as PNG saves it; this one is ${image.width} by ${image.height}.`)
  }
  // The maps the tiles are drawn by: this view's, and on NHL '95 the other view's too, which shares them. The other
  // keeps its picture: its squares go in again from its own drawing, so the tiles serve both.
  const otherView: RinkView = view === 'play' ? 'reverse' : 'play'
  const otherRink = readGenesisRink(rom, otherView)
  const sharing = otherRink !== null && otherRink.tilesAt === rink.tilesAt && otherRink.mapAt !== rink.mapAt
  const drawnAs = (v: RinkView) => {
    const d = drawGenesisRink(rom, palette.slice(32, 48), palette.slice(48, 64), v)!.picture
    const rgba = new Uint8Array(d.width * d.height * 4)
    d.pixels.forEach((c, i) => {
      if (c) rgba.set([...colorRgb(palette[c]), 255], i * 4)
    })
    return { rgba, width: d.width, height: Math.min(d.height, image.height) }
  }
  const maps = [
    { rink, view, image, original: drawGenesisRink(rom, palette.slice(32, 48), palette.slice(48, 64), view)!.picture },
    ...(sharing ? [{ rink: otherRink!, view: otherView, image: other ?? drawnAs(otherView), original: drawGenesisRink(rom, palette.slice(32, 48), palette.slice(48, 64), otherView)!.picture }] : []),
  ]
  // A cell of a map, as one number.
  const MAP_CELLS = 0x10000
  const mapOf = (id: number) => maps[Math.floor(id / MAP_CELLS)]
  const centreFrom = rink.tileCount - CENTRE_TILES
  // The benches and penalty boxes, where they are to stay (NHL 94: its two views have tiles of their own).
  // Only the squares the picture shows with the see-through pixels of the original game's or this ROM's (a picture
  // drawn on another ROM's export): a square drawn otherwise (grey penalty boxes over clear ones) goes in.
  const held = new Set<number>()
  if (choice.hold && !sharing) {
    const back = colorRgb(palette[0])
    const cells = [...teamAreaCells(view, rink.width)].sort((a, b) => a - b)
    const original = ORIGINAL_TEAM_AREAS[view].length === cells.length * 8 ? ORIGINAL_TEAM_AREAS[view] : ''
    cells.forEach((cell, k) => {
      const [cx, cy] = [(cell % rink.width) * 8, Math.floor(cell / rink.width) * 8]
      let [pictured, own] = ['', '']
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const i = (cy + y) * image.width + cx + x
          const [r, g, b] = [image.rgba[i * 4], image.rgba[i * 4 + 1], image.rgba[i * 4 + 2]]
          // The backdrop drawn solid in its colour is see-through still.
          const clear = image.rgba[i * 4 + 3] < 128 || (back[0] - r) ** 2 + (back[1] - g) ** 2 + (back[2] - b) ** 2 <= NEAR_COLOUR
          pictured += clear ? '1' : '0'
          own += maps[0].original.pixels[i] === 0 ? '1' : '0'
        }
      }
      if (pictured === own || shapeHash(pictured) === original.slice(k * 8, k * 8 + 8)) held.add(cell)
    })
  }
  const kept = (id: number) => {
    const { rink: r, view: v, image: img } = mapOf(id)
    const cell = id % MAP_CELLS
    const [col, row] = [cell % r.width, Math.floor(cell / r.width)]
    // The reverse angle's rows past those the game shows hold nothing of a picture's: a play picture flipped for it
    // (as leagues make them) would put the play rink's hidden rows there, mirrored, using up room (the review of
    // 2026-11-29).
    if (v === 'reverse' && row >= SHOWN_ROWS) return true
    if (id < MAP_CELLS && held.has(cell)) return true
    return row >= img.height / 8 || isCentreIce(r, cell) || KEPT_AREAS[v].some((a) => col >= a.col[0] && col <= a.col[1] && row >= a.row[0] && row <= a.row[1])
  }
  const ids = maps.flatMap((m, k) => m.rink.words.map((_, cell) => k * MAP_CELLS + cell))
  const wordOf = (id: number) => mapOf(id).rink.words[id % MAP_CELLS]
  // The tiles the kept cells show keep their place and their pixels. So do the centre ice logo's, which no other square
  // may use: the game puts each home team's logo in them.
  const pinned = new Set<number>()
  for (const id of ids) if (kept(id) && (wordOf(id) & 0x7ff) < centreFrom) pinned.add(wordOf(id) & 0x7ff)
  const free = Array.from({ length: centreFrom }, (_, t) => t).filter((t) => !pinned.has(t))

  const rgb = palette.map((word) => colorRgb(word))
  const pixelOf = (bytes: Uint8Array, x: number, y: number) => (x & 1 ? bytes[y * 4 + (x >> 1)] & 15 : bytes[y * 4 + (x >> 1)] >> 4)
  // A tile's four turnings, as keys, with the flip bits that draw the stored tile so: none, left-right, up-down, both.
  const variants = (bytes: Uint8Array): [string, number][] =>
    [0, 0x800, 0x1000, 0x1800].map((flip) => {
      let key = ''
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) key += pixelOf(bytes, flip & 0x800 ? 7 - x : x, flip & 0x1000 ? 7 - y : y).toString(16)
      return [key, flip]
    })
  const known = new Map<string, { tile: number; flip: number }>()
  const remember = (tile: number, bytes: Uint8Array) => {
    for (const [key, flip] of variants(bytes)) if (!known.has(key)) known.set(key, { tile, flip })
  }
  for (const t of pinned) remember(t, rom.subarray(rink.tilesAt + t * TILE, rink.tilesAt + (t + 1) * TILE))
  // The squares the rink has now in the cells a picture replaces: how many of the room they take, and which squares of a
  // picture are new, for a picture that needs too many.
  const before = new Set<string>()
  let usedBefore = 0
  ids.forEach((id) => {
    if (kept(id)) return
    const t = wordOf(id) & 0x7ff
    const turnings = variants(rom.subarray(rink.tilesAt + t * TILE, rink.tilesAt + (t + 1) * TILE))
    if (turnings.some(([key]) => known.has(key) || before.has(key))) return
    usedBefore++
    for (const [key] of turnings) before.add(key)
  })

  // Whether a picture's pixel is palette colour `c`: the same, or within half a step of the Genesis's colours (a
  // picture made elsewhere may save them a little off; the review of 2026-11-29).
  const near = (c: number, r: number, g: number, b: number) => (rgb[c][0] - r) ** 2 + (rgb[c][1] - g) ** 2 + (rgb[c][2] - b) ** 2 <= NEAR_COLOUR
  // Whether the picture differs from the rink as drawn in the 8x8 cell at (cx, cy).
  const picturedChanged = (image: { rgba: Uint8Array | Uint8ClampedArray; width: number }, original: Picture, cx: number, cy: number) => {
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const i = (cy + y) * image.width + cx + x
        const was = original.pixels[i]
        if (image.rgba[i * 4 + 3] < 128) {
          if (was !== 0) return true
          continue
        }
        // The backdrop, drawn solid in its colour (a picture made elsewhere), is the backdrop still.
        if (!near(was, image.rgba[i * 4], image.rgba[i * 4 + 1], image.rgba[i * 4 + 2])) return true
      }
    }
    return false
  }
  // A changed cell of team line `line` as that line's square: each pixel the colour the cell has there now, or a colour
  // every team has the same; null where a pixel is neither. The cell's colours are read in its own team's line, or
  // else in the other team's: the reverse angle's rink has the benches the other way round (home on line 2 at the
  // top), so a play rink picture flipped for it shows each bench in the other team's colours (a league user,
  // 2026-11-29: jerseys wrong in the reverse angle). The players keep their colour numbers, on the cell's own line.
  const shared = choice.shared ?? []
  // Each line exactly first, then with the shared colours: a team whose own colours equal the shared ones (black and
  // dark grey, say) would otherwise fit its own line by those, never trying the other, and its players' pixels would
  // stay black whoever plays (the review of 2026-11-29).
  const inTeamLine = (image: { rgba: Uint8Array | Uint8ClampedArray; width: number }, original: Picture, cx: number, cy: number, line: number) => {
    for (const withShared of [false, true]) {
      for (const from of [line, line === 2 ? 3 : 2]) {
        const bytes = new Uint8Array(TILE)
        let fits = true
        for (let y = 0; y < 8 && fits; y++) {
          for (let x = 0; x < 8; x++) {
            const i = (cy + y) * image.width + cx + x
            const was = original.pixels[i] & 15
            let colour = 0
            if (image.rgba[i * 4 + 3] >= 128) {
              const [r, g, b] = [image.rgba[i * 4], image.rgba[i * 4 + 1], image.rgba[i * 4 + 2]]
              const same = (c: number) => near(c, r, g, b)
              // The backdrop, drawn solid in its colour, is the backdrop still (before a shared colour that looks alike).
              if (was === 0 && same(0)) continue
              const c = was !== 0 && same(from * 16 + was) ? was : withShared ? shared.find((s) => same(line * 16 + s)) : undefined
              if (c === undefined) {
                fits = false
                break
              }
              colour = c
            }
            bytes[y * 4 + (x >> 1)] |= x & 1 ? colour : colour << 4
          }
        }
        if (fits) return bytes
      }
    }
    return null
  }
  // A picture made from another ROM (the original game's, often) shows the team lines' squares in that ROM's team
  // colours, which differ from this one's: every bench square then looked changed, and lost its team colours or took
  // the other ROM's art (the review of 2026-11-29). So each team line's colours in the picture are read from the
  // picture itself: for each colour number, the colour most of that line's pixels showing it have. A square that is
  // those colours, pixel for pixel, is the ROM's own square, unchanged.
  const pictureColours = maps.map(({ rink: r, image: img, original }) => {
    const counts = [2, 3].map(() => Array.from({ length: 16 }, () => new Map<string, number>()))
    for (let cell = 0; cell < r.words.length; cell++) {
      const line = (r.words[cell] >> 13) & 3
      const [cx, cy] = [(cell % r.width) * 8, Math.floor(cell / r.width) * 8]
      if (line < 2 || cy + 8 > img.height) continue
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const i = (cy + y) * img.width + cx + x
          const n = original.pixels[i] & 15
          if (n === 0 || img.rgba[i * 4 + 3] < 128) continue
          const key = `${img.rgba[i * 4]},${img.rgba[i * 4 + 1]},${img.rgba[i * 4 + 2]}`
          const count = counts[line - 2][n]
          count.set(key, (count.get(key) ?? 0) + 1)
        }
      }
    }
    // Taken as other team colours only where two or more of a line's colour numbers show colours other than the page's
    // (other teams differ in several; many colours are every team's): a picture of this ROM with one colour repainted
    // all over (every shadow, every box seat) is a repaint, to go in (the review of 2026-11-29).
    return counts.map((line, k) => {
      const colours = line.map((count) => [...count].sort((a, b) => b[1] - a[1])[0]?.[0].split(',').map(Number))
      let other = 0
      colours.forEach((c, n) => {
        if (!c || [...line[n].values()].reduce((a, b) => a + b, 0) < 8) return
        const page = rgb[(k + 2) * 16 + n]
        if ((page[0] - c[0]) ** 2 + (page[1] - c[1]) ** 2 + (page[2] - c[2]) ** 2 > NEAR_COLOUR) other++
      })
      return other >= 2 ? colours : null
    })
  })
  const asPictured = (k: number, image: { rgba: Uint8Array | Uint8ClampedArray; width: number }, original: Picture, cx: number, cy: number, line: number) => {
    const colours = pictureColours[k][line - 2]
    if (!colours) return false
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const i = (cy + y) * image.width + cx + x
        const n = original.pixels[i] & 15
        const clear = image.rgba[i * 4 + 3] < 128
        if (n === 0) {
          if (!clear && !near(0, image.rgba[i * 4], image.rgba[i * 4 + 1], image.rgba[i * 4 + 2])) return false
          continue
        }
        const want = colours[n]
        if (clear || !want || (want[0] - image.rgba[i * 4]) ** 2 + (want[1] - image.rgba[i * 4 + 1]) ** 2 + (want[2] - image.rgba[i * 4 + 2]) ** 2 > NEAR_COLOUR) return false
      }
    }
    return true
  }
  // A bench square whose only change is its see-through floor painted in one rink colour (a league user painting the
  // floor grey found the squares leaving the teams' lines, their grey and players a shade off, 2026-11-30): where the
  // ROM can have the benches' floor (NHL 94), the square stays as the ROM has it and that colour becomes the floor's.
  // Pictures only (`choice.floor`): a stroke in Edit the rink is drawn as it is.
  const floorCells = choice.floor && !sharing && greyFloorPossible(rom) ? teamAreaCells(view, rink.width, false) : new Set<number>()
  const floorColours = new Map<number, number>()
  const RINK_COLOURS = [...Array.from({ length: 15 }, (_, i) => i + 1), ...Array.from({ length: 15 }, (_, i) => i + 17)]
  // Only a square most of whose see-through pixels are painted (three in four) counts: a stray pixel or two drawn on the
  // floor (a stick's end) would otherwise turn the whole floor of both benches its colour (the review of 2026-11-30).
  const floorOnly = (k: number, image: { rgba: Uint8Array | Uint8ClampedArray; width: number }, original: Picture, cx: number, cy: number, line: number): number | null => {
    let colour: number | null = null
    let [painted, left] = [0, 0]
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const i = (cy + y) * image.width + cx + x
        const was = original.pixels[i] & 15
        const clear = image.rgba[i * 4 + 3] < 128
        const [r, g, b] = [image.rgba[i * 4], image.rgba[i * 4 + 1], image.rgba[i * 4 + 2]]
        if (was === 0) {
          if (clear || near(0, r, g, b)) {
            left++
            continue
          }
          const c: number | undefined = colour !== null && near(colour, r, g, b) ? colour : RINK_COLOURS.find((n) => near(n, r, g, b))
          if (c === undefined || (colour !== null && c !== colour)) return null
          colour = c
          painted++
          continue
        }
        // The players and the bench as they are, in either team's colours or the picture's own for them (a square in
        // the rink's lines: in its own line).
        if (clear) return null
        if (line < 2) {
          if (!near(line * 16 + was, r, g, b)) return null
          continue
        }
        const pictured = pictureColours[k][line - 2]?.[was]
        const asBefore =
          near(line * 16 + was, r, g, b) || near((line === 2 ? 3 : 2) * 16 + was, r, g, b) || (pictured !== undefined && (pictured[0] - r) ** 2 + (pictured[1] - g) ** 2 + (pictured[2] - b) ** 2 <= NEAR_COLOUR)
        if (!asBefore) return null
      }
    }
    return painted >= 3 * left ? colour : null
  }
  const movedToRink: { x: number; y: number }[] = []
  // Each cell's square from the picture: each pixel to the nearest of the cell's line's colours, or the backdrop
  // (colour 0); a tie keeps what was there. A cell in line 0 or 1 takes the one of the two that fits it better.
  const squareOf = new Map<number, Uint8Array>()
  const lineFor = new Map<number, number>()
  const lineAt = (id: number) => lineFor.get(id) ?? (wordOf(id) >> 13) & 3
  for (const id of ids) {
    if (kept(id)) continue
    const { rink: r, image, original } = mapOf(id)
    const cell = id % MAP_CELLS
    // A square given as it is, colour numbers and line (benches copied from another ROM).
    const given = id < MAP_CELLS ? choice.squares?.get(cell) : undefined
    if (given) {
      squareOf.set(id, given.bytes)
      lineFor.set(id, given.line)
      continue
    }
    const own = (r.words[cell] >> 13) & 3
    const [cx, cy] = [(cell % r.width) * 8, Math.floor(cell / r.width) * 8]
    const inLine = (line: number) => {
      const choices = [0, ...Array.from({ length: 15 }, (_, i) => line * 16 + i + 1)]
      const bytes = new Uint8Array(TILE)
      let total = 0
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const i = (cy + y) * image.width + cx + x
          const [r, g, b] = [image.rgba[i * 4], image.rgba[i * 4 + 1], image.rgba[i * 4 + 2]]
          const was = original.pixels[i]
          // A see-through pixel (as Export as PNG saves the backdrop) is the backdrop.
          if (image.rgba[i * 4 + 3] < 128) continue
          let best = choices[0]
          let bestDistance = Infinity
          for (const c of choices) {
            const d = (rgb[c][0] - r) ** 2 + (rgb[c][1] - g) ** 2 + (rgb[c][2] - b) ** 2
            if (d < bestDistance || (d === bestDistance && c === was)) [best, bestDistance] = [c, d]
          }
          total += bestDistance
          const colour = best === 0 ? 0 : best - line * 16
          bytes[y * 4 + (x >> 1)] |= x & 1 ? colour : colour << 4
        }
      }
      return { bytes, total }
    }
    let chosen = inLine(own)
    if (own <= 1 && chosen.total > 0) {
      const other = inLine(1 - own)
      if (other.total < chosen.total) {
        chosen = other
        lineFor.set(id, 1 - own)
      }
      // A bench square in the rink's lines (the benches' edges) with only its floor painted, in a colour neither line
      // can give it with the rest: as the team-line squares below, the floor goes in as the benches' floor.
      const floor = chosen.total > 0 && floorCells.has(id) ? floorOnly(Math.floor(id / MAP_CELLS), image, original, cx, cy, own) : null
      if (floor !== null) {
        const bytes = new Uint8Array(TILE)
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bytes[y * 4 + (x >> 1)] |= (original.pixels[(cy + y) * image.width + cx + x] & 15) << (x & 1 ? 0 : 4)
        chosen = { bytes, total: 0 }
        lineFor.delete(id)
        floorColours.set(floor, (floorColours.get(floor) ?? 0) + 1)
      }
    }
    // A cell in a team's line (the seated bench players) that the picture changes: what is drawn there is meant to stay
    // as drawn, and a team's line takes each team's colours (a league user found a painted bench floor changing with
    // the teams, 2026-11-29). Where every changed pixel is a colour all teams have the same (`choice.shared`), the cell
    // keeps its team line, the players' pixels their team colours. Otherwise it moves to the rink's lines, and the
    // players' pixels in it keep the colours they have in the editor, for every team (Match Viewer, 2026-11-29: the
    // jerseys' and pants' colours lost in those cells).
    const k = Math.floor(id / MAP_CELLS)
    if (own >= 2 && (!picturedChanged(image, original, cx, cy) || asPictured(k, image, original, cx, cy, own))) {
      // The ROM's own square, colour number for colour number.
      const bytes = new Uint8Array(TILE)
      for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bytes[y * 4 + (x >> 1)] |= (original.pixels[(cy + y) * image.width + cx + x] & 15) << (x & 1 ? 0 : 4)
      chosen = { bytes, total: 0 }
    } else if (own >= 2) {
      const kept = inTeamLine(image, original, cx, cy, own)
      const floor = kept || !floorCells.has(id) ? null : floorOnly(k, image, original, cx, cy, own)
      if (kept) chosen = { bytes: kept, total: 0 }
      else if (floor !== null) {
        // Only the bench's floor painted, in a rink colour no team line has: the square stays the ROM's (players in
        // their team colours, the floor see-through) and the floor goes in as the benches' floor (greyfloor.ts).
        const bytes = new Uint8Array(TILE)
        for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) bytes[y * 4 + (x >> 1)] |= (original.pixels[(cy + y) * image.width + cx + x] & 15) << (x & 1 ? 0 : 4)
        chosen = { bytes, total: 0 }
        floorColours.set(floor, (floorColours.get(floor) ?? 0) + 1)
      } else {
        const [a, b] = [inLine(0), inLine(1)]
        chosen = b.total < a.total ? b : a
        lineFor.set(id, b.total < a.total ? 1 : 0)
        if (id < MAP_CELLS) movedToRink.push({ x: cx, y: cy })
      }
    }
    squareOf.set(id, chosen.bytes)
  }

  // The picture's different squares the rink does not keep, each once however turned: the first cell showing it, and
  // how many show it.
  const fresh = new Map<string, { bytes: Uint8Array; cells: number[] }>()
  const freshKey = new Map<string, string>()
  const added: number[] = []
  for (const [cell, bytes] of squareOf) {
    const turnings = variants(bytes)
    if (known.has(turnings[0][0])) continue
    const seen = freshKey.get(turnings[0][0])
    if (seen) {
      fresh.get(seen)!.cells.push(cell)
      continue
    }
    fresh.set(turnings[0][0], { bytes, cells: [cell] })
    for (const [key] of turnings) freshKey.set(key, turnings[0][0])
    // Only the picture's own map adds squares (the other's are there already).
    if (!before.has(turnings[0][0]) && cell < MAP_CELLS) added.push(cell)
  }
  // `choice.room`: told which cells of this view show a square that takes some of the room (only those can free any).
  // A team line's square is never merged (below), so it is not offered.
  if (choice.room) choice.room([...fresh.values()].flatMap((f) => f.cells.filter((c) => c < MAP_CELLS && lineAt(c) < 2).map((c) => ({ x: (c % rink.width) * 8, y: Math.floor(c / rink.width) * 8 }))))
  const used = fresh.size
  if (used > free.length && !fit) {
    const spare = Math.max(0, free.length - usedBefore)
    const error = new RinkImportError(
      `This picture needs ${used - free.length} more different squares of 8 by 8 pixels than the rink has room for (${used} of ${free.length}). ` +
        `The rink as it is uses ${usedBefore}, so a picture can add only ${spare} new ${spare === 1 ? 'square' : 'squares'}, and this one adds ${added.length}` +
        `${areasOf(added, rink.width)}. A square that repeats another exactly, or another turned round, costs nothing: draw on a grid of 8 by 8 pixels from ` +
        `the top left corner, and copy whole squares where a pattern repeats (seats, crowd, walls).`,
    )
    error.over = used - free.length
    throw error
  }

  // Make it fit. A square's pixels in its four turnings, and how far two squares are apart drawn in one line's
  // colours (summed squared distance of their colours; the backdrop is colour 0's).
  const pixelsOf = (bytes: Uint8Array) => [0, 0x800, 0x1000, 0x1800].map((flip) => Uint8Array.from({ length: 64 }, (_, i) => pixelOf(bytes, flip & 0x800 ? 7 - (i % 8) : i % 8, flip & 0x1000 ? 7 - (i >> 3) : i >> 3)))
  const lineDistance = [0, 1, 2, 3].map((line) => {
    const colour = (c: number) => rgb[c === 0 ? 0 : line * 16 + c]
    // See-through (colour 0) is never like a solid colour, whatever their RGB: on a ROM where a line's colour 6 is the
    // backdrop's $EEE (NHL '95 W18), they matched at no cost, and a stroke merged a see-through square into a solid one
    // unseen (no outline, yet fans hidden over it; the review of 2026-11-28).
    const OPAQUE_VS_CLEAR = 3 * 255 ** 2
    return Array.from({ length: 256 }, (_, k) => {
      if ((k >> 4 === 0) !== ((k & 15) === 0)) return OPAQUE_VS_CLEAR
      const [a, b] = [colour(k >> 4), colour(k & 15)]
      return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
    })
  })
  const apart = (a: Uint8Array, b: Uint8Array, line: number) => {
    const table = lineDistance[line]
    let d = 0
    for (let i = 0; i < 64; i++) d += table[(a[i] << 4) | b[i]]
    return d
  }
  // The tiles the rink keeps, as pixels, to swap a square for.
  const pinnedPixels = [...pinned].map((tile) => ({ tile, turnings: pixelsOf(rom.subarray(rink.tilesAt + tile * TILE, rink.tilesAt + (tile + 1) * TILE)) }))
  const keys = [...fresh.keys()]
  const freshPixels = new Map(keys.map((key) => [key, pixelsOf(fresh.get(key)!.bytes)[0]]))
  const freshTurnings = new Map(keys.map((key) => [key, pixelsOf(fresh.get(key)!.bytes)]))
  const lineOf = (key: string) => lineAt(fresh.get(key)!.cells[0])
  const keptKeys = new Set(keys)
  const swappedKeys = new Set<string>()
  if (used > free.length) {
    // The cost of swapping a square away: its distance to the nearest other square (kept by the rink, or one of the
    // picture's still in), times the places that show it. The cheapest goes first, until the rest fit.
    const nearest = (key: string) => {
      const [own, line] = [freshPixels.get(key)!, lineOf(key)]
      let best = Infinity
      for (const { turnings } of pinnedPixels) for (const t of turnings) best = Math.min(best, apart(own, t, line))
      for (const other of keptKeys) if (other !== key) for (const t of freshTurnings.get(other)!) best = Math.min(best, apart(own, t, line))
      return best * fresh.get(key)!.cells.length
    }
    const cost = new Map(keys.map((key) => [key, nearest(key)]))
    // The squares the given cells show, as keys.
    const keysAt = (cells: Iterable<RinkCell>) => {
      const found = new Set<string>()
      for (const c of cells) {
        const cell = typeof c === 'number' ? c : Math.floor(c.y / 8) * rink.width + Math.floor(c.x / 8)
        const bytes = squareOf.get(cell)
        const key = bytes && freshKey.get(variants(bytes)[0][0])
        if (key) found.add(key)
      }
      return found
    }
    const keep = keysAt(choice.keep ?? [])
    const allow = choice.allow && keysAt(choice.allow)
    // A team line's square (the bench players) is never merged: two that look alike in the two teams the page draws
    // can differ in another's colours (the review of 2026-11-29).
    const may = (key: string) => !keep.has(key) && (!allow || allow.has(key)) && lineOf(key) < 2
    // Make it fit swaps whichever squares look least different, the rink's own too: at first it swapped only those
    // the picture adds (the review of 2026-11-27), but users want what they drew kept, and merging nearly identical
    // squares of boards or ice shows less; the page previews every swap before it goes in, and keeps the squares
    // clicked there. 'keep-new' takes the rink's own first, and the picture's when that is not enough.
    let preferred = fit === 'keep-new'
    while (keptKeys.size > free.length) {
      let cheapest = ''
      for (const key of keptKeys) if (may(key) && (!preferred || before.has(key)) && (!cheapest || cost.get(key)! < cost.get(cheapest)!)) cheapest = key
      if (!cheapest && preferred) {
        preferred = false
        continue
      }
      if (!cheapest) {
        const short = keptKeys.size - free.length
        // Only bench and penalty box squares left that could go, and those are never merged.
        const teamOnly = ![...keptKeys].some((key) => !keep.has(key) && (!allow || allow.has(key)) && lineOf(key) < 2)
        const error = new RinkImportError(
          teamOnly && keep.size === 0 && !allow
            ? `The picture's bench and penalty box squares alone need ${short} more different ${short === 1 ? 'square' : 'squares'} than the rink has room for, and those are never merged: change fewer of them.`
            : allow
            ? `Choose ${short} more ${short === 1 ? 'square' : 'squares'} that may be merged: the picture still needs ${short} more different squares than the rink has room for.`
            : `With the squares kept exact, the picture still needs ${short} more different ${short === 1 ? 'square' : 'squares'} than the rink has room for: keep fewer.`,
        )
        error.over = short
        throw error
      }
      // A cost only grows as squares are taken out, so the cheapest's is counted again: still the cheapest, it goes.
      const now = nearest(cheapest)
      if (now > cost.get(cheapest)!) {
        cost.set(cheapest, now)
        continue
      }
      keptKeys.delete(cheapest)
      swappedKeys.add(cheapest)
    }
  }

  // Put the kept squares in, then each cell to its square, or a swapped one's to the closest tile there is.
  const out = rom.slice()
  const words = maps.map((m) => m.rink.words.slice())
  let next = 0
  for (const key of keptKeys) {
    const tile = free[next++]
    out.set(fresh.get(key)!.bytes, rink.tilesAt + tile * TILE)
    remember(tile, fresh.get(key)!.bytes)
  }
  const stored = [...pinnedPixels, ...[...keptKeys].map((key, i) => ({ tile: free[i], turnings: freshTurnings.get(key)! }))]
  let places = 0
  let pixels = 0
  const at: { x: number; y: number }[] = []
  for (const [id, bytes] of squareOf) {
    const word = wordOf(id)
    let place = known.get(variants(bytes)[0][0])
    if (!place) {
      const own = pixelsOf(bytes)[0]
      const line = lineAt(id)
      let best = { tile: 0, flip: 0, d: Infinity, turning: own }
      for (const { tile, turnings } of stored) {
        turnings.forEach((t, k) => {
          const d = apart(own, t, line)
          if (d < best.d) best = { tile, flip: [0, 0x800, 0x1000, 0x1800][k], d, turning: t }
        })
      }
      place = { tile: best.tile, flip: best.flip }
      // Counted where it shows: a square swapped for one in the same colours (two colours alike) looks no different.
      if (best.d > 0) {
        places++
        if (id < MAP_CELLS) at.push({ x: (id % rink.width) * 8, y: Math.floor(id / rink.width) * 8 })
        const table = lineDistance[line]
        for (let i = 0; i < 64; i++) if (table[(own[i] << 4) | best.turning[i]] > 0) pixels++
      }
    }
    words[Math.floor(id / MAP_CELLS)][id % MAP_CELLS] = (word & 0x8000) | (lineAt(id) << 13) | place.flip | place.tile
  }
  maps.forEach((m, k) => words[k].forEach((word, cell) => writeU16(out, m.rink.mapAt + 4 + cell * 2, word)))
  // The painted floor's colour (the one most squares show) as the benches' floor.
  const floor = [...floorColours].sort((a, b) => b[1] - a[1])[0]?.[0]
  const rom2 = floor === undefined ? out : withGreyFloor(out, floor)
  return { rom: rom2, used: Math.min(used, free.length), room: free.length, swapped: swappedKeys.size, places, pixels, at, movedToRink, floor }
}

// A rink's tiles and map words as they are in the ROM, for a project file (an imported picture or a theme changes
// them in place), and put back where the ROM's rink has the same layout (the review of 2026-11-27).
export function genesisRinkBytes(rom: Uint8Array, view: RinkView): Uint8Array | null {
  const rink = readGenesisRink(rom, view)
  if (!rink) return null
  const tiles = rom.subarray(rink.tilesAt, rink.tilesAt + rink.tileCount * TILE)
  const out = new Uint8Array(tiles.length + rink.words.length * 2)
  out.set(tiles)
  rink.words.forEach((word, i) => writeU16(out, tiles.length + i * 2, word))
  return out
}

export function withGenesisRinkBytes(rom: Uint8Array, view: RinkView, bytes: Uint8Array): Uint8Array {
  const rink = readGenesisRink(rom, view)
  if (!rink || bytes.length !== rink.tileCount * TILE + rink.words.length * 2) throw new RinkImportError("This ROM's rink is not laid out as the one the project was made with.")
  const out = rom.slice()
  out.set(bytes.subarray(0, rink.tileCount * TILE), rink.tilesAt)
  out.set(bytes.subarray(rink.tileCount * TILE), rink.mapAt + 4)
  return out
}

// The bench players' shadows (NHL 94): the bench players are rink cells on a team's palette line (2 home, rows 47-58;
// 3 visitors, rows 30-41; columns 4-5, the reverse angle replay's rink mirrored in 42-43). Colour 2 of the team line
// there is only the dark wedges at the seated players' legs (Match Viewer, 2026-11-28: $000 for every team of the
// original game; the floor itself is see-through, the backdrop), so it can be any colour the team lines share. (Named
// "floor" in the code: Match Viewer first read it so.) Only colours every team has the same, home and away, keep both benches alike
// whoever plays. Which pixels are floor is read from the ROM as opened (colour 2 there), so the floor can be changed
// again; where the benches have been redrawn since, it is not offered.
const BENCH_FLOOR = 2
type FloorPixel = { at: number; shift: number }
function benchPixels(rom: Uint8Array, view: RinkView): (FloorPixel & { colour: number })[] | null {
  const rink = readGenesisRink(rom, view)
  if (!rink || rink.height < 59) return null
  const out: (FloorPixel & { colour: number })[] = []
  for (const [from, to] of BENCH_ROWS) {
    for (let row = from; row <= to; row++) {
      for (const col of BENCH_COLS[view]) {
        const word = rink.words[row * rink.width + col]
        if (((word >> 13) & 3) < 2) continue
        const tile = word & 0x7ff
        for (let y = 0; y < 8; y++) {
          for (let x = 0; x < 8; x++) {
            const tx = word & 0x800 ? 7 - x : x
            const ty = word & 0x1000 ? 7 - y : y
            const at = rink.tilesAt + tile * TILE + ty * 4 + (tx >> 1)
            const shift = tx & 1 ? 0 : 4
            out.push({ at, shift, colour: (rom[at] >> shift) & 15 })
          }
        }
      }
    }
  }
  return out.length > 0 ? out : null
}

export interface BenchFloor {
  // The colour (of the team lines) the floor is in now, or null where its pixels differ.
  colour: number | null
  // The colours a floor may take: those every team has the same, home and away, with that colour word.
  choices: { colour: number; word: number }[]
  // Teams whose own colour for the floor now differs from the rest (both benches then differ in that team's games).
  odd: number[]
}

// The benches' floor, or null where the ROM's benches are not as the original game's (or have been redrawn).
// Whether a tile a bench square shows is also shown by a cell outside the benches, on either rink.
function benchTilesShared(rom: Uint8Array): boolean {
  for (const view of ['play', 'reverse'] as const) {
    const rink = readGenesisRink(rom, view)
    if (!rink) continue
    const bench = new Set<number>()
    const isBench = (row: number, col: number) => BENCH_ROWS.some(([from, to]) => row >= from && row <= to) && BENCH_COLS[view].includes(col)
    for (let row = 0; row < rink.height; row++) for (let col = 0; col < rink.width; col++) if (isBench(row, col) && ((rink.words[row * rink.width + col] >> 13) & 3) >= 2) bench.add(rink.words[row * rink.width + col] & 0x7ff)
    for (let row = 0; row < rink.height; row++) {
      for (let col = 0; col < rink.width; col++) {
        const word = rink.words[row * rink.width + col]
        if (bench.has(word & 0x7ff) && !(isBench(row, col) && ((word >> 13) & 3) >= 2)) return true
      }
    }
  }
  return false
}

// The colours (1-15) of the team lines every team has the same, home and away.
export function sharedTeamColours(teams: Pick<RomProject, 'teams'>['teams']): number[] {
  return Array.from({ length: 15 }, (_, i) => i + 1).filter((c) => teams.every((t) => t.palette[c] === teams[0].palette[c] && t.palette[16 + c] === teams[0].palette[c]))
}

export function readBenchFloor(project: Pick<RomProject, 'game' | 'bytes' | 'teams'>, opened: Uint8Array): BenchFloor | null {
  if (project.game.platform !== 'genesis' || project.game.edition === 95) return null
  const colours: number[] = []
  for (const view of ['play', 'reverse'] as const) {
    const [was, now] = [benchPixels(opened, view), benchPixels(project.bytes, view)]
    // A view without benches as opened is skipped (none on the reverse rink); one whose benches have changed since
    // (a square moved to the rink's colours) is not offered, or a colour would reach one rink's benches only.
    if (!was && view === 'reverse') continue
    if (!was || !now || was.length !== now.length) return null
    // A stored pixel that is floor at one place and not at another (bench squares made one tile by an import): a colour
    // would change both (the review of 2026-11-29).
    const floorAt = new Map<number, boolean>()
    for (let i = 0; i < was.length; i++) {
      const key = now[i].at * 8 + now[i].shift
      const floor = was[i].colour === BENCH_FLOOR
      if (floorAt.get(key) === !floor) return null
      floorAt.set(key, floor)
    }
    // The benches as opened, but for the floor: drawn again since, the floor cannot be told.
    // Pixel by pixel on the rink (the same cells, rows and columns in both), not by where the tiles are: an import
    // repacks the tiles but keeps the benches (the review of 2026-11-28 found the choice gone after any).
    for (let i = 0; i < was.length; i++) {
      if (was[i].colour === BENCH_FLOOR) colours.push(now[i].colour)
      else if (was[i].colour !== now[i].colour) return null
    }
  }
  if (colours.length === 0) return null
  // Only where the bench squares' tiles show nowhere else (EVO's show at a few other cells, which the colour would
  // change too; the review of 2026-11-28).
  if (benchTilesShared(project.bytes)) return null
  const teams = project.teams
  const sharedColours = sharedTeamColours(teams)
  const same = (c: number) => sharedColours.includes(c)
  const choices = sharedColours.map((colour) => ({ colour, word: teams[0].palette[colour] }))
  const colour = colours.every((c) => c === colours[0]) ? colours[0] : null
  // The most common home colour for the floor's index, and the teams with another.
  let odd: number[] = []
  if (colour !== null && !same(colour)) {
    const counts = new Map<number, number>()
    for (const t of teams) for (const w of [t.palette[colour], t.palette[16 + colour]]) counts.set(w, (counts.get(w) ?? 0) + 1)
    const usual = [...counts].sort((a, b) => b[1] - a[1])[0][0]
    odd = teams.flatMap((t, i) => (t.palette[colour] !== usual || t.palette[16 + colour] !== usual ? [i] : []))
  }
  return { colour, choices, odd }
}

// The ROM with the benches' floor in `colour` (of the team lines), on both rinks.
export function withBenchFloor(rom: Uint8Array, opened: Uint8Array, colour: number): Uint8Array {
  const out = rom.slice()
  for (const view of ['play', 'reverse'] as const) {
    // The pixels that were colour 2 in the ROM as opened, where the tiles are now.
    const [was, now] = [benchPixels(opened, view) ?? [], benchPixels(rom, view) ?? []]
    if (was.length !== now.length) continue
    was.forEach(({ colour: c }, i) => {
      const { at, shift } = now[i]
      if (c === BENCH_FLOOR) out[at] = (out[at] & ~(15 << shift)) | (colour << shift)
    })
  }
  return out
}

// The ROM with both benches (and both penalty boxes), on the rink and the reverse angle replay's, as another ROM has
// them (the original game, or the league's own before a picture went in), by colour number and palette line: so each
// team's colours show on them, whatever that ROM's teams look like. A picture cannot do this, its bench colours being one ROM's two teams' (a league user, 2026-11-29:
// benches painted over in an edited ROM, and the original game's exported picture no longer fitting it). NHL 94 only.
// Room is made as for a stroke, from the rink's nearly matching squares, where there is too little. `boxes`: the
// penalty boxes too (by choice: copied from the original game, they brought back its orange seats on ice over a
// league's own grey boxes, 2026-11-29).
export function withBenchesFrom(rom: Uint8Array, source: Uint8Array, palette: number[], boxes = false): RinkImport[] {
  const results: RinkImport[] = []
  let out = rom
  for (const view of ['play', 'reverse'] as const) {
    const [from, to] = [readGenesisRink(source, view), readGenesisRink(out, view)]
    if (!from || !to || from.width !== to.width || from.height < 59 || to.height < SHOWN_ROWS || from.tilesAt === readGenesisRink(source, view === 'play' ? 'reverse' : 'play')?.tilesAt) {
      throw new RinkImportError("The benches can only be copied between NHL 94 ROMs whose rinks are laid out as the original game's.")
    }
    const drawn = drawGenesisRink(out, palette.slice(32, 48), palette.slice(48, 64), view)!.picture
    const pixels = drawn.pixels.slice()
    const squares = new Map<number, { bytes: Uint8Array; line: number }>()
    for (const cell of teamAreaCells(view, to.width, boxes)) {
      const [col, row] = [cell % to.width, Math.floor(cell / to.width)]
      const word = from.words[row * from.width + col]
      const line = (word >> 13) & 3
      const bytes = new Uint8Array(TILE)
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const [px, py] = [word & 0x800 ? 7 - x : x, word & 0x1000 ? 7 - y : y]
          const byte = source[from.tilesAt + (word & 0x7ff) * TILE + py * 4 + (px >> 1)]
          const colour = px & 1 ? byte & 15 : byte >> 4
          bytes[y * 4 + (x >> 1)] |= x & 1 ? colour : colour << 4
          pixels[(row * 8 + y) * drawn.width + col * 8 + x] = colour ? line * 16 + colour : 0
        }
      }
      squares.set(cell, { bytes, line })
    }
    const rgba = new Uint8Array(pixels.length * 4)
    pixels.forEach((c, i) => {
      if (c) rgba.set([...colorRgb(palette[c]), 255], i * 4)
    })
    const result = importGenesisRink(out, view, { rgba, width: drawn.width, height: drawn.height }, palette, 'keep-new', undefined, { squares })
    results.push(result)
    out = result.rom
  }
  return results
}

