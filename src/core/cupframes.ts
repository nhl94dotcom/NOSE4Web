// The Stanley Cup in the Genesis game itself: the eight frames of a player skating with it over their head
// (SPAstanley, frames SPFcup 217 to 224, one a facing direction), redrawn in place.
//
// From the disassembly (abdulahmad/NHL94Genesis) and the original ROM:
//   - addframe2 reads a frame's pieces from the sprite header's frame table, as genesisblood.ts says: x, y, the first
//     tile (from the sprite tiles) and the attributes, 8 bytes each. The attributes' top byte is the console's (palette
//     line, flips); the low byte is its size (columns - 1 at bits 2-3, rows - 1 at bits 0-1). A piece's tiles run down
//     its columns. The first piece of a frame is drawn over the others.
//   - The cup is drawn in palette line 0 (the ice colours of the rink's palette), one piece in line 1 (the arena's);
//     the player in line 2, which the game makes line 3 for the visiting team.
//   - The eight frames take 82 tiles of their own, some shared between frames that mirror each other. One (2209) is
//     in three of the goalie's frames too, so it is left as it is.
//
// Only the pixels a picture changes are written, into the tiles shown there, so the frames keep their shapes and an
// unchanged picture changes nothing. The original tiles are kept in free room behind a mark, to be put back.

import { readU16, readU32, writeU16 } from './bytes'
import { clockwiseRecords, clockwiseState } from './clockwise'
import { SPRITE_TAPE, SPRITE_TAPE_DROPPED } from './tapedata'
import type { Picture } from './graphics'
import { isGenesis94 } from './games'
import { one } from './genesisscorelogos'
import type { RomProject } from './rom'
import { claimSpace, fullRomReason, releaseSpace } from './space'
import { levelKey, nearest, toLevels, type Rgb } from './splash'

// addframe2: move.w frame(a3),d4; andi.w #$7FF,d4; movea.l #Sprites,a2.
const ADDFRAME = '382b.... 024407ff 247c(........) d5ea0004'
export const CUP_FRAMES = [217, 218, 219, 220, 221, 222, 223, 224]
const PIECE = 8
const TILE = 32
const MARK = 'NOSECUPF'
// The mark, how many tiles, their numbers, then their original bytes.
const HEADER = 8 + 2

interface Piece {
  x: number
  y: number
  first: number
  wide: number
  high: number
  line: number
  flipX: boolean
  flipY: boolean
}

interface Frames {
  tilesAt: number
  frames: Piece[][]
  // The tiles the frames have that no other frame has, in order.
  own: number[]
  left: number
  top: number
  cellWidth: number
  height: number
  backup: { at: number; length: number } | null
}

const signed = (word: number) => (word << 16) >> 16

function readFrames(rom: Uint8Array): Frames | null {
  const add = one(rom, ADDFRAME)
  if (!add) return null
  const sprites = add.groups[0]
  if (sprites + 10 > rom.length) return null
  const tilesAt = sprites + 10
  const table = sprites + readU32(rom, sprites + 4)
  if (table + 4 > rom.length) return null
  const count = readU16(rom, table + 2) / 2
  if (count <= CUP_FRAMES[CUP_FRAMES.length - 1] + 1 || table + count * 2 > rom.length) return null
  const piecesOf = (frame: number): Piece[] | null => {
    const from = table + signed(readU16(rom, table + frame * 2))
    const to = table + signed(readU16(rom, table + frame * 2 + 2))
    if (from < 0 || to > rom.length || to < from || (to - from) % PIECE !== 0) return null
    const out: Piece[] = []
    for (let at = from; at < to; at += PIECE) {
      const attributes = readU16(rom, at + 6)
      out.push({
        x: signed(readU16(rom, at)),
        y: signed(readU16(rom, at + 2)),
        first: readU16(rom, at + 4),
        wide: ((attributes >> 2) & 3) + 1,
        high: (attributes & 3) + 1,
        line: (attributes >> 13) & 3,
        flipX: (attributes & 0x800) !== 0,
        flipY: (attributes & 0x1000) !== 0,
      })
    }
    return out
  }
  const frames: Piece[][] = []
  const mine = new Set<number>()
  for (const frame of CUP_FRAMES) {
    const pieces = piecesOf(frame)
    if (!pieces || pieces.length === 0) return null
    for (const p of pieces) {
      const last = p.first + p.wide * p.high - 1
      if (p.first & 0x8000 || tilesAt + (last + 1) * TILE > rom.length) return null
      for (let t = p.first; t <= last; t++) mine.add(t)
    }
    frames.push(pieces)
  }
  for (let frame = 1; frame < count - 1; frame++) {
    if (CUP_FRAMES.includes(frame)) continue
    for (const p of piecesOf(frame) ?? []) for (let t = p.first; t < p.first + p.wide * p.high; t++) mine.delete(t)
  }
  const own = [...mine].sort((a, b) => a - b)
  const all = frames.flat()
  const left = Math.min(...all.map((p) => p.x))
  const top = Math.min(...all.map((p) => p.y))
  const cellWidth = Math.max(...all.map((p) => p.x + p.wide * 8)) - left + 4
  const height = Math.max(...all.map((p) => p.y + p.high * 8)) - top
  return { tilesAt, frames, own, left, top, cellWidth, height, backup: findBackup(rom, own) }
}

