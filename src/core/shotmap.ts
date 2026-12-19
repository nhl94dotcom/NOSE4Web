// The shot map (NHL 94 Genesis): every shot of the game noted where it was taken, and a Shot Map item in the pause menu
// and the menu between periods and after the game that draws them on a rink, all at once or a period at a time. The machine code
// is docs/asm/shotmap68k.asm; this file makes the rink's picture, the font and the code's parameters.

import { SHOTMAP68K, SHOTMAP68K_V1, SHOTMAP68K_V2 } from './shotmap68k'
import { SHOTMAP95 } from './shotmap95'

export { SHOTMAP68K, SHOTMAP68K_V1, SHOTMAP68K_V2 }

// The code's entries (each a bra.w).
export const SHOTMAP_SHOT = 0
export const SHOTMAP_COUNT = 4
export const SHOTMAP_SECOND = 8
export const SHOTMAP_TOUCH = 12
export const SHOTMAP_MENU = 16
export const SHOTMAP_START = 20
export const SHOTMAP_PARAMS = SHOTMAP68K.length
const PARAMS_SIZE = 48

// The notes in RAM (also what the tests read).
export const SHOTMAP_LOG = 0xffed00
export const SHOTMAP_MOST = 184
export const SHOTMAP_MAGIC = 0x534d
export const SHOTMAP_KINDS = ['missed', 'save', 'blocked', 'goal'] as const
export type ShotKind = (typeof SHOTMAP_KINDS)[number]

// What the code calls and where its screen goes, in each game; the game's code (its Params follow it) and its notes.
export interface ShotMapGame {
  code?: Uint8Array
  log?: number
  setup: number
  exit: number
  joy: number
  wait: number
  palette: number
  vdpVars: number
  firstTile: number
  lastTile: number
}
export const NHL94_SHOTMAP: ShotMapGame = { setup: 0x9bd8, exit: 0x9cd8, joy: 0xa41e, wait: 0x80ba, palette: 0xffbd28, vdpVars: 0xffb000, firstTile: 0xa0, lastTile: 0x258 }
// NHL '95: the places NHL '95's QR code uses (boxqr.ts NHL95_QR); SetupScreen $9C5B8.
export const NHL95_SHOTMAP: ShotMapGame = {
  code: SHOTMAP95,
  log: 0xffdd00,
  setup: 0x9c5b8,
  exit: 0x8546e,
  joy: 0x7a6aa,
  wait: 0x7c6be,
  palette: 0xffb942,
  vdpVars: 0xffac00,
  firstTile: 0xa0,
  lastTile: 0x258,
}

// ----------------------------------------------------------------------------------------------- the picture
export const SCREEN_W = 320
export const SCREEN_H = 224
// The rink at half the game's size, turned so that home shoots to the right: the game's y across, its x down.
export const RINK_CX = 160
export const RINK_CY = 108
const HALF_LENGTH = 149
const HALF_WIDTH = 68
const CORNER = 32
const GOAL_LINE = 132
const BLUE_LINE = 44

// Line 0: the rink; line 1: the marks and the words (0 see-through).
const BACKDROP = 0
const ICE = 1
const BOARDS = 2
const RED = 3
const BLUE = 4
const CREASE = 5
const NET = 6
export const SHOTMAP_COLOURS = [
  0xaaa, 0xeee, 0x222, 0x22c, 0xc42, 0xec8, 0x666, 0, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0x00e, 0x000, 0x808, 0x08e, 0x000, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
]
// The marks' colours on line 1, by kind (missed, save, blocked, goal).
export const MARK_COLOURS = [3, 2, 4, 1]
export const TEXT_COLOUR = 5

// The distance inside the rink's edge (negative outside).
function inside(dx: number, dy: number): number {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  const cx = HALF_LENGTH - CORNER
  const cy = HALF_WIDTH - CORNER
  if (ax > cx && ay > cy) return CORNER - Math.hypot(ax - cx, ay - cy)
  return Math.min(HALF_LENGTH - ax, HALF_WIDTH - ay)
}

