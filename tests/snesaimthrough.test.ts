import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks, SNES_AMOUNT_RANGES, withSnesHackChoice } from '../src/core/sneshacks'
import { loRomOffset } from '../src/core/snes'
import { expectSameBytes } from './samebytes'

// Shots on aim, no bobbles and goalies letting shots through (the user's ideas of 2026-12-22), on every local build.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { snesRoms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const BUILDS = ['NHL94.smc', ...(local.snesRoms ?? []), 'SA1_60fps_league.smc', 'nhl94snes_SA1_2026-12.sfc', '1996 World Cup of Hockey_20261205.smc'].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const reopen = (p: RomProject) => openRom(buildRom(p))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const findAll = (rom: Uint8Array, pattern: string) => {
  const parts = pattern.match(/../g)!.map((p) => (p === '..' ? -1 : parseInt(p, 16)))
  const found: number[] = []
  for (let i = 0; i + parts.length <= rom.length; i++) if (parts.every((p, j) => p < 0 || rom[i + j] === p)) found.push(i)
  return found
}
const one = (rom: Uint8Array, pattern: string) => {
  const found = findAll(rom, pattern)
  expect(found.length).toBe(1)
  return found[0]
}
const far = (rom: Uint8Array, site: number) => loRomOffset(rom[site + 3], rom[site + 1] | (rom[site + 2] << 8))

it('the let-through chance runs 0 to 20', () => {
  expect(SNES_AMOUNT_RANGES.goalieLetThrough).toEqual([0, 20])
})