function findBackup(rom: Uint8Array, own: number[]): { at: number; length: number } | null {
  const mark = Uint8Array.from(MARK, (c) => c.charCodeAt(0))
  const length = HEADER + own.length * (2 + TILE)
  for (let at = rom.indexOf(mark[0]); at >= 0; at = rom.indexOf(mark[0], at + 1)) {
    if (at + length > rom.length || !mark.every((b, i) => rom[at + i] === b)) continue
    if (readU16(rom, at + 8) === own.length && own.every((tile, i) => readU16(rom, at + HEADER + i * 2) === tile)) return { at, length }
  }
  return null
}

const framesOf = new WeakMap<Uint8Array, Frames | null>()
function frames(rom: Uint8Array): Frames | null {
  if (!framesOf.has(rom)) framesOf.set(rom, readFrames(rom))
  return framesOf.get(rom)!
}

// Each screen pixel of a piece, from the first piece of a frame to the last: where in the picture, and which tile
// byte and half.
interface Spot {
  piece: number
  line: number
  index: number
  tile: number
  byte: number
  high: boolean
}

function spots(f: Frames): Spot[] {
  const out: Spot[] = []
  const width = f.cellWidth * CUP_FRAMES.length
  f.frames.forEach((pieces, cell) => {
    pieces.forEach((p, piece) => {
      for (let column = 0; column < p.wide; column++) {
        for (let row = 0; row < p.high; row++) {
          const tile = p.first + (p.flipX ? p.wide - 1 - column : column) * p.high + (p.flipY ? p.high - 1 - row : row)
          for (let y = 0; y < 8; y++) {
            for (let x = 0; x < 8; x++) {
              const [tx, ty] = [p.flipX ? 7 - x : x, p.flipY ? 7 - y : y]
              const px = cell * f.cellWidth + p.x - f.left + column * 8 + x
              const py = p.y - f.top + row * 8 + y
              out.push({ piece: cell * 64 + piece, line: p.line, index: py * width + px, tile, byte: f.tilesAt + tile * TILE + ty * 4 + (tx >> 1), high: tx % 2 === 0 })
            }
          }
        }
      }
    })
  })
  return out
}

const nibble = (rom: Uint8Array, s: Spot) => (s.high ? rom[s.byte] >> 4 : rom[s.byte] & 15)

export interface CupFrames {
  // The eight frames side by side, each pixel line * 16 + colour, drawn with `palette`: the rink's two lines, then the
  // team's home and away colours.
  picture: Picture
  palette: number[]
  original: boolean
}

export const cupFramesPalette = (project: RomProject, team: number): number[] => [
  ...project.rinkPalette.slice(0, 32),
  ...(project.teams[team]?.palette ?? []).slice(0, 32),
]

