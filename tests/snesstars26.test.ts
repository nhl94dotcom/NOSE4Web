import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { findCodeAll } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks, RECOMMENDED_SNES_FIXES } from '../src/core/sneshacks'
import { expectSameBytes } from './samebytes'

// The stars fix for teams of 26 (2026-12-05): ShowThreeStars never switched to the visitors when the home team had 26
// players. On the original game, McMarkis's 2 MB build and the SA-1 builds.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const BUILDS = ['NHL94.smc', 'NHL94_Classic.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc', 'nhl94snes_SA1.sfc', 'SA1_60fps_league.smc', 'nhl94snes_SA1_2026-12.sfc', '1996 World Cup of Hockey_20261203.smc'].filter((name) =>
  existsSync(path(name)),
)
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const findAll = (rom: Uint8Array, pattern: string) => findCodeAll(rom, pattern).map((match) => match.at)

it('the stars fix for teams of 26 is among the recommended fixes', () => {
  expect(RECOMMENDED_SNES_FIXES).toContain('starsFullTeamFix')
})

describe.skipIf(BUILDS.length === 0)('SNES: stars fix for teams of 26', () => {
  it.each(BUILDS)('%s', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    expect(before.unknown).not.toContain('starsFullTeamFix')
    expect(before.choices.starsFullTeamFix).toBe(false)
    // .16: plx / inx / lda starplayerend / cmp #26 / bpl .1xxx / cpx #26 / bmi .1xxx / lda #2.
    const found = findAll(rom.bytes, 'fae8ad211ec91a001024e01a00301fa90200').concat(findAll(rom.bytes, 'fae8ad217ec91a001024e01a00301fa90200'))
    expect(found.length).toBe(1)
    const on = reopen(applySnesHacks(rom, { starsFullTeamFix: true }))
    expect(detectSnesHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, starsFullTeamFix: true } })
    // plx / inx / 8 nops / cpx #26 / bne .1xxx (the bmi's target) / lda #2.
    expect(hex(on.bytes, found[0], 18)).toBe('fae8' + 'ea'.repeat(8) + 'e01a00d01fa90200')
    expectSameBytes(buildRom(applySnesHacks(on, { starsFullTeamFix: false })), buildRom(rom))
    // With NOSE4Web's own three stars (the scoring) too, either way round.
    const both = reopen(applySnesHacks(applySnesHacks(rom, { threeStars: true }, false, { threeStars: 2 }), { starsFullTeamFix: true }))
    expect(detectSnesHacks(both.bytes).choices).toMatchObject({ threeStars: true, starsFullTeamFix: true })
    expectSameBytes(buildRom(applySnesHacks(on, { threeStars: true }, false, { threeStars: 2 })), buildRom(both))
    expectSameBytes(buildRom(applySnesHacks(both, { threeStars: false, starsFullTeamFix: false })), buildRom(rom))
  })
})
