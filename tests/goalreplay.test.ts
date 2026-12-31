import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, goalReplayOutdated, NO_HACKS } from '../src/core/hacks'
import { GOAL_REPLAY_CODE, GOAL_REPLAY_CODE_FIRST,GOAL_REPLAY_FLAG, GOAL_REPLAY_MAGIC, GOAL_REPLAY_MARK, GOAL_REPLAY_PLAY } from '../src/core/goalreplay68k'
import { buildRom, openRom } from '../src/core/rom'
import { ALL_HACKS } from './allhacks'
import { M68k } from './m68k'

// The automatic goal replay (NHL 94 Genesis, docs/asm/goalreplay68k.asm): the goal's mark and the replay itself, run
// on the test CPU with the game's routines played by the test.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const LEAGUES = ['CDL_Season_12.bin', 'RGDL_S01_FINAL.bin', 'NHL94 3vs3 [Spring 2006 GENS].bin', 'GDL_Season4.bin'].filter((name) => existsSync(path(name)))
const MARK_AT = 0x1481e
const PLAY_AT = 0x123bc

const GMODE = 0xffc2ea
const SFLAGS = 0xffc2ec
const SFLAGS2 = 0xffc2ee
const BAPS = 0xffc2f2
const DISFLAGS = 0xffbf78
const REPLAYDELAY = 0xffdef0
const RECBPR = 0xffb036
const VCOUNT = 0xffb03e
const OLDVCOUNT = 0xffb040
const PALCOUNT = 0xffbd26
const FOURWAY = 0xffd046
const GMODE2 = 0xffc2fa
const HOME = 0xffc6da
const AWAY = 0xffca3e

const ROUTINES: Record<string, number> = {
  forceblack: 0x10f32,
  ClrHor: 0x12b40,
  SetHor: 0x12b94,
  DoFill: 0x11544,
  Decompress: 0x11738,
  ShowReplayIcon: 0xa448,
  EraseReplayIcon: 0xa48a,
  suba4: 0xa4f6,
  adda4: 0xa528,
  RestoreReplayFrame: 0xa68c,
  SprSort: 0x1702e,
  setvideo: 0x15ec0,
  ReadJoy1: 0x11340,
  ReadJoy2: 0x11358,
  ReadJoy3: 0x11370,
  ReadJoy4: 0x11388,
  ReloadRinkGraphics: 0x9cdc,
  setupEASportsMap: 0x16cac,
  ReloadEnergyBarTiles: 0x16cc4,
  ReloadCrowdTiles: 0x16cd2,
  ReloadRefTiles: 0x16cee,
  ReloadRefHorTiles: 0x16ce0,
  ReloadFaceOffMap: 0x16d0a,
  ReloadFaceOffTiles: 0x16cfc,
  printscores1: 0x12c04,
}

const target = (rom: Uint8Array, at: number) => Buffer.from(rom.subarray(at + 2, at + 6)).readUInt32BE(0)

interface Game {
  // Records the buffer holds before the newest (suba4 gives d7 = 0 past them), and those adda4 plays to the end.
  records: number
  // The pad (1-4) and the adda4 call after which it presses a button (bits 4-7), if any.
  press?: { pad: number; after: number; button: number }
  fourWay?: boolean
  sfhor?: boolean
  highlight?: boolean
  marked?: boolean
  // The goals kept with the mark, if not this game's 5.
  markedGoals?: number
  shootout?: boolean
  faceoffShowing?: boolean
}