function draw(rom: Uint8Array, f: Frames): Picture {
  const width = f.cellWidth * CUP_FRAMES.length
  const pixels = new Uint8Array(width * f.height)
  // The last first, so that the first piece is on top.
  const all = spots(f)
  for (let i = all.length - 1; i >= 0; i--) {
    const colour = nibble(rom, all[i])
    if (colour) pixels[all[i].index] = all[i].line * 16 + colour
  }
  return { width, height: f.height, pixels }
}

// The frames as this ROM has them, or null where it is not NHL 94 or its frames are not as the original game has them.
export function readCupFrames(project: RomProject, team: number): CupFrames | null {
  if (!isGenesis94(project.game) || project.rinkPalette.length < 32 || !project.teams[team]) return null
  const f = frames(project.bytes)
  if (!f) return null
  return { picture: draw(project.bytes, f), palette: cupFramesPalette(project, team), original: f.backup === null }
}

const wordKey = (w: number) => levelKey([(w >> 1) & 7, (w >> 5) & 7, (w >> 9) & 7])

export interface CupFramesImport {
  project: RomProject
  // Pixels changed, changed pixels that could not be shown as drawn, and pixels not changed in the picture that
  // changed with a frame that shares their tiles.
  changed: number
  missed: number
  alsoChanged: number
}

// The project with the frames as `rgba` shows them, a picture the size of the export, read with `palette` (as
// readCupFrames gives it for the team shown). Pixels the same as the frames now are left as they are.
export function withCupFramesImage(project: RomProject, rgba: Uint8Array | Uint8ClampedArray, width: number, height: number, palette: number[]): CupFramesImport {
  const f = frames(project.bytes)
  if (!f) throw new Error("This ROM's pictures of a player skating with the cup are not as the original game has them, so they cannot be changed.")
  const now = draw(project.bytes, f)
  if (width !== now.width || height !== now.height) throw new Error(`The picture must be ${now.width} by ${now.height} pixels, as the exported one is.`)
  const keyAt = (i: number) => (rgba[i * 4 + 3] < 128 ? -1 : levelKey(toLevels([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]] as Rgb)))
  const shownKey = (pixel: number) => (pixel === 0 ? -1 : wordKey(palette[pixel]))
  const lineKeys = [0, 1, 2, 3].map((line) => Array.from({ length: 15 }, (_, i) => wordKey(palette[line * 16 + i + 1] ?? 0)))
  const byIndex = new Map<number, Spot[]>()
  for (const s of spots(f)) {
    const list = byIndex.get(s.index)
    if (list) list.push(s)
    else byIndex.set(s.index, [s])
  }
  const own = new Set(f.own)
  const rom = project.bytes.slice()
  // Each tile pixel is written once, by the first change that reaches it.
  const written = new Set<number>()
  const put = (s: Spot, colour: number) => {
    const key = s.byte * 2 + (s.high ? 0 : 1)
    if (!own.has(s.tile) || written.has(key)) return
    written.add(key)
    rom[s.byte] = s.high ? (rom[s.byte] & 0x0f) | (colour << 4) : (rom[s.byte] & 0xf0) | colour
  }
  // What each changed pixel should show: its colour, or the nearest its part has; -1 see-through; -2 nowhere to go.
  const meant = new Map<number, number>()
  for (let i = 0; i < now.pixels.length; i++) {
    const key = keyAt(i)
    if (key === shownKey(now.pixels[i])) continue
    const under = byIndex.get(i)
    if (!under) {
      meant.set(i, -2)
    } else if (key < 0) {
      meant.set(i, -1)
      for (const s of under) put(s, 0)
    } else {
      const s = under.find((u) => nibble(project.bytes, u) !== 0) ?? under[0]
      const colour = nearest(key, lineKeys[s.line])
      meant.set(i, lineKeys[s.line][colour])
      put(s, colour + 1)
    }
  }
  const changed = meant.size
  if (changed === 0 || rom.every((byte, i) => byte === project.bytes[i])) return { project, changed: 0, missed: changed, alsoChanged: 0 }
  const saved = f.backup ? rom : withBackup(rom, project.bytes, f)
  const after = draw(saved, f)
  let [missed, alsoChanged] = [0, 0]
  for (let i = 0; i < after.pixels.length; i++) {
    const shown = shownKey(after.pixels[i])
    if (meant.has(i)) missed += meant.get(i) === shown ? 0 : 1
    else alsoChanged += shown === shownKey(now.pixels[i]) ? 0 : 1
  }
  return { project: { ...project, bytes: saved }, changed, missed, alsoChanged }
}

