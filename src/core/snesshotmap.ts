// The shot map, NHL '94 SNES: as the Genesis's (shotmap.ts), every shot of the game noted where it was taken, and a
// Shot Map item in the pause menu, between periods and after the game, that draws them on a rink, all at once or a
// period at a time. The machine code is docs/asm/shotmap65816.asm (shotmap65816.ts); this file makes the rink's
// picture, the font's tiles, the colours and the code's parameters. sneshacks.ts finds the places and puts it in.

import { fontTiles, FONT_CHARACTERS, SHOTMAP_COLOURS, SHOTMAP_KINDS, SHOTMAP_MAGIC, SHOTMAP_MOST, type ShotKind } from './shotmap'
import { SHOTMAP65816, SHOTMAP65816_SA1, SNES_SHOTMAP_BANKS, SNES_SHOTMAP_WORDS } from './shotmap65816'
import { SHOTMAP65816_SA1_V1, SHOTMAP65816_V1, SNES_SHOTMAP_BANKS_V1, SNES_SHOTMAP_WORDS_V1 } from './shotmap65816v1'

// The code's parts: six trampolines (jml), Params, then the entries (each a brl, called with jsl).
export const SNES_SHOTMAP_TRAMPOLINES = ['waitFrame', 'readPads', 'getpzjoy', 'forceblack', 'screenOn', 'chkShotStat'] as const
export const SNES_SHOTMAP_PARAMS = 0x18
export const SNES_SHOTMAP_SHOT = 0x38
export const SNES_SHOTMAP_COUNT = 0x3b
export const SNES_SHOTMAP_GOAL = 0x3e
export const SNES_SHOTMAP_TOUCH = 0x41
export const SNES_SHOTMAP_START = 0x44
export const SNES_SHOTMAP_SHOW = 0x47

// The notes in RAM: retail and the 2 MB LoROM builds, and the SA-1 builds (BW-RAM, their variables $6000 on).
export const snesShotLog = (shift: number) => (shift ? 0x405d00 : 0x7eea00)
export const snesShotCode = (shift: number) => (shift ? SHOTMAP65816_SA1 : SHOTMAP65816)

// ----------------------------------------------------------------------------------------------- the picture
export const SNES_SCREEN_W = 256
export const SNES_SCREEN_H = 224
// The rink turned so that home shoots to the right: the game's y across at 3/8, its x down at 7/16 (the SNES's
// pixels are a little wider than tall, so it looks as the rink does).
export const SNES_RINK_CX = 128
export const SNES_RINK_CY = 96
const ACROSS = 3 / 8
const DOWN = 7 / 16
// The rink in the game's units (as the Genesis's picture, at twice its half size).
const HALF_LENGTH = 298
const HALF_WIDTH = 136
const CORNER = 64
const GOAL_LINE = 264
const BLUE_LINE = 88

// Palette 0: the rink; palette 1: the marks and the words (0 see-through).
const BACKDROP = 0
const ICE = 1
const BOARDS = 2
const RED = 3
const BLUE = 4
const CREASE = 5
const NET = 6
// The marks' colours on palette 1 by kind (missed, save, blocked, goal) and the words', as the Genesis's.
export const SNES_MARK_COLOURS = [3, 2, 4, 1]
export const SNES_TEXT_COLOUR = 5

// The distance inside the rink's edge in screen pixels across (negative outside), for a place given in the game's
// units scaled by ACROSS both ways.
function inside(dx: number, dy: number): number {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  const cx = (HALF_LENGTH - CORNER) * ACROSS
  const cy = (HALF_WIDTH - CORNER) * ACROSS
  const r = CORNER * ACROSS
  if (ax > cx && ay > cy) return r - Math.hypot(ax - cx, ay - cy)
  return Math.min(HALF_LENGTH * ACROSS - ax, HALF_WIDTH * ACROSS - ay)
}

