import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BOXQR68K_PARAMS, genesisMenuList, genesisQrTarget, NHL94_QR } from '../src/core/boxqr'
import { readU16, readU32, writeU32 } from '../src/core/bytes'
import {
  applyHacks,
  boxScoreQrOutdated,
  detectHacks,
  hacksSupported,
  NO_HACKS,
  shotMapOutdated,
  STICK_BCLR,
  STICK_CODE,
  stickIn,
} from '../src/core/hacks'
import { applyNhl95Hacks, detectNhl95Hacks, nhl95BoxScoreQrOutdated } from '../src/core/nhl95hacks'
import { SHOTMAP_MENU95 } from '../src/core/shotmap95'
import { buildRom, openRom } from '../src/core/rom'
import {
  MARK_COLOURS,
  NHL94_SHOTMAP,
  NHL95_SHOTMAP,
  RINK_CX,
  RINK_CY,
  SHOTMAP68K_V1,
  SHOTMAP68K_V2,
  SHOTMAP_COLOURS,
  SHOTMAP_COUNT,
  SHOTMAP_LOG,
  SHOTMAP_MENU,
  SHOTMAP_MOST,
  SHOTMAP_SECOND,
  SHOTMAP_SHOT,
  SHOTMAP_START,
  SHOTMAP_TOUCH,
  FONT_CHARACTERS,
  fontTiles,
  pictureTiles,
  readShotLog,
  rinkPicture,
  shotMapBlob,
} from '../src/core/shotmap'
import { M68k } from './m68k'

// A made-up game for the shot map's code: the code at AT, the game's routines played by the test.
const AT = 0x100000
const SETUP = 0x200
const EXIT = 0x210
const JOY = 0x220
const WAIT = 0x230
const READJOY95 = 0x7a4b0
// Each game's RAM, as its code uses it; what its SetupScreen gets in d1; whether the window is copied to plane A.
const LAYOUTS = [
  {
    name: 'NHL 94',
    game: { ...NHL94_SHOTMAP, setup: SETUP, exit: EXIT, joy: JOY, wait: WAIT },
    log: SHOTMAP_LOG,
    ...{ objs: 0xffb04a, sflags2: 0xffc2ee, sflags4: 0xffc2f4, gmode: 0xffc2ea, gsp: 0xffc466, clock: 0xffc468, shotpl: 0xffbed8 },
    // puckbody's .hit: bsr.w a2touchpuck returns here.
    ...{ home: 0xffc6ce, away: 0xffca32, vdpVars: 0xffb000, setupD1: 0x16, mirror: false, bodyHit: 0x153ec },
  },
  {
    name: "NHL '95",
    game: { ...NHL95_SHOTMAP, setup: SETUP, exit: EXIT, joy: JOY, wait: WAIT },
    log: NHL95_SHOTMAP.log!,
    ...{ objs: 0xffac62, sflags2: 0xffbef4, sflags4: 0xffbefa, gmode: 0xffbef0, gsp: 0xffc020, clock: 0xffc022, shotpl: 0xffbad6 },
    ...{ home: 0xffc288, away: 0xffc5ee, vdpVars: 0xffac00, setupD1: 0x18, mirror: true, bodyHit: 0x7bccc },
  },
]
type Layout = (typeof LAYOUTS)[number]

// The video chip, enough for the code: VRAM, CRAM and VSRAM writes, VRAM reads, registers.
class Vdp {
  vram = new Uint8Array(0x10000)
  cram = new Uint16Array(64)
  vsram = new Uint16Array(40)
  regs = new Uint8Array(32)
  private code = 0
  private address = 0
  control(size: number, value: number) {
    if (size === 4) {
      this.code = ((value >>> 30) & 3) | ((value >>> 2) & 0x3c)
      this.address = ((value >>> 16) & 0x3fff) | ((value & 3) << 14)
    } else if ((value & 0xc000) === 0x8000) this.regs[(value >> 8) & 0x1f] = value & 0xff
    else throw new Error('a split command word')
  }
  data(size: number, value: number) {
    if (size === 4) {
      this.data(2, value >>> 16)
      this.data(2, value & 0xffff)
      return
    }
    if (this.code === 1) {
      this.vram[this.address & 0xfffe] = value >> 8
      this.vram[(this.address & 0xfffe) + 1] = value & 0xff
    } else if (this.code === 3) this.cram[(this.address >> 1) & 63] = value
    else if (this.code === 5) this.vsram[(this.address >> 1) % 40] = value
    else throw new Error(`video write with code ${this.code}`)
    this.address = (this.address + (this.regs[15] || 2)) & 0xffff
  }
  read(): number {
    if (this.code !== 0) throw new Error(`video read with code ${this.code}`)
    const v = (this.vram[this.address & 0xfffe] << 8) | this.vram[(this.address & 0xfffe) + 1]
    this.address = (this.address + (this.regs[15] || 2)) & 0xffff
    return v
  }
  // A pixel's colour word: plane A (or the window, in the rows register 18 gives it from the top) over plane B (64
  // cells a row), through the palette; the backdrop where both are see-through.
  pixel(x: number, y: number, planeA = 0xc000, planeB = 0xe000, window = 0xb000): number {
    const windowRows = this.regs[0x12] & 0x80 ? 0 : this.regs[0x12] & 0x1f
    if (y >> 3 < windowRows) planeA = window
    const cell = (base: number) => {
      const at = base + ((y >> 3) * 64 + (x >> 3)) * 2
      const w = (this.vram[at] << 8) | this.vram[at + 1]
      const tx = w & 0x800 ? 7 - (x & 7) : x & 7
      const ty = w & 0x1000 ? 7 - (y & 7) : y & 7
      const byte = this.vram[(w & 0x7ff) * 32 + ty * 4 + (tx >> 1)]
      return { v: tx & 1 ? byte & 15 : byte >> 4, line: (w >> 13) & 3 }
    }
    const a = cell(planeA)
    const b = a.v ? a : cell(planeB)
    return b.v ? this.cram[b.line * 16 + b.v] : this.cram[this.regs[7] & 63]
  }
}

