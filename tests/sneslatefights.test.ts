import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { SNES_HACK_GROUPS } from '../src/core/hackgroups'
import { snesHackSheet } from '../src/core/hacksheet'
import { openRom, type RomProject } from '../src/core/rom'
import { findCodeAll, loRomOffset } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks, FIGHT_HOOKERS, RECOMMENDED_SNES_FIXES, SNES_INSTIGATOR_ORDER, SNES_INSTIGATOR_TEXTS, type SnesHackChoices } from '../src/core/sneshacks'
import { Mini65816 } from './mini65816'

// Late checks start fights on the SNES, with the original game and NOSE4Web's fights, and with McMarkis's 2 MB and SA-1
// builds; and the instigator's choices by the clock. The code runs in a small interpreter with the fights' own.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const BUILDS = ['NHL94.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc', 'nhl94snes_SA1.sfc', 'SA1_60fps_league.smc'].filter((name) => existsSync(path(name)))
const MORE = ['NHL94_Classic.smc', 'NHL94-2on2-xstioph-fix2.smc', 'pond_hockey_nhl94_1min.smc'].filter((name) => existsSync(path(name)))
const opened = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const ownFights = (name: string) => !/2026|SA1/.test(name)
const withFights = (name: string) => (ownFights(name) ? applySnesHacks(opened(name), { fighting: true }) : opened(name))
const same = (a: RomProject, b: RomProject) => Buffer.compare(a.bytes, b.bytes)
const state = (p: RomProject) => detectSnesHacks(p.bytes)

describe('the option', () => {
  it('goes with fighting, after one fight a game, and is not recommended', () => {
    expect(SNES_HACK_GROUPS.find((group) => group.id === 'fighting')!.hacks.slice(-4)).toEqual(['fightOnce', 'lateCheckFights', 'instigator', 'fightInjuries'])
    expect(FIGHT_HOOKERS).toContain('lateCheckFights')
    expect(RECOMMENDED_SNES_FIXES).not.toContain('lateCheckFights')
    expect([...SNES_INSTIGATOR_ORDER].sort()).toEqual(SNES_INSTIGATOR_TEXTS.map((_, i) => i))
    // Those of before keep their amounts.
    expect(SNES_INSTIGATOR_TEXTS.slice(0, 3)).toEqual(['As in the fighting patch', 'In every fight', 'Never'])
  })
})