// A copy of `rom` with the original tiles, read from `before`, kept behind the mark.
function withBackup(rom: Uint8Array, before: Uint8Array, f: Frames): Uint8Array {
  const length = HEADER + f.own.length * (2 + TILE)
  const claimed = claimSpace(rom, length)
  if (!claimed) throw new Error(`This ROM has no room left to keep the original pictures of the cup in the game.${fullRomReason(rom)}`)
  const out = claimed.rom
  for (let i = 0; i < 8; i++) out[claimed.at + i] = MARK.charCodeAt(i)
  writeU16(out, claimed.at + 8, f.own.length)
  f.own.forEach((tile, i) => {
    writeU16(out, claimed.at + HEADER + i * 2, tile)
    out.set(before.subarray(f.tilesAt + tile * TILE, f.tilesAt + (tile + 1) * TILE), claimed.at + HEADER + f.own.length * 2 + i * TILE)
  })
  return out
}

// The frames' own tiles as they are now, for a project file; null where they are the original game's.
export function cupFramesBytes(rom: Uint8Array): Uint8Array | null {
  const f = frames(rom)
  if (!f || !f.backup) return null
  const out = new Uint8Array(f.own.length * TILE)
  f.own.forEach((tile, i) => out.set(rom.subarray(f.tilesAt + tile * TILE, f.tilesAt + (tile + 1) * TILE), i * TILE))
  return out
}

// The project with the frames' own tiles given as their bytes.
export function withCupFramesBytes(project: RomProject, bytes: Uint8Array): RomProject {
  const f = frames(project.bytes)
  if (!f || bytes.length !== f.own.length * TILE) throw new Error('The saved pictures of the cup in the game do not fit this ROM.')
  const rom = project.bytes.slice()
  f.own.forEach((tile, i) => rom.set(bytes.subarray(i * TILE, (i + 1) * TILE), f.tilesAt + tile * TILE))
  return { ...project, bytes: f.backup ? rom : withBackup(rom, project.bytes, f) }
}

// The project with the original game's frames back, and the room that kept them given back.
export function withOriginalCupFrames(project: RomProject): RomProject {
  const f = frames(project.bytes)
  if (!f?.backup) throw new Error('These are the original pictures of the cup in the game already.')
  const rom = project.bytes.slice()
  const { at, length } = f.backup
  f.own.forEach((tile, i) => rom.set(rom.subarray(at + HEADER + f.own.length * 2 + i * TILE, at + HEADER + f.own.length * 2 + (i + 1) * TILE), f.tilesAt + tile * TILE))
  // Clockwise's sprite edit has two records in these tiles (and NOSE4Web's tape goes in the same tiles): with it on,
  // they stay as it has them, or it would read as Off once the frames were back (the review of 2026-12-15).
  if (clockwiseState(project.bytes) === true) {
    const own = new Set(f.own)
    const touchUps = [
      ...clockwiseRecords().map((r) => ({ at: r.at, patched: r.patched })),
      ...[...SPRITE_TAPE, ...SPRITE_TAPE_DROPPED].map(([at, , patched]) => ({ at, patched: Uint8Array.from(patched.match(/../g)!, (h) => parseInt(h, 16)) })),
    ]
    for (const t of touchUps) {
      const first = Math.floor((t.at - f.tilesAt) / TILE)
      const last = Math.floor((t.at + t.patched.length - 1 - f.tilesAt) / TILE)
      const inside = t.at >= f.tilesAt && Array.from({ length: last - first + 1 }, (_, i) => first + i).some((tile) => own.has(tile))
      if (inside && t.patched.every((b, i) => project.bytes[t.at + i] === b)) rom.set(t.patched, t.at)
    }
  }
  releaseSpace(rom, [{ start: at, end: at + length }])
  return { ...project, bytes: rom }
}
