import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { asciiTable, FONT_CHARACTERS } from '../src/core/shotmap'
import { SHOTMAP65816, SHOTMAP65816_SA1 } from '../src/core/shotmap65816'
import { SHOTMAP65816_SA1_V1, SHOTMAP65816_V1, SNES_SHOTMAP_BANKS_V1, SNES_SHOTMAP_WORDS_V1 } from '../src/core/shotmap65816v1'
import {
  readSnesShotLog,
  SNES_MARK_COLOURS,
  SNES_SHOTMAP_COUNT,
  SNES_SHOTMAP_GOAL,
  SNES_SHOTMAP_PARAMS,
  SNES_SHOTMAP_SHOT,
  SNES_SHOTMAP_SHOW,
  SNES_SHOTMAP_START,
  SNES_SHOTMAP_TOUCH,
  snesShotLog,
  snesShotMapBlob,
  type SnesNotedShot,
} from '../src/core/snesshotmap'
import { applySnesHacks, detectSnesHacks, snesMenuLists } from '../src/core/sneshacks'
import { snesHomeTeamAddress } from '../src/core/snes'
import { openRom } from '../src/core/rom'
import { Snes } from './cpus'

// The SNES shot map (docs/asm/shotmap65816.asm): its noting hooks and its screen, run in the small interpreter over a
// made-up game, then in and out of the test ROMs with the QR code's menu item in either order.

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const snesAddress = (offset: number) => ((0x80 | Math.floor(offset / 0x8000)) << 16) | (0x8000 + (offset % 0x8000))

// The video ports the screen writes: VRAM (words, incrementing after $2119) and the colours.
class Video {
  vram = new Uint16Array(0x8000)
  cgram = new Uint16Array(256)
  regs = new Uint8Array(256)
  private vaddr = 0
  private cgaddr = 0
  private cglow: number | null = null
  write(port: number, value: number) {
    const r = port & 0xff
    this.regs[r] = value
    if (r === 0x16) this.vaddr = (this.vaddr & 0xff00) | value
    if (r === 0x17) this.vaddr = (this.vaddr & 0xff) | (value << 8)
    if (r === 0x18) this.vram[this.vaddr & 0x7fff] = (this.vram[this.vaddr & 0x7fff] & 0xff00) | value
    if (r === 0x19) {
      this.vram[this.vaddr & 0x7fff] = (this.vram[this.vaddr & 0x7fff] & 0xff) | (value << 8)
      this.vaddr++
    }
    if (r === 0x21) {
      this.cgaddr = value
      this.cglow = null
    }
    if (r === 0x22) {
      if (this.cglow === null) this.cglow = value
      else {
        this.cgram[this.cgaddr++ & 0xff] = this.cglow | (value << 8)
        this.cglow = null
      }
    }
  }
  // BG1's map word at a cell.
  cell = (col: number, row: number) => this.vram[row * 32 + col]
  // BG1's colour (within its palette) at a pixel: characters at $2000 words, 4 bits a pixel.
  pixel(x: number, y: number): number {
    const tile = this.cell(x >> 3, y >> 3) & 0x3ff
    const at = 0x2000 + tile * 16 + (y & 7)
    const bit = 7 - (x & 7)
    let v = 0
    for (let p = 0; p < 4; p++) v |= ((this.vram[at + (p >> 1) * 8] >> ((p & 1) * 8 + bit)) & 1) << p
    return v
  }
  // Row `row`'s text, from the font's tiles (font the first one's number).
  text(row: number, font: number): string {
    let out = ''
    for (let col = 0; col < 32; col++) {
      const t = (this.cell(col, row) & 0x3ff) - font
      out += t >= 0 && t < FONT_CHARACTERS.length ? FONT_CHARACTERS[t] : '#'
    }
    return out.replace(/ +$/, '')
  }
}

