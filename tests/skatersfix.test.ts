import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, hacksSupported, NO_HACKS } from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'

// The short-handed lineup fix for NHL 94 Genesis: setpersonel's loop that finds a sort object for a player coming on,
// and releasepl's search for one.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { league30Rom?: string; otherRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const names = ['nhl94.bin', ...(local.league30Rom ? [local.league30Rom] : []), ...(local.otherRoms ?? [])].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (bytes: Uint8Array, at: number, count: number) => Buffer.from(bytes.subarray(at, at + count)).toString('hex')
const u16 = (b: Uint8Array, at: number) => (b[at] << 8) | b[at + 1]
const s16 = (v: number) => (v << 16) >> 16
const s8 = (v: number) => (v << 24) >> 24
const target = (b: Uint8Array, at: number) => {
  expect(hex(b, at, 2)).toBe('4eb9')
  return ((b[at + 2] << 24) | (b[at + 3] << 16) | (b[at + 4] << 8) | b[at + 5]) >>> 0
}

const LOOP = 0x15800
const RELEASE = 0x129d6
const ORIGINAL_LOOP = 'd6fc00804a2b00615bcbfff66a000004304b4a6b00345acbffe8'
const FIXED_LOOP = 'd6fc00804a2b00616a08304b4a6b00346a0851cbffec4e714e71'

// Runs the loop (the 26 bytes at `at`) over sort objects `objects`, the team's six first; taken: newpnum >= 0, boxed:
// position < 0. Returns the object it leaves in a0.
interface Sort {
  taken: boolean
  boxed: boolean
}
function runLoop(rom: Uint8Array, at: number, objects: Sort[]): number {
  let [pc, n, d3, a3, a0] = [at, false, 5, -1, -1]
  for (let steps = 0; steps < 2000; steps++) {
    if (pc === at + 26) return a0
    const op = u16(rom, pc)
    if (op === 0xd6fc) {
      a3++
      pc += 4
    } else if (op === 0x4a2b || op === 0x4a6b) {
      const object = objects[a3]
      if (!object) return a0
      n = op === 0x4a2b ? !object.taken : object.boxed
      pc += 4
    } else if (op === 0x304b) {
      a0 = a3
      pc += 2
    } else if (op === 0x6a00) pc = n ? pc + 4 : pc + 2 + s16(u16(rom, pc + 2))
    else if (op >> 8 === 0x6a) pc = n ? pc + 2 : pc + 2 + s8(op & 0xff)
    else if (op === 0x5bcb || op === 0x5acb || op === 0x51cb) {
      // dbmi, dbpl, dbf
      const done = op === 0x5bcb ? n : op === 0x5acb ? !n : false
      if (!done) d3 = s16(d3 - 1)
      pc = done || d3 === -1 ? pc + 4 : pc + 2 + s16(u16(rom, pc + 2))
    } else if (op === 0x4e71) pc += 2
    else throw new Error(`op ${op.toString(16)}`)
  }
  throw new Error('no end')
}

// The fewest players placed, goalie included, over every arrangement of `boxed` players' objects and of the players
// staying on, where `wanted` are due.
function fewest(rom: Uint8Array, at: number, boxed: number, wanted: number): number {
  let least = 9
  const bits = (mask: number) => [0, 1, 2, 3, 4, 5].filter((i) => mask & (1 << i)).length
  for (let box = 0; box < 64; box++) {
    if (bits(box) !== boxed) continue
    for (let kept = 0; kept < 64; kept++) {
      if (kept & box || bits(kept) > wanted) continue
      const objects = Array.from({ length: 12 }, (_, i): Sort => ({ taken: i < 6 && !!(kept & (1 << i)), boxed: i < 6 && !!(box & (1 << i)) }))
      let placed = bits(kept)
      for (let player = placed; player < wanted; player++) {
        const object = runLoop(rom, at, objects)
        if (object < 6 && !objects[object].taken) placed++
        objects[object].taken = true
      }
      least = Math.min(least, placed)
    }
  }
  return least
}

