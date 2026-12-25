// The fans who move in the stands (Genesis NHL 94 and NHL '95): sprites showcrowd draws over the rink from
// CrowdSprites, not part of the rink's own picture, so they still show over stands a league has redrawn. Each can be
// hidden here, one by one, and those over stands that change are hidden as they change. As Match Viewer read them
// (2026-11-28):
// - showcrowd: `movea.l #CrowdSprites,a1; adda.l 4(a1),a1; move.w (Hpos).w,d4`: a1 is then the frame offset table,
//   frame f's entries from table + word f to table + word f + 1, 8 bytes each. NHL 94's entries are x, y, tile,
//   attribute (the size in its low byte); NHL '95's y, size (in the size word's high byte), tile, x.
// - NHL 94 draws frames 1-18 (the crowd's steps; 14-18 the big ones, 76-80 entries each, which Match Viewer's first
//   listing had left out) and 19-25 (the loud extras); 26-31 are the penalty boxes' people (left alone). On the side-on scoreboard it draws the same frames 31 later, in that screen's own pixels. NHL '95
//   draws frames 1-11; 12-17 are its penalty boxes'.
// - A size's bits 3-2 are the width less one, bits 1-0 the height, in squares of 8 pixels; an entry's (x, y) is the
//   pixel of its top left corner on the rink picture drawGenesisRink draws (and on the side-on one readHorBoard draws).
// - showcrowd skips an entry whose x is outside the screen's window (a signed compare, the window never past x $200):
//   a hidden entry here keeps its x plus $4000 (x is signed: NHL '95 has pieces at y -5), so it can be shown again
//   from the ROM alone; Match Viewer hid them with $7FFF, which an entry may have from elsewhere (shown again from the
//   ROM as opened, where that has it).
// A fan is the entries whose boxes overlap, across the frames (one person's steps): NHL 94 has 102, NHL '95 59.

import { readU16, readU32, writeU16 } from './bytes'
import { drawGenesisRink } from './genesisrink'
import { readHorBoard } from './horboard'
import type { RomProject } from './rom'
import { withoutSpeedUp } from './speedup'

const SHOWCROWD = [0x22, 0x7c, -1, -1, -1, -1, 0xd3, 0xe9, 0x00, 0x04, 0x38, 0x38]
const HIDDEN = 0x4000
// The x of an entry the game shows is within this of 0 (the rink is 384 pixels wide); a hidden one's, of $4000.
const SHOWN_UP_TO = 0x1000
const signed = (word: number) => (word & 0x8000 ? word - 0x10000 : word)

export type FanView = 'rink' | 'sideOn'

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i)
const FRAMES: Record<'94' | '95', Record<FanView, number[]>> = {
  '94': { rink: range(1, 25), sideOn: range(1, 25).map((f) => f + 31) },
  '95': { rink: range(1, 11), sideOn: [] },
}
// The penalty boxes' frames, never changed.
const PENALTY_FRAMES: Record<'94' | '95', number[]> = { '94': [...range(26, 31), ...range(57, 62)], '95': range(12, 17) }

export interface FanEntry {
  frame: number
  // Its place in the frame, and in the file: the entry and its x word.
  index: number
  at: number
  xAt: number
  // Where it is drawn (the x it has when shown), and its size in pixels.
  x: number
  y: number
  width: number
  height: number
  hidden: boolean
}

export interface Fan {
  // The box all its entries cover, in pixels of the rink's picture (or the side-on one's).
  x: number
  y: number
  width: number
  height: number
  entries: FanEntry[]
  // Every entry hidden; `partly`, some.
  hidden: boolean
  partly: boolean
}

export interface CrowdFans {
  rink: Fan[]
  sideOn: Fan[]
  // Entries hidden from elsewhere with no x to show them at again (not in any fan).
  lost: number
}

interface Layout {
  table: number
  edition: '94' | '95'
}

