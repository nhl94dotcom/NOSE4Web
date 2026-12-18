import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, FEWER_GOALIE_CODE, FEWER_RELEASE_CODE, FEWER_SHOOTERS_CODE, fewerSkaterLinesFor, fewerSkaterLinesOutdated, fewerSkaterLinesText, NO_HACKS } from '../src/core/hacks'
import { emptyLineSlots } from '../src/core/lines'
import { openRom } from '../src/core/rom'
import { Genesis } from './cpus'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
// Every place the fix changes, as [offset, length].
const SITES: [number, number][] = [
  [0x82f2, 2], [0x8374, 2], [0x837a, 2], [0x8636, 2], [0x879c, 2], [0x8c6e, 2], [0x8c76, 2], [0x8c82, 2],
  ...[0x87a2, 0x87a8, 0x87ae, 0x87b4, 0x87ba, 0x87c0, 0x87c6].map((at): [number, number] => [at, 2]),
  ...[0, 1, 2, 3, 4].map((i): [number, number] => [0x86dc + i * 6, 2]),
  ...[0, 1, 2, 3, 4].map((i): [number, number] => [0x191d2 + i * 4, 2]),
]
const bytesAt = (rom: Uint8Array) => SITES.map(([at, n]) => Buffer.from(rom.subarray(at, at + n)).toString('hex'))
const local: { otherRoms?: string[] } = existsSync(fileURLToPath(new URL('./local.json', import.meta.url)))
  ? JSON.parse(readFileSync(fileURLToPath(new URL('./local.json', import.meta.url)), 'utf8'))
  : {}
const fewer = (local.otherRoms ?? []).filter((name) => existsSync(path(name)) && /2on2|3vs3|1on1/i.test(name))

describe('the positions Edit Lines is fitted to', () => {
  it('follow from the positions a first line leaves empty, where the used ones follow each other', () => {
    // Slot 0 is the goalie, 6 the extra attacker.
    expect(fewerSkaterLinesFor([false, false, false, false, false, false, false])).toBe(0)
    expect(fewerSkaterLinesFor([false, true, false, false, false, true, false])).toBe(23)
    expect(fewerSkaterLinesFor([false, true, true, false, false, true, false])).toBe(32)
    expect(fewerSkaterLinesFor([false, true, true, true, false, true, false])).toBe(41)
    expect(fewerSkaterLinesFor([false, false, true, false, true, false, false])).toBeNull()
    expect(fewerSkaterLinesText(32)).toBe('LW and C')
    expect(fewerSkaterLinesText(23)).toBe('RD, LW and C')
    expect(fewerSkaterLinesText(41)).toBe('C')
  })
})

