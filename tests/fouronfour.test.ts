import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, hacksSupported, NO_HACKS } from '../src/core/hacks'
import { applyNhl95Hacks, detectNhl95Hacks, Nhl95HackError } from '../src/core/nhl95hacks'
import { buildRom, openRom } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'
import { nhl95Rules } from '../src/hackdraft'
import { expectSameBytes } from './samebytes'

// 4 on 4 overtime: 3 on 3's code (threeonthree.test.ts, snesthreeonthree.test.ts, nhl95hacks.test.ts) but for the count.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { league30Rom?: string; otherRoms?: string[]; nhl95Roms?: string[]; snesRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const here = (names: (string | undefined)[]) => names.filter((name): name is string => !!name && existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (b: Uint8Array, at: number, n: number) => Buffer.from(b.subarray(at, at + n)).toString('hex')
const u16 = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1]
const s16 = (b: Uint8Array, at: number) => (u16(b, at) << 16) >> 16
const called = (b: Uint8Array, at: number) => {
  expect(hex(b, at, 2)).toBe('4eb9')
  return ((b[at + 2] << 24) | (b[at + 3] << 16) | (b[at + 4] << 8) | b[at + 5]) >>> 0
}

// What the Genesis count gives the two teams (goalie included), run here from its code at `start`: from the first team's
// penalties in d3 and the other's in d1, its boxed players in d5 and d4, to the registers' return.
function genesisCount(b: Uint8Array, start: number, pens: [number, number], boxed: [number, number]) {
  const d = [0, pens[1], 0, pens[0], boxed[1], boxed[0], 0, 0]
  const signed = (v: number) => (v << 16) >> 16
  const team: Record<number, number> = {}
  let flag = 0
  let pc = start
  for (let steps = 0; steps < 200; steps++) {
    const op = u16(b, pc)
    const x = (op >> 9) & 7
    const y = op & 7
    if (op === 0x4cdf) return [team[0xfcc0 & 0xffff] ?? team[0xfcbe], team[0x24]]
    if ((op & 0xf100) === 0x7000) d[x] = flag = op & 0xff
    else if ((op & 0xf1f8) === 0x3000) d[x] = flag = d[y]
    else if ((op & 0xf1f8) === 0x9040) d[x] = flag = signed(d[x] - d[y])
    else if ((op & 0xf1f8) === 0xd040) d[x] = flag = signed(d[x] + d[y])
    else if ((op & 0xf1f8) === 0x8040) d[x] = flag = d[x] | d[y]
    else if ((op & 0xf1f8) === 0x5040) d[y] = flag = d[y] + (x || 8)
    else if ((op & 0xf1f8) === 0xb040) flag = d[x] - d[y]
    else if (op === 0x4e71) flag = flag + 0
    else if ((op & 0xfff8) === 0x0c40) {
      flag = d[y] - u16(b, pc + 2)
      pc += 2
    } else if ((op & 0xfff8) === 0x3540) {
      team[u16(b, pc + 2)] = d[y]
      pc += 2
    } else if ((op & 0xf1ff) === 0x302a) {
      d[x] = flag = team[u16(b, pc + 2)]
      pc += 2
    } else if ((op & 0xff) !== 0 && [0x66, 0x6a, 0x6c, 0x6f].includes(op >> 8)) {
      const jump = { 0x66: flag !== 0, 0x6a: flag >= 0, 0x6c: flag >= 0, 0x6f: flag <= 0 }[op >> 8]
      if (jump) pc += op & 0xff
    } else throw new Error(`${op.toString(16)} at ${pc.toString(16)}`)
    pc += 2
  }
  throw new Error('no end')
}
// Where the count's sums begin: after the second bsr.w.
const sums = (b: Uint8Array, code: number) => {
  let at = code
  for (let calls = 0; calls < 2; at += 2) if (u16(b, at) === 0x6100) calls++
  return at + 2
}
// Each team's counted penalties, and the skaters and goalie each should have in 4 on 4 overtime.
const FOUR: [[number, number], [number, number]][] = [
  [[0, 0], [5, 5]],
  [[1, 0], [4, 5]],
  [[0, 1], [5, 4]],
  [[2, 0], [4, 6]],
  [[0, 2], [6, 4]],
  [[1, 1], [4, 4]],
  [[2, 1], [4, 5]],
  [[1, 2], [5, 4]],
  [[2, 2], [4, 4]],
]