function findLayout(project: Pick<RomProject, 'game' | 'bytes'>): Layout | null {
  if (project.game.platform !== 'genesis') return null
  const rom = withoutSpeedUp(project.bytes)
  const edition = project.game.edition === 95 ? '95' : '94'
  let found: number | null = null
  for (let at = rom.indexOf(0x22); at >= 0 && at + SHOWCROWD.length <= rom.length; at = rom.indexOf(0x22, at + 1)) {
    if (at & 1 || !SHOWCROWD.every((byte, i) => byte < 0 || rom[at + i] === byte)) continue
    if (found !== null) return null
    found = readU32(rom, at + 2)
  }
  if (found === null || found + 8 > rom.length) return null
  const table = found + readU32(rom, found + 4)
  if (table & 1 || table + 4 > rom.length) return null
  // The table's own length is frame 1's offset: its entries start right after it (frame 0 is none, never drawn).
  const words = readU16(rom, table + 2) / 2
  const frames = [...FRAMES[edition].rink, ...FRAMES[edition].sideOn, ...PENALTY_FRAMES[edition]]
  if (!Number.isInteger(words) || words <= Math.max(...frames) + 1 || table + words * 2 > rom.length) return null
  for (const f of frames) {
    const [from, to] = [readU16(rom, table + f * 2), readU16(rom, table + f * 2 + 2)]
    if (to < from || (to - from) % 8 || table + to > rom.length) return null
  }
  return { table, edition }
}

function entriesOf(rom: Uint8Array, layout: Layout, view: FanView, opened?: Uint8Array): { entries: FanEntry[]; lost: number } | null {
  const entries: FanEntry[] = []
  let lost = 0
  const nineFive = layout.edition === '95'
  const limit = view === 'rink' ? { x: 512, y: 1024 } : { x: 320, y: 256 }
  for (const frame of FRAMES[layout.edition][view]) {
    const [from, to] = [readU16(rom, layout.table + frame * 2), readU16(rom, layout.table + frame * 2 + 2)]
    for (let index = 0; index < (to - from) / 8; index++) {
      const at = layout.table + from + index * 8
      const xAt = nineFive ? at + 6 : at
      const y = signed(readU16(rom, nineFive ? at : at + 2))
      // NHL '95: the size word's high byte's low four bits (Match Viewer; its low byte is 0 in every fan entry).
      const size = nineFive ? rom[at + 2] & 0x0f : rom[at + 7]
      let x = signed(readU16(rom, xAt))
      let hidden = false
      if (Math.abs(x - HIDDEN) < SHOWN_UP_TO) {
        x -= HIDDEN
        hidden = true
      } else if (Math.abs(x) >= SHOWN_UP_TO) {
        // Hidden some other way: the x the ROM as opened has there, if it shows it.
        hidden = true
        const was = opened && opened.length >= xAt + 2 ? signed(readU16(opened, xAt)) : SHOWN_UP_TO
        if (Math.abs(was) >= SHOWN_UP_TO) {
          lost++
          continue
        }
        x = was
      }
      // Some pieces start a few pixels off the picture's top or left (NHL '95's at y -5).
      if (size > 15 || x >= limit.x || y >= limit.y || x < -64 || y < -64) return null
      entries.push({ frame, index, at, xAt, x, y, width: ((size >> 2) + 1) * 8, height: ((size & 3) + 1) * 8, hidden })
    }
  }
  return { entries, lost }
}