function makeGame(L: Layout) {
  const { objs: OBJS, sflags2: SFLAGS2, shotpl: SHOTPL, home: HOME, away: AWAY, vdpVars: V } = L
  const rom = new Uint8Array(0x120000).fill(0xff)
  rom.set(shotMapBlob(AT, L.game), AT)
  // Team records: offset words, the names (location, then initials).
  const record = (at: number, location: string, initials: string) => {
    rom.set([0, 0, 0, 0, 0, 8], at)
    const text = (o: number, s: string) => {
      const size = 2 + s.length + (s.length & 1)
      rom.set([size >> 8, size & 0xff], o)
      for (let i = 0; i < s.length; i++) rom[o + 2 + i] = s.charCodeAt(i)
      if (s.length & 1) rom[o + 2 + s.length] = 0
      return o + size
    }
    text(text(at + 8, location), initials)
  }
  record(0x80000, 'Montreal', 'MTL')
  record(0x80100, 'Boston', 'BOS')
  const vdp = new Vdp()
  const presses: number[] = []
  let exited = 0
  let setupD1 = -1
  let readJoy = 0
  // Called as each press is read, the screen as it is before it.
  let atJoy: (() => void) | undefined
  const cpu = new M68k(rom, {
    [SETUP]: (c) => void (setupD1 = c.d[1] & 0xffff),
    [EXIT]: () => void exited++,
    [JOY]: (c) => {
      atJoy?.()
      c.d[1] = presses.shift() ?? 0x80
    },
    [WAIT]: () => {},
    [READJOY95]: () => void readJoy++,
  })
  cpu.io = (at, size, value) => (at >= 0xc00004 ? vdp.control(size, value) : vdp.data(size, value))
  cpu.ioRead = (at) => (at < 0xc00004 ? vdp.read() : 0)
  const w = (at: number, size: 1 | 2 | 4, value: number) => cpu.write(at, size, value)
  w(V + 4, 2, 0xc000)
  w(V + 6, 2, 6)
  w(V + 8, 2, 0xe000)
  w(V + 0xc, 2, 0xb000)
  w(V + 0xe, 2, 6)
  // The menu's window covers all 28 rows (Match Viewer, 2026-12-15), and plane A holds the menu.
  vdp.regs[0x12] = 0x1c
  for (let at = 0xc000; at < 0xe000; at += 2) vdp.vram[at + 1] = 1
  for (let i = 0; i < 64; i++) w(L.game.palette + 2 * i, 2, i * 3)
  w(HOME + 0x1e, 4, 0x80000)
  w(AWAY + 0x1e, 4, 0x80100)
  cpu.a[7] = 0xfffe00
  // Player `n` (0-5 home, 6-11 visitors) at x, y: position 0 the goalie; home shoots at the top goal.
  const player = (n: number, x: number, y: number, opts: { up?: boolean; goalie?: boolean } = {}) => {
    const o = OBJS + n * 128
    w(o, 2, x & 0xffff)
    w(o + 0x14, 2, y & 0xffff)
    w(o + 0x52, 2, n)
    w(o + 0x34, 2, opts.goalie ? 0 : 4)
    const up = opts.up ?? n < 6
    w(o + 0x62, 1, (up ? 0x80 : 0) | (n >= 6 ? 0x40 : 0))
    return o
  }
  const call = (entry: number, regs: { a2?: number; a3?: number } = {}) => {
    if (regs.a2 !== undefined) cpu.a[2] = regs.a2
    if (regs.a3 !== undefined) cpu.a[3] = regs.a3
    cpu.call(AT + entry)
  }
  // A shot by player `n`: doshot sets sf2shot, then calls the code.
  const shoot = (n: number) => {
    w(SHOTPL, 2, n)
    w(SFLAGS2, 1, cpu.read(SFLAGS2, 1) | 0x10)
    call(SHOTMAP_SHOT, { a3: OBJS + n * 128 })
  }
  const log = () => readShotLog((at, size) => cpu.read(at, size), L.log)
  // Player `n` touches the puck: a2touchpuck called from `from` (its return address, under the code's own).
  const touch = (n: number, from: number) => {
    w(cpu.a[7], 4, from)
    call(SHOTMAP_TOUCH, { a2: OBJS + n * 128 })
    w(cpu.a[7], 4, 0)
  }
  return { cpu, vdp, presses, w, player, call, shoot, touch, log, exited: () => exited, setupD1: () => setupD1, readJoy: () => readJoy, eachJoy: (see: () => void) => void (atJoy = see) }
}

