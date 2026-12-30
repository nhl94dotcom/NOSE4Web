import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks, RECOMMENDED_SNES_FIXES, type SnesHack } from '../src/core/sneshacks'
import { Snes } from './cpus'
import { expectSameBytes } from './samebytes'

// Line Changes kept after a shootout left early (2026-12-30).
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const BUILDS = [
  'NHL94.smc', 'NHL94_Classic.smc', 'NHL94-2on2-xstioph-fix2.smc', 'pond_hockey_nhl94_1min.smc', 'SDL16.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc', 'nhl94_2026_classic.sfc',
  'nhl94_SA1_Original.sfc', 'nhl94snes_SA1.sfc', 'nhl94snes_SA1_2026-12.sfc', 'SA1_60fps_league.smc', '1996 World Cup of Hockey_20261205.smc',
].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const find = (rom: Uint8Array, pattern: string) => {
  const parts = pattern.match(/../g)!.map((p) => (p === '..' ? -1 : parseInt(p, 16)))
  const found: number[] = []
  for (let i = 0; i + parts.length <= rom.length; i++) if (parts.every((p, j) => p < 0 || rom[i + j] === p)) found.push(i)
  expect(found.length, pattern).toBe(1)
  return found[0]
}
const long = (rom: Uint8Array, at: number) => rom[at] | (rom[at + 1] << 8) | (rom[at + 2] << 16)

it('is among the recommended fixes', () => {
  expect(RECOMMENDED_SNES_FIXES).toContain('shootoutLinesFix')
})

describe.skipIf(BUILDS.length === 0)('SNES: Line Changes kept after a shootout', () => {
  it.each(BUILDS)('%s: in, found, out, and beside the shootout options', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    expect(before.unknown).not.toContain('shootoutLinesFix')
    expect(before.choices.shootoutLinesFix).toBe(false)
    const on = reopen(applySnesHacks(rom, { shootoutLinesFix: true }))
    expect(detectSnesHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, shootoutLinesFix: true } })
    expectSameBytes(buildRom(applySnesHacks(on, { shootoutLinesFix: true })), buildRom(on))
    expectSameBytes(buildRom(applySnesHacks(on, { shootoutLinesFix: false })), buildRom(rom))
    const others = (['practiceMode', 'nhlShootout', 'seasonShootout', 'shootoutInjuries', 'shootoutSc1', 'goalReplay'] as SnesHack[]).filter((hack) => !before.unknown.includes(hack) && !before.choices[hack])
    const choices = Object.fromEntries(others.map((hack) => [hack, true]))
    for (const both of [reopen(applySnesHacks(on, choices)), reopen(applySnesHacks(reopen(applySnesHacks(rom, choices)), { shootoutLinesFix: true }))]) {
      const state = detectSnesHacks(both.bytes)
      expect(state.choices).toMatchObject({ ...before.choices, ...choices, shootoutLinesFix: true })
      expect(state.unknown).toEqual(before.unknown)
    }
  })

  it.each(BUILDS)('%s: its code run', (name) => {
    const source = open(name).bytes
    const startAt = find(source, 'af......48a900008f......a901008d....649122')
    const line = long(source, startAt + 1)
    const mode = source[startAt + 16] | (source[startAt + 17] << 8)
    const exitAt = find(source, 'a5a9898080d0034c....22......c90000d0034c....9c....5c') + 25
    const demoAt = find(source, 'a5a9890010f0034c....a5a9d0016b9c....9c....5c') + 21
    const opening2 = long(source, exitAt + 1)
    expect(long(source, demoAt + 1)).toBe(opening2)
    const bytes = applySnesHacks(open(name), { shootoutLinesFix: true }).bytes.slice()
    expect([...bytes.subarray(startAt + 5, startAt + 12)].filter((_, i) => i === 0 || i > 3)).toEqual([0x22, 0xea, 0xea, 0xea])
    expect([bytes[exitAt], bytes[demoAt], long(bytes, exitAt + 1)]).toEqual([0x5c, 0x5c, long(bytes, demoAt + 1)])
    // Opening2: an rtl, to see that the way out ends there.
    bytes[((opening2 >> 16) & 0x7f) * 0x8000 + (opening2 & 0x7fff)] = 0x6b
    for (const setting of [0, 1, 2]) {
      const cpu = new Snes(bytes, mode >= 0x6000)
      cpu.setWord(line, setting)
      cpu.a = setting
      cpu.run(long(bytes, startAt + 6))
      expect(cpu.word(line)).toBe(0)
      cpu.setWord(mode, 1)
      cpu.run(long(bytes, exitAt + 1))
      expect(cpu.word(line)).toBe(setting)
      // Another game, left with a setting chosen since: as it is.
      cpu.setWord(mode, 0)
      cpu.setWord(line, (setting + 1) % 3)
      cpu.run(long(bytes, exitAt + 1))
      expect(cpu.word(line)).toBe((setting + 1) % 3)
    }
  })
})