// NHL 94's arena animations in the stands (Match Viewer, 2026-11-29): AddArenaAnimSprite draws ArenaAnims' sprite
// lists ($FE364: 8 animations, 8 bytes each, the list's address at +4), entries laid out as CrowdSprites' and placed
// on the rink picture's pixels; its view window skips an entry whose x has $4000 added too. Animations 0-5 are in the
// stands at the top end (0: the hat throwers, whose hats land on the ice; 1 and 2: the man who walks down and bangs on
// the glass; 3: fans cheering; 4, never played; 5: fans walking to their seats), from lists $EA2EC, $EAB10 (1 and 2),
// $EB816 and $EC284 (4 and 5); 6 and 7 are the bench players standing up ($ED1B0), left alone. Each animation's pieces
// across its frames make one or more fans as the crowd's do (a fan must have all its pieces, or some flicker); the
// blank placeholder pieces at (0, 0) are left out. Found from RunArenaAnim: asl.w #3,d0 / movea.l #ArenaAnims,a0 /
// move.l 0(a0,d0.w),(arenaframelist).w.
const RUN_ARENA = [0xe7, 0x40, 0x20, 0x7c, -1, -1, -1, -1, 0x21, 0xf0, 0x00, 0x00]
const ARENA_FRAME = 1000
function arenaEntries(project: Pick<RomProject, 'game' | 'bytes'>, opened?: Uint8Array): FanEntry[] {
  if (project.game.platform !== 'genesis' || project.game.edition === 95) return []
  const rom = project.bytes
  let anims: number | null = null
  for (let at = rom.indexOf(0xe7); at >= 0 && at + RUN_ARENA.length <= rom.length; at = rom.indexOf(0xe7, at + 1)) {
    if (at & 1 || !RUN_ARENA.every((byte, i) => byte < 0 || rom[at + i] === byte)) continue
    if (anims !== null) return []
    anims = readU32(rom, at + 4)
  }
  if (anims === null || anims + 64 > rom.length) return []
  const bench = new Set([readU32(rom, anims + 6 * 8 + 4), readU32(rom, anims + 7 * 8 + 4)])
  const lists = [...new Set(Array.from({ length: 6 }, (_, a) => readU32(rom, anims! + a * 8 + 4)))].filter((list) => !bench.has(list))
  const out: FanEntry[] = []
  lists.forEach((list, k) => {
    if (list + 8 > rom.length) return
    const table = list + readU32(rom, list + 4)
    if (table & 1 || table + 4 > rom.length) return
    const words = readU16(rom, table + 2) / 2
    if (!Number.isInteger(words) || words < 2 || table + words * 2 > rom.length) return
    const found: FanEntry[] = []
    for (let frame = 1; frame < words - 1; frame++) {
      const [from, to] = [readU16(rom, table + frame * 2), readU16(rom, table + frame * 2 + 2)]
      if (to < from || (to - from) % 8 || table + to > rom.length) return
      for (let index = 0; index < (to - from) / 8; index++) {
        const at = table + from + index * 8
        const y = signed(readU16(rom, at + 2))
        const size = rom[at + 7]
        let x = signed(readU16(rom, at))
        let hidden = false
        if (Math.abs(x - HIDDEN) < SHOWN_UP_TO) {
          x -= HIDDEN
          hidden = true
        } else if (Math.abs(x) >= SHOWN_UP_TO) {
          hidden = true
          const was = opened && opened.length >= at + 2 ? signed(readU16(opened, at)) : SHOWN_UP_TO
          if (Math.abs(was) >= SHOWN_UP_TO) continue
          x = was
        }
        if (x === 0 && y === 0) continue
        if (size > 15 || x >= 512 || y >= 1024 || x < -64 || y < -64) return
        found.push({ frame: ARENA_FRAME + k * 100 + frame, index, at, xAt: at, x, y, width: ((size >> 2) + 1) * 8, height: ((size & 3) + 1) * 8, hidden })
      }
    }
    out.push(...found)
  })
  return out
}

// The entries joined into fans: those whose boxes overlap, across frames.
function fansOf(entries: FanEntry[]): Fan[] {
  const parent = entries.map((_, i) => i)
  const root = (i: number): number => (parent[i] === i ? i : (parent[i] = root(parent[i])))
  for (let i = 0; i < entries.length; i++) {
    for (let j = i + 1; j < entries.length; j++) {
      const [a, b] = [entries[i], entries[j]]
      if (a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height) parent[root(j)] = root(i)
    }
  }
  const groups = new Map<number, FanEntry[]>()
  entries.forEach((entry, i) => {
    const r = root(i)
    if (!groups.has(r)) groups.set(r, [])
    groups.get(r)!.push(entry)
  })
  return [...groups.values()].map((group) => {
    const [x0, y0] = [Math.min(...group.map((e) => e.x)), Math.min(...group.map((e) => e.y))]
    const [x1, y1] = [Math.max(...group.map((e) => e.x + e.width)), Math.max(...group.map((e) => e.y + e.height))]
    const hiddenCount = group.filter((e) => e.hidden).length
    return { x: x0, y: y0, width: x1 - x0, height: y1 - y0, entries: group, hidden: hiddenCount === group.length, partly: hiddenCount > 0 && hiddenCount < group.length }
  })
}

