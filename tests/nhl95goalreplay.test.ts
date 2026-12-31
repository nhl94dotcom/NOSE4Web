import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GOAL_REPLAY95_FLAG, GOAL_REPLAY95_GOALS, GOAL_REPLAY95_MAGIC, GOAL_REPLAY95_MARK, GOAL_REPLAY95_PLAY } from '../src/core/goalreplay95'
import { applyNhl95Hacks, detectNhl95Hacks } from '../src/core/nhl95hacks'
import { buildRom, openRom } from '../src/core/rom'
import { M68k } from './m68k'

// NHL '95's replay after a goal (docs/asm/goalreplay95.asm), in and out of each ROM, and run on the test CPU with the
// game's own recording, rewinding, playing and pad routines; the screen's are played by the test.
const FOLDER = resolve(process.cwd(), '..', 'NHL95')
const LEAGUE_SET = 'W18_league_set.bin'
const names = ['NHL_95.bin', 'W18.bin', LEAGUE_SET].filter((name) => existsSync(resolve(FOLDER, name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(resolve(FOLDER, name))))
const same = (a: Uint8Array, b: Uint8Array) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0

const MARK_AT = 0x8c382
const PLAY_AT = 0x894e0
const UPDATE_REPLAY = 0x8d55e
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.subarray(at + 2, at + 6)).readUInt32BE(0)

const GMODE = 0xffbef0
const SFLAGS = 0xffbef2
const SFLAGS2 = 0xffbef4
const BAPS = 0xffbef8
const SFLAGS9 = 0xffbf06
const DISFLAGS = 0xffbb7e
const SMALLFONT = 0xffac16
const VCOUNT = 0xffac56
const OLDVCOUNT = 0xffac58
const PALCOUNT = 0xffb940
const RECBPR = 0xffac4e
const SORT = 0xffac62
const HOME = 0xffc294
const AWAY = 0xffc5fa
const DELAY = 0xffdbb8
const FOURWAY = 0xffcc4a
const PADS = [0xffbaf4, 0xffbaf5, 0xffbaf6, 0xffbaf7]
const SCREEN: Record<number, string> = {
  0x7a02a: 'forceblack',
  0x7ebbe: 'RestoreGameScreen',
  0x79902: 'DoFill',
  0x79ac0: 'Decompress',
  0x8db0a: 'ShowReplayIcon',
  0x8db40: 'EraseReplayIcon',
  0xa8e6: 'SprSort',
  0xa204: 'setvideo',
}

interface Game {
  loops?: number // game loops recorded before the goal
  after?: number // and after it
  press?: { pad: number; shown: number; bits: number } // pressed once this many pictures were shown
  held?: number // the first pad's buttons, down since before the replay
  fourWay?: boolean
  practice?: boolean
  highlight?: boolean
  sideOn?: boolean
  counted?: boolean // false: the goal's game was ended before it was counted
}