describe.each(LAYOUTS)('the shot map in $name', (L) => {
  const { objs: OBJS, sflags2: SFLAGS2, sflags4: SFLAGS4, gmode: GMODE, gsp: GSP, clock: CLOCK } = L
  it("fits its tiles in the room and leaves most of it for the marks", () => {
    const rink = pictureTiles(rinkPicture()).tiles.length
    const room = L.game.lastTile - L.game.firstTile
    expect(rink + fontTiles().length).toBeLessThan(room - 250)
  })

  it('notes each shot where it was taken, turned so that home shoots to the right', () => {
    const g = makeGame(L)
    g.player(4, 20, 200)
    g.player(10, -30, -150, { up: false })
    g.shoot(4)
    g.shoot(10)
    const [home, away] = g.log()
    // Home shoots at the top goal: its y is across, to the right.
    expect(home).toEqual({ x: RINK_CX + 100, y: RINK_CY + 10, kind: 'missed', visitors: false, period: 0 })
    // The visitors shoot at the bottom goal, to the left: their x and y turned twice.
    expect(away).toEqual({ x: RINK_CX - 75, y: RINK_CY - 15, kind: 'missed', visitors: true, period: 0 })
  })

  it('settles a shot as a save, a goal, blocked or missed', () => {
    const g = makeGame(L)
    g.player(4, 0, 200)
    g.player(3, 10, 210)
    g.player(7, 5, 220, { up: false })
    g.player(6, 0, 250, { up: false, goalie: true })
    // Counted by ChkShotStat: a save.
    g.shoot(4)
    g.call(SHOTMAP_COUNT)
    expect(g.cpu.read(SFLAGS2, 1) & 0x10).toBe(0)
    // Counted while a goal is scored: a goal.
    g.shoot(4)
    g.w(SFLAGS4, 1, 1)
    g.call(SHOTMAP_COUNT)
    g.w(SFLAGS4, 1, 0)
    // Stopped by the body of a skater of the other team (puckbody's .hit): blocked. Touched by their goalie or a
    // teammate: missed (the game never counts a shot the goalie touches while it is still a shot, Match Viewer,
    // 2026-12-15).
    g.shoot(4)
    g.touch(7, L.bodyHit)
    g.shoot(4)
    g.touch(6, L.bodyHit)
    g.shoot(4)
    g.touch(3, L.bodyHit)
    // Not settled by a later count once touched.
    g.call(SHOTMAP_COUNT)
    // A goal credited to its scorer without a shot: noted where the scorer is.
    g.w(SFLAGS4, 1, 1)
    g.cpu.d[0] = 0
    g.call(SHOTMAP_SECOND, { a2: OBJS + 3 * 128 })
    expect(g.cpu.d[0] & 0xffff).toBe(3)
    expect(g.log().map((s) => s.kind)).toEqual(['save', 'goal', 'blocked', 'missed', 'missed', 'goal'])
    expect(g.log()[5]).toMatchObject({ x: RINK_CX + 105, y: RINK_CY + 5 })
  })

  it("counts a block only where the body stops it, as Blocked Shots does, and a stick save as a save", () => {
    const g = makeGame(L)
    g.player(4, 0, 200)
    g.player(7, 5, 220, { up: false })
    // A skater of the other team's stick or catch (a2touchpuck called from anywhere but puckbody's .hit): missed.
    g.shoot(4)
    g.touch(7, L.bodyHit + 0x40)
    g.shoot(4)
    g.touch(7, L.bodyHit)
    // "Count stick deflections as shots" calls Count in place of its own bclr: a save, the flag cleared, Z clear for
    // its beq as the bclr leaves it; with no shot standing, Z set and nothing noted.
    const z = () => (g.cpu as unknown as { z: boolean }).z
    g.shoot(4)
    g.call(SHOTMAP_COUNT)
    expect([z(), g.cpu.read(SFLAGS2, 1) & 0x10]).toEqual([false, 0])
    g.call(SHOTMAP_COUNT)
    expect(z()).toBe(true)
    expect(g.log().map((s) => s.kind)).toEqual(['missed', 'blocked', 'save'])
  })

  it('notes nothing with the clock stopped or in a highlight, and starts again with a new game', () => {
    const g = makeGame(L)
    g.player(4, 0, 200)
    g.w(CLOCK, 2, 1000)
    g.shoot(4)
    g.w(GMODE, 1, 1)
    g.shoot(4)
    g.w(GMODE, 1, 0x10)
    g.shoot(4)
    g.w(GMODE, 1, 0)
    expect(g.log()).toHaveLength(1)
    g.w(GSP, 2, 2)
    g.shoot(4)
    expect(g.log().map((s) => s.period)).toEqual([0, 2])
    // The first period again: a new game.
    g.w(GSP, 2, 0)
    g.w(CLOCK, 2, 1200)
    g.shoot(4)
    expect(g.log()).toHaveLength(1)
    // As many as there is room for.
    for (let i = 0; i < SHOTMAP_MOST + 5; i++) g.shoot(4)
    expect(g.log()).toHaveLength(SHOTMAP_MOST)
    expect(g.cpu.read(L.log, 2)).toBe(SHOTMAP_MOST)
    // Each game's start empties it, doing what the hook replaced: NHL 94's two clr.l in StartGame, NHL '95's
    // jsr (ReadJoy1).l.
    g.w(0xffdea8, 4, 0x12345678)
    g.w(0xffdeb0, 4, 0x12345678)
    g.call(SHOTMAP_START)
    expect(g.log()).toHaveLength(0)
    if (L.mirror) {
      expect(g.readJoy()).toBe(1)
      expect([g.cpu.read(0xffdea8, 4), g.cpu.read(0xffdeb0, 4)]).toEqual([0x12345678, 0x12345678])
    } else {
      expect(g.readJoy()).toBe(0)
      expect([g.cpu.read(0xffdea8, 4), g.cpu.read(0xffdeb0, 4)]).toEqual([0, 0])
    }
  })

  it('draws the rink, the marks, the counts and the teams, and steps through the periods', () => {
    const g = makeGame(L)
    g.player(4, 20, 200)
    g.player(10, -30, -150, { up: false })
    g.w(GSP, 2, 0)
    g.shoot(4)
    g.call(SHOTMAP_COUNT)
    g.w(GSP, 2, 1)
    g.shoot(10)
    g.w(GSP, 2, 2)
    // Nothing, right, right (period 2, the last), left (period 1), then B.
    g.presses.push(0, 0x08, 0x08, 0x04, 0x10)
    g.call(SHOTMAP_MENU)
    expect(g.exited()).toBe(1)
    expect(g.setupD1()).toBe(L.setupD1)
    // Period 1's view: the home save shows, the visitors' miss (period 2) not.
    expect(g.vdp.pixel(RINK_CX + 100, RINK_CY + 10)).toBe(SHOTMAP_COLOURS[16 + MARK_COLOURS[1]])
    expect(g.vdp.pixel(RINK_CX - 75, RINK_CY - 15)).toBe(SHOTMAP_COLOURS[1])
    // The rink around it, the backdrop outside.
    expect(g.vdp.pixel(RINK_CX + 110, RINK_CY + 10)).toBe(SHOTMAP_COLOURS[1])
    expect(g.vdp.pixel(2, 100)).toBe(SHOTMAP_COLOURS[0])
    // Drawn on the window, which the menu leaves over the whole screen, so nothing changes it.
    expect(g.vdp.regs[0x12]).toBe(0x1c)
    // The words: the window's cells name the font's tiles.
    const fontFirst = L.game.firstTile + pictureTiles(rinkPicture()).tiles.length
    const text = (row: number, col: number, length: number, plane = 0xb000) =>
      Array.from({ length }, (_, i) => {
        const at = plane + (row * 64 + col + i) * 2
        return FONT_CHARACTERS[(((g.vdp.vram[at] << 8) | g.vdp.vram[at + 1]) & 0x7ff) - fontFirst] ?? '?'
      }).join('')
    expect(text(1, 1, 8)).toBe('SHOT MAP')
    expect(text(1, 27, 11)).toBe(' 1ST PERIOD')
    expect(text(3, 1, 3)).toBe('BOS')
    expect(text(3, 35, 3)).toBe('MTL')
    // Home's row: no goals, 1 save, no misses or blocks, 1 shot on goal; the visitors' all 0 in period 1.
    expect(text(25, 1, 37)).toBe('MTL       0     1     0      0      1')
    expect(text(24, 1, 37)).toBe('BOS       0     0     0      0      0')
    // NHL '95: the same on plane A, in case its screen shows plane A. NHL 94: all of plane A as it was (resuming a
    // pause doesn't draw it again: Match Viewer, 2026-12-19).
    const rows = (plane: number) => Array.from({ length: 28 }, (_, r) => Buffer.from(g.vdp.vram.subarray(plane + r * 128, plane + r * 128 + 80)).toString('hex'))
    if (L.mirror) expect(rows(0xc000)).toEqual(rows(0xb000))
    else expect(g.vdp.vram.subarray(0xc000, 0xe000).every((b, i) => b === i % 2)).toBe(true)
    // The palette is put back as it was.
    for (let i = 0; i < 64; i++) expect(g.cpu.read(L.game.palette + 2 * i, 2)).toBe(i * 3)
  })

  it('gives the period being played its view once it has a shot (a pause during play)', () => {
    // The title at first and after each of five presses of Right, in period `gsp` with shots taken in `shots` (gsp each).
    const views = (gsp: number, shots: number[]) => {
      const g = makeGame(L)
      g.player(4, 20, 200)
      for (const period of shots) {
        g.w(GSP, 2, period)
        g.shoot(4)
      }
      g.w(GSP, 2, gsp)
      const fontFirst = L.game.firstTile + pictureTiles(rinkPicture()).tiles.length
      const titles: string[] = []
      g.eachJoy(() => {
        const title = Array.from({ length: 11 }, (_, i) => {
          const at = 0xb000 + (1 * 64 + 27 + i) * 2
          return FONT_CHARACTERS[(((g.vdp.vram[at] << 8) | g.vdp.vram[at + 1]) & 0x7ff) - fontFirst] ?? '?'
        })
        titles.push(title.join('').trim())
      })
      g.presses.push(...Array(5).fill(0x08), 0x10)
      g.call(SHOTMAP_MENU)
      return titles
    }
    const [all, first, second, third, overtime] = ['ALL PERIODS', '1ST PERIOD', '2ND PERIOD', '3RD PERIOD', 'OVERTIME']
    // In the 1st period: no shot yet, then one.
    expect(views(0, [])).toEqual([all, all, all, all, all, all])
    expect(views(0, [0])).toEqual([all, first, all, first, all, first])
    // In the 2nd, before and after its first shot (also with none in the 1st).
    expect(views(1, [0])).toEqual([all, first, all, first, all, first])
    expect(views(1, [1])).toEqual([all, first, second, all, first, second])
    // In the 3rd and overtime.
    expect(views(2, [0, 2])).toEqual([all, first, second, third, all, first])
    expect(views(3, [0, 2])).toEqual([all, first, second, third, all, first])
    expect(views(3, [0, 3])).toEqual([all, first, second, third, overtime, all])
  })
})