// Runs InProgress's hook as the game would reach it, the routines it calls played by the test.
function play(rom: Uint8Array, game: Game) {
  const base = target(rom, MARK_AT) - GOAL_REPLAY_MARK
  // The wait for the fade's end (tst.w (palcount).w / bpl.s) would wait for a vblank: its bpl.s becomes a nop here.
  const work = new Uint8Array(rom)
  const wait = Buffer.from(work.subarray(base, base + GOAL_REPLAY_CODE.length)).indexOf(Buffer.from([0x4a, 0x78, 0xbd, 0x26, 0x6a, 0xfa]))
  expect(wait).toBeGreaterThan(0)
  work.set([0x4e, 0x71], base + wait + 4)
  const calls: string[] = []
  let rewound = 0
  let played = 0
  let pads = 0
  const vdp: number[] = []
  const stubs: Record<number, (cpu: M68k) => void> = {}
  for (const [name, at] of Object.entries(ROUTINES)) stubs[at] = () => void calls.push(name)
  stubs[ROUTINES.suba4] = (cpu) => {
    calls.push('suba4')
    rewound++
    cpu.a[4] -= 0x62
    cpu.d[7] = rewound >= game.records ? 0 : 2
  }
  stubs[ROUTINES.adda4] = (cpu) => {
    calls.push('adda4')
    played++
    cpu.a[4] += 0x62
    cpu.d[7] = played >= game.records ? 0 : 2
  }
  // A frame goes by at each setvideo.
  stubs[ROUTINES.setvideo] = (cpu) => {
    calls.push('setvideo')
    cpu.write(VCOUNT, 2, cpu.read(VCOUNT, 2) + 3)
  }
  ;[1, 2, 3, 4].forEach((pad) => {
    stubs[ROUTINES[`ReadJoy${pad}`]] = (cpu) => {
      calls.push(`ReadJoy${pad}`)
      if (pad === 1) pads++
      cpu.d[1] = game.press && game.press.pad === pad && played === game.press.after && pads > 1 ? game.press.button : 0
      cpu.d[2] = 0x1234
      cpu.a[0] = 0x00abcd
    }
  })
  const cpu = new M68k(work, stubs)
  cpu.io = (at, size, value) => void (at === 0xc00004 && size === 2 && vdp.push(value))
  cpu.a[7] = 0xfff000
  cpu.write(GMODE, 1, game.highlight ? 0x11 : 0x01)
  cpu.write(SFLAGS, 2, game.sfhor ? 0x8010 : 0x0010)
  cpu.write(SFLAGS2, 2, 0x0400)
  cpu.write(BAPS, 1, 0x40)
  cpu.write(DISFLAGS, 2, game.faceoffShowing ? 0x1000 : 0)
  cpu.write(RECBPR, 4, 0xff8000)
  cpu.write(VCOUNT, 2, 500)
  cpu.write(OLDVCOUNT, 2, 499)
  cpu.write(PALCOUNT, 2, 0xffff)
  cpu.write(FOURWAY, 2, game.fourWay ? 1 : 0)
  cpu.write(HOME, 2, 3)
  cpu.write(AWAY, 2, 2)
  cpu.write(GMODE2, 1, game.shootout ? 1 : 0)
  cpu.write(GOAL_REPLAY_FLAG, 2, game.marked === false ? 0 : GOAL_REPLAY_MAGIC + (game.markedGoals ?? 5))
  for (let i = 0; i < 8; i++) cpu.d[i] = 0x11110000 + i
  for (let i = 0; i < 7; i++) cpu.a[i] = 0xff0100 + 16 * i
  const regs = [...cpu.d, ...cpu.a.subarray(0, 7)]
  cpu.call(base + GOAL_REPLAY_PLAY, 200_000)
  return {
    calls,
    rewound,
    played,
    vdp,
    regsKept: [...cpu.d, ...cpu.a.subarray(0, 7)].every((value, i) => value === regs[i]),
    flag: cpu.read(GOAL_REPLAY_FLAG, 2),
    sflags: cpu.read(SFLAGS, 2),
    disflags: cpu.read(DISFLAGS, 2),
    baps: cpu.read(BAPS, 1),
    oldVcountSet: cpu.read(OLDVCOUNT, 2) === cpu.read(VCOUNT, 2),
  }
}

// Goal's .7 through the hook's jsr: the flag, the recording's stop and Z for the bne.w rtss2 after it.
function mark(rom: Uint8Array, clockStopped: boolean, highlight: boolean) {
  const work = new Uint8Array(rom.length + 16)
  work.set(rom)
  const at = rom.length
  // jsr <the hook's target> / seq d0 / rts
  work.set([0x4e, 0xb9, ...rom.subarray(MARK_AT + 2, MARK_AT + 6), 0x57, 0xc0, 0x4e, 0x75], at)
  const cpu = new M68k(work, {})
  cpu.a[7] = 0xfff000
  cpu.write(HOME, 2, 2)
  cpu.write(AWAY, 2, 2)
  cpu.write(GMODE, 1, (clockStopped ? 1 : 0) | (highlight ? 0x10 : 0))
  cpu.call(at)
  return { z: (cpu.d[0] & 0xff) === 0xff, flag: cpu.read(GOAL_REPLAY_FLAG, 2), delay: cpu.read(REPLAYDELAY, 2), drec: (cpu.read(SFLAGS2, 1) & 4) !== 0 }
}

