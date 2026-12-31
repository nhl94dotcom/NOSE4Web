import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, NO_HACKS, NO_SAVE_CODE, noSaveOutdated, RECOMMENDED_FIXES, type HackChoices } from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'
import { M68k, type Size } from './m68k'

// Carts without save memory (noSaveMemory) and the injury box fix (a league player's reports, 2026-12-28).
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const LEAGUES = ['CDL_Season_12.bin', 'RGDL_S01_FINAL.bin', 'NHL94 3vs3 [Spring 2006 GENS].bin'].filter((name) => existsSync(path(name)))
const STACK = 0xffeff0
const none = () => {}

// A cartridge whose save memory works, or that reads the same byte all over there.
class Cart extends M68k {
  mapped = false
  save = new Uint8Array(0x2000).fill(0x5a)
  private readonly big: boolean
  private readonly works: boolean
  constructor(rom: Uint8Array, works: boolean, stubs: Record<number, (cpu: M68k) => void>) {
    super(rom, stubs)
    this.big = rom.length > 0x200000
    this.works = works
    this.io = none
    this.ioRead = () => 0
  }
  override read(at: number, size: Size): number {
    at &= 0xffffff
    if (at < 0x200000 || at >= 0x204000) return super.read(at, size)
    if (!this.works) return size === 1 ? 0xff : 0xffff
    if (this.big && !this.mapped) return super.read(at, size)
    let value = 0
    for (let i = 0; i < size; i++) value = value * 256 + ((at + i) & 1 ? this.save[(at + i - 0x200000) >> 1] : 0)
    return value
  }
  override write(at: number, size: Size, value: number): void {
    at &= 0xffffff
    if (at === 0xa130f1) this.mapped = (value & 1) === 1
    else if (at >= 0x200000 && at < 0x204000) {
      if (this.works) for (let i = 0; i < size; i++) if ((at + i) & 1) this.save[(at + i - 0x200000) >> 1] = (value >>> (8 * (size - 1 - i))) & 0xff
    } else super.write(at, size, value)
  }
}

class Left extends Error {}
// Power on, then Record Holders with two pages turned and Start: how it ends.
function recordHolders(rom: Uint8Array, works: boolean): string {
  let presses = 0
  const cpu = new Cart(rom, works, {
    0x11340: (c) => (c.d[3] = 0),
    0x80ba: none, 0x9bd8: none, 0x1169a: none, 0x119b8: none, 0x1197e: none, 0xa41e: none,
    0x11318: (c) => {
      presses++
      c.d[1] = presses <= 2 ? 8 : 0
      c.d[3] = presses > 2 ? 0x80 : 0
    },
    0x9cd8: () => {
      throw new Left()
    },
  })
  cpu.a[7] = STACK
  cpu.call(0x1a050, 3e6)
  expect(cpu.read(0xffd458, 1) >= 0x80).toBe(!works)
  cpu.a[7] = STACK
  try {
    cpu.call(0xfbc14, 5e6)
  } catch (error) {
    return error instanceof Left ? `left after ${presses}` : (error as Error).message
  }
  expect(cpu.a[7]).toBe(STACK)
  return 'back at the menu'
}

