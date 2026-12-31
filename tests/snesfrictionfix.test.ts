import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { loRomOffset, splitSnesFile } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks, SnesHackError } from '../src/core/sneshacks'

// The puck friction fix for the SA-1 builds (Match Viewer, 2026-11-30): with d2 $FF at timestep 1, .1xx's slowing is
// skipped on every other game step, so a sliding puck slows as in the original game.

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const ROMS = [
  'NHL94.smc', 'NHL94_Classic.smc', 'nhl94snes_2026.sfc', 'SDL16.smc',
  'nhl94snes_SA1.sfc', 'nhl94_2026.sfc', 'SA1_60fps_league.smc', '1996 World Cup of Hockey.smc', '1996 WCOH lines (5).smc',
].filter((name) => existsSync(path(name)))
const SA1 = ['nhl94snes_SA1.sfc', 'nhl94_2026.sfc','SA1_60fps_league.smc', '1996 World Cup of Hockey.smc', '1996 WCOH lines (5).smc']
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const same = (a: RomProject, b: RomProject) => Buffer.compare(buildRom(a), buildRom(b))
// McMarkis's build of 2 December 2026 (his d766e19d), with his own timing fixes: a step before .1xx.
const OWN = 'nhl94snes_SA1_2026-12.sfc'
const OWN_GATE = /^(?:bf|22)......29ff0085..e00100d0..ad....4ab0..bb80../
const SITE = /(bf|22)(......)(29ff0085..(?:e00100d0..ad....4ab0..bb80..)?|22......ea)(be....a5..|22......ea)22......99....be....a5..22......99....bb/

// The friction site in the ROM (without a copier header).
function site(rom: Uint8Array): number {
  const match = SITE.exec(Buffer.from(rom).toString('hex'))
  expect(match).not.toBeNull()
  expect(match!.index % 2).toBe(0)
  return match!.index / 2
}

// A file's ROM and its site, found once a file: each run below is one game step, and a check takes many.
const places = new WeakMap<Uint8Array, { rom: Uint8Array; start: number }>()
function placeIn(file: Uint8Array): { rom: Uint8Array; start: number } {
  let place = places.get(file)
  if (!place) {
    const { rom } = splitSnesFile(file)!
    place = { rom, start: site(rom) }
    places.set(file, place)
  }
  return place
}

// A small 65816 run of a gliding object's friction from the lda.l .22-1,x (or its jsl) to .1xx, with 16-bit A, X and
// Y, X the timestep and `frames` the game step count: d2 as .1xx gets it, or 'skip' where the code jumps on to .10.
function runGliding(file: Uint8Array, timestep: number, frames: number): number | 'skip' {
  const { rom, start } = placeIn(file)
  const x1xx = start + 9 + (OWN_GATE.test(Buffer.from(rom.subarray(start, start + 30)).toString('hex')) ? 14 : 0)
  const dot10 = x1xx + 25
  let c = false
  const at = (bank: number, address: number) => loRomOffset(bank, address)
  let [pc, a, x, d2, z] = [start, 0, timestep, -1, false]
  let short = false
  const stack: number[] = []
  const push8 = (v: number) => stack.push(v & 0xff)
  const pull8 = () => stack.pop()!
  for (let steps = 0; steps < 60; steps++) {
    if (pc === x1xx) return d2
    if (pc === dot10) return 'skip'
    const op = rom[pc]
    const w = rom[pc + 1] | (rom[pc + 2] << 8)
    switch (op) {
      case 0xbf: {
        const o = at(rom[pc + 3], w) + x
        a = rom[o] | (rom[o + 1] << 8)
        pc += 4
        break
      }
      case 0x22: {
        const ret = pc + 3
        // The return address as the 65816 pushes it: bank, high, low (here the file offset stands in).
        push8(ret >> 16)
        push8(ret >> 8)
        push8(ret)
        pc = at(rom[pc + 3], w)
        break
      }
      case 0x6b: {
        const lo = pull8(), hi = pull8(), bank = pull8()
        pc = ((bank << 16) | (hi << 8) | lo) + 1
        break
      }
      case 0x5c:
        pc = at(rom[pc + 3], w)
        break
      case 0x48:
        push8(a >> 8)
        push8(a)
        pc += 1
        break
      case 0x68:
        if (short) a = (a & 0xff00) | pull8()
        else a = pull8() | (pull8() << 8)
        pc += 1
        break
      case 0xe2:
      case 0xc2:
        short = op === 0xe2
        pc += 2
        break
      case 0xad:
        a = frames & 0xffff
        pc += 3
        break
      case 0x29:
        a &= w
        z = a === 0
        pc += 3
        break
      case 0x85:
        d2 = a & 0xff
        pc += 2
        break
      case 0xc9:
        z = a === w
        pc += 3
        break
      case 0xe0:
        z = x === w
        pc += 3
        break
      case 0xf0:
      case 0xd0:
        pc += 2
        if ((op === 0xf0) === z) pc += (rom[pc - 1] ^ 0x80) - 0x80
        break
      case 0x4a:
        c = (a & 1) === 1
        a >>= 1
        pc += 1
        break
      case 0xb0:
      case 0x80:
        pc += 2
        if (op === 0x80 || c) pc += (rom[pc - 1] ^ 0x80) - 0x80
        break
      case 0xbb:
        pc += 1
        break
      case 0xea:
        pc += 1
        break
      default:
        throw new Error(`opcode ${op.toString(16)} at ${pc.toString(16)}`)
    }
  }
  throw new Error('ran too long')
}