// The rink: a colour of palette 0 for each pixel of the screen.
export function snesRinkPicture(): Uint8Array {
  const out = new Uint8Array(SNES_SCREEN_W * SNES_SCREEN_H)
  const s = ACROSS
  const ring = (dx: number, dy: number, x: number, y: number, r: number) => Math.abs(Math.hypot(dx - x, dy - y) - r) < 0.6
  const dot = (dx: number, dy: number, x: number, y: number) => Math.hypot(dx - x, dy - y) < 1.3
  for (let y = 0; y < SNES_SCREEN_H; y++) {
    for (let x = 0; x < SNES_SCREEN_W; x++) {
      // Back to square units: down is drawn at DOWN where across is at ACROSS.
      const dx = x + 0.5 - SNES_RINK_CX
      const dy = ((y + 0.5 - SNES_RINK_CY) * ACROSS) / DOWN
      const d = inside(dx, dy)
      let c = BACKDROP
      if (d >= 0) {
        const ax = Math.abs(dx)
        const side = Math.sign(dx) || 1
        c = ICE
        if (ax < GOAL_LINE * s && Math.hypot(ax - GOAL_LINE * s, dy) < 14 * s) c = CREASE
        if (Math.abs(ax - GOAL_LINE * s) < 0.5) c = RED
        if (Math.abs(ax - BLUE_LINE * s) < 1) c = BLUE
        if (ax < 0.5) c = RED
        if (ring(dx, dy, 0, 0, 44 * s) || dot(dx, dy, 0, 0)) c = BLUE
        for (const fy of [-66, 66]) {
          if (ring(dx, dy, side * 204 * s, fy * s, 44 * s) || dot(dx, dy, side * 204 * s, fy * s) || dot(dx, dy, side * 74 * s, fy * s)) c = RED
        }
        // The net behind the goal line.
        const behind = ax - GOAL_LINE * s
        if (behind >= 0 && behind <= 3 && Math.abs(dy) <= 12 * s && (behind > 2 || Math.abs(dy) > 12 * s - 1)) c = NET
        if (d < 1.2) c = BOARDS
      }
      out[y * SNES_SCREEN_W + x] = c
    }
  }
  return out
}

// SNES 4bpp tiles (32 bytes: planes 0 and 1 a row at a time, then planes 2 and 3) from 64 colour numbers.
export function planarTile(pixels: ArrayLike<number>): Uint8Array {
  const tile = new Uint8Array(32)
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const v = pixels[y * 8 + x]
      const bit = 0x80 >> x
      if (v & 1) tile[y * 2] |= bit
      if (v & 2) tile[y * 2 + 1] |= bit
      if (v & 4) tile[16 + y * 2] |= bit
      if (v & 8) tile[16 + y * 2 + 1] |= bit
    }
  }
  return tile
}

// The colour numbers of a planar tile (for the tests).
export function tilePixels(tile: ArrayLike<number>): number[] {
  const out: number[] = []
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const bit = 0x80 >> x
      out.push((tile[y * 2] & bit ? 1 : 0) | (tile[y * 2 + 1] & bit ? 2 : 0) | (tile[16 + y * 2] & bit ? 4 : 0) | (tile[17 + y * 2] & bit ? 8 : 0))
    }
  }
  return out
}

// A picture's tiles, each once (a mirror image of one already there is that one flipped), and each cell's map word
// ($4000 across, $8000 up and down; palette 0).
export const SNES_FLIP_H = 0x4000
export const SNES_FLIP_V = 0x8000
export function snesPictureTiles(picture: Uint8Array, width = SNES_SCREEN_W, height = SNES_SCREEN_H): { tiles: Uint8Array[]; cells: number[] } {
  const tiles: Uint8Array[] = []
  const seen = new Map<string, number>()
  const cells: number[] = []
  const pixelsOf = (row: number, col: number, flips: number) => {
    const out: number[] = []
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const sx = flips & SNES_FLIP_H ? 7 - x : x
        const sy = flips & SNES_FLIP_V ? 7 - y : y
        out.push(picture[(row * 8 + sy) * width + col * 8 + sx])
      }
    }
    return out
  }
  for (let row = 0; row < height / 8; row++) {
    for (let col = 0; col < width / 8; col++) {
      let cell = -1
      for (const flips of [0, SNES_FLIP_H, SNES_FLIP_V, SNES_FLIP_H | SNES_FLIP_V]) {
        const n = seen.get(pixelsOf(row, col, flips).join(','))
        if (n !== undefined) {
          cell = n | flips
          break
        }
      }
      if (cell < 0) {
        const pixels = pixelsOf(row, col, 0)
        cell = tiles.length
        seen.set(pixels.join(','), cell)
        tiles.push(planarTile(pixels))
      }
      cells.push(cell)
    }
  }
  return { tiles, cells }
}

