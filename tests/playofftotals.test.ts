import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { beforeAll, describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, NO_HACKS, type HackChoices } from '../src/core/hacks'
import { PLAYOFF_PAGE_CODES, PO_OVER, PO_SCREEN } from '../src/core/playofftotals'
import { buildRom, openRom } from '../src/core/rom'
import { nhl94Rules } from '../src/hackdraft'
import { ALL_HACKS } from './allhacks'
import { M68k, type Size } from './m68k'

// The playoff totals (NHL 94 Genesis): whole playoffs played over made-up games, with the ROM's own routines for the
// original totals and the save memory, run in the small 68000 interpreter.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const u32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0

const HOME = 0xffc6ce
const VISITORS = HOME + 0x364
const TEAM = 5
const PACKED = 0xffd0dc
const PAGE = 0xffd5ac
const STACK = 0xffeff0

class PowerOff extends Error {}
// The console with its save memory: in the original's ROMs always at $200001 on, in 3 MB ones while $A130F1 is 3.
class Console extends M68k {
  save = new Uint8Array(0x2000)
  mapped = false
  // The save writes left before the power goes off, and whether the checksum was right after each.
  writesLeft = Infinity
  private readonly banked: boolean
  constructor(rom: Uint8Array, stubs: Record<number, (cpu: M68k) => void>) {
    super(rom, stubs)
    this.banked = rom.length > 0x200000
  }
  override read(at: number, size: Size): number {
    at &= 0xffffff
    if (at >= 0x200000 && at < 0x204000 && (!this.banked || this.mapped)) {
      let value = 0
      for (let i = 0; i < size; i++) value = value * 256 + ((at + i) & 1 ? this.save[(at + i - 0x200000) >> 1] : 0)
      return value
    }
    return super.read(at, size)
  }
  override write(at: number, size: Size, value: number): void {
    at &= 0xffffff
    if (at >= 0xa130f0 && at <= 0xa130f1) {
      this.mapped = (value & 1) === 1
      return
    }
    if (at >= 0x200000 && at < 0x204000 && (!this.banked || this.mapped)) {
      for (let i = 0; i < size; i++) {
        const byte = (value >>> (8 * (size - 1 - i))) & 0xff
        if (((at + i) & 1) === 0) continue
        if (this.writesLeft-- <= 0) throw new PowerOff()
        this.save[(at + i - 0x200000) >> 1] = byte
      }
      return
    }
    super.write(at, size, value)
  }
  checksumGood(): boolean {
    let sum = 0
    for (let i = 0; i < 0x1ffe; i++) sum += this.save[i]
    return this.save[0x1fff] === (sum & 0xff) && this.save[0x1ffe] === (~sum & 0xff)
  }
}

interface Game {
  giveaways: number[]
  takeaways: number[]
  blocks: number[]
  fights: number[]
  time: number[]
  stats: number[]
}
const places = Array.from({ length: 26 }, (_, i) => i)
const game = (seed: number): Game => ({
  giveaways: places.map((i) => (i * 7 + seed * 3) % 11),
  takeaways: places.map((i) => (i * 5 + seed) % 7),
  blocks: places.map((i) => (i * 3 + seed * 5) % 6),
  fights: places.map((i) => (i === seed % 26 || i === 25 ? 1 : 0)),
  time: places.map((i) => 600 + i * 97 + seed * 13),
  stats: Array.from({ length: 104 }, (_, i) => (i * 13 + seed * 29) % 5),
})
const LISTS = ['giveaways', 'takeaways', 'blocks', 'fights', 'time'] as const
const sum = (...games: Game[]) => LISTS.map((list) => places.map((i) => games.reduce((total, g) => total + g[list][i], 0)))
const NOTHING = LISTS.map(() => places.map(() => 0))

describe('playoff totals', () => {
  it('is off to start with, and goes off when no extra page is on', () => {
    expect(NO_HACKS.playoffTotals).toBe(false)
    const on: HackChoices = { ...NO_HACKS, timeOnIce: true, playoffTotals: true }
    expect(nhl94Rules(on, on, {}).playoffTotals).toBe(true)
    expect(nhl94Rules(on, { ...on, timeOnIce: false }, { timeOnIce: false }).playoffTotals).toBe(false)
  })
  it('has a code for every mix of pages, the last page without an arrow on', () => {
    expect(PLAYOFF_PAGE_CODES.length).toBe(15)
    for (const { gv, blk, fgt, toi, code } of PLAYOFF_PAGE_CODES) {
      const count = 2 * +gv + +blk + +fgt + +toi
      const titles = Buffer.from(code.subarray(1240)).toString('latin1')
      expect(titles.length).toBe(22 * count)
      expect(titles.split(']').length - 1).toBe(count - 1)
      expect(code[1239]).toBe(4 + count)
      expect(titles.includes('[    Giveaways     ]')).toBe(gv)
      expect(titles.includes('[  Blocked Shots   ')).toBe(blk)
      expect(titles.includes('[      Fights      ')).toBe(fgt)
      expect(titles.includes('[    Time On Ice    ')).toBe(toi)
    }
  })
})

