import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom } from '../src/core/rom'
import { loRomOffset } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks, FIGHT_HOOKERS, SnesHackError, snesIntermissionCode } from '../src/core/sneshacks'
import {
  SNES_INTREPORT_2MB_V1,
  SNES_INTREPORT_2MB_V2,
  SNES_INTREPORT_CODE16,
  SNES_INTREPORT_CODE24,
  SNES_INTREPORT_NT3,
  SNES_INTREPORT_RAM16,
  SNES_INTREPORT_RETAIL_V1,
  SNES_INTREPORT_RETAIL_V2,
  SNES_INTREPORT_SA1_RAM_MOVE,
  SNES_INTREPORT_SA1_V1,
  SNES_INTREPORT_SA1_V2,
} from '../src/core/snesintreportcode'
const readWord = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8)
import { expectSameBytes } from './samebytes'
import { otherSnesHacks, snesHackBase } from './sneshelp'

// Match Viewer's intermission report on the SNES (sneshacks.ts, intermissionReport), version 3: the seven ROMs Match
// Viewer tested it on, each with the hooks and routine CRC32 of Match Viewer's settings.txt (the routine as assembled
// at $A0:8000, its RAM at $7E:EF00 or $40:4800), and builds it is not made for. The placed code is checked by that
// routine CRC32, once moved back to $A0:8000 (and the SA-1 RAM back to $40:4800).
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (b: Uint8Array, at: number, n: number) => Buffer.from(b.subarray(at, at + n)).toString('hex')
const offset = (address: number) => loRomOffset(address >> 16, address & 0xffff)
const long = (b: Uint8Array, at: number) => b[at] | (b[at + 1] << 8) | (b[at + 2] << 16)

const table = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (b: Uint8Array) => {
  let c = 0xffffffff
  for (const x of b) c = table[(c ^ x) & 0xff] ^ (c >>> 8)
  return ((c ^ 0xffffffff) >>> 0).toString(16).toUpperCase().padStart(8, '0')
}

const RETAIL = { hookA: 0x9fa2e6, hookAOriginal: '227aa39f', hookB: 0x9fa393, hookBOriginal: 'ad2f0df022', routine: '332ECD37', v1: SNES_INTREPORT_RETAIL_V1, v2: SNES_INTREPORT_RETAIL_V2 }
const BUILDS: Record<string, typeof RETAIL> = {
  'NHL94.smc': RETAIL,
  'NHL94_Classic.smc': RETAIL,
  'NHL94-2on2-xstioph-fix2.smc': RETAIL,
  'pond_hockey_nhl94_1min.smc': RETAIL,
  'nhl94snes_2026.sfc': { hookA: 0x9fa2f5, hookAOriginal: '2289a39f', hookB: 0x9fa3a2, hookBOriginal: 'ad2f0df022', routine: '42869B32', v1: SNES_INTREPORT_2MB_V1, v2: SNES_INTREPORT_2MB_V2 },
  'nhl94_2026.sfc': { hookA: 0x9fa34f, hookAOriginal: '22e3a39f', hookB: 0x9fa3fc, hookBOriginal: 'ad2f6df022', routine: '74F35B92', v1: SNES_INTREPORT_SA1_V1, v2: SNES_INTREPORT_SA1_V2 },
  'nhl94snes_SA1.sfc': { hookA: 0x9fa34f, hookAOriginal: '22e3a39f', hookB: 0x9fa3fc, hookBOriginal: 'ad2f6df022', routine: 'AE77E232', v1: SNES_INTREPORT_SA1_V1, v2: SNES_INTREPORT_SA1_V2 },
}
const ROUTINE_LENGTH = 2400
const EARLIER_LENGTHS = { 1: 2368, 2: 2411 }

// The code at `at` (bank:address `target`) moved back to $A0:8000, where Match Viewer assembled it.
function atA08000(code: Uint8Array, target: number, ramMove: number): Uint8Array {
  const back = code.slice()
  for (const field of SNES_INTREPORT_RAM16) {
    const value = (back[field] | (back[field + 1] << 8)) - ramMove
    back[field] = value & 0xff
    back[field + 1] = (value >> 8) & 0xff
  }
  const moved = (target & 0xffff) - 0x8000
  for (const field of SNES_INTREPORT_CODE16) {
    const value = (back[field] | (back[field + 1] << 8)) - moved
    back[field] = value & 0xff
    back[field + 1] = (value >> 8) & 0xff
  }
  for (const field of SNES_INTREPORT_CODE24) {
    const value = (back[field] | (back[field + 1] << 8)) - moved
    back[field] = value & 0xff
    back[field + 1] = (value >> 8) & 0xff
    expect(back[field + 2]).toBe(target >> 16)
    back[field + 2] = 0xa0
  }
  return back
}