describe.skipIf(BUILDS.length === 0)('late checks start fights in a ROM', () => {
  it.each([...BUILDS, ...MORE])('goes in and comes out byte for byte, with the other fight options in any order, in %s', (name) => {
    const rom = withFights(name)
    const before = state(rom)
    expect([before.choices.lateCheckFights, before.unknown.includes('lateCheckFights')]).toEqual([false, false])
    const on = applySnesHacks(rom, { lateCheckFights: true })
    expect(state(on).choices).toEqual({ ...before.choices, lateCheckFights: true })
    expect(state(on).unknown).toEqual(before.unknown)
    expect(same(applySnesHacks(on, { lateCheckFights: false }), rom)).toBe(0)
    const others = { fightsFour: true, fightMomentum: true, fightOnce: true, penaltyFreezeFix: true } as Partial<SnesHackChoices>
    const without = Object.fromEntries(Object.keys(others).map((hack) => [hack, before.choices[hack as 'fightOnce']])) as Partial<SnesHackChoices>
    const after = applySnesHacks(on, others, false, { instigator: 4, fightInjuries: 2, fightTime: 120 })
    const first = applySnesHacks(applySnesHacks(rom, others, false, { instigator: 4, fightInjuries: 2, fightTime: 120 }), { lateCheckFights: true })
    for (const all of [after, first]) {
      expect(state(all).choices).toMatchObject({ ...others, lateCheckFights: true, instigator: true, fightInjuries: true })
      expect(state(all).amounts).toMatchObject({ instigator: 4, fightInjuries: 2, fightTime: 120 })
      expect(state(all).unknown).toEqual(before.unknown)
      const back = applySnesHacks(all, { ...without, lateCheckFights: false }, false, { instigator: 0, fightInjuries: 0, fightTime: before.amounts!.fightTime })
      expect(same(back, rom)).toBe(0)
    }
    const text = snesHackSheet(after.bytes, 'x').sections.flatMap((s) => s.items)
    expect(text.find((item) => item.title === 'Late checks start fights')!.text).toMatch(/twice after the whistle/)
    expect(text.find((item) => item.title === 'Instigator penalties')!.text).toBe('Every fight after the whistle gives an instigator minor; fights in play never do.')
  })

  // McMarkis's build of 2 December 2026 too, one of snesfightoptions.test.ts's.
  it.each([...BUILDS, 'nhl94snes_SA1_2026-12.sfc'].filter((name) => existsSync(path(name))))('takes every instigator choice in and out, in %s', (name) => {
    const rom = withFights(name)
    expect(state(rom).amounts!.instigator).toBe(0)
    let last = rom
    for (const choice of [3, 4, 5, 1, 2, 5, 3]) {
      const on = applySnesHacks(rom, {}, false, { instigator: choice })
      last = applySnesHacks(last, {}, false, { instigator: choice })
      expect([choice, same(on, last)]).toEqual([choice, 0])
      expect(state(on).amounts).toEqual({ ...state(rom).amounts, instigator: choice })
      expect(state(on).choices).toEqual({ ...state(rom).choices, instigator: true })
      expect(state(on).unknown).toEqual(state(rom).unknown)
      expect(same(applySnesHacks(on, {}, false, { instigator: 0 }), rom)).toBe(0)
      expect(same(applySnesHacks(on, { instigator: false }), rom)).toBe(0)
    }
  })

  it.skipIf(!BUILDS.includes('NHL94.smc'))("goes with NOSE4Web's fights", () => {
    const rom = opened('NHL94.smc')
    expect(state(rom).unknown).not.toContain('lateCheckFights')
    expect(() => applySnesHacks(rom, { lateCheckFights: true })).toThrow(/needs fighting on/)
    const on = applySnesHacks(rom, { fighting: true, lateCheckFights: true }, false, { instigator: 3 })
    expect(same(on, applySnesHacks(applySnesHacks(withFights('NHL94.smc'), { lateCheckFights: true }), {}, false, { instigator: 3 }))).toBe(0)
    const bonus = applySnesHacks(on, {}, false, { fighting: 6 })
    expect(state(bonus).choices.lateCheckFights).toBe(true)
    expect(state(bonus).amounts).toMatchObject({ fighting: 6, instigator: 3 })
    expect(same(applySnesHacks(bonus, { fighting: false, lateCheckFights: false, instigator: false }), rom)).toBe(0)
  })
})

// ------------------------------------------------------------- the code, run
const CHECKER = 4
const HIT = 0x10
const OTHER = 0x12
const SPA_CHECK = 0x1111
const V = { impact: 0x0f23, position: 0x0f43, spa: 0x11a3, pflags: 0x1283, pnum: 0x12a3, agg: 0x1463, team: 0x1503, gmode: 0x15d4, clock: 0x15d6, sfhor: 0x15da, countdown: 0x1620, gsp: 0x1630, time: 0x1632, shot: 0x163a, shootout: 0x1d81, shooter: 0x1e8d, penshot: 0x1e9b, puck: 0x0b99 }
const MENU = { penalties: 0x34c4, fights: 0xe708, on: 0xe700 }