// The rink: a colour of line 0 for each pixel of the screen.
export function rinkPicture(): Uint8Array {
  const out = new Uint8Array(SCREEN_W * SCREEN_H)
  const ring = (dx: number, dy: number, x: number, y: number, r: number) => Math.abs(Math.hypot(dx - x, dy - y) - r) < 0.7
  const dot = (dx: number, dy: number, x: number, y: number) => Math.hypot(dx - x, dy - y) < 1.6
  for (let y = 0; y < SCREEN_H; y++) {
    for (let x = 0; x < SCREEN_W; x++) {
      const dx = x + 0.5 - RINK_CX
      const dy = y + 0.5 - RINK_CY
      const d = inside(dx, dy)
      let c = BACKDROP
      if (d >= 0) {
        const ax = Math.abs(dx)
        const side = Math.sign(dx) || 1
        c = ICE
        if (ax < GOAL_LINE && Math.hypot(ax - GOAL_LINE, dy) < 7) c = CREASE
        if (Math.abs(ax - GOAL_LINE) < 0.5) c = RED
        if (Math.abs(ax - BLUE_LINE) < 1) c = BLUE
        if (ax < 1) c = RED
        if (ring(dx, dy, 0, 0, 22) || dot(dx, dy, 0, 0)) c = BLUE
        for (const fy of [-33, 33]) {
          if (ring(dx, dy, side * 102, fy, 22) || dot(dx, dy, side * 102, fy) || dot(dx, dy, side * 37, fy)) c = RED
        }
        // The net behind the goal line.
        if (ax >= GOAL_LINE && ax <= GOAL_LINE + 4 && Math.abs(dy) <= 6 && (ax > GOAL_LINE + 3 || Math.abs(dy) > 5)) c = NET
        if (d < 1.5) c = BOARDS
      }
      out[y * SCREEN_W + x] = c
    }
  }
  return out
}

// A picture's 8 x 8 tiles (4 bits a pixel), each once (a mirror image of one already there is that one flipped), and
// each cell's tile number with its flips as the map word has them ($800 across, $1000 up and down).
export const FLIP_H = 0x800
export const FLIP_V = 0x1000
export function pictureTiles(picture: Uint8Array): { tiles: Uint8Array[]; cells: number[] } {
  const tiles: Uint8Array[] = []
  const seen = new Map<string, number>()
  const cells: number[] = []
  const tileOf = (row: number, col: number, flips: number) => {
    const tile = new Uint8Array(32)
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const sx = flips & FLIP_H ? 7 - x : x
        const sy = flips & FLIP_V ? 7 - y : y
        const v = picture[(row * 8 + sy) * SCREEN_W + col * 8 + sx]
        tile[y * 4 + (x >> 1)] |= x & 1 ? v : v << 4
      }
    }
    return tile
  }
  for (let row = 0; row < SCREEN_H / 8; row++) {
    for (let col = 0; col < SCREEN_W / 8; col++) {
      let cell = -1
      for (const flips of [0, FLIP_H, FLIP_V, FLIP_H | FLIP_V]) {
        const n = seen.get(tileOf(row, col, flips).join(','))
        if (n !== undefined) {
          cell = n | flips
          break
        }
      }
      if (cell < 0) {
        const tile = tileOf(row, col, 0)
        cell = tiles.length
        seen.set(tile.join(','), cell)
        tiles.push(tile)
      }
      cells.push(cell)
    }
  }
  return { tiles, cells }
}