describe.skipIf(BUILDS.length === 0)('SNES: shots on aim, no bobbles, goalies let shots through', () => {
  it.each(BUILDS)('%s', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    for (const hack of ['shotsOnAim', 'noBobbles', 'goalieLetThrough', 'goalieLetThroughRatings'] as const) {
      expect(before.unknown).not.toContain(hack)
      expect(before.choices[hack]).toBe(false)
    }
    // doshot: lda gmode / bit #gmhl / beq +3 / jmp .6 / lda d3 / cmp #$C9 / bcs.
    const aim = one(rom.bytes, 'ad....891000f0034c....a5..c9c900b0') + 6
    // puckstick .1xx: lda d1 / clc / adc #$2710 / ldy position,x.
    const bob = one(rom.bytes, 'a5a918691027bc')
    // puckgoalie .4: lda frame,y / sec / sbc #SPFgdive / cmp #$10 / bcs .t2.
    const lt = one(rom.bytes, 'b9....38e9....c91000b0..ad....c9050030')
    const frame = hex(rom.bytes, lt, 3)

    // Shots on aim: beq .t1 becomes nop nop.
    const aimed = reopen(applySnesHacks(rom, { shotsOnAim: true }))
    expect(detectSnesHacks(aimed.bytes)).toEqual({ ...before, choices: { ...before.choices, shotsOnAim: true } })
    expect(hex(aimed.bytes, aim, 2)).toBe('eaea')
    expectSameBytes(buildRom(applySnesHacks(aimed, { shotsOnAim: false })), buildRom(rom))

    // No bobbles: jsl / nop nop to code that tests the player (a2), not the puck.
    const caught = reopen(applySnesHacks(rom, { noBobbles: true }))
    expect(detectSnesHacks(caught.bytes)).toEqual({ ...before, choices: { ...before.choices, noBobbles: true } })
    expect(caught.bytes[bob]).toBe(0x22)
    expect(hex(caught.bytes, bob + 4, 2)).toBe('eaea')
    // lda sflags / bit #sf2shot / bne o / ldy a2 / lda position,y / beq o / lda #$F447 / clc / rtl / o: the original.
    expect(hex(caught.bytes, far(caught.bytes, bob), 27)).toMatch(/^ad....890010d0..a491b9....f0..a947f4186ba5a9186910276b$/)
    expectSameBytes(buildRom(applySnesHacks(caught, { noBobbles: true })), buildRom(caught))
    expectSameBytes(buildRom(applySnesHacks(caught, { noBobbles: false })), buildRom(rom))

    // Goalies let shots through: 20%, a set chance.
    const flat = reopen(applySnesHacks(rom, { goalieLetThrough: true }, false, { goalieLetThrough: 20 }))
    const flatState = detectSnesHacks(flat.bytes)
    expect(flatState.choices).toEqual({ ...before.choices, goalieLetThrough: true })
    expect(flatState.amounts?.goalieLetThrough).toBe(20)
    expect(flat.bytes[lt]).toBe(0x22)
    const ltCode = far(flat.bytes, lt)
    // Mode 0 (lda #0 at 8), chance 20 (ldy #20 at 35), and it ends ldy a2 / lda frame,y / sec / rtl.
    expect(hex(flat.bytes, ltCode + 8, 3)).toBe('a90000')
    expect(hex(flat.bytes, ltCode + 35, 3)).toBe('a01400')
    expect(hex(flat.bytes, ltCode + 76, 7)).toBe('a491' + frame + '386b')
    // jsl randomd0A, the one puckgoalie .9 calls.
    const random = one(rom.bytes, 'a902001879....eb2900ff0a22......690020') + 13
    expect(hex(flat.bytes, ltCode + 51, 4)).toBe('22' + hex(rom.bytes, random, 3))

    // By the ratings: the mode word becomes 1; the chance stays.
    const rated = reopen(applySnesHacks(flat, { goalieLetThroughRatings: true }))
    const ratedState = detectSnesHacks(rated.bytes)
    expect(ratedState.choices).toEqual({ ...before.choices, goalieLetThrough: true, goalieLetThroughRatings: true })
    expect(ratedState.amounts?.goalieLetThrough).toBe(20)
    expect(hex(rated.bytes, ltCode + 8, 3)).toBe('a90100')
    // A new chance keeps the mode.
    const five = reopen(applySnesHacks(rated, {}, false, { goalieLetThrough: 5 }))
    expect(detectSnesHacks(five.bytes).choices.goalieLetThroughRatings).toBe(true)
    expect(detectSnesHacks(five.bytes).amounts?.goalieLetThrough).toBe(5)
    // Ratings off again is the flat build; the let-through off is the original.
    const back = reopen(applySnesHacks(five, { goalieLetThroughRatings: false }, false, { goalieLetThrough: 20 }))
    expectSameBytes(buildRom(back), buildRom(flat))
    expectSameBytes(buildRom(applySnesHacks(rated, { goalieLetThrough: false, goalieLetThroughRatings: false })), buildRom(rom))
    expect(() => applySnesHacks(rated, { goalieLetThrough: false })).toThrow(/needs/)
    // The ratings switch needs the let-through: alone it is refused, and the page turns both on (at 5%).
    expect(() => applySnesHacks(rom, { goalieLetThroughRatings: true })).toThrow(/needs/)
    const paired = reopen(applySnesHacks(rom, withSnesHackChoice(before.choices, 'goalieLetThroughRatings', true)))
    expect(detectSnesHacks(paired.bytes).choices).toMatchObject({ goalieLetThrough: true, goalieLetThroughRatings: true })
    expect(detectSnesHacks(paired.bytes).amounts?.goalieLetThrough).toBe(5)
    // Off with the let-through: nothing left.
    expect(withSnesHackChoice({ ...before.choices, goalieLetThrough: true, goalieLetThroughRatings: true }, 'goalieLetThrough', false).goalieLetThroughRatings).toBe(false)

    // All three together, and taken out again.
    const all = reopen(applySnesHacks(rom, { shotsOnAim: true, noBobbles: true, goalieLetThrough: true, goalieLetThroughRatings: true }, false, { goalieLetThrough: 10 }))
    expect(detectSnesHacks(all.bytes).choices).toEqual({ ...before.choices, shotsOnAim: true, noBobbles: true, goalieLetThrough: true, goalieLetThroughRatings: true })
    expectSameBytes(buildRom(applySnesHacks(all, { shotsOnAim: false, noBobbles: false, goalieLetThrough: false, goalieLetThroughRatings: false })), buildRom(rom))
  })
})
