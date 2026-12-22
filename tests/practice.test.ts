import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, NO_HACKS, practiceOutdated } from '../src/core/hacks'
import { genesisMenuList } from '../src/core/boxqr'
import { PRACTICE_CODE, PRACTICE_CODE_FIRST, PRACTICE_CODE_SECOND, PRACTICE_END, PRACTICE_FLAG, PRACTICE_MAGIC, PRACTICE_MODE, PRACTICE_ORIG_LIST, PRACTICE_PAUSE, PRACTICE_PRINT, PRACTICE_START } from '../src/core/practice68k'
import { buildRom, openRom } from '../src/core/rom'
import { ALL_HACKS } from './allhacks'
import { M68k } from './m68k'

// The practice mode (NHL 94 Genesis, docs/asm/practice68k.asm): a sixth Play Mode, an endless shootout.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const START_AT = 0xf847a
const PAUSE_AT = 0x7d2e
const PRINT_AT = 0xf7bf4
// EndPenaltyShotPlay's jsr (CountShootoutGoals).l, then its rts.
const COUNT_GOALS = 0xf3dc
const CHANGE_OPTION = 0xf7942
const CHANGE_OPTION_2 = 0xf79a6
const END_SHOOTOUT = 0xfd618
const PRINT = 0x11ba4
const EXIT_TO_OPENING = 0x172e4
const FLIPS = [
  0x17ad2, 0x17af8, 0x1810c, 0xf7402, 0xf7464, 0xf74ba, 0xf74e4, 0xf7504, 0xf7550, 0xf757a, 0xf758c, 0xf75c2,
  0xf75e0, 0xf77a4, 0xf784e, 0xf788c, 0xf78a6, 0xf79d2, 0xf79ee, 0xf7a58, 0xf7af0, 0xf7bc2, 0xf7c10, 0xf8480,
]

const OPTPLAYMODE = 0xffd048
const OPTUSERREC = 0xffd054
const OPTPEN = 0xffd056
const OPTLINE = 0xffd058
const GMODE2 = 0xffc2fa
const SHOOTOUTTEAM = 0xffd594
const HOMESHOOTNUM = 0xffd586
const SHOOTOUTROUND = 0xffd578
const HOMEGOALS = 0xffd574
const AWAYGOALS = 0xffd576

const u16 = (rom: Uint8Array, at: number) => (rom[at] << 8) | rom[at + 1]
const u32 = (rom: Uint8Array, at: number) => Buffer.from(rom.subarray(at, at + 4)).readUInt32BE(0)
const baseOf = (rom: Uint8Array) => u32(rom, START_AT + 2) - PRACTICE_START

function cpu(rom: Uint8Array, stubs: Record<number, (cpu: M68k) => void> = {}) {
  const run = new M68k(rom, stubs)
  run.a[7] = 0xfff000
  return run
}

// After a shootout attempt: shootoutteam, homeshootnum, shootoutround, gmode2 bit 3 (over) and whether EndShootout ran.
function countGoals(rom: Uint8Array, state: { practice: boolean; shootout: boolean; team: number; num: number; round: number; home: number; away: number }) {
  let ended = false
  const run = cpu(rom, { [END_SHOOTOUT]: () => void (ended = true) })
  run.write(PRACTICE_FLAG, 2, state.practice ? PRACTICE_MAGIC : 0)
  run.write(GMODE2, 1, state.shootout ? 1 : 0)
  run.write(SHOOTOUTTEAM, 2, state.team)
  run.write(HOMESHOOTNUM, 2, state.num)
  run.write(SHOOTOUTROUND, 2, state.round)
  run.write(HOMEGOALS, 2, state.home)
  run.write(AWAYGOALS, 2, state.away)
  for (let i = 0; i < 8; i++) run.d[i] = 0x100 + i
  run.call(COUNT_GOALS)
  return {
    team: run.read(SHOOTOUTTEAM, 2),
    num: run.read(HOMESHOOTNUM, 2),
    round: run.read(SHOOTOUTROUND, 2),
    over: (run.read(GMODE2, 1) & 8) !== 0,
    ended,
    kept: [...run.d].every((v, i) => v === 0x100 + i),
  }
}

// ChangeOption on the Play Mode line from mode `from` by d2, to its .2 (WrapOption and the rest after it are the
// game's): the three options it saves and puts back.
function changeMode(rom: Uint8Array, run: M68k, from: number, d2: number): void {
  run.write(OPTPLAYMODE, 2, from)
  run.d[7] = 0
  run.d[2] = d2 & 0xffffffff
  run.call(CHANGE_OPTION)
}