describe.skipIf(!existsSync(path('nhl94.bin')))('playoff totals, in the NHL 94 ROM', () => {
  const open = () => openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const ALL_PAGES: HackChoices = { ...NO_HACKS, giveaways: true, blockedShots: true, timeOnIce: true, fighting: 'on', fightsPage: true, playoffTotals: true }
  let plain: Uint8Array
  let banked: Uint8Array
  beforeAll(() => {
    const rom = open()
    plain = applyHacks(rom, { ...ALL_PAGES, fighting: 'none', fightsPage: false }).bytes
    banked = applyHacks(rom, ALL_PAGES).bytes
  })

  // WriteLineData, as the game has it: movem / move.l #$100,d1 / move.l #$1EF6,d0 / movea.l #databuffer,a0 / jsr WriteSRAM.
  const lineData = (rom: Uint8Array, routine: number) => {
    const code = Buffer.from('48e7c080223c00000100203c00001ef6207cffffd0764eb9' + routine.toString(16).padStart(8, '0'), 'hex')
    const at = Buffer.from(rom).indexOf(code)
    expect(at).toBeGreaterThan(0)
    return at
  }

  class Playoff {
    shown = 0
    private readonly rom: Uint8Array
    readonly cpu: Console
    constructor(rom: Uint8Array) {
      this.rom = rom
      this.cpu = new Console(rom, { 0x945c: (cpu) => (this.shown = cpu.d[7]) })
      this.cpu.save.fill(0x5a)
      this.run(0x1a206)
    }
    run(at: number) {
      this.cpu.a[7] = STACK
      this.cpu.call(at)
      expect(this.cpu.a[7]).toBe(STACK)
    }
    entry = (place: { at: number }) => u32(this.rom, place.at + 2)
    // Main menu: the saved playoff read back (2 new, 1 continued); a new one's totals cleared at the game's start.
    start(mode: 1 | 2 | 3) {
      this.run(lineData(this.rom, 0x1a244))
      if (mode > 1) this.cpu.ram.fill(0, 0xd092, 0xd092 + 226)
      this.cpu.write(0xffd048, 2, mode)
    }
    // A game over, the playoff's team the home team or the visitors.
    play(g: Game, visitors = false, gsp = 4) {
      const { cpu } = this
      cpu.ram.fill(0, 0xc6ce, 0xc6ce + 0x6c8)
      cpu.ram.fill(0x77, 0xe810, 0xe8d0)
      const team = visitors ? VISITORS : HOME
      cpu.write(HOME + 0x28, 2, visitors ? 9 : TEAM)
      cpu.write(VISITORS + 0x28, 2, visitors ? TEAM : 9)
      cpu.write(0xffceee, 2, 3)
      cpu.write(0xffcef4 + 3, 1, TEAM)
      cpu.write(0xffc466, 2, gsp)
      g.stats.forEach((value, i) => cpu.write(team + 0xb4 + i, 1, value))
      g.time.forEach((value, i) => cpu.write(team + 0x136 + 2 * i, 2, value))
      const at = visitors ? 0x20 : 0
      ;[g.giveaways, g.takeaways, g.blocks].forEach((list, kind) => list.forEach((value, i) => cpu.write(0xffe810 + 0x40 * kind + at + i, 1, value)))
      // The Penalty Summary: this team's fights, and one of the other team's.
      const log = [[3, !visitors], ...g.fights.flatMap((n, i) => Array.from({ length: n }, () => [i, visitors]))] as [number, boolean][]
      cpu.write(0xffc5dc, 2, 4 * log.length)
      log.forEach(([player, away], i) => {
        cpu.write(0xffc5de + 4 * i + 2, 1, (i % 2 ? 0x26 : 0x28) | (away ? 0x80 : 0))
        cpu.write(0xffc5de + 4 * i + 3, 1, player)
      })
      this.run(this.entry(PO_OVER))
    }
    // GameOver: the game saves the playoff (EncodePW's WriteLineData).
    saved() {
      this.run(lineData(this.rom, 0x1a1e4))
      expect(this.cpu.checksumGood()).toBe(true)
    }
    // Playoff Stats: every page's value for every player, as the sort gets it.
    stats(kinds = 5): number[][] {
      const { cpu } = this
      this.run(this.entry(PO_SCREEN))
      expect(this.shown & 0xffff).toBe(1)
      const get = u32(this.rom, 0x9878 + 2)
      return Array.from({ length: kinds }, (_, kind) =>
        places.map((player) => {
          cpu.a[7] = STACK - 6
          cpu.write(STACK - 4, 4, 0xfffffe - 2)
          cpu.write(STACK - 6, 2, player)
          cpu.a[2] = 0xffffc6ce
          cpu.d[0] = 2
          cpu.d[1] = 5 + kind
          cpu.d[4] = 0x44444444
          cpu.d[7] = this.shown
          cpu.call(get)
          expect([cpu.a[7], cpu.a[2], cpu.d[0] & 0xffff, cpu.d[4], cpu.d[7]]).toEqual([STACK, 0xffffc6ce, player, 0x44444444, this.shown])
          return cpu.d[2]
        }),
      )
    }
  }

  const without = (lists: number[][]) => [lists[0], lists[1], lists[2], lists[4]]

  it.each(['2 MB or less', '3 MB, with fighting'])('adds a playoff up, game by game, in a ROM of %s', (kind) => {
    const fights = kind !== '2 MB or less'
    const p = new Playoff(fights ? banked : plain)
    const seen = () => p.stats(fights ? 5 : 4)
    const want = (...games: Game[]) => (fights ? sum(...games) : without(sum(...games)))
    const none = fights ? NOTHING : without(NOTHING)
    p.start(2)
    expect(seen()).toEqual(none)
    p.play(game(1))
    expect(p.cpu.checksumGood()).toBe(true)
    // In the end-of-game menu, before the game saves the playoff, and after.
    expect(seen()).toEqual(want(game(1)))
    p.saved()
    expect(seen()).toEqual(want(game(1)))
    // Continue Playoffs, as the visitors.
    p.start(1)
    expect(seen()).toEqual(want(game(1)))
    p.play(game(2), true)
    p.saved()
    expect(seen()).toEqual(want(game(1), game(2)))
    // A reset after the game, before the playoff is saved: the game does not count, as the game itself has it.
    p.start(1)
    p.play(game(3))
    p.start(1)
    expect(seen()).toEqual(want(game(1), game(2)))
    p.play(game(4))
    p.saved()
    p.start(1)
    expect(seen()).toEqual(want(game(1), game(2), game(4)))
    // A new playoff, reset during its first game's end: the old one is still there. Then for good.
    p.start(3)
    p.play(game(5))
    p.start(1)
    expect(seen()).toEqual(want(game(1), game(2), game(4)))
    p.start(3)
    expect(seen()).toEqual(none)
    p.play(game(6))
    p.saved()
    p.start(1)
    expect(seen()).toEqual(want(game(6)))
  })

  it('keeps nothing after a period, in the season or in Shootout mode', () => {
    const p = new Playoff(plain)
    p.start(2)
    const before = p.cpu.save.slice()
    p.play(game(1), false, 2)
    for (const mode of [0, 4]) {
      p.cpu.write(0xffd048, 2, mode)
      p.play(game(1))
    }
    expect(Buffer.compare(p.cpu.save, before)).toBe(0)
  })

  it('starts again after a playoff game on a ROM without it, and not from a later total', () => {
    const p = new Playoff(plain)
    p.start(2)
    p.play(game(1))
    p.saved()
    // The other ROM's game: only the original's totals change.
    p.start(1)
    p.cpu.write(PACKED + 40, 4, 0x01234567)
    p.saved()
    p.start(1)
    expect(p.stats(4)).toEqual(without(NOTHING))
    p.play(game(2))
    p.saved()
    expect(p.stats(4)).toEqual(without(sum(game(2))))
  })

  it('counts a game that leaves the original totals as they were', () => {
    const p = new Playoff(plain)
    const quiet = { ...game(2), stats: game(2).stats.map(() => 0) }
    p.start(2)
    p.play(game(1))
    p.saved()
    p.start(1)
    p.play(quiet)
    p.saved()
    p.start(1)
    expect(p.stats(4)).toEqual(without(sum(game(1), quiet)))
  })

  it('goes on past 65,535 seconds', () => {
    const p = new Playoff(plain)
    const long = { ...game(1), time: places.map(() => 5000) }
    p.start(2)
    for (let i = 0; i < 28; i++) {
      p.play({ ...long, stats: game(i + 1).stats })
      p.saved()
      p.start(1)
    }
    expect(p.stats(4)[3]).toEqual(places.map(() => 140000))
  })

  it('leaves the saved playoff and its totals whole when the power goes off at any point', () => {
    const p = new Playoff(plain)
    p.start(2)
    p.play(game(1))
    p.saved()
    p.start(1)
    p.play(game(2))
    p.saved()
    const before = p.cpu.save.slice()
    let bad = 0
    let writes = 0
    for (;; writes++) {
      p.cpu.save = before.slice()
      p.start(1)
      p.cpu.writesLeft = writes
      let off = false
      try {
        p.play(game(3))
      } catch (error) {
        if (!(error instanceof PowerOff)) throw error
        off = true
      }
      p.cpu.writesLeft = Infinity
      if (!p.cpu.checksumGood()) bad++
      p.start(1)
      expect(p.stats(4)).toEqual(without(sum(game(1), game(2))))
      if (!off) break
    }
    // The tag cleared, 26 players of 12 bytes and the tag, each followed by the two checksum bytes.
    expect(writes).toBe(8 + 2 + 26 * 14 + 4 + 2)
    expect(bad).toBeGreaterThan(0)
    expect(bad).toBeLessThanOrEqual(writes)
  }, 60_000)

  it('shows the counts and the times', () => {
    const p = new Playoff(banked)
    p.start(2)
    const long = { ...game(1), time: places.map((i) => [0, 9, 75, 5999, 6000, 100859][i] ?? 60000) }
    p.play({ ...long, time: long.time.map((t) => Math.min(t, 60000)) })
    p.stats()
    const row = u32(banked, 0x97ce + 2)
    const printed: string[] = []
    const cpu = new Console(banked, { 0x11ba4: (c) => void printed.push(Buffer.from(c.ram.subarray((c.a[1] & 0xffff) + 2, (c.a[1] & 0xffff) + c.read(c.a[1], 2))).toString('latin1').replace(/\0/g, '')) })
    cpu.ram.set(p.cpu.ram)
    cpu.save = p.cpu.save
    const show = (page: number, column: number, player: number, mode: number) => {
      printed.length = 0
      cpu.write(PAGE, 2, page)
      cpu.write(0xffc01e, 1, player)
      cpu.a[4] = 0xffffc01e
      cpu.a[2] = 0xffffc6ce
      cpu.d[4] = 0x44
      cpu.d[5] = column
      cpu.d[7] = mode
      cpu.a[7] = STACK
      cpu.call(row)
      expect([cpu.a[7], cpu.d[4], cpu.d[7]]).toEqual([STACK, 0x44, mode])
      expect(cpu.read(cpu.a[1], 2)).toBe(2)
      return [printed.join('|'), cpu.d[5]]
    }
    for (const mode of [0, p.shown]) {
      expect(show(5, 3, 4, mode)).toEqual([String(long.giveaways[4]).padStart(4), 3])
      expect(show(6, 4, 4, mode)).toEqual([String(long.takeaways[4]).padStart(4), 4])
      expect(show(7, 3, 4, mode)).toEqual([String(long.blocks[4]).padStart(4), 4])
      expect(show(8, 3, 25, mode)).toEqual(['   1', 4])
      expect(show(9, 3, 0, mode)).toEqual(['    0:00', 4])
      expect(show(9, 3, 1, mode)).toEqual(['    0:09', 4])
      expect(show(9, 3, 2, mode)).toEqual(['    1:15', 4])
      expect(show(9, 3, 3, mode)).toEqual(['   99:59', 4])
    }
    expect(show(9, 3, 4, 0)).toEqual(['   99:59', 4])
    expect(show(9, 3, 4, p.shown)).toEqual(['  100:00', 4])
    expect(show(9, 3, 5, p.shown)).toEqual([' 1000:00', 4])
  })

  it('goes in with any mix of the pages, and comes out again', () => {
    const rom = open()
    for (const { gv, blk, fgt, toi } of PLAYOFF_PAGE_CODES) {
      const choices: HackChoices = { ...NO_HACKS, giveaways: gv, blockedShots: blk, timeOnIce: toi, fighting: 'on', fightsPage: fgt }
      const off = applyHacks(rom, choices).bytes
      const on = applyHacks(openRom(buildRom({ ...rom, bytes: off })), { ...choices, playoffTotals: true }).bytes
      expect(detectHacks(on)).toEqual({ choices: { ...choices, playoffTotals: true }, unknown: [] })
      const again = applyHacks(openRom(on), choices).bytes
      expect(detectHacks(again)).toEqual({ choices, unknown: [] })
      for (const place of [PO_OVER, PO_SCREEN]) expect(Buffer.compare(again.subarray(place.at, place.at + place.original.length), place.original)).toBe(0)
    }
  }, 120_000)

  it('goes with every other hack', () => {
    const on = applyHacks(open(), ALL_HACKS).bytes
    const { choices, unknown } = detectHacks(on)
    expect(unknown).toEqual([])
    expect(choices.playoffTotals).toBe(true)
  })
})