for (const [name, build] of Object.entries(BUILDS)) {
  describe.skipIf(!existsSync(path(name)))(`the SNES intermission report in ${name}`, () => {
    it('is offered, hooks Intermission and IntermissionTick, places the routine for its build, and comes out byte for byte', () => {
      const project = open(name)
      const before = detectSnesHacks(project.bytes)
      expect(before.choices.intermissionReport).toBe(false)
      expect(before.unknown).not.toContain('intermissionReport')
      expect(before.notOffered?.intermissionReport).toBeUndefined()
      const [hookA, hookB] = [offset(build.hookA), offset(build.hookB)]
      expect(hex(project.bytes, hookA, 4)).toBe(build.hookAOriginal)
      expect(hex(project.bytes, hookB, 5)).toBe(build.hookBOriginal)

      const on = applySnesHacks(project, { intermissionReport: true })
      expect(detectSnesHacks(on.bytes).choices).toEqual({ ...before.choices, intermissionReport: true })
      expect(on.bytes[hookA]).toBe(0x22)
      const target = long(on.bytes, hookA + 1)
      expect(hex(on.bytes, hookB, 5)).toBe('5c' + hex(Uint8Array.from([(target + 0x40) & 0xff, ((target + 0x40) >> 8) & 0xff, target >> 16]), 0, 3) + 'ea')
      // In bank $9B or $80 (or the hooks' own), which every build runs code from, all of it in one bank.
      expect([0x9b, 0x80, 0x9f]).toContain(target >> 16)
      expect((target & 0xffff) + ROUTINE_LENGTH).toBeLessThanOrEqual(0x10000)
      const at = offset(target)
      expect(project.bytes.subarray(at, at + ROUTINE_LENGTH).every((byte) => byte === 0xff)).toBe(true)
      // Only the two hooks and the routine change; moved back to $A0:8000, the routine is Match Viewer's.
      const changed = on.bytes.reduce((n, byte, i) => (byte !== project.bytes[i] && (i < at || i >= at + ROUTINE_LENGTH) ? n + 1 : n), 0)
      expect(changed).toBeLessThanOrEqual(4 + 5)
      // The SA-1 builds' RAM block is moved from $40:4800 to $40:5700 (clear of the season shootout's save).
      const ramMove = build.hookBOriginal === 'ad2f6df022' ? SNES_INTREPORT_SA1_RAM_MOVE : 0
      if (ramMove) expect(readWord(on.bytes, at + SNES_INTREPORT_RAM16[0])).toBe(0x5700)
      expect(crc(atA08000(on.bytes.slice(at, at + ROUTINE_LENGTH), target, ramMove))).toBe(build.routine)


      // Through a rebuild (with a copier header where the ROM has one), and out again.
      const reopened = openRom(buildRom(on))
      expect(detectSnesHacks(reopened.bytes).choices.intermissionReport).toBe(true)
      expectSameBytes(applySnesHacks(on, { intermissionReport: false }).bytes, project.bytes)
      // (A rebuild puts the checksum right.)
      expectSameBytes(buildRom(applySnesHacks(reopened, { intermissionReport: false })), buildRom(project))
    })

    for (const version of [1, 2] as const) {
      it(`recognises version ${version} as an earlier version, and puts version 3 in its place`, () => {
        const project = open(name)
        const on = applySnesHacks(project, { intermissionReport: true })
        const hookA = offset(build.hookA)
        const target = long(on.bytes, hookA + 1)
        const at = offset(target)
        // The earlier version as NOSE4Web put it in (its NewTicker3Pos, relocations and SA-1 RAM move): ending where
        // version 3 ends (the free room's end, as each version was placed), the two hooks calling it there.
        const ramMove = build.hookBOriginal === 'ad2f6df022' ? SNES_INTREPORT_SA1_RAM_MOVE : 0
        const code = version === 1 ? build.v1 : build.v2
        const length = code.length / 2
        expect(length).toBe(EARLIER_LENGTHS[version])
        const oldAt = at + ROUTINE_LENGTH - length
        const oldTarget = target + ROUTINE_LENGTH - length
        expect(oldTarget >> 16).toBe(target >> 16)
        expect(project.bytes.subarray(oldAt, oldAt + length).every((byte) => byte === 0xff)).toBe(true)
        const old = on.bytes.slice()
        old.fill(0xff, at, at + ROUTINE_LENGTH)
        old.set(snesIntermissionCode(code, readWord(on.bytes, at + SNES_INTREPORT_NT3), oldAt, ramMove, version), oldAt)
        const hookB = offset(build.hookB)
        old.set([oldTarget & 0xff, (oldTarget >> 8) & 0xff, oldTarget >> 16], hookA + 1)
        old.set([(oldTarget + 0x40) & 0xff, ((oldTarget + 0x40) >> 8) & 0xff, oldTarget >> 16], hookB + 1)
        const read = detectSnesHacks(old)
        expect(read.choices.intermissionReport).toBe(true)
        expect(read.vaultVersions).toContain('intermissionReport')
        expect(detectSnesHacks(on.bytes).vaultVersions ?? []).not.toContain('intermissionReport')
        const oldProject = { ...on, bytes: old }
        // Put in again as the current version: the earlier version's room given back, version 3 placed (here where it
        // was).
        const upgraded = applySnesHacks(oldProject, { intermissionReport: true }, true)
        expectSameBytes(upgraded.bytes, on.bytes)
        // Off, either way: the ROM as it was.
        expectSameBytes(applySnesHacks(oldProject, { intermissionReport: false }).bytes, project.bytes)
      })
    }

    it('goes in with every other hack this ROM takes, and both are recognised', { timeout: 60_000 }, () => {
      const project = open(name)
      const before = detectSnesHacks(project.bytes)
      const others = otherSnesHacks(project, ['intermissionReport', 'showMaxBoost', 'fighting', ...FIGHT_HOOKERS, 'seasonShootout', 'barrCoin', 'blockedShotsShown'])
      const all = applySnesHacks(project, Object.fromEntries(others.map((hack) => [hack, true])))
      const both = applySnesHacks(all, { intermissionReport: true })
      const read = detectSnesHacks(both.bytes)
      expect(read.choices).toEqual({ ...detectSnesHacks(all.bytes).choices, intermissionReport: true })
      expect(read.unknown).toEqual(before.unknown)
      expectSameBytes(applySnesHacks(both, { intermissionReport: false }).bytes, all.bytes)
      // And the other way round: the report first, then everything else, and everything out again.
      const first = applySnesHacks(applySnesHacks(project, { intermissionReport: true }), Object.fromEntries(others.map((hack) => [hack, true])))
      expect(detectSnesHacks(first.bytes).choices).toEqual(read.choices)
      // (But for growth to 2 MB, which the shot map's room may need: the header's size, the new half blank.)
      const back = applySnesHacks(first, before.choices).bytes
      const was = project.bytes.slice()
      if (back.length > was.length) was[0x7fd7] = back[0x7fd7]
      expect(back.subarray(was.length).every((b) => b === 0xff)).toBe(true)
      expectSameBytes(back.subarray(0, was.length), was)
    })
  })
}