describe.skipIf(!existsSync(path('nhl94.bin')))('the automatic goal replay', () => {
  // Read when a test runs, not here: the clean checkout has no ROMs.
  let made: { rom: ReturnType<typeof open>; on: ReturnType<typeof open> } | undefined
  const both = () => {
    if (!made) {
      const rom = open('nhl94.bin')
      made = { rom, on: applyHacks(rom, { ...NO_HACKS, goalReplay: true }) }
    }
    return made
  }

  it('switches on and off byte for byte, through both hooks', () => {
    const { rom, on } = both()
    expect(detectHacks(rom.bytes).choices.goalReplay).toBe(false)
    expect(detectHacks(on.bytes).choices.goalReplay).toBe(true)
    const base = target(on.bytes, MARK_AT) - GOAL_REPLAY_MARK
    expect(Buffer.from(on.bytes.subarray(base, base + GOAL_REPLAY_CODE.length))).toEqual(Buffer.from(GOAL_REPLAY_CODE))
    expect(target(on.bytes, PLAY_AT)).toBe(base + GOAL_REPLAY_PLAY)
    expect(base % 2).toBe(0)
    expect(Buffer.compare(buildRom(applyHacks(on, NO_HACKS)), buildRom(rom))).toBe(0)
  })

  it("marks a normal goal and stops recording 10 loops after it, keeping the game's Z", () => {
    const { on } = both()
    expect(mark(on.bytes, false, false)).toEqual({ z: true, flag: GOAL_REPLAY_MAGIC + 5, delay: 10, drec: true })
    // The clock stopped: the game returns (no goal), nothing marked.
    expect(mark(on.bytes, true, false)).toEqual({ z: false, flag: 0, delay: 0, drec: false })
    // A highlight: a goal, but no replay.
    expect(mark(on.bytes, false, true)).toEqual({ z: true, flag: 0, delay: 0, drec: false })
  })

  it('plays the marked goal from 220 records back to the end, and puts everything back', () => {
    const { on } = both()
    const run = play(on.bytes, { records: 400 })
    expect(run.rewound).toBe(220)
    expect(run.played).toBe(400)
    expect(run.flag).toBe(0)
    expect(run.baps).toBe(0)
    expect(run.regsKept).toBe(true)
    expect(run.oldVcountSet).toBe(true)
    // sfpz cleared again, the rest as it was; disflags as it was, with dfclock.
    expect(run.sflags).toBe(0x0010)
    expect(run.disflags).toBe(0x0800)
    // The window over the screen for the replay, then gone.
    expect(run.vdp).toEqual([0x9100, 0x921c, 0x9100, 0x9200])
    // Pausemode's ending: the vertical rink (ClrHor) once the side-on view was not up, then the scores.
    const end = run.calls.slice(run.calls.lastIndexOf('RestoreReplayFrame'))
    expect(end).toEqual(['RestoreReplayFrame', 'SprSort', 'ReloadRinkGraphics', 'setupEASportsMap', 'ReloadEnergyBarTiles', 'ReloadCrowdTiles', 'ReloadRefTiles', 'ClrHor', 'printscores1', 'setvideo'])
    expect(run.calls).not.toContain('SetHor')
    // Pads 3 and 4 only with the 4 Way Play.
    expect(run.calls).not.toContain('ReadJoy3')
  })

  it('goes back to as far as the buffer reaches', () => {
    const { on } = both()
    expect(play(on.bytes, { records: 60 })).toMatchObject({ rewound: 60, played: 60 })
  })

  it('stops at a new press of A, B, C or Start on any pad, and not at the d-pad', () => {
    const { on } = both()
    for (const button of [0x10, 0x20, 0x40, 0x80]) {
      for (const pad of [1, 2]) expect(play(on.bytes, { records: 400, press: { pad, after: 30, button } }).played).toBe(30)
    }
    expect(play(on.bytes, { records: 400, press: { pad: 3, after: 30, button: 0x80 }, fourWay: true }).played).toBe(30)
    expect(play(on.bytes, { records: 400, press: { pad: 4, after: 30, button: 0x10 }, fourWay: true }).played).toBe(30)
    expect(play(on.bytes, { records: 400, press: { pad: 3, after: 30, button: 0x80 } }).played).toBe(400)
    expect(play(on.bytes, { records: 400, press: { pad: 1, after: 30, button: 0x0f } }).played).toBe(400)
  })

  it("puts back the penalty's side-on view and the face-off close-up when they were up", () => {
    const { on } = both()
    const hor = play(on.bytes, { records: 100, sfhor: true })
    expect(hor.calls.slice(hor.calls.lastIndexOf('ReloadRefTiles') + 1)).toEqual(['ReloadRefHorTiles', 'SetHor', 'printscores1', 'setvideo'])
    expect(hor.sflags).toBe(0x8010)
    const fo = play(on.bytes, { records: 100, faceoffShowing: true })
    expect(fo.calls).toContain('ReloadFaceOffMap')
    expect(fo.disflags).toBe(0x1800)
  })

  it('does nothing at other whistles, in a highlight or a shootout, or for a mark left by a game that was ended', () => {
    const { on } = both()
    for (const game of [{ marked: false }, { highlight: true }, { shootout: true }, { markedGoals: 1 }, { markedGoals: 6 }]) {
      const run = play(on.bytes, { records: 100, ...game })
      expect(run.calls).toEqual([])
      expect(run.baps).toBe(0)
      expect(run.flag).toBe(0)
      expect(run.regsKept).toBe(true)
    }
  })

  it('reads the first version as on, and replaces it when the hacks are applied', () => {
    const { rom, on } = both()
    const base = target(on.bytes, MARK_AT) - GOAL_REPLAY_MARK
    const was = on.bytes.slice()
    was.fill(0xff, base, base + GOAL_REPLAY_CODE.length)
    was.set(GOAL_REPLAY_CODE_FIRST, base)
    expect(detectHacks(was).choices.goalReplay).toBe(true)
    expect([goalReplayOutdated(was), goalReplayOutdated(on.bytes), goalReplayOutdated(rom.bytes)]).toEqual([true, false, false])
    const project = openRom(buildRom({ ...on, bytes: was }))
    expect(Buffer.compare(buildRom(applyHacks(project, { ...NO_HACKS, goalReplay: true })), buildRom(on))).toBe(0)
    expect(Buffer.compare(buildRom(applyHacks(project, NO_HACKS)), buildRom(rom))).toBe(0)
  })

  it('goes in beside the fight misconduct, whose hook is the instruction before, and with every other hack', () => {
    const { rom } = both()
    const choices = { ...NO_HACKS, fighting: 'on' as const, fightMisconduct: 2, instigatorPims: true, instigatorMisconduct: true, goalReplay: true }
    const on = applyHacks(rom, choices)
    expect(detectHacks(on.bytes).choices).toEqual(choices)
    expect(play(on.bytes, { records: 300 })).toMatchObject({ rewound: 220, played: 300, regsKept: true })
    const all = applyHacks(rom, ALL_HACKS)
    expect(detectHacks(all.bytes).choices.goalReplay).toBe(true)
    expect(play(all.bytes, { records: 300 })).toMatchObject({ rewound: 220, played: 300, regsKept: true })
  })

  it.skipIf(LEAGUES.length === 0)('goes into league ROMs, and comes out', () => {
    for (const name of LEAGUES) {
      const league = open(name)
      const before = detectHacks(league.bytes)
      expect([name, before.choices.goalReplay, before.unknown.includes('goalReplay')]).toEqual([name, false, false])
      const on = applyHacks(league, { ...before.choices, goalReplay: true })
      expect(detectHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, goalReplay: true } })
      expect(play(on.bytes, { records: 300 })).toMatchObject({ rewound: 220, played: 300, regsKept: true })
      expect(Buffer.compare(buildRom(applyHacks(on, before.choices)), buildRom(applyHacks(league, before.choices)))).toBe(0)
    }
  })
})