// In the game's ROM: the hooks, the menu and the QR code's item with it.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { league30Rom?: string; otherRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const leagueNames = [...(local.league30Rom ? [local.league30Rom] : []), ...(local.otherRoms ?? [])].filter((name) => existsSync(path(name)))
const SSLIST = 0x131cc
// The offsets where two ROMs differ (10 at most), but for the checksum and the ROM's end in the header, and room the
// ROM grew by that is blank again.
function changed(a: Uint8Array, b: Uint8Array): number[] {
  const out: number[] = []
  for (let i = 0; i < Math.max(a.length, b.length) && out.length < 10; i++) {
    if (i === 0x18e || i === 0x18f || (i >= 0x1a4 && i < 0x1a8)) continue
    const x = i < a.length ? a[i] : 0xff
    const y = i < b.length ? b[i] : 0xff
    if (x !== y && !(i >= Math.min(a.length, b.length) && (x === 0 || y === 0))) out.push(i)
  }
  return out
}
const menuItems = (rom: Uint8Array, slot: number) => itemsAt(rom, readU32(rom, SSLIST + 4 * slot))
// Pausemode's list during play, the one once the timeout is used, and the one the Timeout item changes to.
const PAUSE_LISTS = [0x7d1c, 0x7d44, 0x9d84]
function itemsAt(rom: Uint8Array, at: number): string[] {
  const list = genesisMenuList(rom, at, 0x14, 18)!
  const items: string[] = []
  let p = 0
  while (readU16(list, p) !== 0x14) p += readU16(list, p)
  for (; p < list.length; p += 0x18) items.push(String.fromCharCode(...list.subarray(p + 2, p + 20)).trim())
  return items
}