describe.skipIf(!existsSync(path('NHL94.smc')))('the SNES intermission report with each other hack', () => {
  it('goes in and out with each, in NHL94.smc', { timeout: 120_000 }, () => {
    const rom = open('NHL94.smc')
    for (const hack of otherSnesHacks(rom, ['intermissionReport'])) {
      const base = snesHackBase(rom, hack)
      const with2 = applySnesHacks(base, { intermissionReport: true })
      const read = detectSnesHacks(with2.bytes)
      expect(read.choices.intermissionReport, hack).toBe(true)
      expect(read.choices[hack], hack).toBe(true)
      expectSameBytes(applySnesHacks(with2, { intermissionReport: false }).bytes, base.bytes, hack)
    }
  })
})

// ROMs made from those builds, whose code is as theirs (SDL16 is the 1 MB game grown, with a copier header; the 1996
// World Cup ROMs and nhl94_SA1_Original are the SA-1 build with nhl94snes_SA1's NewTicker3Pos): offered too.
for (const name of ['SDL16.smc', '1996 World Cup of Hockey.smc', 'nhl94_SA1_Original.sfc', 'nhl94_2026_classic.sfc']) {
  describe.skipIf(!existsSync(path(name)))(`the SNES intermission report in ${name}`, () => {
    it('is offered, and goes in and out', () => {
      const project = open(name)
      expect(detectSnesHacks(project.bytes).notOffered?.intermissionReport).toBeUndefined()
      const on = applySnesHacks(project, { intermissionReport: true })
      expect(detectSnesHacks(on.bytes).choices.intermissionReport).toBe(true)
      expectSameBytes(applySnesHacks(on, { intermissionReport: false }).bytes, project.bytes)
    })
  })
}

// A build whose code has moved (the 60 fps SA-1 league ROM): not offered, and not other code in the way.
for (const name of ['SA1_60fps_league.smc']) {
  describe.skipIf(!existsSync(path(name)))(`the SNES intermission report in ${name}`, () => {
    it('is not offered', () => {
      const project = open(name)
      const state = detectSnesHacks(project.bytes)
      expect(state.choices.intermissionReport).toBe(false)
      expect(state.unknown).not.toContain('intermissionReport')
      expect(state.notOffered?.intermissionReport).toMatch(/not offered/)
      expect(() => applySnesHacks(project, { intermissionReport: true })).toThrow(SnesHackError)
    })
  })
}
