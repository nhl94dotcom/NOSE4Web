import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { applyHacks, detectHacks, HACK_TITLES, NO_HACKS, playerStatsPageCodes } from '../src/core/hacks'
import { nhl94Rules } from '../src/hackdraft'
import { openRom } from '../src/core/rom'
import { M68k } from './m68k'

// The Fights page in Player Stats (NHL 94 Genesis): each player's fighting majors in the Penalty Summary log, counted
// when shown. Its GetStatColumn part runs here in the small 68000 interpreter, over made-up logs.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const u16 = (b: Uint8Array, o: number) => (b[o] << 8) | b[o + 1]
const u32 = (b: Uint8Array, o: number) => ((u16(b, o) << 16) | u16(b, o + 2)) >>> 0
const PAGE_SITES = [0x9556, 0x968a, 0x9658, 0x9878, 0x97ce]
const GET = 0xc
const PEN_SUM_LENGTH = 0xffc5dc
const PEN_SUM = 0xffc5de
const HOME = 0xffc6ce
const VISITORS = HOME + 0x364
const pageText = (b: Uint8Array) => Buffer.from(b.subarray(u32(b, PAGE_SITES[0] + 2), u32(b, PAGE_SITES[0] + 2) + 0x400)).toString('latin1')

describe('Fights page, in NHL 94', () => {
  it('is off to start with, in the Statistics group after the box-score QR code options, and goes off with fighting', () => {
    expect(NO_HACKS.fightsPage).toBe(false)
    expect(HACK_TITLES.fightsPage).toBe('Fights in Player Stats')
    const hacks = GENESIS_HACK_GROUPS.find((group) => group.id === 'statistics')!.hacks
    expect(hacks.indexOf('fightsPage')).toBe(hacks.indexOf('boxScoreQrAfter') + 1)
    const on = { ...NO_HACKS, fighting: 'on' as const, fightsPage: true }
    expect(nhl94Rules(on, { ...on, fighting: 'none' }, { fighting: 'none' }).fightsPage).toBe(false)
  })

  const fights = playerStatsPageCodes().filter((c) => c.fgt)
  it('has a code for every mix of the other pages', () => {
    expect(fights.map((c) => `${+c.gv}${+c.blk}${+c.toi}`).sort()).toEqual(['000', '001', '010', '011', '100', '101', '110', '111'])
  })

  describe.each(fights)('with giveaways $gv, blocked shots $blk and time on ice $toi', ({ gv, blk, toi, code }) => {
    const page = 5 + 2 * +gv + +blk
    const BASE = 0x80000
    const rom = new Uint8Array(0x100000).fill(0xff)
    rom.set(code, BASE)
    // GetStatColumn's hook: the player word the game pushed under the hook's return, then the column (d1).
    const column = (log: [number, number][], team: number, player: number, d1 = page) => {
      const cpu = new M68k(rom)
      cpu.write(PEN_SUM_LENGTH, 2, log.length * 4)
      log.forEach(([penalty, pnum], i) => {
        cpu.write(PEN_SUM + 4 * i, 2, 0x1234)
        cpu.write(PEN_SUM + 4 * i + 2, 1, penalty)
        cpu.write(PEN_SUM + 4 * i + 3, 1, pnum)
      })
      cpu.a[7] = 0xfffff0 - 6
      cpu.write(0xfffff0 - 4, 4, 0xfffffe)
      cpu.write(0xfffff0 - 6, 2, player)
      // As the game has it, from movea.w: sign-extended.
      const a2 = (team | 0xff000000) >>> 0
      cpu.a[2] = a2
      cpu.d[0] = 2 // the goalie count, in the hooked code
      cpu.d[1] = d1
      cpu.d[4] = 0x4444
      cpu.d[5] = 0x5555
      cpu.call(BASE + GET)
      expect([cpu.a[7], cpu.a[2], cpu.d[0], cpu.d[4], cpu.d[5]]).toEqual([0xfffff0, a2, player, 0x4444, 0x5555])
      return cpu.d[2] & 0xffff
    }
    const V = 0x80
    const log: [number, number][] = [
      [0x26, 3],
      [0x26 | V, 3],
      [0x1a, 3],
      [0x28, 3],
      [0x2a, 3],
      [0x26, 4],
      [0x28 | V, 7],
      [0x26 | V, 7],
      [0x2e, 3],
    ]

    it("counts each player's Fighting and Fighting * majors on their own team", () => {
      expect(column(log, HOME, 3)).toBe(2)
      expect(column(log, VISITORS, 3)).toBe(1)
      expect(column(log, HOME, 4)).toBe(1)
      expect(column(log, VISITORS, 7)).toBe(2)
      expect(column(log, HOME, 7)).toBe(0)
      expect(column(log, HOME, 5)).toBe(0)
      expect(column([], HOME, 3)).toBe(0)
      expect(column(Array.from({ length: 59 }, () => [0x28 | V, 9] as [number, number]), VISITORS, 9)).toBe(59)
    })

    it('leaves the other columns to the game and the other pages', () => {
      // A column of the game's: back to GetStatColumn with d2 the goalie count and d0 the player, as the original.
      const cpu = new M68k(rom)
      cpu.a[7] = 0xfffff0 - 6
      cpu.write(0xfffff0 - 6, 2, 3)
      cpu.d[0] = 2
      cpu.d[1] = 4
      cpu.call(BASE + GET)
      expect([cpu.a[7], cpu.d[0] & 0xffff, cpu.d[2] & 0xffff]).toEqual([0xfffff0 - 4, 3, 2])
      // Time On Ice, the page after: its own count (none here), not fights.
      if (toi) expect(column(log, HOME, 3, page + 1)).toBe(0)
    })
  })
})

describe.skipIf(!existsSync(path('nhl94.bin')))('Fights page, in the NHL 94 ROM', () => {
  // Read in the tests, not here: a describe skipped for want of the ROM still runs its body.
  const open = () => openRom(new Uint8Array(readFileSync(path('nhl94.bin'))))
  const base = { ...NO_HACKS, fighting: 'on' as const }
  it.each([
    [false, false, false],
    [false, false, true],
    [true, false, false],
    [false, true, true],
    [true, true, true],
  ])('goes in with giveaways %s, blocked shots %s and time on ice %s, and comes out again', (giveaways, blockedShots, timeOnIce) => {
    const rom = open()
    const others = { ...base, giveaways, blockedShots, timeOnIce }
    const without = applyHacks(rom, others).bytes
    const on = applyHacks(rom, { ...others, fightsPage: true }).bytes
    expect(detectHacks(on)).toEqual({ choices: { ...detectHacks(without).choices, fightsPage: true }, unknown: [] })
    const text = pageText(on)
    expect(text).toContain(' FGT    ')
    expect(text).toContain(timeOnIce ? '[      Fights      ]' : '[      Fights       ')
    if (blockedShots) expect(text).toContain('[  Blocked Shots   ]')
    // Off again: the other pages' code as they make it. (Not every byte as without: the bigger code can have grown a
    // 1 MB ROM to 2 MB before the fight patch went in, which notes the size it found.)
    const off = applyHacks(openRom(on), others).bytes
    expect(detectHacks(off)).toEqual(detectHacks(without))
    if (giveaways || blockedShots) {
      const code = playerStatsPageCodes().find((c) => c.gv === giveaways && c.blk === blockedShots && !c.fgt && c.toi === timeOnIce)!.code
      const at = u32(off, PAGE_SITES[0] + 2)
      expect(Buffer.compare(off.subarray(at, at + code.length), code)).toBe(0)
    } else expect(pageText(off)).not.toContain('Fights')
  })
})