// The fans of the rink and (NHL 94) the side-on scoreboard; null where the ROM's crowd is not laid out as the
// original game's. `opened`: the ROM as opened, for the x of entries hidden by other means.
export function readCrowdFans(project: Pick<RomProject, 'game' | 'bytes'>, opened?: Uint8Array): CrowdFans | null {
  const layout = findLayout(project)
  if (!layout) return null
  const rink = entriesOf(project.bytes, layout, 'rink', opened)
  const sideOn = entriesOf(project.bytes, layout, 'sideOn', opened)
  if (!rink || !sideOn || rink.entries.length === 0) return null
  // The stands' animations after the crowd's fans, as fans of their own.
  // Each animation's sprite list on its own: one animation's fans do not take in another's that overlap them.
  const arena = arenaEntries(project, opened)
  const lists = [...new Set(arena.map((e) => Math.floor((e.frame - ARENA_FRAME) / 100)))]
  const arenaFans = lists.flatMap((k) => fansOf(arena.filter((e) => Math.floor((e.frame - ARENA_FRAME) / 100) === k)))
  return { rink: [...fansOf(rink.entries), ...arenaFans], sideOn: fansOf(sideOn.entries), lost: rink.lost + sideOn.lost }
}

const putX = (rom: Uint8Array, entry: FanEntry, hidden: boolean) => writeU16(rom, entry.xAt, (hidden ? HIDDEN + entry.x : entry.x) & 0xffff)

// The project with these fans (by their number in readCrowdFans's list) hidden or shown again.
export function withFansHidden(project: RomProject, view: FanView, fans: number[], hidden: boolean, opened?: Uint8Array): RomProject {
  const read = readCrowdFans(project, opened)
  if (!read) return project
  const bytes = project.bytes.slice()
  for (const n of fans) for (const entry of read[view][n]?.entries ?? []) putX(bytes, entry, hidden)
  return { ...project, bytes }
}

// The 8 x 8 squares of two pictures of the same size that differ.
function changedSquares(a: { width: number; height: number; pixels: Uint8Array }, b: { width: number; height: number; pixels: Uint8Array }): Set<number> {
  const out = new Set<number>()
  if (a.width !== b.width || a.height !== b.height) return out
  const across = a.width / 8
  for (let i = 0; i < a.pixels.length; i++) if (a.pixels[i] !== b.pixels[i]) out.add(Math.floor(i / a.width / 8) * across + Math.floor((i % a.width) / 8))
  return out
}

const touches = (fan: Fan, squares: Set<number>, across: number) => {
  for (let row = Math.max(0, Math.floor(fan.y / 8)); row <= Math.floor((fan.y + fan.height - 1) / 8); row++) {
    for (let col = Math.max(0, Math.floor(fan.x / 8)); col <= Math.min(across - 1, Math.floor((fan.x + fan.width - 1) / 8)); col++) if (squares.has(row * across + col)) return true
  }
  return false
}