// A playoff over the ROM's own routines: power on, then for each game EncodePW's saving of these six (postarts, bosgames,
// gamelevel, potreeteam, pojoy, WinBits), Opening2's clearing of the variables, and GameSetUp's first three calls (the
// save memory read, ReadPassBits). The states the menu then has, and the rest of the block as it was packed.
const PLAYOFF = [0xffcee8, 0xffceea, 0xffceec, 0xffceee, 0xffcef0, 0xffcef2]
const BLOCK = 0xffd076
const PASSBITS = 0xffd088
const GAMES = [
  [11, 7, 1, 5, 6, 0x35],
  [11, 7, 2, 5, 6, 0x835],
  [31, 3, 0, 15, 5, 0x3fff],
]
// The song playing stops, all six channels its own, with $FF in d0's high bytes: the channels silenced, and whether the
// $100 bytes below, where the original then writes, stayed as they were.
function stopSong(cpu: M68k) {
  const block = () => Array.from({ length: 0x80 }, (_, i) => cpu.read(BLOCK + 2 * i, 2))
  const was = block()
  cpu.write(0xffd3d4, 4, cpu.read(0x2c708, 4))
  for (let i = 0; i < 6; i++) {
    cpu.write(0xffd3a4 + 8 * i, 1, 7)
    cpu.write(0xffd3a4 + 8 * i + 4, 1, i)
    cpu.write(0xffd187 + i, 1, 0)
  }
  cpu.d.fill(0xffffffff)
  cpu.a[7] = STACK
  cpu.call(0x1a304, 1e6)
  expect(cpu.a[7]).toBe(STACK)
  expect(cpu.read(0xffd3d4, 4)).toBe(0xffffffff)
  const now = block()
  return { silent: Array.from({ length: 6 }, (_, i) => cpu.read(0xffd187 + i, 1)), volume: cpu.read(0xffd184, 1), kept: now.every((word, i) => word === was[i]) }
}
function playoff(rom: Uint8Array, works: boolean) {
  const cpu = new Cart(rom, works, { 0x11340: (c) => (c.d[3] = 0), 0x80ba: none, 0x1a574: none })
  const run = (at: number, a3 = 0) => {
    cpu.a[7] = STACK
    cpu.a[3] = a3
    cpu.d.fill(0x12345678)
    cpu.call(at, 3e6)
    expect(cpu.a[7]).toBe(STACK)
  }
  // The jsr at a place in the ROM, on its own.
  const step = (at: number) => run(((rom[at + 2] << 24) | (rom[at + 3] << 16) | (rom[at + 4] << 8) | rom[at + 5]) >>> 0)
  run(0x1a050)
  step(0x7718)
  const start = Array.from({ length: 0x80 }, (_, i) => cpu.read(BLOCK + 2 * i, 2))
  const menus = GAMES.map((game) => {
    game.forEach((value, i) => cpu.write(PLAYOFF[i], 2, value))
    cpu.write(BLOCK + 0x80, 2, game[5])
    run(0x18192, PASSBITS)
    run(0xfe696)
    // A game outside the playoff in between, its songs stopped.
    stopSong(cpu)
    for (let at = 0xffb000; at < 0xffd03e; at += 2) cpu.write(at, 2, 0)
    step(0xf739e)
    // What ReadLineData leaves for the sound and the replay.
    expect([cpu.read(0xffc016, 2), cpu.read(0xffb036, 4), cpu.read(0xffc2ec, 1) & 0x10]).toEqual([0xffff, 0xffff0000, 0])
    run(0x1803e, PASSBITS)
    return [...PLAYOFF.map((at) => cpu.read(at, 2)), cpu.read(BLOCK + 0x80, 2)]
  })
  return { start, menus }
}
const KEPT = GAMES.map((game) => [...game, game[5]])

const HOME = 0xffc6ce
const VISITORS = HOME + 0x364
const PLAYERS = 0xffb04a
const PRINTX = 0xffb028
const PRINTY = 0xffb02a
const BLANK = '.'
// An injury box due, with these teams' line change boxes open; then a line picked for each open one. The screen's tiles
// as letters: J the injury box, L a line change box.
function injury(rom: Uint8Array, homeAtTop: boolean, opened: number[]) {
  const screen = Array.from({ length: 32 }, () => Array<string>(32).fill(BLANK))
  const fill = (cpu: M68k, letter: string) => {
    const [x, y, wide, high] = [cpu.read(PRINTX, 2), cpu.read(PRINTY, 2), cpu.d[0] & 0xffff, cpu.d[1] & 0xffff]
    for (let r = 0; r < high; r++) for (let c = 0; c < wide; c++) if (x + c < 32) screen[(y + r) % 32][x + c] = letter
    cpu.write(PRINTY, 2, (y + high) & 0x1f)
  }
  const cpu = new M68k(rom, {
    0x1197e: (c) => fill(c, BLANK),
    0x119b8: (c) => fill(c, 'J'),
    // The injured player's name (an empty string) and the scores; the prints that place the box (printz) run.
    0x18ac6: (c) => {
      c.write(0xffcf36, 2, 2)
      c.a[1] = 0xffcf36
    },
    0x12c04: none,
  })
  cpu.io = none
  cpu.ioRead = () => 0
  // A line change box, as SetLCmode2 sizes it.
  const box = (team: number) => {
    const top = (team === HOME) === homeAtTop
    for (let r = 0; r < 6; r++) for (let c = 0; c < 9; c++) screen[(top ? 0 : 22) + r][22 + c] = 'L'
  }
  cpu.write(0xffc2ea, 1, homeAtTop ? 2 : 0)
  for (const [team, first] of [[HOME, 0], [VISITORS, 6]]) {
    cpu.write(team + 0x22, 2, (PLAYERS + first * 0x80) & 0xffff)
    cpu.write(team + 0x24, 2, 6)
    if (!opened.includes(team)) continue
    cpu.write(team + 0x30, 1, 2)
    cpu.write(PLAYERS + (first + 2) * 0x80 + 0x63, 1, 8)
    box(team)
  }
  cpu.write(0xffc3ec, 2, 2)
  cpu.a[7] = STACK
  return { cpu, screen }
}