// A made-up 1 MB ROM with the code at AT and a team table (Montreal 0, Boston 1).
const AT = 0x48123
const TEAMS = 0x60000
// a2touchpuck's callers' return addresses (the jsl + 3), as the stack has them in a2touchpuck: puckbody's (a body
// stop; the made-up game's Params hold it), and two others (puckstick's deflection, a catch).
const BODY = 0x9eef94
const STICK = 0x9ef1a0
const CATCH = 0x9ee2c7
function madeRom(shift: number): Uint8Array {
  const rom = new Uint8Array(0x100000).fill(0xff)
  const team = (block: number, place: string, initials: string) => {
    const at = TEAMS + block
    rom.set([6, 0], at + 4)
    rom.set([2 + place.length, 0, ...Array.from(place, (c) => c.charCodeAt(0))], at + 6)
    rom.set([2 + initials.length, 0, ...Array.from(initials, (c) => c.charCodeAt(0))], at + 8 + place.length)
  }
  team(0x100, 'Montreal', 'MTL')
  team(0x200, 'Boston', 'BOS')
  const long = (offset: number) => [snesAddress(offset) & 0xff, (snesAddress(offset) >> 8) & 0xff, snesAddress(offset) >> 16, 0]
  rom.set([...long(TEAMS + 0x100), ...long(TEAMS + 0x200)], TEAMS)
  const game = { shift, waitFrame: 0x808583, readPads: 0x9b8017, getpzjoy: 0x9b851f, forceblack: 0x8086a9, screenOn: 0x8086bd, chkShotStat: 0x9ef213, d1: 0xa9, teams: snesAddress(TEAMS), body: BODY & 0xffff }
  rom.set(snesShotMapBlob(AT, game, 0), AT)
  return rom
}

const BASE = snesAddress(AT)
const FONT_AT = (rom: Uint8Array) => rom[AT + SNES_SHOTMAP_PARAMS + 6] | (rom[AT + SNES_SHOTMAP_PARAMS + 7] << 8)

// A game in the interpreter: its variables at `shift`, the game's routines (the trampolines) played by the test.
function game(shift: number, rom = madeRom(shift), base = BASE) {
  const cpu = new Snes(rom, shift !== 0)
  const video = new Video()
  cpu.io = (port, value) => video.write(port, value)
  if (shift) cpu.dp = 0x3000
  const v = (at: number) => at + shift
  const w = (at: number, value: number) => cpu.setWord(v(at), value)
  const log = snesShotLog(shift)
  const presses: number[] = []
  const screens: { view: string[]; video: Video }[] = []
  const calls: string[] = []
  const hooks = new Map<number, () => void>([
    [base + 0, () => {}],
    [base + 4, () => {}],
    [base + 8, () => cpu.setWord(cpu.dp + 0xa9, presses.shift() ?? 0x8000)],
    [base + 12, () => calls.push('black')],
    [base + 16, () => {
      calls.push('on')
      const copy = new Video()
      copy.vram.set(video.vram)
      copy.cgram.set(video.cgram)
      screens.push({ view: [], video: copy })
    }],
    // ChkShotStat: its first bytes are the code's Count.
    [base + 20, () => (calls.push('chk'), cpu.run(base + SNES_SHOTMAP_COUNT, hooks))],
  ])
  const call = (entry: number, x = 0) => {
    cpu.x = x
    cpu.run(base + entry, hooks)
  }
  // A player (object) where they are; pfgoal nonzero: shooting at the top goal.
  const place = (object: number, x: number, y: number, top: boolean, position = 1) => {
    w(0x0d55 + object, x & 0xffff)
    w(0x0db7 + object, y & 0xffff)
    w(0x14c3 + object, top ? 1 : 0)
    w(0x0f43 + object, position)
  }
  const shoot = (object: number) => {
    w(0x0d29, object)
    call(SNES_SHOTMAP_SHOT, object)
  }
  const count = () => call(SNES_SHOTMAP_COUNT)
  // a2touchpuck's touch by `object`, called from `from` (its caller's jsl + 3, pushed as a jsl does: bank, high, low;
  // a2touchpuck pushes nothing before the hook).
  const touch = (object: number, from = BODY) => {
    cpu.setWord(0x91, object)
    cpu.stack.push(from >> 16, (from >> 8) & 0xff, from & 0xff)
    call(SNES_SHOTMAP_TOUCH)
    cpu.stack.length -= 3
  }
  const goal = () => call(SNES_SHOTMAP_GOAL)
  const sflags = () => cpu.word(v(0x15d8))
  const notes = (): SnesNotedShot[] => readSnesShotLog((at, size) => (size === 1 ? cpu.read(at) : cpu.word(at)), log)
  const show = () => cpu.run(base + SNES_SHOTMAP_SHOW, hooks)
  w(0x1630, 0)
  w(0x1632, 1200)
  w(0x1c9a, 0)
  w(0x1c98, 1)
  // tmtouch1 (each team's last toucher, a roster number): none.
  w(0x179a, 0xffff)
  w(0x179c, 0xffff)
  return { cpu, video, v, w, log, presses, screens, calls, call, place, shoot, count, touch, goal, sflags, notes, show }
}