describe.skipIf(!existsSync(path('nhl94.bin')))('Edit Lines for fewer skaters', () => {
  it("writes smozoma's 2 on 2 fix for LW and C, with the line-changes-on rows and the penalty kill's fitted too", () => {
    const stock = open('nhl94.bin')
    expect(detectHacks(stock.bytes).choices.fewerSkaterLines).toBe(0)
    expect(bytesAt(stock.bytes).slice(8, 15)).toEqual(['0004', '0004', '0004', '0004', '0004', '0003', '0003'])
    const two = applyHacks(stock, { ...NO_HACKS, fewerSkaterLines: 32 }).bytes
    expect(bytesAt(two)).toEqual([
      // smozoma's, but the penalty kill keeps its C (no subq: the ROM plays no RW).
      '0003', '0003', '0004', '5644', '0001', '0003', '7201', '4e71',
      // Line changes on: two rows on every line.
      '0001', '0001', '0001', '0001', '0001', '0001', '0001',
      '4c57', '4320', '2020', '2020', '2020',
      '4c57', '4300', '4c57', '4300', '5257',
    ])
    expect(detectHacks(two).choices.fewerSkaterLines).toBe(32)
    expect(Buffer.compare(applyHacks({ ...stock, bytes: two }, NO_HACKS).bytes, stock.bytes)).toBe(0)
    // One position: the penalty-kill rows' subq becomes a NOP, so the roster view does not loop.
    const one = applyHacks(stock, { ...NO_HACKS, fewerSkaterLines: 41 }).bytes
    // As Match Viewer's working scratch copy: one row everywhere.
    expect(bytesAt(one).slice(0, 15)).toEqual(['0004', '0004', '0004', '5844', '0000', '0004', '7200', '4e71', '0000', '0000', '0000', '0000', '0000', '0000', '0000'])
    // Playing RW, the penalty kill drops it.
    const wings = applyHacks(stock, { ...NO_HACKS, fewerSkaterLines: 33 }).bytes
    expect(bytesAt(wings).slice(7, 15)).toEqual(['5341', '0002', '0002', '0002', '0002', '0002', '0001', '0001'])
    // smozoma's own version, as in 2on2_update.bin, is recognised, and updated when the hacks are applied.
    const smozoma = two.slice()
    smozoma.set([0x53, 0x41], 0x8c82)
    for (const at of [0x87a2, 0x87a8, 0x87ae, 0x87b4, 0x87ba]) smozoma.set([0, 4], at)
    for (const at of [0x87c0, 0x87c6]) smozoma.set([0, 3], at)
    expect(detectHacks(smozoma).choices.fewerSkaterLines).toBe(32)
    expect(Buffer.compare(applyHacks({ ...stock, bytes: smozoma }, { ...NO_HACKS, fewerSkaterLines: 32 }).bytes, two)).toBe(0)
    expect(() => applyHacks(stock, { ...NO_HACKS, fewerSkaterLines: 46 })).toThrow('follow each other')
  })

  it("puts a served player back on the ice only at a position the team's first line plays (Match Viewer, 2026-12-16)", () => {
    const stock = open('nhl94.bin')
    // releasepl's clr.w position(a3) / move.b 0(a0,d1.w),position+1(a3).
    expect(Buffer.from(stock.bytes.subarray(0x12a10, 0x12a1a)).toString('hex')).toBe('426b003417701000' + '0035')
    const two = applyHacks(stock, { ...NO_HACKS, fewerSkaterLines: 32 }).bytes
    expect(Buffer.from(two.subarray(0x12a10, 0x12a1a)).toString('hex').slice(0, 4)).toBe('4eb9')
    expect(Buffer.from(two.subarray(0x12a16, 0x12a1a)).toString('hex')).toBe('4e714e71')
    const target = new DataView(two.buffer, two.byteOffset).getUint32(0x12a12)
    expect(Buffer.from(two.subarray(target, target + FEWER_RELEASE_CODE.length))).toEqual(Buffer.from(FEWER_RELEASE_CODE))
    // Taken out with the rest, and a ROM fitted before (no hook) is given it.
    expect(Buffer.compare(applyHacks({ ...stock, bytes: two }, NO_HACKS).bytes, stock.bytes)).toBe(0)
    const before = two.slice()
    before.set(stock.bytes.subarray(0x12a10, 0x12a1a), 0x12a10)
    before.fill(0xff, target, target + FEWER_RELEASE_CODE.length)
    expect(detectHacks(before).choices.fewerSkaterLines).toBe(32)
    expect(Buffer.compare(applyHacks({ ...stock, bytes: before }, { ...NO_HACKS, fewerSkaterLines: 32 }).bytes, two)).toBe(0)
    // The page offers to put the current version in (review of 2026-12-17): only for a fitted ROM missing a part.
    expect(fewerSkaterLinesOutdated(before)).toBe(true)
    expect(fewerSkaterLinesOutdated(two)).toBe(false)
    expect(fewerSkaterLinesOutdated(stock.bytes)).toBe(false)
  })

  it("gives the shootout only the skaters a first line has, repeated, never an empty place (Match Viewer, 2026-12-16)", () => {
    const stock = open('nhl94.bin')
    // InitShooters' dbf d0,.loop / rts.
    expect(Buffer.from(stock.bytes.subarray(0xfc5a8, 0xfc5ae)).toString('hex')).toBe('51c8fff64e75')
    const one = applyHacks(stock, { ...NO_HACKS, fewerSkaterLines: 41 }).bytes
    expect(Buffer.from(one.subarray(0xfc5a8, 0xfc5aa)).toString('hex')).toBe('4eb9')
    const target = new DataView(one.buffer, one.byteOffset).getUint32(0xfc5aa)
    expect(Buffer.from(one.subarray(target, target + FEWER_SHOOTERS_CODE.length))).toEqual(Buffer.from(FEWER_SHOOTERS_CODE))
    // The list as InitShooters leaves it (RW, C, LW, RD, LD, G as roster indexes), for a home team whose first line in
    // ROM keeps only some places (G, LD, RD, LW, C, RW).
    const home = 3
    const lists = (rom: Uint8Array, keep: number[]) => {
      const bytes = rom.slice()
      const view = new DataView(bytes.buffer)
      const team = view.getUint32(0x30e + home * 4)
      const line = team + view.getUint16(team + 6)
      for (let i = 1; i < 6; i++) if (!keep.includes(i)) bytes[line + i] = 0
      const cpu = new Genesis(bytes)
      cpu.a[7] = 0xfffff0
      cpu.write(0xffc330, home, 2)
      cpu.write(0xffd594, 0, 2)
      cpu.run(0xfc570)
      return Array.from({ length: 6 }, (_, i) => cpu.read(0xffd57a + i * 2, 2))
    }
    const full = lists(stock.bytes, [1, 2, 3, 4, 5])
    const [rw, c, lw, rd, ld, g] = full
    // The game's own: an empty place is -1, which crashed the shootout.
    expect(lists(stock.bytes, [4])).toEqual([0xffff, c, 0xffff, 0xffff, 0xffff, g])
    expect(lists(one, [4])).toEqual([c, c, c, c, c, g])
    expect(lists(one, [3, 4])).toEqual([c, lw, c, lw, c, g])
    expect(lists(one, [2, 3, 4])).toEqual([c, lw, rd, c, lw, g])
    expect(lists(one, [1, 2, 3, 4, 5])).toEqual([rw, c, lw, rd, ld, g])
    // Taken out with the rest; a ROM fitted before it (no hook) is given it.
    expect(Buffer.compare(applyHacks({ ...stock, bytes: one }, NO_HACKS).bytes, stock.bytes)).toBe(0)
    const before = one.slice()
    before.set(stock.bytes.subarray(0xfc5a8, 0xfc5ae), 0xfc5a8)
    before.fill(0xff, target, target + FEWER_SHOOTERS_CODE.length)
    expect(detectHacks(before).choices.fewerSkaterLines).toBe(41)
    expect(Buffer.compare(applyHacks({ ...stock, bytes: before }, { ...NO_HACKS, fewerSkaterLines: 41 }).bytes, one)).toBe(0)
  })

  it("gives the shootout the defending team's goalie wherever setpersonel put them (Match Viewer, 2026-12-17)", () => {
    const stock = open('nhl94.bin')
    // SetupPenaltyShot's loop start: move.w SCnum(a3),d0 / cmp.w (BA_Sktr_SCnum).w,d0.
    expect(Buffer.from(stock.bytes.subarray(0x15936, 0x1593e)).toString('hex')).toBe('302b0052b078d406')
    const one = applyHacks(stock, { ...NO_HACKS, fewerSkaterLines: 41, penaltyShotFixes: true }).bytes
    expect(Buffer.from(one.subarray(0x15936, 0x1593e)).toString('hex').slice(0, 4)).toBe('4eb9')
    expect(Buffer.from(one.subarray(0x1593c, 0x1593e)).toString('hex')).toBe('4e71')
    // Penalty shot fixes keeps its hook just before.
    expect(Buffer.from(one.subarray(0x15930, 0x15932)).toString('hex')).toBe('4eb9')
    const target = new DataView(one.buffer, one.byteOffset).getUint32(0x15938)
    expect(Buffer.from(one.subarray(target, target + FEWER_GOALIE_CODE.length))).toEqual(Buffer.from(FEWER_GOALIE_CODE))
    // The code alone: objects (SortCords $FFB04A, $80 each, SCnum +$52, newpos +$60) with the goalies asked for at
    // `goalies`, the shootout's goalie slot `slot`, SetupPenaltyShot's first pass for the team of object `first`.
    const run = (goalies: number[], slot: number, first: number, shootout = true) => {
      const cpu = new Genesis(one)
      cpu.a[7] = 0xfffff0
      for (let n = 0; n < 12; n++) {
        cpu.write(0xffb04a + n * 0x80 + 0x52, n, 2)
        cpu.write(0xffb04a + n * 0x80 + 0x60, goalies.includes(n) ? 0 : n % 6 === 0 ? 4 : 0xff, 1)
      }
      // gmode2's bit 0 as the game tests it (btst #0,(gmode2).w: the word's first byte).
      cpu.write(0xffc2fa, shootout ? 1 : 0, 1)
      cpu.write(0xffd406, slot === 11 ? 0 : 6, 2)
      cpu.write(0xffd408, slot, 2)
      cpu.d[4] = 5
      cpu.a[3] = 0xffb04a + first * 0x80
      cpu.run(target)
      expect(cpu.d[4], 'd4 kept').toBe(5)
      expect(cpu.a[3], 'a3 kept').toBe(0xffb04a + first * 0x80)
      expect(cpu.d[0] & 0xffff, 'd0 the SCnum').toBe(first)
      return cpu.read(0xffd408, 2)
    }
    // 1 on 1: the goalies in objects 1 and 7.
    expect(run([1, 7], 11, 6)).toBe(7)
    expect(run([1, 7], 11, 0)).toBe(11)
    expect(run([1, 7], 5, 0)).toBe(1)
    expect(run([1, 7], 5, 6)).toBe(5)
    // Not a shootout (a penalty shot): as it was.
    expect(run([1, 7], 11, 6, false)).toBe(11)
    // Five skaters: the last objects, as before.
    expect(run([5, 11], 11, 6)).toBe(11)
    expect(run([5, 11], 5, 0)).toBe(5)
    // Out with the rest, and given to a ROM fitted before it.
    expect(Buffer.compare(applyHacks({ ...stock, bytes: one }, { ...NO_HACKS, penaltyShotFixes: true }).bytes, applyHacks(stock, { ...NO_HACKS, penaltyShotFixes: true }).bytes)).toBe(0)
    const before = one.slice()
    before.set(stock.bytes.subarray(0x15936, 0x1593e), 0x15936)
    before.fill(0xff, target, target + FEWER_GOALIE_CODE.length)
    expect(detectHacks(before).choices.fewerSkaterLines).toBe(41)
    expect(Buffer.compare(applyHacks({ ...stock, bytes: before }, { ...NO_HACKS, fewerSkaterLines: 41, penaltyShotFixes: true }).bytes, one)).toBe(0)
  })

  it.skipIf(fewer.length === 0)('reads and fits the fewer-skater ROMs on this computer', () => {
    const stock = open('nhl94.bin')
    for (const name of fewer) {
      const project = open(name)
      const fitted = fewerSkaterLinesFor(emptyLineSlots(project.teams)[0])
      const state = detectHacks(project.bytes)
      expect(state.unknown, name).not.toContain('fewerSkaterLines')
      // A ROM that has the fix has it for the positions it plays.
      if (state.choices.fewerSkaterLines !== 0) expect(state.choices.fewerSkaterLines, name).toBe(fitted)
      if (fitted === null || fitted === 0) continue
      const fixed = applyHacks(project, { ...state.choices, fewerSkaterLines: fitted }).bytes
      expect(detectHacks(fixed).choices.fewerSkaterLines, name).toBe(fitted)
      expect(bytesAt(applyHacks({ ...project, bytes: fixed }, { ...state.choices, fewerSkaterLines: 0 }).bytes), name).toEqual(bytesAt(stock.bytes))
    }
  })
})