// The Genesis font's tiles (4 bits a pixel, two to a byte) as SNES tiles, in the same order.
export function snesFontTiles(): Uint8Array[] {
  return fontTiles().map((tile) => planarTile(Array.from({ length: 64 }, (_, i) => (tile[i >> 1] >> (i & 1 ? 0 : 4)) & 15)))
}

// A Genesis colour (0BGR, 3 bits each, even) as the SNES's (0BBBBBGGGGGRRRRR).
export const snesColour = (genesis: number) => {
  const five = (shift: number) => Math.round((((genesis >> shift) & 0xe) / 14) * 31)
  return (five(8) << 10) | (five(4) << 5) | five(0)
}

// ----------------------------------------------------------------------------------------------- the code
// VRAM: both layers' characters at $2000 words, as BG1's are on the stats screens; the rink's tiles first, then the
// font's, then the marks' up to $3FFF.
const LAST_TILE = 512

export interface SnesShotMapGame {
  shift: number
  waitFrame: number
  readPads: number
  getpzjoy: number
  forceblack: number
  screenOn: number
  chkShotStat: number
  d1: number
  // The team table (a SNES address).
  teams: number
  // puckbody's return address from its jsl a2touchpuck (the jsl's address + 3, the low 16 bits): a touch from there is
  // a body stop, the only touch that makes a shot blocked.
  body: number
}

// The tables after the code: the rink's and the font's tiles, BG2's map, the colours.
function tables() {
  const rink = snesPictureTiles(snesRinkPicture())
  const font = snesFontTiles()
  const tiles = [...rink.tiles, ...font]
  const tileBytes = new Uint8Array(tiles.length * 32)
  tiles.forEach((tile, i) => tileBytes.set(tile, i * 32))
  const map = new Uint8Array(rink.cells.length * 2)
  rink.cells.forEach((cell, i) => {
    map[2 * i] = cell & 0xff
    map[2 * i + 1] = cell >> 8
  })
  const colours = new Uint8Array(64)
  SHOTMAP_COLOURS.forEach((c, i) => {
    const snes = snesColour(c)
    colours[2 * i] = snes & 0xff
    colours[2 * i + 1] = snes >> 8
  })
  return { tileBytes, map, colours, font: rink.tiles.length, dyn: tiles.length }
}

const snesAddress = (offset: number) => ((0x80 | Math.floor(offset / 0x8000)) << 16) | (0x8000 + (offset % 0x8000))