function checkGenesis(three: Uint8Array, four: Uint8Array, hooks: [number, number], otherPlaces: number[], lineup: boolean) {
  for (const hook of hooks) {
    const [a, b] = [called(three, hook), called(four, hook)]
    const [from3, from4] = [sums(three, a), sums(four, b)]
    expect(from4 - b).toBe(from3 - a)
    // The ten bytes, and every word branch before them still to the same code.
    expect(hex(four, from4, 10)).toBe('7c043003804166027c05')
    for (let at = 0; a + at < from3; at += 2) {
      if (![0x6100, 0x6600, 0x6700].includes(u16(three, a + at))) continue
      const [to3, to4] = [a + at + 2 + s16(three, a + at + 2), b + at + 2 + s16(four, b + at + 2)]
      expect(to4 - b).toBe(to3 - a + 10)
      expect(hex(four, to4, 8)).toBe(hex(three, to3, 8))
      at += 2
    }
    expect(hex(four, b, from4 - b)).toContain('48e73e00')
    for (const [pens, want] of FOUR) {
      expect([pens, genesisCount(four, from4, pens, pens)]).toEqual([pens, want])
      // 3 on 3 differs only with no penalties.
      expect([pens, genesisCount(three, from3, pens, pens)]).toEqual([pens, pens[0] || pens[1] ? want : [4, 4]])
    }
    // Three in the box, one of them counted no more: two skaters to four, or with the short-handed lineup fix three to five.
    expect(genesisCount(four, from4, [2, 0], [3, 0])).toEqual(lineup ? [4, 6] : [3, 5])
  }
  for (const at of otherPlaces) expect(hex(four, called(four, at), 32)).toBe(hex(three, called(three, at), 32))
}