// A game's loops with the puck's x a loop's number (mod 200), a goal, then the face-off's hook.
function run(rom: Uint8Array, game: Game = {}) {
  const calls: string[] = []
  const shown: number[] = []
  const vdp: number[] = []
  let playing = false
  const cpu = new M68k(
    rom,
    Object.fromEntries(
      Object.entries(SCREEN).map(([at, name]) => [
        Number(at),
        (c: M68k) => {
          calls.push(name)
          if (name === 'RestoreGameScreen') calls.push(`sflags ${c.read(SFLAGS, 1).toString(16)} sflags2 ${c.read(SFLAGS2, 1).toString(16)}`)
          if (name === 'Decompress') {
            calls.push(c.a[2].toString(16))
            c.d[4] += 0x20
          }
          if (name === 'ShowReplayIcon') c.write(0xffdb7e, 2, 0xf0)
          if (name !== 'setvideo') return
          shown.push(c.read(SORT + 14 * 0x80, 2))
          if (game.press && shown.length === game.press.shown) c.write(PADS[game.press.pad - 1], 1, 0xff & ~game.press.bits)
        },
      ]),
    ),
  )
  cpu.io = (at, size, value) => void (at === 0xc00004 && size === 2 && vdp.push(value))
  // A vblank every 400 instructions while the replay runs: the frame count, and the fade.
  let steps = 0
  cpu.trace = () => {
    if (!playing || ++steps % 400) return
    cpu.write(VCOUNT, 2, cpu.read(VCOUNT, 2) + 1)
    const fade = cpu.read(PALCOUNT, 2)
    if (fade < 0x8000) cpu.write(PALCOUNT, 2, (fade - 1) & 0xffff)
  }
  cpu.a[7] = 0xfffc80
  for (const pad of PADS) cpu.write(pad, 1, 0xff)
  cpu.write(RECBPR, 4, 0xffff0000)
  cpu.write(FOURWAY, 2, game.fourWay ? 1 : 0)
  cpu.write(SFLAGS9, 1, game.practice ? 0x80 : 0)
  cpu.write(GMODE, 1, game.highlight ? 0x10 : 0)
  cpu.write(HOME, 2, 2)
  cpu.write(AWAY, 2, 3)
  cpu.write(SMALLFONT, 2, 0x345)
  let loop = 0
  const record = (count: number) => {
    for (let i = 0; i < count; i++, loop++) {
      for (let k = 0; k < 16; k++) {
        cpu.write(SORT + 0x80 * k, 2, loop % 200)
        cpu.write(SORT + 0x80 * k + 0x14, 2, (k * 7) & 0xffff)
      }
      cpu.d[7] = 1
      cpu.call(UPDATE_REPLAY)
    }
  }
  // Before the first face-off recording is held on the buffer's first place, as in the game.
  cpu.write(SFLAGS2, 1, 4)
  record(1)
  cpu.write(SFLAGS2, 1, 0)
  record((game.loops ?? 600) - 1)
  const goalLoop = loop
  // Goal's hook, then its bne.w: the Z flag.
  const z = zAfterMark(rom, cpu)
  const marked = cpu.read(GOAL_REPLAY95_FLAG, 2) === GOAL_REPLAY95_MAGIC
  if (game.counted !== false) cpu.write(HOME, 2, 3)
  record(game.after ?? 200)
  cpu.write(GMODE, 1, cpu.read(GMODE, 1) | 1)
  if (game.held) {
    cpu.write(PADS[0], 1, 0xff & ~game.held)
  }
  cpu.write(BAPS, 1, 0x40)
  cpu.write(SFLAGS, 1, cpu.read(SFLAGS, 1) | (game.sideOn ? 0x80 : 0))
  cpu.write(DISFLAGS, 2, 0x0800)
  const before = { sort: cpu.ram.slice(SORT & 0xffff, (SORT & 0xffff) + 0x800), sflags: cpu.read(SFLAGS, 1), sflags2: cpu.read(SFLAGS2, 1) }
  for (let i = 0; i < 7; i++) {
    cpu.d[i] = 0x11110000 + i
    cpu.a[i] = 0xffe000 + 16 * i
  }
  cpu.d[7] = 0x22220003
  const regs = [...cpu.d, ...cpu.a]
  playing = true
  cpu.call(target(rom, PLAY_AT), 5_000_000)
  playing = false
  // The positions as they were; the nets' old frames (redrawn) aside.
  const now = cpu.ram.slice(SORT & 0xffff, (SORT & 0xffff) + 0x800)
  for (const net of [12, 13]) for (const byte of [8, 9]) now[net * 0x80 + byte] = before.sort[net * 0x80 + byte]
  return {
    z, marked, goalLoop, last: loop, calls, shown, vdp,
    delay: cpu.read(DELAY, 2),
    flag: cpu.read(GOAL_REPLAY95_FLAG, 2),
    baps: cpu.read(BAPS, 1),
    kept: [...cpu.d, ...cpu.a].every((value, i) => value === regs[i]),
    sameSort: same(now, before.sort),
    sameFlags: cpu.read(SFLAGS, 1) === before.sflags && cpu.read(SFLAGS2, 1) === before.sflags2,
    smallFont: cpu.read(SMALLFONT, 2),
    caughtUp: cpu.read(OLDVCOUNT, 2) === cpu.read(VCOUNT, 2),
    low: cpu.lowestStack,
  }
}
function zAfterMark(rom: Uint8Array, cpu: M68k): boolean {
  // The hook's code ends btst / rts, so Z is the clock bit's; the test CPU keeps its flags to itself.
  const at = target(rom, MARK_AT)
  expect(Buffer.from(rom.subarray(at + GOAL_REPLAY95_MARK.length - 8, at + GOAL_REPLAY95_MARK.length)).toString('hex')).toBe('08380000bef04e75')
  const kept = [...cpu.d, ...cpu.a]
  cpu.call(at)
  expect([...cpu.d, ...cpu.a]).toEqual(kept)
  return (cpu.read(GMODE, 1) & 1) === 0
}