// ----------------------------------------------------------------------------------------------- the font
// 5 x 7 letters, in the order of the font's tiles (the first the blank).
const FONT: [string, string[]][] = [
  [' ', []],
  ['0', ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.']],
  ['1', ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.']],
  ['2', ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####']],
  ['3', ['####.', '....#', '....#', '.###.', '....#', '....#', '####.']],
  ['4', ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.']],
  ['5', ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.']],
  ['6', ['..##.', '.#...', '#....', '####.', '#...#', '#...#', '.###.']],
  ['7', ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...']],
  ['8', ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.']],
  ['9', ['.###.', '#...#', '#...#', '.####', '....#', '...#.', '.##..']],
  ['A', ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#']],
  ['B', ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.']],
  ['C', ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.']],
  ['D', ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.']],
  ['E', ['#####', '#....', '#....', '####.', '#....', '#....', '#####']],
  ['F', ['#####', '#....', '#....', '####.', '#....', '#....', '#....']],
  ['G', ['.###.', '#...#', '#....', '#.###', '#...#', '#...#', '.####']],
  ['H', ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#']],
  ['I', ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.']],
  ['J', ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..']],
  ['K', ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#']],
  ['L', ['#....', '#....', '#....', '#....', '#....', '#....', '#####']],
  ['M', ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#']],
  ['N', ['#...#', '#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#']],
  ['O', ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.']],
  ['P', ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....']],
  ['Q', ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#']],
  ['R', ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#']],
  ['S', ['.####', '#....', '#....', '.###.', '....#', '....#', '####.']],
  ['T', ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..']],
  ['U', ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.']],
  ['V', ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..']],
  ['W', ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.']],
  ['X', ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#']],
  ['Y', ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..']],
  ['Z', ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####']],
  ['<', ['...#.', '..#..', '.#...', '#....', '.#...', '..#..', '...#.']],
  ['>', ['.#...', '..#..', '...#.', '....#', '...#.', '..#..', '.#...']],
  ['/', ['....#', '...#.', '...#.', '..#..', '.#...', '.#...', '#....']],
  [':', ['.....', '..#..', '..#..', '.....', '..#..', '..#..', '.....']],
  ['-', ['.....', '.....', '.....', '#####', '.....', '.....', '.....']],
  ['.', ['.....', '.....', '.....', '.....', '.....', '..#..', '..#..']],
  ['&', ['.##..', '#..#.', '#.#..', '.#...', '#.#.#', '#..#.', '.##.#']],
  ["'", ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....']],
]
export const FONT_CHARACTERS = FONT.map(([char]) => char).join('')

export function fontTiles(): Uint8Array[] {
  return FONT.map(([, rows]) => {
    const tile = new Uint8Array(32)
    rows.forEach((row, y) => {
      for (let x = 0; x < 5; x++) {
        if (row[x] !== '#') continue
        const px = x + 1
        tile[(y + 1) * 4 + (px >> 1)] |= px & 1 ? TEXT_COLOUR : TEXT_COLOUR << 4
      }
    })
    return tile
  })
}

// The font's tile for each character from 32 to 95 (0, the blank, for those it does not have).
export function asciiTable(): Uint8Array {
  const table = new Uint8Array(64)
  for (let c = 32; c < 96; c++) table[c - 32] = Math.max(0, FONT_CHARACTERS.indexOf(String.fromCharCode(c)))
  return table
}

// ----------------------------------------------------------------------------------------------- the code
// The code, its parameters, the rink's and the font's tiles, plane B's map, the colours and the character table, to
// go at ROM address `at` (even).
export function shotMapBlob(at: number, game: ShotMapGame = NHL94_SHOTMAP): Uint8Array {
  if (at & 1) throw new Error('the shot map code must start at an even address')
  const rink = pictureTiles(rinkPicture())
  const font = fontTiles()
  const tiles = [...rink.tiles, ...font]
  const fontFirst = game.firstTile + rink.tiles.length
  const map = new Uint8Array(rink.cells.length * 2)
  rink.cells.forEach((cell, i) => {
    const word = cell + game.firstTile
    map[2 * i] = word >> 8
    map[2 * i + 1] = word & 0xff
  })
  const colours = new Uint8Array(64)
  SHOTMAP_COLOURS.forEach((c, i) => {
    colours[2 * i] = c >> 8
    colours[2 * i + 1] = c & 0xff
  })
  const tileBytes = new Uint8Array(tiles.length * 32)
  tiles.forEach((t, i) => tileBytes.set(t, i * 32))
  const parts: [string, Uint8Array][] = [['tiles', tileBytes], ['map', map], ['colours', colours], ['ascii', asciiTable()]]
  const where: Record<string, number> = {}
  const code = game.code ?? SHOTMAP68K
  let offset = code.length + PARAMS_SIZE
  for (const [name, bytes] of parts) {
    where[name] = at + offset
    offset += bytes.length
  }
  const blob = new Uint8Array(offset)
  blob.set(code, 0)
  const p = new DataView(blob.buffer, code.length, PARAMS_SIZE)
  const longs = [game.setup, game.exit, game.joy, game.wait, game.palette, game.vdpVars, where.tiles, where.map, where.colours, where.ascii]
  longs.forEach((v, i) => p.setUint32(4 * i, v >>> 0))
  p.setUint16(40, game.firstTile)
  p.setUint16(42, tiles.length)
  p.setUint16(44, fontFirst)
  p.setUint16(46, game.lastTile)
  offset = code.length + PARAMS_SIZE
  for (const [, bytes] of parts) {
    blob.set(bytes, offset)
    offset += bytes.length
  }
  return blob
}

// The blob's size (the same wherever it goes).
export const shotMapSize = (game: ShotMapGame = NHL94_SHOTMAP) => shotMapBlob(0, game).length

// The notes a game has made, read from RAM (for the tests): each shot's screen place, kind, team and period.
export interface NotedShot {
  x: number
  y: number
  kind: ShotKind
  visitors: boolean
  period: number
}
export function readShotLog(read: (at: number, size: 1 | 2) => number, log = SHOTMAP_LOG): NotedShot[] {
  if (read(log + 12, 2) !== SHOTMAP_MAGIC) return []
  const count = read(log, 2)
  const shots: NotedShot[] = []
  for (let i = 0; i < Math.min(count, SHOTMAP_MOST); i++) {
    const at = log + 16 + 4 * i
    const info = read(at + 3, 1)
    shots.push({ x: read(at, 2), y: read(at + 2, 1), kind: SHOTMAP_KINDS[info & 3], visitors: (info & 4) !== 0, period: (info >> 3) & 3 })
  }
  return shots
}
