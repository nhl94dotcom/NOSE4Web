import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks, type SnesHack } from '../src/core/sneshacks'
import { Snes } from './cpus'
import { expectSameBytes } from './samebytes'

// Practice mode (2026-12-30): Play Mode 4 with a mark, its place in the menu, its name, and the endless shootout.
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
const MAGIC = 0x5052

describe.skipIf(BUILDS.length === 0)('SNES: practice mode', () => {
  it.each(BUILDS)('%s: in, found, out', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    expect(before.unknown).not.toContain('practiceMode')
    expect(before.choices.practiceMode).toBe(false)
    const on = reopen(applySnesHacks(rom, { practiceMode: true }))
    expect(detectSnesHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, practiceMode: true } })
    expectSameBytes(buildRom(applySnesHacks(on, { practiceMode: true })), buildRom(on))
    expectSameBytes(buildRom(applySnesHacks(on, { practiceMode: false })), buildRom(rom))
  })

  it.each(BUILDS)('%s: beside the other shootout options, in either order', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    const others = (['nhlShootout', 'seasonShootout', 'shootoutInjuries', 'shootoutSc1', 'goalReplay'] as SnesHack[]).filter((hack) => !before.unknown.includes(hack) && !before.choices[hack])
    const choices = Object.fromEntries(others.map((hack) => [hack, true]))
    const wanted = { ...before.choices, ...choices, practiceMode: true }
    const after = reopen(applySnesHacks(reopen(applySnesHacks(rom, choices)), { practiceMode: true }))
    const first = reopen(applySnesHacks(reopen(applySnesHacks(rom, { practiceMode: true })), choices))
    for (const both of [after, first]) {
      const state = detectSnesHacks(both.bytes)
      expect(state.choices).toMatchObject(wanted)
      expect(state.unknown).toEqual(before.unknown)
      const without = detectSnesHacks(applySnesHacks(both, { practiceMode: false }).bytes)
      expect(without.choices).toMatchObject({ ...wanted, practiceMode: false })
    }
  })

  it.each(BUILDS)('%s: its code run', (name) => {
    const source = open(name).bytes
    const storeAt = find(source, 'af......c9020090..c90400f0..c00200d0..a9....85b520') + 27
    const valueAt = find(source, 'e00200f0..e00400f0..22......ee') + 10
    const loopAt = find(source, 'a901008d....64a9......a902008591648d22')
    const mode = long(source, storeAt - 26)
    const print = long(source, valueAt + 1)
    const turn = long(source, loopAt + 19)
    const round = source[loopAt + 4] | (source[loopAt + 5] << 8)
    const decider = source[loopAt + 9] | (source[loopAt + 10] << 8)
    const sa1 = round >= 0x6000
    expect(round).toBe(sa1 ? 0x7d85 : 0x1d85)
    const goalie2 = sa1 ? 0x7c92 : 0x1c92
    const [mark, kept] = sa1 ? [0x40a008, 0x40a00a] : [0x7eeff8, 0x7eeffa]
    const line = mode + 10
    const bytes = applySnesHacks(open(name), { practiceMode: true }).bytes
    const call = (at: number) => {
      expect(bytes[at]).toBe(0x22)
      return long(bytes, at + 1)
    }
    expect([...bytes.subarray(loopAt + 4, loopAt + 8)]).toEqual([0xea, 0xea, 0xea, 0xea])

    // The menu: setoptions' own step and wrap, then the store. Y is the line.
    const menu = new Snes(bytes, sa1)
    menu.setWord(0x91, mode & 0xffff)
    menu.setWord(0x93, mode >> 16)
    const store = (y: number, step: number, choices = 5) => {
      let next = menu.word(mode + y) + step
      if (next < 0) next = choices - 1
      if (next >= choices) next = 0
      menu.setWord(0xb1, next)
      menu.setWord(0xad, step & 0xffff)
      menu.y = y
      menu.run(call(storeAt))
      expect([menu.y, menu.a]).toEqual([y, menu.word(mode + y)])
      return menu.word(mode) === 4 && menu.word(mark) === MAGIC ? 'practice' : menu.word(mode)
    }
    menu.setWord(line, 1)
    expect([1, 1, 1, 1, 1, 1, 1].map((step) => store(0, step))).toEqual([1, 2, 3, 4, 'practice', 0, 1])
    expect([-1, -1, -1, -1, -1, -1].map((step) => store(0, step))).toEqual([0, 'practice', 4, 3, 2, 1])
    // Drawing the screen, and a step of another line, leave the mode as it is.
    menu.setWord(mode, 0)
    expect(store(0, -1)).toBe('practice')
    expect([store(0, 0), store(12, 1, 3), menu.word(mode + 12), store(2, 1, 28), menu.word(mode + 2)]).toEqual(['practice', 'practice', 1, 'practice', 1])
    expect(menu.word(line)).toBe(1)
    // Line Changes kept by a practice comes back when the screen is drawn, once.
    menu.setWord(kept, 0x5060 + 2)
    menu.setWord(line, 0)
    store(0, 0)
    expect([menu.word(line), menu.word(kept)]).toEqual([2, 0])
    menu.setWord(line, 1)
    store(0, 0)
    expect(menu.word(line)).toBe(1)

    // The value's text: Practice on the Play Mode line in Practice, else the game's own.
    const text = (x: number, playMode: number, marked: number) => {
      const cpu = new Snes(bytes, sa1)
      cpu.setWord(mode, playMode)
      cpu.setWord(mark, marked)
      cpu.setWord(0x8d, 0x1234)
      cpu.setWord(0x8f, 0x9d)
      cpu.x = x
      let shown = ''
      // The code jumps to print: an rtl in its place, on a copy.
      const copy = bytes.slice()
      copy[((print >> 16) & 0x7f) * 0x8000 + (print & 0x7fff)] = 0x6b
      const run = new Snes(copy, sa1)
      run.wram = cpu.wram
      run.bwram = cpu.bwram
      run.x = x
      run.run(call(valueAt))
      const at = run.word(0x8d) | (run.word(0x8f) << 16)
      expect(run.x).toBe(x)
      if (at === 0x9d1234) return 'own'
      for (let i = 2; i < run.word(at); i++) shown += String.fromCharCode(run.read(at + i))
      return shown
    }
    expect([text(0, 4, MAGIC), text(0, 4, 0), text(0, 0, MAGIC), text(6, 4, MAGIC), text(12, 4, MAGIC)]).toEqual(['Practice      ', 'own', 'own', 'own', 'own'])

    // The shootout's start: as it was, but for Practice, which shoots for ever.
    const begin = (playMode: number, marked: number) => {
      const cpu = new Snes(bytes, sa1)
      cpu.setWord(mode, playMode)
      cpu.setWord(mark, marked)
      cpu.setWord(0xa9, 7)
      cpu.setWord(decider, 1)
      // PlayShootout's push of Line Changes.
      cpu.stack.push(0, 2)
      const turns: number[][] = []
      const hooks = new Map([[turn, () => {
        turns.push([cpu.word(round), cpu.word(0x91), cpu.word(0x8d), cpu.word(decider)])
        // What a turn may leave.
        cpu.setWord(0x91, 0x55)
        cpu.setWord(0x8d, 0x66)
        if (turns.length === 12) throw new Error('twelve')
      }]])
      let ended = true
      try {
        cpu.run(call(loopAt), hooks)
      } catch (error) {
        if ((error as Error).message !== 'twelve') throw error
        ended = false
      }
      return { cpu, turns, ended }
    }
    for (const [playMode, marked] of [[4, 0], [0, MAGIC], [0, 0]]) {
      const plain = begin(playMode, marked)
      expect([plain.ended, plain.turns.length, plain.cpu.word(round), plain.cpu.word(0xa9), plain.cpu.word(goalie2), plain.cpu.word(kept)]).toEqual([true, 0, 1, 0, 0, 0])
    }
    const practice = begin(4, MAGIC)
    expect(practice.ended).toBe(false)
    // The home team (a2 0, against a1 2) each time, its shooters 1 to 5 in turn, never the decider.
    expect(practice.turns).toEqual([1, 2, 3, 4, 5, 1, 2, 3, 4, 5, 1, 2].map((n) => [n, 0, 2, 0]))
    expect([practice.cpu.word(goalie2), practice.cpu.word(kept)]).toEqual([1, 0x5062])
  })
})
