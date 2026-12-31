import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, FACEOFF_FREEZE_CODE, NO_HACKS, RECOMMENDED_FIXES } from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'
import { M68k } from './m68k'

// The face-off freeze fix (Match Viewer's freeze report, 2026-12-17): assfaceoffpl's big face-off picture frame from a
// left-over SPAnum.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const AT = 0xcb84
const PLAYER = 0xffb34a

// The picture frame assfaceoffpl stores for a centre with this SPAnum, left- or right-handed: from $CB84 to the store.
function frame(rom: Uint8Array, spanum: number, lefty: boolean): number {
  // Run from $CB84 to the store (move.w d0,(a0), $3080), with an rts put after it so call() returns.
  let at = AT + 6
  while (!(rom[at] === 0x30 && rom[at + 1] === 0x80)) at += 2
  expect(at - AT).toBeLessThan(24)
  const work = new Uint8Array(rom)
  work.set([0x4e, 0x75], at + 2)
  const run = new M68k(work, {})
  run.a[7] = 0xfffff0
  run.a[3] = PLAYER
  run.a[0] = 0xffbdac
  run.write(PLAYER + 0x5a, 2, spanum & 0xffff)
  run.write(PLAYER + 0x76, 1, lefty ? 1 : 0)
  run.call(AT)
  return run.read(0xffbdac, 2)
}

describe.skipIf(!existsSync(path('nhl94.bin')))('the face-off freeze fix', () => {
  // Read when a test runs, not here: the clean checkout has no ROMs.
  let made: { rom: ReturnType<typeof open>; on: ReturnType<typeof open> } | undefined
  const both = () => {
    if (!made) {
      const rom = open('nhl94.bin')
      made = { rom, on: applyHacks(rom, { ...NO_HACKS, faceoffFreezeFix: true }) }
    }
    return made
  }

  it('switches on and off byte for byte, and is among the recommended fixes (the user, 2026-12-17)', () => {
    const { rom, on } = both()
    expect(detectHacks(rom.bytes).choices.faceoffFreezeFix).toBe(false)
    expect(detectHacks(on.bytes).choices.faceoffFreezeFix).toBe(true)
    expect(on.bytes[AT] * 256 + on.bytes[AT + 1]).toBe(0x4eb9)
    const target = Buffer.from(on.bytes.subarray(AT + 2, AT + 6)).readUInt32BE(0)
    expect(Buffer.from(on.bytes.subarray(target, target + FACEOFF_FREEZE_CODE.length))).toEqual(Buffer.from(FACEOFF_FREEZE_CODE))
    expect(Buffer.compare(buildRom(applyHacks(on, NO_HACKS)), buildRom(rom))).toBe(0)
    expect(RECOMMENDED_FIXES.faceoffFreezeFix).toBe(true)
  })

  it('gives the original frames for the face-off animations, and frame 1 or 4 for a left-over count', () => {
    const { rom, on } = both()
    for (const lefty of [true, false]) {
      for (const spanum of [0, 4, 8]) expect(frame(on.bytes, spanum, lefty)).toBe(frame(rom.bytes, spanum, lefty))
    }
    expect([frame(rom.bytes, 0, true), frame(rom.bytes, 8, false)]).toEqual([1, 6])
    // Match Viewer's freeze: SPAnum 40 on the glide, a right-handed centre in the original 40 / 4 + 4 = 14, left 11;
    // 44 left-handed gave 12.
    expect(frame(rom.bytes, 44, true)).toBe(12)
    for (const spanum of [12, 24, 40, 44, -24]) {
      expect(frame(on.bytes, spanum, true)).toBe(1)
      expect(frame(on.bytes, spanum, false)).toBe(4)
    }
  })

  const leagues = ['CDL_Season_12.bin', 'RGDL_S01_FINAL.bin', 'NHL94 3vs3 [Spring 2006 GENS].bin'].filter((name) => existsSync(path(name)))
  it.skipIf(leagues.length === 0)('goes into league ROMs', () => {
    for (const name of leagues) {
      const league = open(name)
      const before = detectHacks(league.bytes)
      expect([name, before.choices.faceoffFreezeFix, before.unknown.includes('faceoffFreezeFix')]).toEqual([name, false, false])
      const fixed = applyHacks(league, { ...before.choices, faceoffFreezeFix: true })
      expect(detectHacks(fixed.bytes)).toEqual({ ...before, choices: { ...before.choices, faceoffFreezeFix: true } })
      expect(frame(fixed.bytes, 40, true)).toBe(1)
    }
  })
})