// How much a gliding puck keeps of its speed over 64 frames of timestep 1, against the original game's at timestep 2.
function keptOver64(file: Uint8Array, timestep: number): number {
  let kept = 1
  for (let frames = 0; frames < 64 / timestep; frames++) {
    const d2 = runGliding(file, timestep, frames)
    if (d2 !== 'skip') kept *= d2 / 256
  }
  return kept
}

describe.skipIf(ROMS.length === 0)('the SNES puck friction fix (SA-1)', () => {
  it.each(ROMS.filter((name) => !SA1.includes(name)))('is not offered on %s, which runs a step every other frame', (name) => {
    const rom = open(name)
    const state = detectSnesHacks(rom.bytes)
    expect(state.notOffered?.puckFrictionFix).toMatch(/SA-1/)
    expect(state.unknown).not.toContain('puckFrictionFix')
    expect(() => applySnesHacks(rom, { puckFrictionFix: true })).toThrow(SnesHackError)
  })

  it.each(ROMS.filter((name) => SA1.includes(name)))('slows the puck as the original game does, and comes out again, in %s', (name) => {
    const rom = open(name)
    expect(detectSnesHacks(rom.bytes).choices.puckFrictionFix).toBe(false)
    expect(detectSnesHacks(rom.bytes).notOffered?.puckFrictionFix).toBeUndefined()
    const on = applySnesHacks(rom, { puckFrictionFix: true })
    const bytes = splitSnesFile(buildRom(on))!.rom
    expect(bytes[site(bytes) + 4]).toBe(0x22)
    expect(detectSnesHacks(reopen(on).bytes).choices.puckFrictionFix).toBe(true)
    // At timestep 1: $FF on even steps, skipped on odd ones; at timestep 2 as before.
    expect([0, 1, 2, 3].map((f) => runGliding(buildRom(on), 1, f))).toEqual([0xff, 'skip', 0xff, 'skip'])
    expect([0, 1].map((f) => runGliding(buildRom(on), 2, f))).toEqual([0xff, 0xff])
    expect([0, 1].map((f) => runGliding(buildRom(rom), 1, f))).toEqual([0xff, 0xff])
    // Over a second's worth at timestep 1, as the original over the same frames at timestep 2.
    expect(keptOver64(buildRom(on), 1)).toBeCloseTo(keptOver64(buildRom(rom), 2), 10)
    expect(same(applySnesHacks(reopen(on), { puckFrictionFix: false }), rom)).toBe(0)
  })

  it.each(ROMS.filter((name) => SA1.includes(name)).slice(0, 1))('keeps puck friction meaning the same, and goes with choppy ice either way, in %s', (name) => {
    const rom = open(name)
    const fix = applySnesHacks(rom, { puckFrictionFix: true })
    // The original game at timestep 2: the friction a frame each setting should give at timestep 1 with the fix.
    for (const n of [7, 8, 10, 11, 12]) {
      // Fix first, then the setting (the fix put in again behind it), and the other way round.
      const after = applySnesHacks(reopen(fix), {}, false, { puckFriction: n })
      const before = applySnesHacks(reopen(applySnesHacks(rom, {}, false, { puckFriction: n })), { puckFrictionFix: true })
      for (const p of [after, before]) {
        const state = detectSnesHacks(reopen(p).bytes)
        expect(state.choices.puckFrictionFix).toBe(true)
        expect(state.amounts!.puckFriction).toBe(n)
        // n under 9: the setting's own factor every frame (8's is $FF too, and is not skipped); 10 and up: the
        // original's $FF on 1 step in 2^(n-8), so 1/2^n a frame, as at timestep 2 in the original game.
        const kept = keptOver64(buildRom(p), 1)
        if (n < 9) expect(kept).toBeCloseTo((Math.round(256 * (1 - 2 ** -n)) / 256) ** 64, 10)
        else expect(kept).toBeCloseTo((255 / 256) ** (64 / 2 ** (n - 8)), 10)
      }
      expect(same(applySnesHacks(reopen(after), { puckFrictionFix: false }, false, { puckFriction: 9 }), rom)).toBe(0)
    }
    // Puck friction back to the original's with the fix staying: the fix as on its own.
    const back = applySnesHacks(reopen(applySnesHacks(reopen(fix), {}, false, { puckFriction: 11 })), {}, false, { puckFriction: 9 })
    expect(Buffer.compare(buildRom(back), buildRom(fix))).toBe(0)
    // Choppy ice, before and after, and out in either order.
    const choppyFirst = applySnesHacks(reopen(applySnesHacks(rom, { choppyIce: true })), { puckFrictionFix: true })
    const fixFirst = applySnesHacks(reopen(fix), { choppyIce: true })
    for (const p of [choppyFirst, fixFirst]) {
      const state = detectSnesHacks(reopen(p).bytes)
      expect(state.choices).toMatchObject({ choppyIce: true, puckFrictionFix: true })
      expect(state.unknown).not.toContain('choppyIce')
      expect(state.unknown).not.toContain('puckFrictionFix')
      expect(state.unknown).not.toContain('puckFriction')
    }
    expect(same(applySnesHacks(reopen(choppyFirst), { choppyIce: false, puckFrictionFix: false }), rom)).toBe(0)
    expect(same(applySnesHacks(reopen(applySnesHacks(reopen(fixFirst), { puckFrictionFix: false })), { choppyIce: false }), rom)).toBe(0)
    // All three at once, then out together.
    const all = applySnesHacks(rom, { choppyIce: true, puckFrictionFix: true }, false, { puckFriction: 10 })
    expect(detectSnesHacks(reopen(all).bytes).choices).toMatchObject({ choppyIce: true, puckFrictionFix: true, puckFriction: true })
    expect(same(applySnesHacks(reopen(all), { choppyIce: false, puckFrictionFix: false }, false, { puckFriction: 9 }), rom)).toBe(0)
  }, 120_000)
})

