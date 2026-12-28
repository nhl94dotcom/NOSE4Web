import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, NO_HACKS, RECOMMENDED_FIXES, type HackChoices } from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'
import { M68k, type Size } from './m68k'

// The Record Holders crash fix and the injury box fix (a league player's reports, 2026-12-28).
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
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
      const both = { recordHoldersFix: true, injuryBoxFix: true }
      const fight: HackChoices = { ...NO_HACKS, fighting: 'on' }
      made = { rom, on: applyHacks(rom, { ...NO_HACKS, ...both }), fightOff: applyHacks(rom, fight), fightOn: applyHacks(rom, { ...fight, ...both }) }
    }
    return made
  }

  it('switch on and off byte for byte, each on its own, and are not among the recommended fixes', () => {
    const { rom, on } = roms()
    for (const wanted of [{ recordHoldersFix: true }, { injuryBoxFix: true }, { recordHoldersFix: true, injuryBoxFix: true }]) {
      const fixed = applyHacks(rom, { ...NO_HACKS, ...wanted })
      expect(detectHacks(fixed.bytes)).toEqual({ choices: { ...NO_HACKS, ...wanted }, unknown: [] })
      expect(Buffer.compare(buildRom(applyHacks(fixed, NO_HACKS)), buildRom(rom))).toBe(0)
    }
    expect(detectHacks(on.bytes).choices.injuryBoxFix).toBe(true)
    expect([RECOMMENDED_FIXES.recordHoldersFix ?? false, RECOMMENDED_FIXES.injuryBoxFix ?? false]).toEqual([false, false])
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

  it('go into league ROMs', () => {
    for (const name of ['CDL_Season_12.bin', 'RGDL_S01_FINAL.bin', 'NHL94 3vs3 [Spring 2006 GENS].bin']) {
      if (!existsSync(path(name))) continue
      const league = open(name)
      const before = detectHacks(league.bytes)
      expect([name, before.choices.recordHoldersFix, before.choices.injuryBoxFix]).toEqual([name, false, false])
      const wanted = { ...before.choices, recordHoldersFix: true, injuryBoxFix: true }
      const fixed = applyHacks(league, wanted)
      expect(detectHacks(fixed.bytes)).toEqual({ ...before, choices: wanted })
      expect(recordHolders(fixed.bytes, false)).toBe('back at the menu')
    }
  })
})