describe.skipIf(!existsSync(path('nhl94.bin')))('the practice mode', () => {
  // Read when a test runs, not here: the clean checkout has no ROMs.
  let made: { rom: ReturnType<typeof open>; on: ReturnType<typeof open> } | undefined
  const both = () => {
    if (!made) {
      const rom = open('nhl94.bin')
      made = { rom, on: applyHacks(rom, { ...NO_HACKS, practiceMode: true }) }
    }
    return made
  }

  it('switches on and off byte for byte', () => {
    const { rom, on } = both()
    expect(detectHacks(rom.bytes).choices.practiceMode).toBe(false)
    expect(detectHacks(on.bytes).choices.practiceMode).toBe(true)
    const base = baseOf(on.bytes)
    expect(base % 2).toBe(0)
    expect(Buffer.from(on.bytes.subarray(base, base + PRACTICE_ORIG_LIST))).toEqual(Buffer.from(PRACTICE_CODE.subarray(0, PRACTICE_ORIG_LIST)))
    expect(Buffer.compare(buildRom(applyHacks(on, NO_HACKS)), buildRom(rom))).toBe(0)
  })

  it('lets the menu take mode 5 as Shootout, with six modes', () => {
    const { rom, on } = both()
    for (const at of FLIPS) {
      expect([at, on.bytes[at + 6]]).toEqual([at, rom.bytes[at + 6] === 0x67 ? 0x6c : 0x6d])
    }
    expect([u16(on.bytes, 0xf791e), u16(on.bytes, 0xf7930)]).toEqual([6, 6])
    // With the fighting patch, in its menu's copies of the tables, which ChangeOption reads.
    const fights = applyHacks(rom, { ...NO_HACKS, fighting: 'on', practiceMode: true })
    expect(detectHacks(fights.bytes).choices).toMatchObject({ fighting: 'on', practiceMode: true })
    const tables = [u32(fights.bytes, 0xf79ac), u32(fights.bytes, 0xf79ba)]
    expect(tables.every((at) => at >= 0x200000)).toBe(true)
    expect(tables.map((at) => u16(fights.bytes, at))).toEqual([6, 6])
    expect(baseOf(fights.bytes)).toBeLessThan(0x200000)
    expect(fights.bytes[0xf7580]).toBe(0x6c)
    const fightsOnly = applyHacks(fights, { ...NO_HACKS, fighting: 'on' })
    expect(Buffer.compare(buildRom(fightsOnly), buildRom(applyHacks(rom, { ...NO_HACKS, fighting: 'on' })))).toBe(0)
    expect(Buffer.compare(buildRom(applyHacks(fights, NO_HACKS)), buildRom(rom))).toBe(0)
    // The pause list: the shootout's own, then End Practice.
    const base = baseOf(on.bytes)
    expect(u16(on.bytes, PAUSE_AT)).toBe(0x4eb9)
    expect(u32(on.bytes, base + PRACTICE_ORIG_LIST)).toBe(0x19664)
    const original = genesisMenuList(rom.bytes, 0x19664, 0x14, 15)!
    const list = genesisMenuList(on.bytes, base + PRACTICE_CODE.length, 0x14, 15)!
    expect(Buffer.from(list.subarray(0, original.length))).toEqual(Buffer.from(original))
    expect(Buffer.from(list.subarray(original.length + 2, original.length + 20)).toString('latin1')).toBe('  End Practice    ')
    expect(u32(list, original.length + 20)).toBe(base + PRACTICE_END)
    expect(u16(on.bytes, PRINT_AT)).toBe(0x4ef9)
    expect(u32(on.bytes, PRINT_AT + 2)).toBe(base + PRACTICE_PRINT)
  })

  it('marks Practice at every game start, and clears the mark for every other mode', () => {
    const { on } = both()
    // A mark left from a practice (the review of 2026-12-22: a season shootout after it ran as a practice).
    for (const [mode, flag] of [
      [5, PRACTICE_MAGIC],
      [4, 0],
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ]) {
      const run = cpu(on.bytes)
      run.write(PRACTICE_FLAG, 2, PRACTICE_MAGIC)
      run.write(OPTPLAYMODE, 2, mode)
      run.write(0xffd074, 2, 0x1234)
      run.call(u32(on.bytes, START_AT + 2))
      // The instruction the jsr took the place of: TempOptPlayMode keeps the mode (5 stays chosen after the game).
      expect([mode, run.read(PRACTICE_FLAG, 2), run.read(OPTPLAYMODE, 2), run.read(0xffd074, 2)]).toEqual([mode, flag, mode, mode])
    }
    // The hook is on SetupStart's path for every mode, before the cmpi.w #4 that starts the shootout.
    expect(Buffer.from(on.bytes.subarray(0xf8480, 0xf8490)).toString('hex')).toBe('0c780004d0486d00001431fc0000d048')
    // One - Visitor (OptNOP 2) in Practice: both goaliemodes Manual (0), whatever Goalies is; else as SetupStart set them.
    for (const [mode, players, goalies] of [
      [5, 2, 0],
      [5, 1, 1],
      [5, 4, 1],
      [4, 2, 1],
    ]) {
      const run = cpu(on.bytes)
      run.write(OPTPLAYMODE, 2, mode)
      run.write(0xffd04a, 2, players)
      run.write(0xffd05a, 2, 1)
      run.write(0xffd05c, 2, 1)
      run.write(0xffd05e, 2, 0x1234)
      run.call(u32(on.bytes, START_AT + 2))
      expect([mode, players, run.read(0xffd05a, 2), run.read(0xffd05c, 2), run.read(0xffd05e, 2)]).toEqual([mode, players, goalies, goalies, 0x1234])
    }
  })

  it('reads the earlier versions as on, and replaces them when the hacks are applied', () => {
    const { rom, on } = both()
    const base = baseOf(on.bytes)
    const list = genesisMenuList(on.bytes, base + PRACTICE_CODE.length, 0x14, 15)!
    for (const code of [PRACTICE_CODE_SECOND, PRACTICE_CODE_FIRST]) {
      const was = on.bytes.slice()
      was.fill(0xff, base, base + PRACTICE_CODE.length + list.length + 4)
      was.set(code, base)
      was.set(on.bytes.subarray(base + PRACTICE_ORIG_LIST, base + PRACTICE_ORIG_LIST + 4), base + code.length - 4)
      was.set(on.bytes.subarray(base + PRACTICE_CODE.length, base + PRACTICE_CODE.length + list.length + 4), base + code.length)
      // Their start hook: SetupStart's shootout-only move.w #0,(OptPlayMode).w; the entries are at the same offsets.
      was.set(rom.bytes.subarray(START_AT, START_AT + 6), START_AT)
      was.set([0x4e, 0xb9, (base >>> 24) & 0xff, (base >>> 16) & 0xff, (base >>> 8) & 0xff, base & 0xff], 0xf848a)
      expect(detectHacks(was).choices.practiceMode).toBe(true)
      expect([practiceOutdated(was), practiceOutdated(on.bytes), practiceOutdated(rom.bytes)]).toEqual([true, false, false])
      const project = openRom(buildRom({ ...on, bytes: was }))
      expect(Buffer.compare(buildRom(applyHacks(project, { ...NO_HACKS, practiceMode: true })), buildRom(on))).toBe(0)
      expect(Buffer.compare(buildRom(applyHacks(project, NO_HACKS)), buildRom(rom))).toBe(0)
    }
  })

  it('keeps the home team shooting, the shooters in turn, and never ends', () => {
    const { rom, on } = both()
    const after = { practice: true, shootout: true, team: 0, round: 6, home: 3, away: 0 }
    expect(countGoals(on.bytes, { ...after, num: 0 })).toEqual({ team: 0, num: 1, round: 6, over: false, ended: false, kept: true })
    expect(countGoals(on.bytes, { ...after, num: 4 })).toMatchObject({ team: 0, num: 0, over: false })
    // A shootout, and a penalty shot after a practice: as the original game.
    for (const state of [
      { practice: false, shootout: true, team: 1, num: 2, round: 5, home: 3, away: 1 },
      { practice: false, shootout: true, team: 0, num: 4, round: 2, home: 0, away: 0 },
      { practice: false, shootout: true, team: 1, num: 4, round: 2, home: 0, away: 0 },
      { practice: true, shootout: false, team: 1, num: 4, round: 6, home: 2, away: 0 },
    ]) {
      expect(countGoals(on.bytes, state)).toEqual(countGoals(rom.bytes, state))
    }
    expect(countGoals(rom.bytes, { practice: false, shootout: true, team: 1, num: 2, round: 5, home: 3, away: 1 })).toMatchObject({ over: true, ended: true })
    // With the NHL shootout (3 rounds), whose hook is CountShootoutGoals' first test: practice never ends either.
    const nhl = applyHacks(rom, { ...NO_HACKS, nhlShootout: true })
    const nhlPractice = applyHacks(rom, { ...NO_HACKS, nhlShootout: true, practiceMode: true })
    expect(detectHacks(nhlPractice.bytes).choices).toMatchObject({ nhlShootout: true, practiceMode: true })
    expect(countGoals(nhlPractice.bytes, { ...after, num: 2, round: 3, home: 3 })).toMatchObject({ team: 0, num: 3, round: 3, over: false, ended: false })
    const shootout = { practice: false, shootout: true, team: 1, num: 2, round: 3, home: 2, away: 0 }
    expect(countGoals(nhlPractice.bytes, shootout)).toEqual(countGoals(nhl.bytes, shootout))
  })

  it('keeps the options Shootout and Practice change, going in and out of them', () => {
    const { on } = both()
    // Stop at ChangeOption's .2: the rest is the game's own.
    const run = cpu(on.bytes, { [CHANGE_OPTION_2]: () => {} })
    run.write(OPTUSERREC, 2, 0)
    run.write(OPTPEN, 2, 2)
    run.write(OPTLINE, 2, 2)
    const forced = () => {
      run.write(OPTUSERREC, 2, 1)
      run.write(OPTPEN, 2, 0)
      run.write(OPTLINE, 2, 1)
    }
    const options = () => [OPTUSERREC, OPTPEN, OPTLINE].map((at) => run.read(at, 2))
    // 3 -> 4 -> 5 -> 0 (wrap): saved going in, kept between them, put back coming out.
    changeMode(on.bytes, run, 3, 1)
    forced()
    changeMode(on.bytes, run, 4, 1)
    forced()
    changeMode(on.bytes, run, 5, 1)
    expect(options()).toEqual([0, 2, 2])
    // 0 -> 5 (wrap down) -> 4 -> 3.
    run.write(OPTPEN, 2, 1)
    changeMode(on.bytes, run, 0, -1)
    forced()
    changeMode(on.bytes, run, 5, -1)
    forced()
    changeMode(on.bytes, run, 4, -1)
    expect(options()).toEqual([0, 1, 2])
    // Among the game modes nothing is saved or put back.
    forced()
    changeMode(on.bytes, run, 1, 1)
    expect(options()).toEqual([1, 0, 1])
  })

  it("prints Practice on the Play Mode line, and the shootout's pause list has End Practice", () => {
    const { on } = both()
    const base = baseOf(on.bytes)
    const printed = (mode: number, line: number) => {
      let text = ''
      const run = cpu(on.bytes, {
        [PRINT]: (c) => {
          const at = c.a[1]
          text = Buffer.from(Array.from({ length: c.read(at, 2) - 2 }, (_, i) => c.read(at + 2 + i, 1))).toString('latin1')
        },
      })
      run.write(OPTPLAYMODE, 2, mode)
      run.d[7] = line
      run.a[1] = 0x19664 + 8
      run.call(base + PRACTICE_PRINT)
      return text.trim()
    }
    expect(printed(5, 0)).toBe('Practice')
    expect(printed(4, 0)).toBe('Resume Game')
    expect(printed(5, 2)).toBe('Resume Game')
    for (const [flag, list] of [
      [PRACTICE_MAGIC, base + PRACTICE_CODE.length],
      [0, 0x19664],
    ]) {
      const run = cpu(on.bytes)
      run.write(PRACTICE_FLAG, 2, flag)
      run.call(base + PRACTICE_PAUSE)
      expect(run.a[0]).toBe(list)
    }
    // End Practice: the window off, out of the pause, and back to Game Setup.
    let out = false
    const vdp: number[] = []
    const run = cpu(on.bytes, { [EXIT_TO_OPENING]: () => void (out = true) })
    run.io = (at, size, value) => void (at === 0xc00004 && vdp.push(value))
    run.write(0xffc2ec, 2, 0x0110)
    run.write(PRACTICE_FLAG, 2, PRACTICE_MAGIC)
    run.call(base + PRACTICE_END)
    expect([out, vdp, run.read(0xffc2ec, 2), run.read(PRACTICE_FLAG, 2)]).toEqual([true, [0x9100, 0x9200], 0x0010, 0])
    expect(PRACTICE_MODE).toBe(16)
  })

  it('goes in with every other hack, and into league ROMs', () => {
    const { rom } = both()
    const all = applyHacks(rom, ALL_HACKS)
    expect(detectHacks(all.bytes).choices.practiceMode).toBe(true)
    for (const name of ['CDL_Season_12.bin', 'RGDL_S01_FINAL.bin', 'NHL94 3vs3 [Spring 2006 GENS].bin', 'GDL_Season4.bin', '2on2_update.bin']) {
      if (!existsSync(path(name))) continue
      const league = open(name)
      const before = detectHacks(league.bytes)
      expect([name, before.choices.practiceMode, before.unknown.includes('practiceMode')]).toEqual([name, false, false])
      const on = applyHacks(league, { ...before.choices, practiceMode: true })
      expect(detectHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, practiceMode: true } })
      expect(Buffer.compare(buildRom(applyHacks(on, before.choices)), buildRom(applyHacks(league, before.choices)))).toBe(0)
    }
  })
})