const MARK = (kind: string) => SNES_MARK_COLOURS[['missed', 'save', 'blocked', 'goal'].indexOf(kind)]

describe('the code', () => {
  it('is the same for both layouts but for the variables, and has shotmap.ts\'s character table', () => {
    expect(SHOTMAP65816.length).toBe(SHOTMAP65816_SA1.length)
    const ascii = asciiTable()
    const table = [...Buffer.from(SHOTMAP65816).toString('hex').matchAll(new RegExp(Buffer.from(ascii).toString('hex'), 'g'))]
    expect(table).toHaveLength(1)
  })

  it.each([0, 0x6000])('notes each kind of shot where it was taken (variables at +%s)', (shift) => {
    const g = game(shift)
    g.call(SNES_SHOTMAP_START)
    expect(g.cpu.word(shift ? 0x403474 : 0x7e3474)).toBe(1)
    expect(g.notes()).toEqual([])
    // Home (objects 0-11) shoots at the top goal (+y), to the right on the screen; visitors to the left.
    g.place(0, 0, 0, true, 0)
    g.place(2, 100, 200, true)
    g.place(4, -60, 150, true)
    g.place(6, 40, 120, true)
    g.place(8, 0, 240, true)
    g.place(10, -20, 260, true)
    g.place(12, 0, -250, false, 0)
    g.place(14, 30, 20, false)
    g.place(16, -100, -200, false)
    g.place(18, 50, -150, false)
    // A save: doshot sets sf2shot, ChkShotStat counts it.
    g.shoot(2)
    expect(g.sflags() & 0x1000).toBe(0x1000)
    g.count()
    expect(g.sflags() & 0x1000).toBe(0)
    // Blocked by a skater of the other team.
    g.shoot(4)
    g.touch(14)
    expect(g.sflags() & 0x1000).toBe(0)
    // A visitors' shot a teammate touches: missed.
    g.shoot(16)
    g.touch(14)
    // A home shot the visitors' goalie touches: missed (the game never counts it).
    g.shoot(6)
    g.touch(12)
    // A goal: Goal's jsl ChkShotStat.
    g.shoot(8)
    g.goal()
    expect(g.calls).toEqual(['chk'])
    // The 2nd period: a visitors' save, then a goal off a home player's tip (no shot pending, lastplayer theirs).
    g.w(0x1630, 1)
    g.w(0x1632, 1100)
    g.shoot(18)
    g.count()
    g.w(0x0cf3, 5)
    g.w(0x0dd3, 300)
    g.goal()
    const notes = g.notes()
    const seen = notes.map((n) => [n.kind, n.visitors, n.period, n.uncounted])
    expect(seen).toEqual([
      ['save', false, 0, false],
      ['blocked', false, 0, false],
      ['missed', true, 0, false],
      ['missed', false, 0, false],
      ['goal', false, 0, false],
      ['save', true, 1, false],
      ['goal', false, 1, true],
    ])
    // Where: across = y * 3/8, down = x * 7/16 from the centre (128, 96); visitors' shots at -y on the left.
    expect([notes[0].x, notes[0].y]).toEqual([128 + 75, 96 + 43])
    expect([notes[1].x, notes[1].y]).toEqual([128 + 56, 96 - 27])
    expect([notes[2].x, notes[2].y]).toEqual([128 - 75, 96 - 44])
    expect([notes[6].x, notes[6].y]).toEqual([128 + 97, 96 - 9])
    // Nothing with the clock stopped, in a highlight or in a shootout; ChkShotStat's trb all the same.
    for (const [at, value] of [[0x15d6, 1], [0x15d4, 0x0010], [0x1d81, 1]]) {
      g.w(at, value)
      g.shoot(2)
      g.count()
      g.goal()
      expect(g.sflags() & 0x1000).toBe(0)
      g.w(at, 0)
    }
    expect(g.notes()).toHaveLength(7)
    // The next game's start: empty.
    g.call(SNES_SHOTMAP_START)
    expect(g.notes()).toEqual([])
  })

  it.each([0, 0x6000])('makes the last shot the goal when another team\'s player touched the puck last (+%s)', (shift) => {
    const g = game(shift)
    g.call(SNES_SHOTMAP_START)
    g.place(0, 0, 0, true, 0)
    g.place(2, 0, 100, true)
    g.place(16, -100, -200, false)
    g.place(14, 0, -150, false)
    // A visitors' shot a teammate tips: missed; the puck goes in off a home player 2 seconds later.
    g.shoot(16)
    g.touch(14)
    g.w(0x1632, 1198)
    g.w(0x0cf3, 1)
    g.w(0x0dd3, 0xff00)
    g.goal()
    expect(g.notes().map((n) => [n.kind, n.visitors, n.uncounted])).toEqual([['goal', true, true]])
    // A save becomes a goal the game counted; not 4 seconds on.
    g.shoot(16)
    g.count()
    g.w(0x1632, 1196)
    g.goal()
    expect(g.notes().map((n) => [n.kind, n.uncounted])).toEqual([['goal', true], ['goal', false]])
    g.shoot(16)
    g.count()
    g.w(0x1632, 1192)
    g.goal()
    // 4 seconds on, the save stays; the goal is noted all the same (where the puck is: no scorer credited).
    const notes = g.notes()
    expect(notes.map((n) => [n.kind, n.visitors, n.uncounted])).toEqual([['goal', true, true], ['goal', true, false], ['save', true, false], ['goal', true, true]])
  })

  it.each([0, 0x6000])('counts a block only where the shot hits the body: a stick or a catch leaves it missed (+%s)', (shift) => {
    // The user's choice (2026-12-16), as the Blocked shots option counts a block: puckbody's touch only.
    const g = game(shift)
    g.call(SNES_SHOTMAP_START)
    g.place(0, 0, 0, true, 0)
    g.place(4, -60, 150, true)
    g.place(14, 30, 20, false)
    for (const from of [STICK, CATCH, BODY]) {
      g.shoot(4)
      g.touch(14, from)
      expect(g.sflags() & 0x1000).toBe(0)
    }
    expect(g.notes().map((n) => n.kind)).toEqual(['missed', 'missed', 'blocked'])
    // Settled by the first touch: a body stop after a stick's is no block (the stick cleared the shot).
    g.shoot(4)
    g.touch(14, STICK)
    g.touch(14, BODY)
    expect(g.notes().map((n) => n.kind)).toEqual(['missed', 'missed', 'blocked', 'missed'])
  })

  it.each([0, 0x6000])('never makes a shot of an earlier period the goal of a deflection (+%s)', (shift) => {
    // Review finding (2026-12-16): the 3 seconds were measured on the clock alone.
    const g = game(shift)
    g.call(SNES_SHOTMAP_START)
    g.place(0, 0, 0, true, 0)
    g.place(16, -100, -200, false)
    g.place(14, 0, -150, false)
    // A visitors' shot in the last 2 seconds of the 1st period, tipped by a teammate: missed.
    g.w(0x1632, 2)
    g.shoot(16)
    g.touch(14)
    // Nothing noted since; the 2nd period's last second, a visitors' goal off a home player.
    g.w(0x1630, 1)
    g.w(0x1632, 1)
    g.w(0x0cf3, 1)
    g.w(0x0dd3, 0xff00)
    g.goal()
    // The 1st period's shot stays missed; the goal is noted in the 2nd, not counted as a shot (the puck's place).
    expect(g.notes().map((n) => [n.kind, n.period, n.uncounted])).toEqual([['missed', 0, false], ['goal', 1, true]])
  })

  it.each([0, 0x6000])('notes a goal the other team last touched, long after any shot: at the scorer, else the puck (+%s)', (shift) => {
    // MV, 2026-12-15: a visitors' goal last touched by the home goalie, their last note 2:08 before, was not noted.
    const g = game(shift)
    g.call(SNES_SHOTMAP_START)
    g.place(0, 0, -260, true, 0)
    g.place(16, -100, -200, false)
    g.place(18, 50, -150, false)
    g.w(0x12a3 + 16, 0x0007)
    g.w(0x12a3 + 18, 0x0009)
    g.shoot(16)
    g.count()
    g.w(0x1632, 1200 - 128)
    g.w(0x0cf3, 0)
    g.w(0x0dd3, 0xff00)
    // The credited scorer: roster number 9, object 18.
    g.w(0x179c, 0x0009)
    g.goal()
    let notes = g.notes()
    expect(notes.map((n) => [n.kind, n.visitors, n.uncounted])).toEqual([['save', true, false], ['goal', true, true]])
    expect([notes[1].x, notes[1].y]).toEqual([128 - 57, 96 + 21])
    // None credited: where the puck is (object $1C), for the scoring team.
    g.w(0x179c, 0xffff)
    g.w(0x0d55 + 0x1c, 10)
    g.w(0x0db7 + 0x1c, -250 & 0xffff)
    g.goal()
    notes = g.notes()
    expect(notes.map((n) => [n.kind, n.visitors, n.uncounted])).toEqual([['save', true, false], ['goal', true, true], ['goal', true, true]])
    expect([notes[2].x, notes[2].y]).toEqual([128 - 94, 96 + 4])
    // A home goal the same way (scorer roster number 3, object 4), shooting to the right.
    g.place(4, -40, 200, true)
    g.w(0x12a3 + 4, 0x0003)
    g.w(0x179a, 0x0003)
    g.w(0x0cf3, 8)
    g.w(0x0dd3, 0x0100)
    g.goal()
    notes = g.notes()
    expect([notes[3].kind, notes[3].visitors, notes[3].uncounted, notes[3].x, notes[3].y]).toEqual(['goal', false, true, 128 + 75, 96 - 18])
  })

  it('starts again by itself in a new game it missed the start of, and stops at 184 notes', () => {
    const g = game(0)
    g.call(SNES_SHOTMAP_START)
    g.place(2, 0, 100, true)
    g.w(0x1630, 2)
    g.w(0x1632, 300)
    g.shoot(2)
    g.count()
    expect(g.notes()).toHaveLength(1)
    // gsp 0 with more time left than the last note had: a new game.
    g.w(0x1630, 0)
    g.w(0x1632, 1200)
    g.shoot(2)
    g.count()
    expect(g.notes()).toHaveLength(1)
    for (let i = 0; i < 200; i++) {
      g.shoot(2)
      g.count()
    }
    expect(g.notes()).toHaveLength(184)
    expect(g.cpu.word(g.log + 2)).toBe(0xffff)
  })

  it.each([0, 0x6000])('shows the map, the counts and the teams, steps through the periods and leaves (+%s)', (shift) => {
    const g = game(shift)
    const rom = madeRom(shift)
    const font = FONT_AT(rom)
    g.call(SNES_SHOTMAP_START)
    g.place(0, 0, 0, true, 0)
    g.place(2, 100, 200, true)
    g.place(4, -60, 150, true)
    g.place(6, 40, 120, true)
    g.place(8, 0, 240, true)
    g.place(10, -20, 260, true)
    g.place(12, 0, -250, false, 0)
    g.place(14, 30, 20, false)
    g.place(16, -100, -200, false)
    g.place(18, 50, -150, false)
    g.shoot(2)
    g.count()
    g.shoot(4)
    g.touch(14)
    g.shoot(16)
    g.touch(14)
    g.shoot(8)
    g.goal()
    g.w(0x1630, 1)
    g.w(0x1632, 1100)
    g.shoot(18)
    g.count()
    g.w(0x0cf3, 5)
    g.w(0x0dd3, 300)
    g.goal()
    const notes = g.notes()
    g.calls.length = 0
    // Right twice (the 2nd period, the last view: gsp 1), right again (back to all), left (the 2nd period), then B.
    g.presses.push(0, 0x0100, 0x0100, 0x0100, 0x0200, 0x0800, 0x8000)
    g.show()
    expect(g.calls).toEqual(['black', 'on', 'black', 'on', 'black', 'on', 'black', 'on', 'black', 'on'])
    expect(g.screens).toHaveLength(5)
    const [all, first, second, again, left] = g.screens.map((s) => s.video)
    // Texts at their columns ('#' a mark's tile).
    const line = (...parts: [number, string][]) => {
      const out = Array<string>(32).fill(' ')
      for (const [col, text] of parts) [...text].forEach((c, i) => (out[col + i] = c))
      return out.join('').replace(/ +$/, '')
    }
    expect(all.text(1, font)).toBe(line([1, 'SHOT MAP'], [20, 'ALL PERIODS']))
    expect(all.text(3, font)).toBe(line([1, 'MTL'], [27, 'BOS']))
    expect(all.text(21, font)).toBe(line([5, '#GOAL#SAVE#MISS#BLOCK'], [27, 'SHOTS']))
    // Visitors: goals 0, saves 1, missed 1, blocked 0, shots 1; home: 2, 1, 0, 1, 2 (the tipped goal not a shot).
    expect(all.text(22, font)).toBe(' MTL     0    1    1     0     1')
    expect(all.text(23, font)).toBe(' BOS     2    1    0     1     2')
    expect(all.text(25, font)).toBe(line([1, '< > PERIOD'], [23, 'A B BACK']))
    expect(first.text(1, font)).toBe(line([1, 'SHOT MAP'], [21, '1ST PERIOD']))
    expect(first.text(22, font)).toBe(' MTL     0    0    1     0     0')
    expect(first.text(23, font)).toBe(' BOS     1    1    0     1     2')
    expect(second.text(1, font)).toBe(line([1, 'SHOT MAP'], [21, '2ND PERIOD']))
    expect(second.text(22, font)).toBe(' MTL     0    1    0     0     1')
    expect(second.text(23, font)).toBe(' BOS     1    0    0     0     0')
    expect(again.text(1, font)).toBe(all.text(1, font))
    expect(left.text(1, font)).toBe(second.text(1, font))
    // Each mark in its colour where it was taken; none of the 1st period's on the 2nd's screen.
    for (const n of notes) {
      const dx = n.kind === 'blocked' ? 1 : 0
      expect(all.pixel(n.x + dx, n.y), `${n.kind} at ${n.x},${n.y}`).toBe(MARK(n.kind))
      expect(second.pixel(n.x + dx, n.y)).toBe(n.period === 1 ? MARK(n.kind) : 0)
    }
    // The key's marks before their words.
    expect([all.pixel(43, 171), all.pixel(83, 171), all.pixel(123, 171), all.pixel(164, 171)]).toEqual(['goal', 'save', 'missed', 'blocked'].map(MARK))
    // BG2 the rink at $400 words, the colours: palette 1 the marks'.
    expect(all.vram.subarray(0x400, 0x400 + 28 * 32).some((word) => word !== 0)).toBe(true)
    expect(all.cgram[16 + MARK('goal')]).not.toBe(0)
  })

  it('shows an empty map when the notes are not its own', () => {
    const g = game(0)
    g.presses.push(0x0080)
    g.show()
    const font = FONT_AT(madeRom(0))
    expect(g.screens[0].video.text(22, font)).toBe(' MTL     0    0    0     0     0')
  })
})