describe.skipIf(names.length === 0)("NHL '95's replay after a goal", () => {
  // Made when a test runs, not here: the clean checkout has no ROMs.
  const made = new Map<string, Uint8Array>()
  const on = (name = names[0]) => {
    if (!made.has(name)) made.set(name, applyNhl95Hacks(open(name), { goalReplay: true }).bytes)
    return made.get(name)!
  }

  it.each(names)('goes into %s, is found, and comes out again', (name) => {
    const rom = open(name)
    const before = detectNhl95Hacks(rom.bytes)
    expect(before.unknown).not.toContain('goalReplay')
    expect(before.choices.goalReplay).toBe(false)
    const with_ = applyNhl95Hacks(rom, { goalReplay: true })
    expect(detectNhl95Hacks(with_.bytes)).toEqual({ ...before, choices: { ...before.choices, goalReplay: true } })
    expect(detectNhl95Hacks(buildRom(with_)).choices.goalReplay).toBe(true)
    const play = target(with_.bytes, PLAY_AT)
    expect(play % 2).toBe(0)
    expect(same(with_.bytes.subarray(play, play + GOAL_REPLAY95_PLAY.length), GOAL_REPLAY95_PLAY)).toBe(true)
    const off = applyNhl95Hacks(with_, { goalReplay: false }).bytes
    expect(detectNhl95Hacks(off)).toEqual(before)
    for (const at of [MARK_AT, PLAY_AT]) expect(same(off.subarray(at, at + 6), rom.bytes.subarray(at, at + 6))).toBe(true)
    // The league's ROM has other options in, whose code may be put in other places as one is taken out.
    if (name !== LEAGUE_SET) expect(same(off.subarray(0, rom.bytes.length), rom.bytes)).toBe(true)
  })

  // (With every option at once, in the other ROMs: nhl95alltogether.test.ts.)
  it.skipIf(!names.includes(LEAGUE_SET))("goes with the overtime recount, organ and fighting options in the league's ROM with its own options in", () => {
    const rom = open(LEAGUE_SET)
    const before = detectNhl95Hacks(rom.bytes)
    const others = { threeOnThree: true, organResume: true, fighting: true, shotMap: true, giveaways: true }
    const all = applyNhl95Hacks(rom, { ...others, goalReplay: true })
    expect(detectNhl95Hacks(all.bytes).choices).toMatchObject({ ...others, goalReplay: true })
    expect(detectNhl95Hacks(all.bytes).unknown).toEqual(before.unknown)
    const without = applyNhl95Hacks(all, { goalReplay: false })
    expect(detectNhl95Hacks(without.bytes).choices).toMatchObject({ ...others, goalReplay: false })
  })

  it.each(names)('plays the last 220 records up to just after the goal in %s, once, and puts everything back', (name) => {
    const game = run(on(name))
    expect(game).toMatchObject({ z: true, marked: true, flag: 0, baps: 0, kept: true, sameFlags: true, smallFont: 0x345, caughtUp: true })
    // Recording stopped 10 loops after the goal: the pictures end just past the goal's, though 200 loops followed.
    const pictures = game.shown.slice(1, -1)
    const goal = game.goalLoop % 200
    expect(pictures.length).toBeGreaterThanOrEqual(218)
    expect(pictures.length).toBeLessThanOrEqual(221)
    expect(pictures).toContain(goal)
    const end = pictures.length - 1 - [...pictures].reverse().indexOf(goal)
    expect(pictures.length - 1 - end).toBeGreaterThanOrEqual(7)
    expect(pictures.length - 1 - end).toBeLessThanOrEqual(12)
    // One a record, in order.
    const steps = pictures.slice(1, -1).map((x, i) => (x - pictures[i] + 200) % 200)
    expect(new Set(steps)).toEqual(new Set([1]))
    // The players where they were before it.
    expect(game.sameSort).toBe(true)
    expect(game.vdp).toEqual([0x9100, 0x921c, 0x9100, 0x9200])
    // The screen is rebuilt for the replay (sf2replay on) and after it (off), and the two pictures are the ROM's.
    expect(game.calls.filter((call) => call.startsWith('sflags'))).toEqual(['sflags 11 sflags2 c', 'sflags 11 sflags2 4'])
    expect(game.calls.filter((_, i) => game.calls[i - 1] === 'Decompress')).toEqual(['1625fa', '162d20'])
  })

  it('goes back only as far as the buffer reaches, early in a game', () => {
    const game = run(on(), { loops: 40, after: 100 })
    const pictures = game.shown.slice(1, -1)
    expect(pictures.length).toBeGreaterThan(40)
    expect(pictures.length).toBeLessThan(55)
    expect(game.sameSort).toBe(true)
  })

  it('stops at a new press of A, B, C or Start on any pad, not at the d-pad or a button already down', () => {
    // Each button on the first pad, and one on each other pad.
    for (const [pad, bits] of [[1, 0x10], [1, 0x20], [1, 0x40], [1, 0x80], [2, 0x80], [3, 0x10], [4, 0x20]]) {
      expect(run(on(), { press: { pad, shown: 30, bits }, fourWay: pad > 2 }).shown.length, `pad ${pad}, ${bits.toString(16)}`).toBe(31)
    }
    const whole = run(on()).shown.length
    expect(run(on(), { press: { pad: 1, shown: 30, bits: 0x05 } }).shown.length).toBe(whole)
    expect(run(on(), { press: { pad: 3, shown: 30, bits: 0x80 } }).shown.length).toBe(whole)
    expect(run(on(), { held: 0x80 }).shown.length).toBe(whole)
    // Cut short, everything is still put back.
    expect(run(on(), { press: { pad: 2, shown: 30, bits: 0x10 } })).toMatchObject({ kept: true, sameSort: true, sameFlags: true, smallFont: 0x345 })
  })

  it("keeps a penalty's side-on flag", () => {
    const game = run(on(), { sideOn: true })
    expect(game).toMatchObject({ kept: true, sameFlags: true, sameSort: true })
    expect(game.calls.filter((call) => call.startsWith('sflags'))[1]).toBe('sflags 91 sflags2 4')
  })

  it('has no replay in a highlight, in Practice, with no goal, or for a mark left by a game that was ended', () => {
    for (const game of [{ highlight: true }, { practice: true }]) {
      const none = run(on(), game)
      expect(none).toMatchObject({ marked: false, baps: 0, kept: true })
      expect(none.shown).toEqual([])
    }
    const ended = run(on(), { counted: false })
    expect(ended).toMatchObject({ marked: true, flag: 0, kept: true })
    expect(ended.shown).toEqual([])
    // Practice's or a shootout's first goal, with the mark of a game ended just after its own first goal.
    const rom = on()
    for (const [flags, bit] of [[SFLAGS9, 0x80], [0xffbf00, 1]]) {
      const left = new M68k(rom)
      left.a[7] = 0xfffc80
      left.write(GOAL_REPLAY95_FLAG, 2, GOAL_REPLAY95_MAGIC)
      left.write(GOAL_REPLAY95_GOALS, 2, 1)
      left.write(HOME, 2, 1)
      left.write(flags, 1, bit)
      left.write(BAPS, 1, 0x60)
      left.call(target(rom, PLAY_AT), 100)
      expect([left.read(GOAL_REPLAY95_FLAG, 2), left.read(BAPS, 1)]).toEqual([0, 0x20])
    }
    const cpu = new M68k(rom)
    cpu.a[7] = 0xfffc80
    // The clock stopped: Goal returns there, nothing marked.
    cpu.write(GMODE, 1, 1)
    cpu.call(target(rom, MARK_AT))
    expect([cpu.read(GOAL_REPLAY95_FLAG, 2), cpu.read(GOAL_REPLAY95_GOALS, 2), cpu.read(DELAY, 2)]).toEqual([0, 0, 0])
    cpu.write(BAPS, 1, 0x60)
    cpu.call(target(rom, PLAY_AT))
    expect(cpu.read(BAPS, 1)).toBe(0x20)
  })
})
