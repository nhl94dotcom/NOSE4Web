import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { openRom } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks, type SnesHack } from '../src/core/sneshacks'
import { expectSameBytes } from './samebytes'

// Hacks that each fit the free room left, but not together, as it is in pieces: the others come out and all go in
// again (applyOtherSnesHacks).
const file = fileURLToPath(new URL('../../NHL94.smc', import.meta.url))
const BANK = 0x8000
const HACKS: SnesHack[] = ['injuryBonus', 'holdEnergy', 'hitEnergy', 'bodychecks', 'penaltyShotFixes', 'secondAssist', 'regainAssist', 'creaseIcing', 'goaliePoke', 'timeoutBothTeams', 'giveaways', 'blockedShots']
const AMOUNTS = { injuryBonus: 6, holdEnergy: 102, hitEnergy: 204 }

describe.skipIf(!existsSync(file))('SNES hacks whose free room is in pieces', () => {
  // All of them in, then every other run of free room filled but for `spare` bytes under the lowest code in it, then
  // `out` taken out again.
  const crowded = (out: SnesHack[], spare: number) => {
    const rom = openRom(new Uint8Array(readFileSync(file)))
    const all = applySnesHacks(rom, Object.fromEntries(HACKS.map((hack) => [hack, true])), false, AMOUNTS)
    const bytes = all.bytes.slice()
    for (let bank = 0; bank < bytes.length; bank += BANK) {
      for (let i = bank; i < bank + BANK; i++) {
        if (bytes[i] !== 0xff || (i > bank && bytes[i - 1] === 0xff)) continue
        let end = i
        while (end < bank + BANK && all.bytes[end] === 0xff) end++
        const code = end < bank + BANK && rom.bytes[end] === 0xff
        if (end - i >= 16) bytes.fill(0x11, i, code ? end - spare : end)
        i = end
      }
    }
    const full = { ...all, bytes }
    expect(detectSnesHacks(bytes).choices).toEqual(detectSnesHacks(all.bytes).choices)
    return { full, less: applySnesHacks(full, Object.fromEntries(out.map((hack) => [hack, false]))) }
  }
  const put = (hacks: SnesHack[]) => Object.fromEntries(hacks.map((hack) => [hack, true]))

  const amountsOf = (two: SnesHack[]) => Object.fromEntries(Object.entries(AMOUNTS).filter(([hack]) => two.includes(hack as SnesHack)))

  it.each<[SnesHack, SnesHack]>([
    ['injuryBonus', 'holdEnergy'],
    ['penaltyShotFixes', 'secondAssist'],
    ['giveaways', 'blockedShots'],
  ])('%s and %s go in again, the others as they were', (...two) => {
    const { full, less } = crowded(two, 8)
    const back = applySnesHacks(less, put(two), false, amountsOf(two))
    expect(detectSnesHacks(back.bytes)).toEqual(detectSnesHacks(full.bytes))
  })

  it('are refused, the ROM untouched, where there is no room for all of them', () => {
    const two: SnesHack[] = ['injuryBonus', 'holdEnergy']
    const { less } = crowded(two, 0)
    const before = less.bytes.slice()
    expect(() => applySnesHacks(less, put(two), false, amountsOf(two))).toThrow('no room for it')
    expectSameBytes(less.bytes, before)
    // And the next one asked for is still helped.
    const other = crowded(two, 8)
    expect(detectSnesHacks(applySnesHacks(other.less, put(two), false, amountsOf(two)).bytes).choices.injuryBonus).toBe(true)
  })
})