describe.skipIf(!existsSync(path('nhl94.bin')))('the Record Holders and injury box fixes', () => {
  let made: Record<'rom' | 'on' | 'fightOff' | 'fightOn', ReturnType<typeof open>> | undefined
  const roms = () => {
    if (!made) {
      const rom = open('nhl94.bin')
      const both = { noSaveMemory: true, injuryBoxFix: true }
      const fight: HackChoices = { ...NO_HACKS, fighting: 'on' }
      made = { rom, on: applyHacks(rom, { ...NO_HACKS, ...both }), fightOff: applyHacks(rom, fight), fightOn: applyHacks(rom, { ...fight, ...both }) }
    }
    return made
  }

  it('switch on and off byte for byte, each on its own, and are not among the recommended fixes', () => {
    const { rom, on } = roms()
    for (const wanted of [{ noSaveMemory: true }, { injuryBoxFix: true }, { noSaveMemory: true, injuryBoxFix: true }]) {
      const fixed = applyHacks(rom, { ...NO_HACKS, ...wanted })
      expect(detectHacks(fixed.bytes)).toEqual({ choices: { ...NO_HACKS, ...wanted }, unknown: [] })
      expect(Buffer.compare(buildRom(applyHacks(fixed, NO_HACKS)), buildRom(rom))).toBe(0)
    }
    expect(detectHacks(on.bytes).choices.injuryBoxFix).toBe(true)
    expect([RECOMMENDED_FIXES.noSaveMemory ?? false, RECOMMENDED_FIXES.injuryBoxFix ?? false]).toEqual([false, false])
  })

  it('Record Holders goes back to the menu without save memory, where the original crashes, and works as before with it', () => {
    const { rom, on, fightOff, fightOn } = roms()
    for (const [original, fixed] of [[rom, on], [fightOff, fightOn]]) {
      expect(recordHolders(original.bytes, false)).toMatch(/odd address/)
      expect(recordHolders(fixed.bytes, false)).toBe('back at the menu')
      expect(recordHolders(original.bytes, true)).toBe('left after 3')
      expect(recordHolders(fixed.bytes, true)).toBe('left after 3')
    }
  })

  it('a playoff goes on from game to game without save memory, where the original loses it, and as before with it', () => {
    const { rom, on, fightOff, fightOn } = roms()
    for (const [original, fixed] of [[rom, on], [fightOff, fightOn]]) {
      const lost = playoff(original.bytes, false)
      lost.menus.forEach((menu, i) => expect(menu).not.toEqual(KEPT[i]))
      const kept = playoff(fixed.bytes, false)
      expect(kept.start.every((word) => word === 0)).toBe(true)
      expect(kept.menus).toEqual(KEPT)
      expect(playoff(original.bytes, true).menus).toEqual(KEPT)
      expect(playoff(fixed.bytes, true)).toEqual(playoff(original.bytes, true))
    }
  })

  it('a song that stops silences its channels and leaves the playoff alone, where the original writes into it', () => {
    const { rom, on, fightOff, fightOn } = roms()
    for (const [bytes, kept] of [[rom.bytes, false], [on.bytes, true], [fightOff.bytes, false], [fightOn.bytes, true]] as const) {
      const cpu = new Cart(bytes, false, { 0x1a574: none })
      const result = stopSong(cpu)
      expect(result.kept).toBe(kept)
      expect(result.volume).toBe(0x3f)
      if (kept) expect(result.silent).toEqual(Array(6).fill(0x7f))
    }
  })

  it('User Records stays off without save memory, and with it is as the original has it', () => {
    const { rom, on, fightOff, fightOn } = roms()
    // The menu's options after a change ($F78A2, the printing left out), User Records just switched on.
    const after = (bytes: Uint8Array, works: boolean, mode: number, players: number) => {
      const cpu = new Cart(bytes, works, { 0x11340: (c) => (c.d[3] = 0), 0x80ba: none, 0xf7b20: none })
      cpu.a[7] = STACK
      cpu.call(0x1a050, 3e6)
      cpu.write(0xffd048, 2, mode)
      cpu.write(0xffd04a, 2, players)
      cpu.d.fill(0x12345678)
      cpu.a[7] = STACK
      cpu.call(0xf78a2, 1e4)
      expect([cpu.a[7], cpu.d[0]]).toEqual([STACK, 0x12345678])
      // Play Mode to Line Changes, then both goalie modes.
      return Array.from({ length: 11 }, (_, i) => cpu.read(0xffd048 + 2 * i, 2))
    }
    const USER_RECORDS = 6
    for (const [original, fixed] of [[rom, on], [fightOff, fightOn]]) {
      for (const mode of [0, 1, 2, 3, 4]) {
        for (const players of [0, 1, 2]) {
          const was = after(original.bytes, false, mode, players)
          expect(was[USER_RECORDS]).toBe(mode === 4 || players === 0 ? 1 : 0)
          expect(after(fixed.bytes, false, mode, players)).toEqual(was.with(USER_RECORDS, 1))
          expect(after(fixed.bytes, true, mode, players)).toEqual(after(original.bytes, true, mode, players))
        }
      }
    }
  })

  it('the first version, without the User Records part, reads as on, and any Apply puts the current one in', () => {
    const { rom, on, fightOff, fightOn } = roms()
    for (const [original, fixed] of [[rom, on], [fightOff, fightOn]]) {
      const was = fixed.bytes.slice()
      const target = ((was[0xfbc16] << 24) | (was[0xfbc17] << 16) | (was[0xfbc18] << 8) | was[0xfbc19]) >>> 0
      was.set(rom.bytes.subarray(0xf78b6, 0xf78be), 0xf78b6)
      was.fill(0xff, target + 0x4c, target + NO_SAVE_CODE.length)
      expect([noSaveOutdated(was), noSaveOutdated(fixed.bytes), noSaveOutdated(original.bytes)]).toEqual([true, false, false])
      const { choices, unknown } = detectHacks(was)
      expect([choices.noSaveMemory, unknown]).toEqual([true, []])
      const now = applyHacks(openRom(was), choices)
      expect([noSaveOutdated(now.bytes), detectHacks(now.bytes).choices]).toEqual([false, choices])
      expect(Buffer.compare(buildRom(applyHacks(openRom(was), { ...choices, noSaveMemory: false, injuryBoxFix: false })), buildRom(original))).toBe(0)
    }
  })

  it('the injury box comes up whole, and stays so, whichever line change boxes were open', () => {
    const { rom, on, fightOn } = roms()
    for (const homeAtTop of [true, false]) {
      const [top, bottom] = homeAtTop ? [HOME, VISITORS] : [VISITORS, HOME]
      for (const opened of [[], [top], [bottom], [top, bottom]]) {
        for (const [bytes, fixed] of [[rom.bytes, false], [on.bytes, true], [fightOn.bytes, true]] as const) {
          const { cpu, screen } = injury(bytes, homeAtTop, opened)
          // Not due yet: nothing changes.
          const flags = () => [HOME, VISITORS].map((team) => cpu.read(team + 0x30, 1))
          const was = flags()
          cpu.call(0x79ea, 1e5)
          expect(flags()).toEqual(was)
          cpu.a[7] = STACK
          cpu.call(0x79ea, 1e6)
          expect(cpu.a[7]).toBe(STACK)
          const open = (team: number) => cpu.read(team + 0x30, 1) === 2
          expect(open(bottom)).toBe(opened.includes(bottom))
          expect(open(top)).toBe(!fixed && opened.includes(top))
          if (fixed) expect(screen.slice(0, 7).flat()).not.toContain('L')
          const first = top === HOME ? 0 : 6
          const player = PLAYERS + (first + 2) * 0x80
          if (fixed && opened.includes(top)) expect([cpu.read(player + 0x63, 1), cpu.read(player + 0x62, 1) & 8]).toEqual([0, 8])
          // Whoever is still in line change mode closes the box.
          for (const team of [top, bottom]) {
            if (!open(team)) continue
            // As movea.w gives it.
            cpu.a[2] = (0xff000000 + team) >>> 0
            cpu.a[7] = STACK
            cpu.call(0xbb36, 1e6)
          }
          const whole = screen.slice(3, 8).every((row) => row.slice(11, 29).every((tile) => tile === 'J'))
          expect([homeAtTop, opened, fixed, whole]).toEqual([homeAtTop, opened, fixed, fixed || !opened.includes(top)])
        }
      }
    }
  })

  it.skipIf(LEAGUES.length === 0)('go into league ROMs, and come out', () => {
    for (const name of LEAGUES) {
      const league = open(name)
      const before = detectHacks(league.bytes)
      expect([name, before.choices.noSaveMemory, before.choices.injuryBoxFix]).toEqual([name, false, false])
      const wanted = { ...before.choices, noSaveMemory: true, injuryBoxFix: true }
      const fixed = applyHacks(league, wanted)
      expect(detectHacks(fixed.bytes)).toEqual({ ...before, choices: wanted })
      expect(recordHolders(fixed.bytes, false)).toBe('back at the menu')
      expect(Buffer.compare(buildRom(applyHacks(fixed, before.choices)), buildRom(applyHacks(league, before.choices)))).toBe(0)
    }
  })
})