describe.skipIf(!existsSync(path('nhl94.bin')))('the short-handed lineup fix', () => {
  it('places every player due, where the original loses some', () => {
    const rom = open('nhl94.bin')
    const on = applyHacks(rom, { ...NO_HACKS, skatersFix: true }).bytes
    expect(hex(rom.bytes, LOOP, 26)).toBe(ORIGINAL_LOOP)
    expect(hex(on, LOOP, 26)).toBe(FIXED_LOOP)
    const counts = (bytes: Uint8Array) => [0, 1, 2, 3, 4, 5, 6].map((boxed) => [4, 5, 6].map((wanted) => fewest(bytes, LOOP, boxed, wanted)))
    expect(counts(rom.bytes)).toEqual([[4, 5, 6], [4, 5, 6], [4, 5, 5], [4, 4, 4], [3, 3, 3], [2, 2, 2], [1, 1, 1]])
    expect(counts(on)).toEqual(Array.from({ length: 7 }, () => [4, 5, 6]))
  })

  it('picks the same object as the original wherever that one is the team’s', () => {
    const rom = open('nhl94.bin').bytes
    const on = applyHacks(open('nhl94.bin'), { ...NO_HACKS, skatersFix: true }).bytes
    for (let taken = 0; taken < 63; taken++) {
      for (let boxed = 0; boxed < 64; boxed++) {
        const objects = Array.from({ length: 12 }, (_, i): Sort => ({ taken: i < 6 && !!(taken & (1 << i)), boxed: i < 6 && !!(boxed & (1 << i)) }))
        const was = runLoop(rom, LOOP, objects)
        if (was < 6) expect(runLoop(on, LOOP, objects)).toBe(was)
      }
    }
  })

  it('leaves a served player off when the team has all six on the ice', () => {
    const on = applyHacks(open('nhl94.bin'), { ...NO_HACKS, skatersFix: true }).bytes
    // movem.l d0-d3/a0-a3,-(sp) before it, the search after it.
    expect(hex(on, RELEASE - 4, 4)).toBe('48e7f0f0')
    expect(hex(on, RELEASE + 6, 12)).toBe('4e71d6fc00804a6b00346af6')
    const code = target(on, RELEASE)
    // cmpi.w #6,tmap(a2) / bge.s .full / movea.w tmsort(a2),a3 / suba.w #$80,a3 / rts / .full: the return dropped, the
    // registers back, rts.
    expect(hex(on, code, 26)).toBe('0c6a000600246c0a366a002296fc00804e75588f4cdf0f0f4e75')
    expect(code + 8 + on[code + 7]).toBe(code + 18)
  })

  it('goes into 3 on 3 overtime’s own code too, in either order', () => {
    const rom = open('nhl94.bin')
    for (const threeOnThree of ['season', 'all'] as const) {
      const both = applyHacks(rom, { ...NO_HACKS, threeOnThree, skatersFix: true })
      expect(detectHacks(both.bytes)).toEqual({ choices: { ...NO_HACKS, threeOnThree, skatersFix: true }, unknown: [] })
      const pers = target(both.bytes, LOOP)
      const persCode = hex(both.bytes, pers, 120)
      expect(persCode).toContain(FIXED_LOOP + '4e75')
      expect(persCode).not.toContain(ORIGINAL_LOOP)
      for (const at of [0x123a2, 0x7870]) {
        const code = hex(both.bytes, target(both.bytes, at), 230)
        expect(code.match(/70064e710c400003/g)).toHaveLength(2)
        expect(code).not.toContain('70069044')
      }
      const fixFirst = applyHacks(applyHacks(rom, { ...NO_HACKS, skatersFix: true }), { ...NO_HACKS, threeOnThree, skatersFix: true })
      expect(detectHacks(fixFirst.bytes).choices).toEqual({ ...NO_HACKS, threeOnThree, skatersFix: true })
      // Each out alone leaves the other as it is alone.
      const alone = (choices: object) => Buffer.from(buildRom(applyHacks(rom, { ...NO_HACKS, ...choices })))
      expect(Buffer.from(buildRom(applyHacks(both, { ...NO_HACKS, threeOnThree }))).equals(alone({ threeOnThree }))).toBe(true)
      expect(Buffer.from(buildRom(applyHacks(both, { ...NO_HACKS, skatersFix: true }))).equals(alone({ skatersFix: true }))).toBe(true)
      expect(Buffer.from(buildRom(applyHacks(both, NO_HACKS))).equals(alone({}))).toBe(true)
    }
  })

  it.each(names)('%s: goes in and comes out', (name) => {
    const rom = open(name)
    // Only the EVO builds, whose code is their own, take no hacks.
    expect(hacksSupported(rom.game)).toBe(!name.includes('EVO'))
    if (name.includes('EVO')) return
    const state = detectHacks(rom.bytes)
    expect(state.unknown).not.toContain('skatersFix')
    expect(state.choices.skatersFix).toBe(false)
    const on = openRom(buildRom(applyHacks(rom, { ...state.choices, skatersFix: true })))
    expect(detectHacks(on.bytes).choices).toEqual({ ...state.choices, skatersFix: true })
    const off = applyHacks(on, { ...detectHacks(on.bytes).choices, skatersFix: false })
    expect(Buffer.compare(buildRom(off), buildRom(applyHacks(rom, state.choices)))).toBe(0)
  })
})