describe.skipIf(!existsSync(path('nhl94.bin')))('the shot map in the game', () => {
  // Read when a test runs, not here: the clean checkout has no ROMs.
  let rom: ReturnType<typeof open> | undefined
  const original = () => (rom ??= open('nhl94.bin'))

  it('goes in and comes out byte for byte, with Shot Map between periods and after the game', () => {
    const before = original()
    expect(detectHacks(before.bytes).choices.shotMap).toBe(false)
    const on = applyHacks(before, { ...NO_HACKS, shotMap: true })
    expect(detectHacks(on.bytes).choices.shotMap).toBe(true)
    expect(detectHacks(on.bytes).unknown).toEqual(detectHacks(before.bytes).unknown)
    // The fourth hook: a jsr, then bra.s .addShot.
    expect(readU16(on.bytes, 0x12fb4)).toBe(0x4eb9)
    expect(readU16(on.bytes, 0x12fba)).toBe(0x6014)
    for (const slot of [1, 2, 3, 4, 6, 7, 8, 9]) expect(menuItems(on.bytes, slot).at(-1)).toBe('Shot Map')
    for (const slot of [0, 5]) expect(menuItems(on.bytes, slot)).not.toContain('Shot Map')
    expect(menuItems(on.bytes, 1)).toEqual([...menuItems(before.bytes, 1), 'Shot Map'])
    expect(changed(buildRom(applyHacks(on, NO_HACKS)), buildRom(before))).toEqual([])
  })

  it('adds Shot Map to the pause menu during play, before and after the timeout, not in a shootout', () => {
    const before = original()
    const on = applyHacks(before, { ...NO_HACKS, shotMap: true })
    const target = readU32(on.bytes, 0xc346 + 2) - SHOTMAP_SHOT + SHOTMAP_MENU
    for (const site of PAUSE_LISTS) {
      const items = itemsAt(on.bytes, readU32(on.bytes, site))
      expect(items).toEqual([...itemsAt(before.bytes, readU32(before.bytes, site)), 'Shot Map'])
      expect(items.includes('Timeout')).toBe(site === PAUSE_LISTS[0])
      // The last item's routine is the map's menu entry.
      const at = readU32(on.bytes, site)
      const list = genesisMenuList(on.bytes, at, 0x14, 18)!
      expect(readU32(list, list.length - 4)).toBe(target)
    }
    expect(readU32(on.bytes, PAUSE_LISTS[1])).toBe(readU32(on.bytes, PAUSE_LISTS[2]))
    // A shootout's pause list.
    expect(readU32(on.bytes, 0x7d30)).toBe(readU32(before.bytes, 0x7d30))
    // A ROM with its own code at the pause menu keeps it, and has the map between periods as before.
    const own = before.bytes.slice()
    own.set([0x4e, 0xb9, 0x00, 0x1a, 0x41, 0x00], 0x7d1a)
    const other = applyHacks({ ...before, bytes: own }, { ...NO_HACKS, shotMap: true })
    expect(detectHacks(other.bytes).choices.shotMap).toBe(true)
    expect(shotMapOutdated(other.bytes)).toBe(false)
    expect(menuItems(other.bytes, 1).at(-1)).toBe('Shot Map')
    expect([0x7d1a, 0x7d44, 0x9d84].map((at) => readU32(other.bytes, at))).toEqual([0x7d1a, 0x7d44, 0x9d84].map((at) => readU32(own, at)))
    expect(changed(applyHacks(other, NO_HACKS).bytes, own)).toEqual([])
  })

  it('recognises the second version, with no pause menu item, and offers the current one', () => {
    const before = original()
    const want = { ...NO_HACKS, shotMap: true, boxScoreQr: true }
    const on = applyHacks(before, want)
    // The second version: its code, and its menu block (no pause lists in the header) in the place of the current one.
    const old = on.bytes.slice()
    const base = readU32(old, 0xc346 + 2) - SHOTMAP_SHOT
    old.set(SHOTMAP68K_V2, base)
    const menu = readU32(old, SSLIST + 4) - 52
    expect(String.fromCharCode(...old.subarray(menu, menu + 8))).toBe('NOSESMP2')
    const size = readU32(old, menu + 8)
    const block = old.slice(menu, menu + size)
    PAUSE_LISTS.forEach((site) => writeU32(old, site, readU32(before.bytes, site)))
    old.fill(0xff, menu, menu + size)
    old.set(block.subarray(0, 44), menu)
    old.set([...'NOSESMAP'].map((c) => c.charCodeAt(0)), menu)
    old.set(block.subarray(52), menu + 44)
    writeU32(old, menu + 8, size - 8)
    for (const slot of [1, 2, 3, 6, 7, 8]) writeU32(old, SSLIST + 4 * slot, readU32(old, SSLIST + 4 * slot) - 8)
    expect(menuItems(old, 1).at(-1)).toBe('Shot Map')
    expect(detectHacks(old).choices).toEqual(detectHacks(on.bytes).choices)
    expect([shotMapOutdated(old), shotMapOutdated(on.bytes)]).toEqual([true, false])
    const current = applyHacks({ ...on, bytes: old }, detectHacks(old).choices)
    expect(shotMapOutdated(current.bytes)).toBe(false)
    for (const site of PAUSE_LISTS) expect(itemsAt(current.bytes, readU32(current.bytes, site)).at(-1)).toBe('Shot Map')
    expect(changed(buildRom(current), buildRom(on))).toEqual([])
    expect(changed(buildRom(applyHacks({ ...on, bytes: old }, NO_HACKS)), buildRom(before))).toEqual([])
  })

  it('shares the end-of-game menu with the QR code, either taken out alone', () => {
    const before = original()
    const qr = { ...NO_HACKS, boxScoreQr: true, boxScoreQrAfter: true }
    const both = applyHacks(before, { ...qr, shotMap: true })
    const state = detectHacks(both.bytes).choices
    expect([state.shotMap, state.boxScoreQr, state.boxScoreQrAfter]).toEqual([true, true, true])
    expect(menuItems(both.bytes, 4).slice(-2)).toEqual(['Shot Map', 'QR Code'])
    expect(menuItems(both.bytes, 9).slice(-2)).toEqual(['Shot Map', 'QR Code'])
    // Applied again, the same ROM.
    expect(changed(buildRom(applyHacks(both, { ...qr, shotMap: true })), buildRom(both))).toEqual([])
    // The QR code alone: its menus as if the shot map had never been in.
    const qrOnly = applyHacks(both, qr)
    const qrFresh = applyHacks(before, qr)
    expect(detectHacks(qrOnly.bytes).choices).toEqual(detectHacks(qrFresh.bytes).choices)
    for (const slot of [1, 4, 9]) expect(menuItems(qrOnly.bytes, slot)).toEqual(menuItems(qrFresh.bytes, slot))
    // The shot map alone, then nothing: the original.
    const mapOnly = applyHacks(both, { ...NO_HACKS, shotMap: true })
    expect(detectHacks(mapOnly.bytes).choices).toEqual({ ...detectHacks(before.bytes).choices, shotMap: true })
    for (const slot of [1, 4, 9]) expect(menuItems(mapOnly.bytes, slot).at(-1)).toBe('Shot Map')
    expect(changed(buildRom(applyHacks(mapOnly, NO_HACKS)), buildRom(before))).toEqual([])
    expect(changed(buildRom(applyHacks(qrOnly, NO_HACKS)), buildRom(before))).toEqual([])
  })

  it('hands the saves Count stick deflections as shots counts to the map, either taken out alone', () => {
    const before = original()
    const stick = applyHacks(before, { ...NO_HACKS, stickShots: true })
    const both = applyHacks(before, { ...NO_HACKS, stickShots: true, shotMap: true })
    const state = detectHacks(both.bytes)
    expect([state.choices.stickShots, state.choices.shotMap]).toEqual([true, true])
    expect(state.unknown).toEqual(detectHacks(before.bytes).unknown)
    // The stick code's bclr of the shot flag: a jsr to the map's Count.
    const base = readU32(both.bytes, 0xc346 + 2) - SHOTMAP_SHOT
    const s = stickIn(both.bytes)!
    expect(readU16(both.bytes, s.target + STICK_BCLR)).toBe(0x4eb9)
    expect(s.count).toBe(base + SHOTMAP_COUNT)
    expect(shotMapOutdated(both.bytes)).toBe(false)
    expect(changed(buildRom(applyHacks(both, { ...NO_HACKS, stickShots: true, shotMap: true })), buildRom(both))).toEqual([])
    expect(changed(buildRom(applyHacks(both, { ...NO_HACKS, stickShots: true })), buildRom(stick))).toEqual([])
    const mapOnly = applyHacks(before, { ...NO_HACKS, shotMap: true })
    expect(changed(buildRom(applyHacks(both, { ...NO_HACKS, shotMap: true })), buildRom(mapOnly))).toEqual([])
    expect(changed(buildRom(applyHacks(both, NO_HACKS)), buildRom(before))).toEqual([])
    // Made before the map took the stick's saves: both on, and offered the current version, which puts the jsr in.
    const old = both.bytes.slice()
    old.set(STICK_CODE.subarray(STICK_BCLR, STICK_BCLR + 6), s.target + STICK_BCLR)
    expect(detectHacks(old).choices).toEqual(state.choices)
    expect(shotMapOutdated(old)).toBe(true)
    expect(changed(buildRom(applyHacks({ ...both, bytes: old }, state.choices)), buildRom(both))).toEqual([])
  })

  it('recognises the first version, and offers the current one', () => {
    const before = original()
    const on = applyHacks(before, { ...NO_HACKS, shotMap: true, boxScoreQr: true })
    const base = readU32(on.bytes, 0xc346 + 2) - SHOTMAP_SHOT
    // The first version's block where the current one is, the rest of its room free.
    const old = on.bytes.slice()
    const first = shotMapBlob(base, { ...NHL94_SHOTMAP, code: SHOTMAP68K_V1 })
    old.fill(0xff, base, base + shotMapBlob(base).length)
    old.set(first, base)
    expect(detectHacks(old).choices).toEqual(detectHacks(on.bytes).choices)
    expect(shotMapOutdated(old)).toBe(true)
    expect(shotMapOutdated(on.bytes)).toBe(false)
    const current = applyHacks({ ...on, bytes: old }, detectHacks(old).choices)
    expect(changed(buildRom(current), buildRom(on))).toEqual([])
    expect(changed(buildRom(applyHacks({ ...on, bytes: old }, NO_HACKS)), buildRom(before))).toEqual([])
  })

  it("keeps the screens' work RAM clear of the plus-minus log (60 goals of 14 bytes from $FFDEF6)", () => {
    const end = 0xffdef6 + 60 * 14
    // The QR code's buffer (1,156 codeword bytes and 128 of colours), from a new ROM; one made before is outdated.
    const before = original()
    const qr = applyHacks(before, { ...NO_HACKS, boxScoreQr: true })
    const target = genesisQrTarget(qr.bytes, NHL94_QR) as number
    expect(readU32(qr.bytes, target + BOXQR68K_PARAMS)).toBeGreaterThanOrEqual(end)
    expect(readU32(qr.bytes, target + BOXQR68K_PARAMS) + 1156 + 128).toBeLessThanOrEqual(0xffe800)
    expect(boxScoreQrOutdated(qr.bytes)).toBe(false)
    const old = qr.bytes.slice()
    old.set([0x00, 0xff, 0xe0, 0x00], target + BOXQR68K_PARAMS)
    expect(boxScoreQrOutdated(old)).toBe(true)
    expect(changed(buildRom(applyHacks({ ...qr, bytes: old }, detectHacks(old).choices)), buildRom(qr))).toEqual([])
    // The shot map's screen: drawn on the test CPU with the log full, which it must leave as it was.
    const g = makeGame(LAYOUTS[0])
    for (let at = 0xffdef4; at < end; at += 2) g.w(at, 2, at & 0xffff)
    g.presses.push(0x10)
    g.call(SHOTMAP_MENU)
    for (let at = 0xffdef4; at < end; at += 2) expect(g.cpu.read(at, 2)).toBe(at & 0xffff)
  })

  it.skipIf(leagueNames.length === 0)('goes into every league ROM named in local.json but the EVO builds, whose code is their own', () => {
    for (const name of leagueNames) {
      const project = open(name)
      expect(hacksSupported(project.game), name).toBe(!name.includes('EVO'))
      if (name.includes('EVO')) continue
      const before = detectHacks(project.bytes)
      expect(before.unknown, name).not.toContain('shotMap')
      const on = applyHacks(project, { ...before.choices, shotMap: true })
      expect(detectHacks(on.bytes).choices.shotMap, name).toBe(true)
      expect(menuItems(on.bytes, 1).at(-1), name).toBe('Shot Map')
      // A ROM with pause menu code of its own (Adam Catalyst's 2025 Edition) keeps its pause menu's lists.
      const ownPause = readU16(project.bytes, PAUSE_LISTS[0] - 2) !== 0x207c
      expect(ownPause, name).toBe(name.includes('2025 AC'))
      if (ownPause) expect(readU32(on.bytes, PAUSE_LISTS[1]), name).toBe(readU32(project.bytes, PAUSE_LISTS[1]))
      else for (const site of PAUSE_LISTS) expect(itemsAt(on.bytes, readU32(on.bytes, site)).at(-1), name).toBe('Shot Map')
      expect(shotMapOutdated(on.bytes), name).toBe(false)
    }
  })
})

