import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { openRom, type RomProject } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks, SNES_AMOUNTS, SNES_HACKS, withSnesHackChoice, type SnesHack } from '../src/core/sneshacks'
import { expectSameBytes } from './samebytes'

// Every SNES hack with every other, on one ROM of each kind: all of them in at once, then about ten at a time out and
// in again among the rest, then all in from the last to the first, each time leaving the ROM as it was once out.
// Each group is read once out and once in again. They are grouped twice: every tenth hack, and ten in a row. Two hacks
// in one group of the first kind are ten or more apart in the list, so in different groups of the second: each two are
// apart in one of the groupings, where each goes in again with the other in. So every pair is tried in both orders, the
// fights' options on the builds with fights of their own too. Not in it: the box-score QR code (boxqr.test.ts) and the ROM bot (snesrombot.test.ts).
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const KINDS = ['NHL94.smc', 'nhl94snes_2026.sfc', 'nhl94snes_SA1.sfc'].filter((name) => existsSync(path(name)))
const APART: SnesHack[] = ['boxScoreQr', 'boxScoreQrAfter', 'romBot']
// One of each pair that cannot both be on: each takes the other's place once, with all the rest in.
const SECOND: SnesHack[] = ['showMaxBoost', 'seasonOvertime', 'barrCoin', 'giveawaysShown']
const AMOUNTS: Partial<Record<SnesHack, number>> = {
  hitEnergy: 204, holdEnergy: 102, injuryBonus: 6, penaltyTime: 45, injuries: 1, referees: 1, seasonShootout: 1, threeOnThree: 1, fightTime: 200, threeStars: 1, goalieHold: 100, diveHold: 8, goalieWidth: 44,
  goalieOut: 235, goalieLine: 190, speedBurst: 40, turnRate: 150, puckFriction: 8, lineBoxSeconds: 8, instigator: 1, fightInjuries: 1, goalieLetThrough: 5,
}

describe.skipIf(KINDS.length === 0)('every SNES hack with every other', () => {
  it.each(KINDS)('in and out of %s, in any order', { timeout: 180_000 }, (name) => {
    const rom = openRom(new Uint8Array(readFileSync(path(name))))
    const start = detectSnesHacks(rom.bytes)
    const can = (hack: SnesHack) => !start.choices[hack] && !start.unknown.includes(hack) && !start.notOffered?.[hack] && !APART.includes(hack)
    const hacks = SNES_HACKS.filter((hack) => can(hack) && !SECOND.includes(hack))
    expect(hacks.length).toBeGreaterThan(80)
    // `added` put into `project`, with what they need.
    const put = (project: RomProject, added: SnesHack[]) => {
      const choices = added.reduce((all, hack) => withSnesHackChoice(all, hack, true), detectSnesHacks(project.bytes).choices)
      return applySnesHacks(project, choices, false, Object.fromEntries(added.filter((hack) => AMOUNTS[hack] !== undefined).map((hack) => [hack, AMOUNTS[hack]])))
    }
    // All of them out: the ROM as it was, but for growth to 2 MB, which the shot map's room may need: the header's
    // size, the new half blank.
    const expectOut = (project: RomProject) => {
      const back = applySnesHacks(project, start.choices, false, start.amounts).bytes
      const was = rom.bytes.slice()
      if (back.length > was.length) was[0x7fd7] = back[0x7fd7]
      expect(back.subarray(was.length).every((byte) => byte === 0xff)).toBe(true)
      expectSameBytes(back.subarray(0, was.length), was)
    }

    let now = put(rom, hacks)
    const state = detectSnesHacks(now.bytes)
    expect(hacks.filter((hack) => !state.choices[hack])).toEqual([])
    expect(state.unknown).toEqual(start.unknown)
    expectOut(now)

    const size = Math.ceil(Math.sqrt(hacks.length))
    const numbers = [...Array(size).keys()]
    const groups = [...numbers.map((n) => hacks.filter((_, i) => i % size === n)), ...numbers.map((n) => hacks.slice(n * size, (n + 1) * size))]
    for (const group of groups) {
      if (group.length === 0) continue
      const less = group.reduce((all, hack) => withSnesHackChoice(all, hack, false), state.choices)
      const out = applySnesHacks(now, less)
      const read = detectSnesHacks(out.bytes)
      expect(read.choices, `out: ${group}`).toEqual(less)
      expect(read.unknown, `out: ${group}`).toEqual(state.unknown)
      const amounts = Object.fromEntries(SNES_AMOUNTS.filter((hack) => state.choices[hack] && !less[hack]).map((hack) => [hack, state.amounts![hack]]))
      now = applySnesHacks(out, state.choices, false, amounts)
      expect(detectSnesHacks(now.bytes), `in again: ${group}`).toEqual(state)
    }
    for (const hack of SECOND.filter(can)) {
      const swapped = withSnesHackChoice(state.choices, hack, true)
      const other = applySnesHacks(now, swapped)
      expect(detectSnesHacks(other.bytes).choices, hack).toEqual(swapped)
      now = applySnesHacks(other, state.choices)
      expect(detectSnesHacks(now.bytes).choices, hack).toEqual(state.choices)
    }
    expectOut(now)

    // From the last to the first, ten at a time; fighting first, which its options need.
    const last = [...hacks.filter((hack) => hack === 'fighting'), ...hacks.filter((hack) => hack !== 'fighting').reverse()]
    let back = rom
    for (let i = 0; i < last.length; i += 10) back = put(back, last.slice(i, i + 10))
    expect(detectSnesHacks(back.bytes)).toEqual(state)
    expectOut(back)
  })
})
