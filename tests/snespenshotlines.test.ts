import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'
import { expectSameBytes } from './samebytes'

// Match Viewer's World Cup report of 2026-12-04: no line change box at the faceoff after a penalty shot, and the L+R
// goalie pull beeping as the power play countdown does. On the original game, McMarkis's 2 MB build and the SA-1 builds.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const BUILDS = ['NHL94.smc', 'NHL94_Classic.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc', 'nhl94_SA1_Original.sfc', 'SA1_60fps_league.smc', 'nhl94snes_SA1_2026-12.sfc', '1996 World Cup of Hockey_20261203.smc'].filter((name) =>
  existsSync(path(name)),
)
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
// Where a pattern (hex, '..' any byte) is in the ROM.
const findAll = (rom: Uint8Array, pattern: string) => {
  const parts = pattern.match(/../g)!.map((p) => (p === '..' ? -1 : parseInt(p, 16)))
  const found: number[] = []
  for (let i = 0; i + parts.length <= rom.length; i++) if (parts.every((p, j) => p < 0 || rom[i + j] === p)) found.push(i)
  return found
}

describe.skipIf(BUILDS.length === 0)('SNES: line changes after a penalty shot', () => {
  it.each(BUILDS)('%s', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    expect(before.unknown).not.toContain('penShotLineFix')
    expect(before.choices.penShotLineFix).toBe(false)
    // puckfaceoff's lda penshot / ora penshotlive / beq +3 / jmp .9, and puckfaceoff2's own test (bne).
    const [test] = findAll(rom.bytes, 'ad9b..0d9d..f0034c')
    const names = findAll(rom.bytes, 'ad9b..0d9d..d0')
    expect([test !== undefined, names.length]).toEqual([true, 1])
    const on = reopen(applySnesHacks(rom, { penShotLineFix: true }))
    expect(detectSnesHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, penShotLineFix: true } })
    expect(hex(on.bytes, test, 9)).toBe(hex(rom.bytes, test, 3) + 'eaeaeaf0034c')
    expect(hex(on.bytes, names[0], 7)).toBe(hex(rom.bytes, names[0], 7))
    expectSameBytes(buildRom(applySnesHacks(on, { penShotLineFix: false })), buildRom(rom))
  })
})

describe.skipIf(BUILDS.length === 0)('SNES: the goalie pull has a sound of its own', () => {
  it.each(BUILDS)('%s', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    if (before.unknown.includes('manualPullGoalie')) return expect(name).not.toBe('NHL94.smc')
    // NOSE4Web's own, in fresh: sound $11 (a skater stopping) after SfxVelocity $7000.
    const base = before.choices.manualPullGoalie ? applySnesHacks(rom, { manualPullGoalie: false }) : rom
    const on = reopen(applySnesHacks(base, { manualPullGoalie: true }))
    const sound = findAll(on.bytes, 'a900708564a9110022')
    expect(sound.length).toBe(1)
    expect(detectSnesHacks(on.bytes).vaultVersions ?? []).not.toContain('manualPullGoalie')
    // The one before, with the power play countdown's beep (5): an earlier version, made the new one when asked.
    const earlier = on.bytes.slice()
    earlier[sound[0] + 6] = 0x05
    const old = openRom(earlier)
    const state = detectSnesHacks(old.bytes)
    expect([state.choices.manualPullGoalie, state.vaultVersions]).toEqual([true, expect.arrayContaining(['manualPullGoalie'])])
    expectSameBytes(applySnesHacks(old, { manualPullGoalie: true }, true).bytes, on.bytes)
    expectSameBytes(applySnesHacks(old, { manualPullGoalie: false }).bytes, applySnesHacks(on, { manualPullGoalie: false }).bytes)
  })

  it.skipIf(!BUILDS.includes('1996 World Cup of Hockey_20261203.smc'))('the World Cup file has the earlier one, and takes the new one', () => {
    const rom = open('1996 World Cup of Hockey_20261203.smc')
    const before = detectSnesHacks(rom.bytes)
    expect([before.choices.manualPullGoalie, before.vaultVersions]).toEqual([true, expect.arrayContaining(['manualPullGoalie'])])
    const updated = reopen(applySnesHacks(rom, { manualPullGoalie: true }, true))
    const after = detectSnesHacks(updated.bytes)
    expect(after.vaultVersions ?? []).not.toContain('manualPullGoalie')
    expect(after.choices).toEqual(before.choices)
    expect(findAll(updated.bytes, 'a900708564a9110022').length).toBe(1)
  })
})