// NHL '95: the pause menu's STATS tab, as the game's own SetStatsMenuItems ($7E748) leaves it, run on the test CPU.
// (W18p.bin's code is W18.bin's.)
const NHL95_ROMS = ['NHL_95.bin', 'W18.bin'].filter((name) => existsSync(path(`NHL95/${name}`)))
const SET_STATS95 = 0x7e748
// The STATS tab's items for a game kind: 0 regular, 1 playoffs (sflags10 bit 0), 2 season (GameFlags bit 3); at gsp.
function statsItems95(rom: Uint8Array, kind: number, gsp: number): string[] {
  const cpu = new M68k(rom, {})
  cpu.a[7] = 0xfffe00
  cpu.write(0xffc020, 2, gsp)
  if (kind === 1) cpu.write(0xffbf0a, 1, 1)
  if (kind === 2) cpu.write(0xffbf08, 1, 8)
  const before = [...cpu.d, ...cpu.a.slice(0, 7)]
  cpu.call(SET_STATS95)
  expect([...cpu.d, ...cpu.a.slice(0, 7)]).toEqual(before)
  const at = cpu.read(0xffcae2, 4) + cpu.read(0xffcaea, 4)
  const list = genesisMenuList(rom, at, 0x12, 10)!
  const items: string[] = []
  let p = 0
  while (readU16(list, p) !== 0x12) p += readU16(list, p)
  for (; p < list.length; p += 0x16) items.push(String.fromCharCode(...list.subarray(p + 2, p + 18)).trim())
  return items
}