describe('4 on 4 overtime', () => {
  it.skipIf(!existsSync(path('nhl94.bin')))('NHL 94: gives each team the skaters the NHL does, for its penalties', () => {
    const rom = open('nhl94.bin')
    for (const skatersFix of [false, true])
      for (const [three, four] of [['season', 'season4'], ['all', 'all4']] as const) {
        const a = applyHacks(rom, { ...NO_HACKS, skatersFix, threeOnThree: three }).bytes
        const b = applyHacks(rom, { ...NO_HACKS, skatersFix, threeOnThree: four }).bytes
        expect(detectHacks(b)).toEqual({ choices: { ...NO_HACKS, skatersFix, threeOnThree: four }, unknown: [] })
        checkGenesis(a, b, [0x123a2, 0x7870], [0x12a00, 0x12ec4, 0x1583c, 0xfa6e, 0x12a50, 0x15800], skatersFix)
      }
  })

  it.each(here(['nhl94.bin', local.league30Rom, ...(local.otherRoms ?? [])]))('%s: goes in, over 3 on 3 too, and comes out', (name) => {
    const rom = open(name)
    // Only the EVO builds, whose code is their own, take no hacks.
    expect(hacksSupported(rom.game)).toBe(!name.includes('EVO'))
    if (name.includes('EVO')) return
    const { choices } = detectHacks(rom.bytes)
    const clean = buildRom(applyHacks(rom, choices))
    const three = applyHacks(rom, { ...choices, threeOnThree: 'all' })
    for (const choice of ['season4', 'all4'] as const) {
      const on = applyHacks(rom, { ...choices, threeOnThree: choice })
      expect(detectHacks(buildRom(on)).choices).toEqual({ ...choices, threeOnThree: choice })
      expect(detectHacks(applyHacks(three, { ...choices, threeOnThree: choice }).bytes).choices).toEqual({ ...choices, threeOnThree: choice })
      expectSameBytes(buildRom(applyHacks(on, choices)), clean)
    }
  })

  // A team's count off the ice in both overtimes' code: a fighter hurt (bit 12 of their word) counts while their time
  // runs, with fights 4 on 4; a player hurt in play, whose word is $1000 alone, never.
  it.skipIf(!existsSync(path('nhl94.bin')))('NHL 94: counts a fighter hurt in a fight until their time is up, with fights 4 on 4', () => {
    const rom = open('nhl94.bin')
    const [plain, counted] = ['0832000400666608', '34320066eb4a6708']
    const times = (b: Uint8Array, code: string) => Buffer.from(b).toString('hex').split(code).length - 1
    for (const skatersFix of [false, true])
      for (const threeOnThree of ['season', 'all', 'season4', 'all4'] as const) {
        const fights = { ...NO_HACKS, skatersFix, fighting: 'on' as const }
        const without = applyHacks(rom, { ...fights, threeOnThree })
        const all = { ...fights, threeOnThree, fightsFour: true }
        const on = applyHacks(rom, all)
        expect([times(rom.bytes, plain), times(rom.bytes, counted)]).toEqual([0, 0])
        expect([times(without.bytes, plain), times(without.bytes, counted)]).toEqual([2, 0])
        expect([times(on.bytes, plain), times(on.bytes, counted)]).toEqual([0, 2])
        expect(detectHacks(on.bytes)).toEqual({ choices: all, unknown: [] })
        // Either one later, and out again.
        for (const first of [{ ...fights, fightsFour: true }, { ...fights, threeOnThree }]) expectSameBytes(applyHacks(applyHacks(rom, first), all).bytes, on.bytes)
        expectSameBytes(applyHacks(on, { ...fights, threeOnThree }).bytes, without.bytes)
        expectSameBytes(applyHacks(on, { ...NO_HACKS, skatersFix, threeOnThree }).bytes, applyHacks(rom, { ...NO_HACKS, skatersFix, threeOnThree }).bytes)
        // A ROM made before: as another choice in, and put right by any change.
        const before = on.bytes.slice()
        const bytes = Buffer.from(before.buffer, before.byteOffset, before.length)
        for (let at = bytes.indexOf(counted, 0, 'hex'); at >= 0; at = bytes.indexOf(counted, at + 1, 'hex')) if (at % 2 === 0) before.set(Buffer.from(plain, 'hex'), at)
        expect(detectHacks(before)).toEqual({ choices: all, unknown: [] })
        expectSameBytes(applyHacks({ ...on, bytes: before }, all).bytes, on.bytes)
      }
  })

  it.each(here(['NHL95/NHL_95.bin', ...(local.nhl95Roms ?? [])]))("NHL '95, %s: the same", (name) => {
    const rom = open(name)
    const base = detectNhl95Hacks(rom.bytes).choices
    for (const [three, four] of [['threeOnThree', 'fourOnFour'], ['threeOnThreeAll', 'fourOnFourAll']] as const) {
      for (const skatersFix of [false, true]) {
        const a = applyNhl95Hacks(rom, { [three]: true, skatersFix })
        const b = applyNhl95Hacks(rom, { [four]: true, skatersFix })
        expect(detectNhl95Hacks(buildRom(b))).toEqual({ choices: { ...base, [four]: true, skatersFix }, unknown: [] })
        checkGenesis(a.bytes, b.bytes, [0x894c6, 0x9dcc], [0x8966a, 0x8a392, 0x83790, 0x888e8, 0x9f560, 0x83754], skatersFix)
        expect(detectNhl95Hacks(applyNhl95Hacks(a, { [three]: false, [four]: true }).bytes).choices).toEqual({ ...base, [four]: true, skatersFix })
        expectSameBytes(applyNhl95Hacks(b, { [four]: false, skatersFix: false }).bytes, rom.bytes)
      }
      expect(() => applyNhl95Hacks(rom, { [three]: true, [four]: true })).toThrow(Nhl95HackError)
      expect(nhl95Rules({ [four]: true })).toMatchObject({ [three]: false })
    }
  })

  it.each(here(['NHL94.smc', ...(local.snesRoms ?? [])]))('SNES, %s: goes in, over 3 on 3 too, and comes out', (name) => {
    const rom = open(name)
    const base = detectSnesHacks(rom.bytes).choices
    for (const amount of [3, 4]) {
      const on = applySnesHacks(rom, {}, false, { threeOnThree: amount })
      const read = detectSnesHacks(openRom(buildRom(on)).bytes)
      expect(read.choices).toEqual({ ...base, threeOnThree: true, releaseFix: true })
      expect(read.amounts?.threeOnThree).toBe(amount)
      expect(read.vaultVersions).not.toContain('threeOnThree')
      const three = applySnesHacks(rom, {}, false, { threeOnThree: amount - 2 })
      // From one to the other (its code may then be at other places), and out.
      const swapped = applySnesHacks(three, {}, false, { threeOnThree: amount })
      expect(detectSnesHacks(swapped.bytes)).toEqual(detectSnesHacks(on.bytes))
      expect(detectSnesHacks(applySnesHacks(on, {}, false, { threeOnThree: amount - 2 }).bytes)).toEqual(detectSnesHacks(three.bytes))
      for (const each of [on, swapped]) expectSameBytes(buildRom(applySnesHacks(each, { releaseFix: base.releaseFix }, false, { threeOnThree: 0 })), buildRom(rom))
      // Both counts (the whistle's and the opening faceoff's): ldy #4 / lda d0 / ora 3,s / bne / iny / sty d1, and each
      // team's clc / adc d1.
      const all = Buffer.from(on.bytes).toString('hex')
      const bases = all.match(/a00400a5(..)0303d001c884(..)a5\1/g) ?? []
      expect(bases).toHaveLength(2)
      const d1 = bases[0]!.slice(-6, -4)
      expect(all.match(new RegExp(`a900001865${d1}8d..[17]7a90600eaeaeac90300`, 'g'))).toHaveLength(4)
      expect(Buffer.from(three.bytes).toString('hex')).not.toMatch(/0303d001c884/)
    }
  })
})
