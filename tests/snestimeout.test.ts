import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'
import { loRomOffset } from '../src/core/snes'
import { expectSameBytes } from './samebytes'

// Timeouts rest both teams (2026-12-08): TimeoutMenu's jsl reenergizeteam (the calling team, a2) becomes a jsl to code
// that calls it for the home team, then the visitors, and puts a2 back.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const BUILDS = ['NHL94.smc', 'NHL94_Classic.smc', 'SDL16.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc', 'nhl94_SA1_Original.sfc', 'SA1_60fps_league.smc', '1996 World Cup of Hockey_20261203.smc'].filter(
  (name) => existsSync(path(name)),
)
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const findAll = (rom: Uint8Array, pattern: string) => {
  const parts = pattern.match(/../g)!.map((p) => (p === '..' ? -1 : parseInt(p, 16)))
  const found: number[] = []
  for (let i = 0; i + parts.length <= rom.length; i++) if (parts.every((p, j) => p < 0 || rom[i + j] === p)) found.push(i)
  return found
}

describe.skipIf(BUILDS.length === 0)('SNES: timeouts rest both teams', () => {
  it.each(BUILDS)('%s', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    expect(before.unknown).not.toContain('timeoutBothTeams')
    expect(before.choices.timeoutBothTeams).toBe(false)
    // ldy a2 / lda tmtimeouts,y / dec / bmi / sta tmtimeouts,y / jsl reenergizeteam / lda a1+2.
    const found = findAll(rom.bytes, 'a491b9e2..3a30..99e2..22......a5')
    expect(found.length).toBe(1)
    const site = found[0] + 11
    const reenergize = hex(rom.bytes, site, 4)
    const on = reopen(applySnesHacks(rom, { timeoutBothTeams: true }))
    expect(detectSnesHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, timeoutBothTeams: true } })
    expect(on.bytes[site]).toBe(0x22)
    const code = loRomOffset(on.bytes[site + 3], on.bytes[site + 1] | (on.bytes[site + 2] << 8))
    // lda a2 / pha / stz a2 / jsl reenergizeteam / lda #2 / sta a2 / jsl reenergizeteam / pla / sta a2 / rtl.
    expect(hex(on.bytes, code, 22)).toBe('a5914864' + '91' + reenergize + 'a902008591' + reenergize + '6885916b')
    // Applied again, it stays the same.
    expectSameBytes(buildRom(applySnesHacks(on, { timeoutBothTeams: true })), buildRom(on))
    expectSameBytes(buildRom(applySnesHacks(on, { timeoutBothTeams: false })), buildRom(rom))
  })
})

it('the option is among the recommended fixes (the commissioner, 2026-12-08)', async () => {
  const { RECOMMENDED_SNES_FIXES } = await import('../src/core/sneshacks')
  expect(RECOMMENDED_SNES_FIXES).toContain('timeoutBothTeams')
})