describe.skipIf(NHL95_ROMS.length === 0)("the shot map in NHL '95", () => {
  it.each(NHL95_ROMS)('%s: in and out byte for byte, SHOT MAP last on the STATS tab, with the QR code in either order', (name) => {
    const rom = open(`NHL95/${name}`)
    const before = detectNhl95Hacks(rom.bytes)
    expect(before.choices.shotMap).toBe(false)
    const on = applyNhl95Hacks(rom, { ...before.choices, shotMap: true })
    expect(detectNhl95Hacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, shotMap: true } })
    // The .foundplayer hook: a jsr, then bra.s .addShot.
    expect(readU16(on.bytes, 0x8ac64)).toBe(0x6014)
    for (const kind of [0, 1, 2]) {
      const plain = statsItems95(rom.bytes, kind, 4)
      expect(statsItems95(on.bytes, kind, 4)).toEqual([...plain, 'SHOT MAP'])
      expect(statsItems95(on.bytes, kind, 1)).toEqual([...plain, 'SHOT MAP'])
    }
    expect(changed(buildRom(applyNhl95Hacks(on, before.choices)), buildRom(rom))).toEqual([])

    // With the QR code: SHOT MAP then QR CODE after the game, SHOT MAP alone between periods.
    const qr = { ...before.choices, boxScoreQr: true, boxScoreQrAfter: true }
    for (const both of [applyNhl95Hacks(on, { ...qr, shotMap: true }), applyNhl95Hacks(applyNhl95Hacks(rom, qr), { ...qr, shotMap: true })]) {
      expect(detectNhl95Hacks(both.bytes).choices).toEqual({ ...qr, shotMap: true })
      for (const kind of [0, 1, 2]) {
        const plain = statsItems95(rom.bytes, kind, 4)
        expect(statsItems95(both.bytes, kind, 4)).toEqual([...plain, 'SHOT MAP', 'QR CODE'])
        expect(statsItems95(both.bytes, kind, 2)).toEqual([...plain, 'SHOT MAP'])
      }
      // Either taken out: the other as if alone.
      const qrOnly = applyNhl95Hacks(both, qr)
      expect(detectNhl95Hacks(qrOnly.bytes).choices).toEqual(qr)
      expect(statsItems95(qrOnly.bytes, 0, 4)).toEqual([...statsItems95(rom.bytes, 0, 4), 'QR CODE'])
      const mapOnly = applyNhl95Hacks(both, { ...before.choices, shotMap: true })
      expect(detectNhl95Hacks(mapOnly.bytes).choices).toEqual({ ...before.choices, shotMap: true })
      expect(statsItems95(mapOnly.bytes, 0, 4)).toEqual([...statsItems95(rom.bytes, 0, 4), 'SHOT MAP'])
      expect(changed(buildRom(applyNhl95Hacks(both, before.choices)), buildRom(rom))).toEqual([])
    }
  })

  it.each(NHL95_ROMS)("%s: with stick deflections counted, the stick code's bclr calls the shot map's Count, in either order and out", (name) => {
    const rom = open(`NHL95/${name}`)
    const before = detectNhl95Hacks(rom.bytes)
    const want = { ...before.choices, shotMap: true, stickShots: true }
    const stickAlone = applyNhl95Hacks(rom, { ...before.choices, stickShots: true })
    const mapAlone = applyNhl95Hacks(rom, { ...before.choices, shotMap: true })
    for (const both of [applyNhl95Hacks(rom, want), applyNhl95Hacks(stickAlone, want), applyNhl95Hacks(mapAlone, want)]) {
      expect(detectNhl95Hacks(both.bytes)).toEqual({ ...before, choices: want })
      const stick = readU32(both.bytes, 0x7ba04)
      const map = readU32(both.bytes, 0x84bf0) - SHOTMAP_SHOT
      expect([readU16(both.bytes, stick + 22), readU32(both.bytes, stick + 24)]).toEqual([0x4eb9, map + SHOTMAP_COUNT])
      // Applied again, the same ROM; either taken out, the other as if alone.
      expect(changed(buildRom(applyNhl95Hacks(both, want)), buildRom(both))).toEqual([])
      expect(changed(buildRom(applyNhl95Hacks(both, { ...before.choices, stickShots: true })), buildRom(stickAlone))).toEqual([])
      expect(changed(buildRom(applyNhl95Hacks(both, { ...before.choices, shotMap: true })), buildRom(mapAlone))).toEqual([])
      expect(changed(buildRom(applyNhl95Hacks(both, before.choices)), buildRom(rom))).toEqual([])
    }
    // Alone, the stick code keeps its own bclr.
    expect(readU16(stickAlone.bytes, readU32(stickAlone.bytes, 0x7ba04) + 22)).toBe(0x08b8)
  })

  it.each(NHL95_ROMS)('%s: an earlier QR code (no QR CODE item) still shows as one with the shot map in', (name) => {
    const rom = open(`NHL95/${name}`)
    const before = detectNhl95Hacks(rom.bytes).choices
    const both = applyNhl95Hacks(rom, { ...before, boxScoreQr: true, shotMap: true })
    expect(nhl95BoxScoreQrOutdated(both.bytes)).toBe(false)
    // The shot map's list code with no QR code's under it, as where the shot map went over a QR code without the item.
    const old = both.bytes.slice()
    const lists = readU32(old, 0x7e7aa)
    expect(readU32(old, lists + SHOTMAP_MENU95.length)).not.toBe(0)
    writeU32(old, lists + SHOTMAP_MENU95.length, 0)
    expect(statsItems95(old, 0, 4)).not.toContain('QR CODE')
    expect(nhl95BoxScoreQrOutdated(old)).toBe(true)
    // "Put in the current version" applies the ROM's own choices again: the item goes in.
    const { choices } = detectNhl95Hacks(old)
    const now = applyNhl95Hacks({ ...both, bytes: old }, choices)
    expect(nhl95BoxScoreQrOutdated(now.bytes)).toBe(false)
    expect(detectNhl95Hacks(now.bytes).choices).toEqual(choices)
    expect(statsItems95(now.bytes, 0, 4).slice(-2)).toEqual(['SHOT MAP', 'QR CODE'])
    // The same without the shot map: the STATS tab's hook as the original game's.
    const alone = applyNhl95Hacks(rom, { ...before, boxScoreQr: true })
    const was = alone.bytes.slice()
    was.set(rom.bytes.subarray(0x7e7a8, 0x7e7b4), 0x7e7a8)
    expect(nhl95BoxScoreQrOutdated(was)).toBe(true)
    const put = applyNhl95Hacks({ ...alone, bytes: was }, detectNhl95Hacks(was).choices)
    expect(nhl95BoxScoreQrOutdated(put.bytes)).toBe(false)
    expect(statsItems95(put.bytes, 0, 4).at(-1)).toBe('QR CODE')
    // A current one is left as it is.
    expect(applyNhl95Hacks(both, detectNhl95Hacks(both.bytes).choices)).toBe(both)
  })
})