// The code and its tables for ROM offset `at` (all in one bank), `menu` bytes after them for the menu's lists and
// item (sneshacks.ts writes them).
export function snesShotMapBlob(at: number, game: SnesShotMapGame, menu: number): Uint8Array {
  const address = snesAddress(at)
  const code = snesShotCode(game.shift).slice()
  for (const w of SNES_SHOTMAP_WORDS) {
    const v = (code[w] | (code[w + 1] << 8)) + (address & 0xffff) - 0x8000
    code[w] = v & 0xff
    code[w + 1] = (v >> 8) & 0xff
  }
  for (const b of SNES_SHOTMAP_BANKS) code[b] = address >> 16
  SNES_SHOTMAP_TRAMPOLINES.forEach((name, i) => code.set([game[name] & 0xff, (game[name] >> 8) & 0xff, game[name] >> 16], 4 * i + 1))
  const t = tables()
  const where = (offset: number) => (address + offset) & 0xffff
  const tilesAt = code.length
  const mapAt = tilesAt + t.tileBytes.length
  const coloursAt = mapAt + t.map.length
  const menuAt = coloursAt + t.colours.length
  const length = menuAt + menu
  const p = new DataView(code.buffer, SNES_SHOTMAP_PARAMS, 32)
  p.setUint16(0, game.d1, true)
  p.setUint32(2, game.teams, true)
  p.setUint16(6, t.font, true)
  p.setUint16(8, t.dyn, true)
  p.setUint16(10, LAST_TILE, true)
  p.setUint16(12, where(tilesAt), true)
  p.setUint16(14, where(mapAt), true)
  p.setUint16(16, where(mapAt), true)
  p.setUint16(18, where(coloursAt), true)
  p.setUint16(20, length, true)
  p.setUint16(22, menuAt, true)
  p.setUint16(24, game.body, true)
  const out = new Uint8Array(length)
  out.set(code)
  out.set(t.tileBytes, tilesAt)
  out.set(t.map, mapAt)
  out.set(t.colours, coloursAt)
  if (Math.floor(at / 0x8000) !== Math.floor((at + out.length - 1) / 0x8000)) throw new Error('the shot map code must be in one bank')
  return out
}

// The tables' length: where the menu's part starts.
export const snesShotMapMenuAt = () => {
  const t = tables()
  return SHOTMAP65816.length + t.tileBytes.length + t.map.length + t.colours.length
}

// The code's versions, the current one first: NOSE4Web's of 15 December 2026 (55077f0) counted any touch by a skater
// of the other team as a block and could take a deflected goal's last shot from an earlier period.
const SNES_SHOT_VERSIONS = [
  { codes: [SHOTMAP65816, SHOTMAP65816_SA1], words: SNES_SHOTMAP_WORDS, banks: SNES_SHOTMAP_BANKS },
  { codes: [SHOTMAP65816_V1, SHOTMAP65816_SA1_V1], words: SNES_SHOTMAP_WORDS_V1, banks: SNES_SHOTMAP_BANKS_V1 },
]

// Which version of the code is at `at` (relocated, its trampolines and Params aside), for a build with variables at
// `shift`: 0 the current one, 1 an earlier one; null none.
export function snesShotCodeVersion(rom: Uint8Array, at: number, shift: number): number | null {
  const found = SNES_SHOT_VERSIONS.findIndex(({ codes, words, banks }) => {
    const code = codes[shift ? 1 : 0]
    if (at < 0 || at + code.length > rom.length) return false
    const moved = new Set([...words.flatMap((w) => [w, w + 1]), ...banks])
    for (let i = SNES_SHOTMAP_PARAMS + 32; i < code.length; i++) if (!moved.has(i) && rom[at + i] !== code[i]) return false
    return true
  })
  return found < 0 ? null : found
}

// Whether a version of the code is at `at`.
export const snesShotCodeAt = (rom: Uint8Array, at: number, shift: number) => snesShotCodeVersion(rom, at, shift) !== null

// ----------------------------------------------------------------------------------------------- the notes
export interface SnesNotedShot {
  x: number
  y: number
  kind: ShotKind
  visitors: boolean
  period: number
  // A goal the game did not count as a shot (off a deflection).
  uncounted: boolean
}
export function readSnesShotLog(read: (at: number, size: 1 | 2) => number, log: number): SnesNotedShot[] {
  if (read(log + 12, 2) !== SHOTMAP_MAGIC) return []
  const count = read(log, 2)
  const shots: SnesNotedShot[] = []
  for (let i = 0; i < Math.min(count, SHOTMAP_MOST); i++) {
    const at = log + 16 + 4 * i
    const info = read(at + 3, 1)
    shots.push({
      x: read(at, 2),
      y: read(at + 2, 1),
      kind: SHOTMAP_KINDS[info & 3],
      visitors: (info & 4) !== 0,
      period: (info >> 3) & 3,
      uncounted: (info & 0x20) !== 0,
    })
  }
  return shots
}

// The characters the font has (for the tests: the code's own table is its tile for each).
export const SNES_FONT_CHARACTERS = FONT_CHARACTERS