// The fans (shown, or partly) over the squares of the rink in play, and of the side-on scoreboard, that differ between
// two projects: those the change from `before` to `after` drew over. `ignore`: squares of the rink (top left corners,
// in pixels) not to count, as a stroke's squares merged elsewhere to make room, which hardly change.
export function fansOverChanges(before: RomProject, after: RomProject, ignore: { x: number; y: number }[] = []): { rink: number[]; sideOn: number[] } {
  const fans = readCrowdFans(after, before.bytes)
  if (!fans) return { rink: [], sideOn: [] }
  const out = { rink: [] as number[], sideOn: [] as number[] }
  const [was, now] = [drawGenesisRink(before.bytes), drawGenesisRink(after.bytes)]
  if (was && now) {
    const squares = changedSquares(was.picture, now.picture)
    const across = now.picture.width / 8
    for (const p of ignore) squares.delete(Math.floor(p.y / 8) * across + Math.floor(p.x / 8))
    fans.rink.forEach((fan, n) => {
      if (!fan.hidden && touches(fan, squares, across)) out.rink.push(n)
    })
  }
  const [sideWas, sideNow] = [readHorBoard(before), readHorBoard(after)]
  if (sideWas && sideNow && fans.sideOn.length) {
    const squares = changedSquares(sideWas.picture, sideNow.picture)
    fans.sideOn.forEach((fan, n) => {
      if (!fan.hidden && touches(fan, squares, sideNow.picture.width / 8)) out.sideOn.push(n)
    })
  }
  return out
}

// `after` with the fans over the stands the change from `before` redrew hidden, and how many.
export function withFansOverChangesHidden(before: RomProject, after: RomProject, ignore: { x: number; y: number }[] = []): { project: RomProject; hidden: number } {
  const over = fansOverChanges(before, after, ignore)
  if (over.rink.length + over.sideOn.length === 0) return { project: after, hidden: 0 }
  let project = withFansHidden(after, 'rink', over.rink, true, before.bytes)
  project = withFansHidden(project, 'sideOn', over.sideOn, true, before.bytes)
  return { project, hidden: over.rink.length + over.sideOn.length }
}

// Each fan entry's hidden or not, by view, frame and place in the frame, where it differs from `opened`: for a project
// file. Null where nothing differs.
export function fanChanges(project: RomProject, opened: RomProject): { hide: number[][]; show: number[][] } | null {
  const [now, was] = [readCrowdFans(project, opened.bytes), readCrowdFans(opened)]
  if (!now) return null
  const wasHidden = new Set((was ? [...was.rink, ...was.sideOn] : []).flatMap((fan) => fan.entries.filter((e) => e.hidden).map((e) => `${e.frame}:${e.index}`)))
  const hide: number[][] = []
  const show: number[][] = []
  for (const fan of [...now.rink, ...now.sideOn]) {
    for (const e of fan.entries) {
      const key = `${e.frame}:${e.index}`
      if (e.hidden && !wasHidden.has(key)) hide.push([e.frame, e.index])
      if (!e.hidden && wasHidden.has(key)) show.push([e.frame, e.index])
    }
  }
  return hide.length || show.length ? { hide, show } : null
}

export function withFanChanges(project: RomProject, changes: { hide: number[][]; show: number[][] }): RomProject {
  const fans = readCrowdFans(project)
  if (!fans) throw new Error("This ROM's crowd is not laid out as the original game's.")
  const entries = new Map([...fans.rink, ...fans.sideOn].flatMap((fan) => fan.entries.map((e) => [`${e.frame}:${e.index}`, e] as const)))
  const bytes = project.bytes.slice()
  for (const [list, hidden] of [[changes.hide, true], [changes.show, false]] as const) {
    for (const [frame, index] of list) {
      const entry = entries.get(`${frame}:${index}`)
      if (entry) putX(bytes, entry, hidden)
    }
  }
  return { ...project, bytes }
}

// The fans as the ROM as opened has them, byte for byte (Put back the original rink); `views`: only those.
export function withFansAsOpened(project: RomProject, opened: RomProject, views: FanView[] = ['rink', 'sideOn']): RomProject {
  const [layout, was] = [findLayout(project), findLayout(opened)]
  if (!layout || !was || layout.table !== was.table) return project
  const bytes = project.bytes.slice()
  for (const view of views) {
    const entries = entriesOf(project.bytes, layout, view, opened.bytes)
    for (const e of [...(entries?.entries ?? []), ...(view === 'rink' ? arenaEntries(project, opened.bytes) : [])]) bytes.set(opened.bytes.subarray(e.xAt, e.xAt + 2), e.xAt)
  }
  return { ...project, bytes }
}