// One ROM's code and places, from the hooks, and a stoppage to run it in.
function game(p: RomProject) {
  const rom = p.bytes
  const at24 = (at: number) => rom[at] | (rom[at + 1] << 8) | (rom[at + 2] << 16)
  const snes = (at: number) => ((0x80 | Math.floor(at / 0x8000)) << 16) | 0x8000 | (at & 0x7fff)
  const sa1 = rom[0x7fd5] === 0x23
  const s = sa1 ? 0x6000 : 0
  const [check] = findCodeAll(rom, 'ad....f009a9000122......eaeab9....38fd')
  const [drop] = findCodeAll(rom, '1c....22......eaeaa910000c')
  const code = at24(check.at + 9)
  const dropCode = at24(drop.at + 4)
  const start = loRomOffset(code >> 16, code & 0xffff)
  // The last jml of the code: where the fight is on. Before it, what the fights' check pulls at its end.
  const block = rom.subarray(start, start + 0x300)
  const [pull] = findCodeAll(rom, 'bd....890004d0034c....')
  const fight = snes(pull.at + 11)
  expect(findCodeAll(block, '5c' + [fight & 0xff, (fight >> 8) & 0xff, fight >> 16].map((b) => b.toString(16).padStart(2, '0')).join('')).length).toBe(1)
  const end = (fight & 0xff0000) | rom[pull.at + 9] | (rom[pull.at + 10] << 8)
  const mc = rom[loRomOffset(end >> 16, end & 0xffff)] === 0x86
  // McMarkis's jsl SetInstigator, a little after it.
  const setInstigator = mc ? fight + [...Array(0x40).keys()].find((i) => rom[pull.at + 11 + i] === 0xa6 && rom[pull.at + 13 + i] === 0xa4 && rom[pull.at + 15 + i] === 0x22)! + 4 : 0
  const addPenalty2 = mc ? 0 : 0x9eb88a
  const random = mc ? 0 : 0x9bb39b
  const made = { fights: 0, minors: [] as number[], rolls: 0 }
  const set = { roll: 1, refuse: false }
  // The minor's loop ends in a jml or jsl to AddPenalty2 with $2E in d0; the random call before it.
  const instigator = mc ? at24(setInstigator - 0x800000 < 0 ? 0 : loRomOffset(setInstigator >> 16, setInstigator & 0xffff) + 1) : 0
  const io = mc ? loRomOffset(instigator >> 16, instigator & 0xffff) : 0
  const randoma = mc ? (rom[io + 35] === 0x22 && rom[io] !== 0 ? at24(io + 36) : 0) : 0
  const gave = mc ? [...Array(0x80).keys()].map((i) => io + i).find((i) => rom[i] === 0xa9 && rom[i + 1] === 0x2e && rom[i + 3] === 0x85 && rom[i + 5] === 0x5c)! : 0
  const BACK = 0x9ea069
  const CALLER = 0x9e9000
  let back: 'check' | 'caller' = 'check'
  const cpu = new Mini65816(rom, {
    [BACK]: () => ((back = 'check'), null),
    [CALLER]: () => ((back = 'caller'), null),
    [fight]: (c) => {
      made.fights++
      expect([c.x, c.word(0x95), c.word(0x91), c.y]).toEqual([c.x, c.x, c.y, c.y])
      c.set(mc ? MENU.on : 0x147d, 1)
      // McMarkis's calls SetInstigator from here; NOSE4Web's has been through F_SetInst.
      if (!mc) return end
      c.push(end >> 16, 1)
      c.push((end & 0xffff) - 1)
      return instigator
    },
    ...(mc ? { [at24(gave + 6)]: (c: Mini65816) => (made.minors.push(c.x), expect(c.word(0xa5)).toBe(0x2e), c.ret()) } : { [addPenalty2]: (c: Mini65816) => (made.minors.push(c.x), expect(c.word(0xa5)).toBe(0x2e), c.ret()) }),
    ...(mc ? {} : { [random]: (c: Mini65816) => (made.rolls++, expect(c.word(0xa5)).toBe(4), c.set(0xa5, set.roll), (c.y = 0x7777), c.ret()) }),
  })
  if (mc) {
    // randoma, wherever the jsl goes: the choice by the clock has its own code before it.
    const hookedTo = loRomOffset(randoma >> 16, randoma & 0xffff)
    const own = rom[hookedTo] === 0xad && rom[hookedTo + 8] === 0x5c ? at24(hookedTo + 9) : randoma
    ;(cpu as unknown as { stops: Record<number, (c: Mini65816) => number> }).stops[own] = (c) => {
      made.rolls++
      expect(c.a).toBe(4)
      c.a = set.roll
      return c.ret()
    }
  }
  cpu.set(MENU.penalties, 1)
  cpu.set(V.clock + s, 1)
  cpu.set(V.time + s, 100)
  cpu.set(V.puck + s, 0x18)
  cpu.set(V.shooter + s, 0xffff)
  cpu.set(V.countdown + s, 0xffff)
  for (let i = 0; i < 0x18; i += 2) {
    cpu.set(V.position + s + i, (i % 12) / 2)
    cpu.set(V.team + s + i, i < 12 ? 0 : 2)
    // The number in the sweater is in the high byte.
    cpu.set(V.pnum + s + i, 0x1100 | (i % 12))
    cpu.set(V.agg + s + i, 0x0308 + i)
    cpu.set(V.spa + s + i, SPA_CHECK)
  }
  for (let i = 0x87; i < 0xc5; i++) cpu.set(i, i, 1)
  const table = () => Array.from({ length: 9 }, (_, i) => cpu.word((sa1 ? 0x58a0 : 0xfed0) + 2 * i))
  return {
    cpu,
    made,
    set,
    s,
    mc,
    table,
    // X checks Y: where the code goes back to.
    check(x: number, y: number) {
      cpu.stack = []
      cpu.push(CALLER >> 16, 1)
      cpu.push((CALLER & 0xffff) - 1)
      cpu.push(BACK >> 16, 1)
      cpu.push((BACK & 0xffff) - 1)
      cpu.a = 0x0100
      cpu.x = x
      cpu.y = y
      cpu.steps = 0
      const fights = made.fights
      const [dp, agg, spa] = [Array.from({ length: 0x3e }, (_, i) => cpu.byte(0x87 + i)), cpu.word(V.agg + s + x), cpu.word(V.spa + s + x)]
      cpu.run(code)
      // The two stores, X, Y, the direct page, the rating and the animation as they were, and the stack.
      expect([cpu.word(V.impact + s + x), cpu.word(V.impact + s + y)]).toEqual([0x100, 0x100])
      expect([cpu.x, cpu.y, cpu.stack.length]).toEqual([x, y, back === 'check' ? 3 : 0])
      expect(Array.from({ length: 0x3e }, (_, i) => cpu.byte(0x87 + i))).toEqual(dp)
      expect([cpu.word(V.agg + s + x), cpu.word(V.spa + s + x)]).toEqual([agg, spa])
      cpu.set(V.impact + s + x, 0)
      cpu.set(V.impact + s + y, 0)
      return { back, fight: made.fights > fights }
    },
    drop() {
      cpu.stack = []
      cpu.push(BACK >> 16, 1)
      cpu.push((BACK & 0xffff) - 1)
      cpu.run(dropCode)
      expect(cpu.stack.length).toBe(0)
    },
  }
}
const NO = { back: 'check', fight: false }
const YES = { back: 'caller', fight: true }