// --------------------------------------------------------------------------------------------- the ROMs
const ROMS = ['NHL94.smc', 'NHL94_Classic.smc', 'SDL16.smc', 'nhl94snes_2026.sfc', 'nhl94_2026.sfc', 'nhl94_2026_classic.sfc', 'nhl94snes_SA1.sfc', 'nhl94snes_SA1_2026-12.sfc', 'nhl94_SA1_Original.sfc', 'SA1_60fps_league.smc', 'NHL94-2on2-xstioph-fix2.smc', 'pond_hockey_nhl94_1min.smc', '1996 World Cup of Hockey.smc'].filter((name) => existsSync(path(name)))

describe.skipIf(ROMS.length === 0)('the ROMs', () => {
  it.skipIf(ROMS.length === 0).each(ROMS)('%s: in and out, with the QR code in either order', (name) => {
    const rom = openRom(new Uint8Array(readFileSync(path(name))))
    const before = detectSnesHacks(rom.bytes)
    if (before.notOffered?.shotMap) {
      console.log(`${name}: not offered`)
      return
    }
    expect(before.choices.shotMap).toBe(false)
    const lists = snesMenuLists(rom.bytes)!
    const on = applySnesHacks(rom, { shotMap: true })
    expect(detectSnesHacks(on.bytes).choices.shotMap).toBe(true)
    expect(detectSnesHacks(on.bytes).unknown).toEqual(before.unknown)
    expect(Buffer.compare(applySnesHacks(on, { shotMap: true }).bytes, on.bytes)).toBe(0)
    // Shot Map last in lists 0, 5 and 1, the others as they were.
    const onLists = snesMenuLists(on.bytes)!
    onLists.forEach((list, k) => {
      expect(list.texts).toEqual([...lists[k].texts, 'Shot Map'])
      expect(list.handlers.slice(0, -1)).toEqual(lists[k].handlers)
    })
    // ChoosePauseMenu's window clamp: adc #5 (the window's last five come back one up) becomes adc #4, and back.
    const clamp = (bytes: Uint8Array) => [...Buffer.from(bytes).toString('hex').matchAll(/a9..008d....a905008d....80..a9..008d....a900008d....ad....1869(..)00cd....9003ce/g)].filter((m) => m.index % 2 === 0).map((m) => m[1])
    expect([clamp(rom.bytes), clamp(on.bytes)]).toEqual([['05'], ['04']])
    // Run from its list 0 part (lda #count / sta pmenucount / stz-like / clamp / rtl): the window on the last five
    // comes back where it was; one past the end (list 5 to list 0) one up.
    const window = (bytes: Uint8Array, first: number) => {
      const at = Buffer.from(bytes).indexOf(Buffer.from(clampHex(bytes), 'hex')) + 14
      const cpu = new Snes(bytes, snesHomeTeamAddress(bytes)! !== 0x1c98)
      const psfirst = bytes[at + 13] | (bytes[at + 14] << 8)
      const count = bytes[at + 1]
      cpu.setWord(psfirst, count - 5 + first)
      cpu.run(snesAddress(at))
      return cpu.word(psfirst) - (count - 5)
    }
    const clampHex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex').match(/a9..008d....a905008d....80..a9..008d....a900008d....ad....1869..00cd....9003ce/)![0]
    expect([window(rom.bytes, 0), window(rom.bytes, 1)]).toEqual([-1, 0])
    expect([window(on.bytes, 0), window(on.bytes, 1)]).toEqual([0, 0])
    const item = onLists[2].handlers.at(-1)!
    const off = (address: number) => ((address >> 16) & 0x7f) * 0x8000 + (address & 0x7fff)
    const itemAt = off(item)
    const show = on.bytes[itemAt + 42] | (on.bytes[itemAt + 43] << 8) | (on.bytes[itemAt + 44] << 16)
    const base = show - SNES_SHOTMAP_SHOW
    // The hooks: each a jsl to its entry, once.
    const hex = Buffer.from(on.bytes).toString('hex')
    for (const entry of [SNES_SHOTMAP_SHOT, SNES_SHOTMAP_COUNT, SNES_SHOTMAP_GOAL, SNES_SHOTMAP_TOUCH, SNES_SHOTMAP_START]) {
      const to = base + entry
      const call = '22' + [to & 0xff, (to >> 8) & 0xff, to >> 16].map((b) => b.toString(16).padStart(2, '0')).join('')
      expect([...hex.matchAll(new RegExp(call, 'g'))].filter((m) => m.index % 2 === 0), `entry ${entry}`).toHaveLength(1)
    }
    // Its screen runs from the ROM: the teams' initials over the rink.
    const shift = snesHomeTeamAddress(on.bytes)! - 0x1c98
    const g = game(shift, on.bytes.slice(), base)
    g.w(0x1c9a, 3)
    g.w(0x1c98, 9)
    g.presses.push(0x0080)
    g.show()
    const font = on.bytes[off(base) + SNES_SHOTMAP_PARAMS + 6] | (on.bytes[off(base) + SNES_SHOTMAP_PARAMS + 7] << 8)
    expect(g.screens[0].video.text(3, font)).toMatch(/^ [A-Z.]{2,4} +[A-Z.]{2,4}$/)
    // Its body-stop test: puckbody's jsl a2touchpuck's return address (the jsl + 3) in Params, the one jsl to
    // a2touchpuck returning there.
    const bodies = [...hex.matchAll(/(?:ad....c90800|22......eaea)100aa5..290f00f0034c....(22(......))/g)].filter((m) => m.index % 2 === 0)
    expect(bodies).toHaveLength(1)
    const jslAt = (bodies[0].index + bodies[0][0].length - 8) / 2
    const body = ((jslAt % 0x8000) + 0x8000 + 3) & 0xffff
    expect(on.bytes[off(base) + SNES_SHOTMAP_PARAMS + 24] | (on.bytes[off(base) + SNES_SHOTMAP_PARAMS + 25] << 8)).toBe(body)
    const callers = [...hex.matchAll(new RegExp(bodies[0][1], 'g'))].filter((m) => m.index % 2 === 0).map((m) => ((m.index / 2) % 0x8000) + 0x8000 + 3)
    expect(callers.filter((at) => (at & 0xffff) === body)).toHaveLength(1)
    // NOSE4Web's first version (15 December 2026): recognised as an earlier version, and replaced when asked, or
    // when the hacks are next applied, or taken out.
    const old = on.bytes.slice()
    const v1 = (shift ? SHOTMAP65816_SA1_V1 : SHOTMAP65816_V1).slice()
    for (const w of SNES_SHOTMAP_WORDS_V1) {
      const v = (v1[w] | (v1[w + 1] << 8)) + (base & 0xffff) - 0x8000
      v1.set([v & 0xff, (v >> 8) & 0xff], w)
    }
    for (const b of SNES_SHOTMAP_BANKS_V1) v1[b] = base >> 16
    old.set(v1.subarray(0x38), off(base) + 0x38)
    const oldProject = { ...on, bytes: old }
    const oldState = detectSnesHacks(old)
    expect([oldState.choices.shotMap, oldState.vaultVersions?.includes('shotMap'), oldState.unknown]).toEqual([true, true, before.unknown])
    expect(detectSnesHacks(on.bytes).vaultVersions ?? []).not.toContain('shotMap')
    expect(Buffer.compare(applySnesHacks(oldProject, { shotMap: true }, true).bytes, on.bytes)).toBe(0)
    expect(Buffer.compare(applySnesHacks(oldProject, {}).bytes, on.bytes)).toBe(0)
    expect(Buffer.compare(applySnesHacks(oldProject, { shotMap: false }).bytes, applySnesHacks(on, { shotMap: false }).bytes)).toBe(0)
    // With the QR code, both orders: QR Code after Shot Map; out again, either first.
    // (Not where the QR code has no room by itself: nhl94_2026_classic.sfc, 2 MB with no 26 KB run in a bank.)
    const qrFirst = (() => {
      try {
        return applySnesHacks(rom, { boxScoreQr: true })
      } catch {
        return null
      }
    })()
    if (!before.notOffered?.boxScoreQr && !before.unknown.includes('boxScoreQr') && qrFirst) {
      const both = applySnesHacks(on, { boxScoreQr: true })
      const other = applySnesHacks(qrFirst, { shotMap: true })
      expect(Buffer.compare(other.bytes, both.bytes)).toBe(0)
      const bothState = detectSnesHacks(both.bytes)
      expect([bothState.choices.shotMap, bothState.choices.boxScoreQr]).toEqual([true, true])
      expect(snesMenuLists(both.bytes)![2].texts.slice(-2)).toEqual(['Shot Map', 'QR Code'])
      const qrOnly = applySnesHacks(both, { shotMap: false })
      expect(detectSnesHacks(qrOnly.bytes).choices.boxScoreQr).toBe(true)
      expect(snesMenuLists(qrOnly.bytes)![2].texts.slice(-2)).toEqual([lists[2].texts.at(-1), 'QR Code'])
      const mapOnly = applySnesHacks(both, { boxScoreQr: false })
      expect(Buffer.compare(mapOnly.bytes, on.bytes)).toBe(0)
      const none = applySnesHacks(qrOnly, { boxScoreQr: false })
      const was = rom.bytes.slice()
      if (none.bytes.length > was.length) was[0x7fd7] = none.bytes[0x7fd7]
      expect(Buffer.compare(none.bytes.subarray(0, was.length), was)).toBe(0)
    }
    // With the other hacks at doshot and ChkShotStat (stick shots, blocked shots), either first.
    const near = (['stickShots', 'blockedShots'] as const).filter((h) => !before.unknown.includes(h) && !before.notOffered?.[h] && !before.choices[h])
    if (near.length) {
      const extra = Object.fromEntries(near.map((h) => [h, true]))
      const a = applySnesHacks(on, extra)
      const b = applySnesHacks(applySnesHacks(rom, extra), { shotMap: true })
      for (const r of [a, b]) {
        const state = detectSnesHacks(r.bytes)
        expect([state.choices.shotMap, ...near.map((h) => state.choices[h])]).toEqual([true, ...near.map(() => true)])
        expect(state.unknown).toEqual(before.unknown)
      }
      const back = applySnesHacks(a, { shotMap: false })
      expect(detectSnesHacks(back.bytes).choices.shotMap).toBe(false)
      expect(near.map((h) => detectSnesHacks(back.bytes).choices[h])).toEqual(near.map(() => true))
    }
    // Out: as it was, but for any growth.
    const out = applySnesHacks(on, { shotMap: false })
    expect(detectSnesHacks(out.bytes).choices.shotMap).toBe(false)
    const was = rom.bytes.slice()
    if (out.bytes.length > was.length) was[0x7fd7] = out.bytes[0x7fd7]
    expect(Buffer.compare(out.bytes.subarray(0, was.length), was)).toBe(0)
    expect(out.bytes.subarray(rom.bytes.length).every((b) => b === 0xff)).toBe(true)
  }, 120000)
})