describe.skipIf(!existsSync(path(OWN)))("McMarkis's build with his own SA-1 timing fixes", () => {
  it("is not offered NOSE4Web's, and takes the penalty shot fixes and puck friction", () => {
    const rom = open(OWN)
    const state = detectSnesHacks(rom.bytes)
    for (const hack of ['puckFrictionFix', 'sixtyFpsFixes'] as const) {
      expect(state.notOffered?.[hack]).toMatch(/own SA-1 timing fixes/)
      expect(state.unknown).not.toContain(hack)
      expect(() => applySnesHacks(rom, { [hack]: true })).toThrow(SnesHackError)
    }
    for (const hack of ['penaltyShotFixes', 'puckFriction'] as const) expect(state.unknown).not.toContain(hack)
    const shots = applySnesHacks(rom, { penaltyShotFixes: true })
    expect(detectSnesHacks(reopen(shots).bytes).choices.penaltyShotFixes).toBe(true)
    expect(same(applySnesHacks(reopen(shots), { penaltyShotFixes: false }), rom)).toBe(0)

    // His own: 1/256 off on one step in two at timestep 1, the original game's rate.
    expect(keptOver64(buildRom(rom), 1)).toBeCloseTo((255 / 256) ** 32, 10)
    for (const n of [7, 8, 10, 11, 12]) {
      const on = applySnesHacks(rom, {}, false, { puckFriction: n })
      expect(detectSnesHacks(reopen(on).bytes).amounts!.puckFriction).toBe(n)
      const kept = keptOver64(buildRom(on), 1)
      if (n < 9) expect(kept).toBeCloseTo((Math.round(256 * (1 - 2 ** -n)) / 256) ** 64, 10)
      else expect(kept).toBeCloseTo((255 / 256) ** (64 / 2 ** (n - 8)), 10)
      // Longer steps as on the other builds.
      const classic = keptOver64(buildRom(on), 2)
      if (n < 9) expect(classic).toBeCloseTo((Math.round(256 * (1 - 2 ** -n) ** 2) / 256) ** 32, 10)
      else expect(classic).toBeCloseTo((255 / 256) ** (32 / 2 ** (n - 9)), 10)
      // With choppy ice, either way round, and out again.
      const choppy = applySnesHacks(reopen(on), { choppyIce: true })
      const first = applySnesHacks(reopen(applySnesHacks(rom, { choppyIce: true })), {}, false, { puckFriction: n })
      for (const p of [choppy, first]) {
        expect(detectSnesHacks(reopen(p).bytes).choices).toMatchObject({ choppyIce: true, puckFriction: true })
        expect(same(applySnesHacks(reopen(p), { choppyIce: false }, false, { puckFriction: 9 }), rom)).toBe(0)
      }
    }
  }, 120_000)
})