describe.skipIf(BUILDS.length === 0)("the late checks' code", () => {
  it.each(BUILDS)("starts a fight at the same pair's second late check, in %s", (name) => {
    const g = game(applySnesHacks(withFights(name), { lateCheckFights: true }))
    expect(g.check(CHECKER, HIT)).toEqual(NO)
    // Home's place 4, the visitors' 4: $04, and $C4 in the high byte.
    expect(g.table()).toEqual([0xc404, 0, 0, 0, 0, 0, 0, 0, 0])
    expect(g.check(HIT, CHECKER)).toEqual(NO)
    expect(g.check(CHECKER, OTHER)).toEqual(NO)
    expect(g.table().slice(0, 4)).toEqual([0xc404, 0x8444, 0xc604, 0])
    expect(g.check(CHECKER, HIT)).toEqual(YES)
    expect(g.table()[0]).toBe(0)
    expect([CHECKER, HIT, OTHER].map((i) => g.cpu.word(V.pflags + g.s + i))).toEqual([0x0400, 0x0400, 0])
    if (!g.mc) expect(g.cpu.word(V.countdown)).toBe(0)
    // With the fight on nothing is counted.
    expect(g.check(HIT, OTHER)).toEqual(NO)
    expect(g.table().slice(0, 4)).toEqual([0, 0x8444, 0xc604, 0])
    // The drop clears it all, and starts the clock.
    g.drop()
    expect([g.table().every((w) => w === 0), g.cpu.word(V.clock + g.s)]).toEqual([true, 0])
  })

  it.each(BUILDS)('keeps 8 pairs, the oldest given up in turn, in %s', (name) => {
    const g = game(applySnesHacks(withFights(name), { lateCheckFights: true }))
    const pairs = [2, 4].flatMap((x) => [0x0e, 0x10, 0x12, 0x14, 0x16].map((y) => [x, y]))
    for (const [x, y] of pairs) expect(g.check(x, y)).toEqual(NO)
    expect(g.table()[8]).toBe(4)
    expect(g.check(2, 0x0e)).toEqual(NO)
    expect(g.check(4, 0x16)).toEqual(YES)
  })

  it.each(BUILDS)('counts nothing where the Genesis does not, in %s', (name) => {
    const rom = applySnesHacks(withFights(name), { lateCheckFights: true })
    const { mc } = game(rom)
    const cases: [string, (g: ReturnType<typeof game>) => void][] = [
      ['a highlight', (g) => g.cpu.set(V.gmode + g.s, 0x14)],
      ['the game over', (g) => g.cpu.set(V.gmode + g.s, 0x44)],
      ['a fight on', (g) => g.cpu.set(g.mc ? MENU.on : 0x147d, 1)],
      ['the box scene', (g) => g.cpu.set(V.sfhor + g.s, 1)],
      ['a shootout', (g) => g.cpu.set(V.shootout + g.s, 1)],
      ['a penalty shot', (g) => g.cpu.set(V.shot + g.s, 1)],
      ['a penalty shot to come', (g) => g.cpu.set(V.penshot + g.s, 1)],
      ['a penalty shot given', (g) => g.cpu.set(V.shooter + g.s, 6)],
      ['overtime', (g) => g.cpu.set(V.gsp + g.s, 3)],
      ["the period's time up", (g) => g.cpu.set(V.time + g.s, 0)],
      ['a faceoff', (g) => g.cpu.set(V.puck + g.s, 0x1b)],
      ['the faceoff line-up', (g) => g.cpu.set(V.puck + g.s, 0x1c)],
      ['a goalie checking', (g) => g.cpu.set(V.position + g.s + CHECKER, 0)],
      ['a goalie hit', (g) => g.cpu.set(V.position + g.s + HIT, 0)],
      ['a checker gone', (g) => g.cpu.set(V.position + g.s + CHECKER, 0xffff)],
      ['a checker with a penalty', (g) => g.cpu.set(V.pflags + g.s + CHECKER, 0x4000)],
      ['a player hit with a penalty', (g) => g.cpu.set(V.pflags + g.s + HIT, 0x4008)],
      // setInjuryType's pf2unav: a player lying injured after the whistle (as the Genesis's, 2026-12-07).
      ['a player hit lying injured', (g) => g.cpu.set(V.pflags + g.s + HIT, 0x1004)],
      ['a checker going to the bench', (g) => g.cpu.set(V.pflags + g.s + CHECKER, 0x1000)],
      ...(mc ? ([['fights off in the menu', (g) => g.cpu.set(MENU.fights, 1)]] as [string, (g: ReturnType<typeof game>) => void][]) : []),
    ]
    for (const [what, change] of cases) {
      const g = game(rom)
      change(g)
      expect([what, g.check(CHECKER, HIT), g.check(CHECKER, HIT), g.table().every((w) => w === 0)]).toEqual([what, NO, NO, true])
    }
    // A puck on nothing ($1A), a person's player and other flags count.
    const g = game(rom)
    g.cpu.set(V.puck + g.s, 0x1a)
    g.cpu.set(V.pflags + g.s + CHECKER, 0x0008)
    g.cpu.set(V.gmode + g.s, 0x0006)
    if (mc) g.cpu.set(MENU.fights, 2)
    expect([g.check(CHECKER, HIT), g.check(CHECKER, HIT)]).toEqual([NO, YES])
  })

  it.each(BUILDS)('recognises the first version, which let injured players fight, and puts this one in, in %s', (name) => {
    const rom = withFights(name)
    const on = applySnesHacks(rom, { lateCheckFights: true })
    expect(state(on).vaultVersions).not.toContain('lateCheckFights')
    // The players' test: lda pflags,x / ora pflags,y / bit #$5400 (fighting, unavailable, a penalty).
    const tests = findCodeAll(on.bytes, 'bd....19....890054')
    expect(tests.length).toBe(1)
    const bytes = on.bytes.slice()
    bytes[tests[0].at + 8] = 0x44
    const first = { ...on, bytes }
    expect(state(first).choices).toEqual(state(on).choices)
    expect(state(first).vaultVersions).toContain('lateCheckFights')
    expect(same(applySnesHacks(first, { lateCheckFights: true }, true), on)).toBe(0)
    expect(same(applySnesHacks(first, { lateCheckFights: false }), rom)).toBe(0)
  })

  it.each(BUILDS)('leaves the check as it was when one fight a game says no, in %s', (name) => {
    const rom = applySnesHacks(withFights(name), { lateCheckFights: true, fightOnce: true })
    for (const marked of [CHECKER, HIT, OTHER]) {
      const g = game(rom)
      // Its marks: a bit a roster place, the visitors' 32 on.
      const index = (marked % 12) + (marked >= 12 ? 32 : 0)
      g.cpu.set((g.s ? 0x5840 : 0xfec0) + (index >> 3), 1 << (index & 7), 1)
      g.check(CHECKER, HIT)
      expect([marked, g.check(CHECKER, HIT)]).toEqual([marked, marked === OTHER ? YES : NO])
      expect(g.table()[0]).toBe(0)
    }
  })

  it.each(BUILDS)("gives the instigator's minor to the checker's team as the choice says, in %s", (name) => {
    const rom = withFights(name)
    // For each choice: the minor when the roll (1 in 4) says no, and when it says yes.
    for (const [choice, no, yes] of [
      [0, false, true],
      [1, true, true],
      [2, false, false],
      [3, false, true],
      [4, true, true],
      [5, true, true],
    ] as const) {
      const on = applySnesHacks(rom, { lateCheckFights: true }, false, { instigator: choice })
      for (const [roll, minor] of [[1, no], [0, yes]] as const) {
        for (const [x, y] of [[CHECKER, HIT], [HIT, CHECKER]]) {
          const g = game(on)
          g.set.roll = roll
          g.check(x, y)
          expect(g.check(x, y)).toEqual(YES)
          // The first of the checker's teammates, whoever is the more willing.
          expect([choice, roll, g.made.minors]).toEqual([choice, roll, minor ? [x < 12 ? 2 : 0x0e] : []])
        }
      }
      const off = game(on)
      off.cpu.set(MENU.penalties, 0)
      off.set.roll = 0
      off.check(CHECKER, HIT)
      expect([off.check(CHECKER, HIT), off.made.minors]).toEqual([YES, []])
    }
  })

  it.each(BUILDS)('keeps the minors in play as the choice says, in %s', (name) => {
    // McMarkis's SetInstigator, or NOSE4Web's F_SetInst, called as the fights do in play.
    for (const [choice, no, yes] of [
      [3, false, false],
      [4, false, false],
      [5, false, true],
    ] as const) {
      const on = applySnesHacks(withFights(name), { lateCheckFights: true }, false, { instigator: choice })
      for (const [roll, minor] of [[1, no], [0, yes]] as const) {
        const g = game(on)
        g.set.roll = roll
        // NOSE4Web's fights have no roll: a fighter in a shoulder check, or not.
        if (!g.mc && roll === 0) g.cpu.set(V.spa + CHECKER, 0xf27a)
        g.check(CHECKER, HIT)
        // The clock running as the fight starts.
        g.cpu.set(V.clock + g.s, 0)
        if (g.mc) g.check(CHECKER, HIT)
        else {
          const { at } = findCodeAll(on.bytes, '22..........f005c97af2d044a5a54886')[0]
          g.cpu.stack = []
          g.cpu.x = CHECKER
          g.cpu.set(0x91, HIT)
          const rtl = 0x9e9000
          g.cpu.push(rtl >> 16, 1)
          g.cpu.push((rtl & 0xffff) - 1)
          // Back by an rtl in its own bank, as the late checks' code does.
          const [test] = findCodeAll(on.bytes, 'ad....c91b00d0016b')
          g.cpu.push(((test.at + 8) & 0x7fff) | 0x8000)
          g.cpu.stack[g.cpu.stack.length - 1] -= 1
          g.cpu.run(((0x80 | Math.floor(at / 0x8000)) << 16) | 0x8000 | (at & 0x7fff))
        }
        expect([choice, roll, g.made.minors]).toEqual([choice, roll, minor ? [2] : []])
      }
    }
  })
})
