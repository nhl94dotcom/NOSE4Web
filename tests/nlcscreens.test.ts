import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, NLC_ROSTER_LAST_CODE, NO_HACKS, type HackChoices } from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'
import { M68k } from './m68k'

// NLC in Edit Lines and in Team Roster (77's request, 2026-12-29), over the game's own two screens.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const STACK = 0xffeff0
const none = () => {}
// The team structures, as the game's movea.w loads them.
const [HOME, AWAY] = [0xffffc6ce, 0xffffc6ce + 0x364]
const [OPTLINE, TEST_LIST] = [0xffd058, 0xffd5b8]
const RIGHT = 8
const LEFT = 4
const DOWN = 2
const UP = 1
const C = 0x20
const START = 0x80
class Left extends Error {}

const u16 = (rom: Uint8Array, at: number) => rom[at] * 256 + rom[at + 1]
const u32 = (rom: Uint8Array, at: number) => u16(rom, at) * 65536 + u16(rom, at + 2)
// Where a bsr.w at a place goes, and a jsr's.
const bsr = (rom: Uint8Array, at: number) => at + 2 + ((u16(rom, at + 2) << 16) >> 16)
const line = (cpu: M68k, at: number) => Array.from({ length: 6 }, (_, i) => cpu.read(at + i, 1))
const teamLine = (cpu: M68k, team: number, n: number) => {
  const data = cpu.read(team + 0x1e, 4)
  return line(cpu, data + cpu.read(data + 6, 2) + 8 * n)
}

// Both teams set up as a game does: setteams' InitTeamStructure for each, with a line changes setting.
function game(rom: Uint8Array, lineChanges: number, stubs: Record<number, (cpu: M68k) => void> = {}) {
  const cpu = new M68k(rom, { 0x8d4e: none, ...stubs }) // GetNameandAttrib
  cpu.io = none
  cpu.ioRead = () => 0
  // SetupStart makes Auto On before the lines are copied.
  cpu.write(OPTLINE, 2, lineChanges === 2 ? 0 : lineChanges)
  for (const [team, n] of [[HOME, 3], [AWAY, 17]]) {
    cpu.a[7] = STACK
    cpu.a[2] = team
    cpu.d[0] = n
    cpu.call(0x171be, 1e5)
  }
  return cpu
}

// Edit Lines on a team with some buttons pressed: after each, the cursor and what the screen last drew (line, x, players).
function editLines(rom: Uint8Array, lineChanges: number, team: number, presses: number[]) {
  const seen: { cursor: number; drawn: { name: string; x: number; y: number; players: number[] }[] }[] = []
  let drawn: (typeof seen)[number]['drawn'] = []
  let next = 0
  const cpu = game(rom, lineChanges, {
    [bsr(rom, 0x82e4)]: none, // SetupScreen
    [bsr(rom, 0x831a)]: none, // DrawTeamScreen
    0x80ba: none, // MenuWaitVblank
    [bsr(rom, 0x8326)]: none, // getpzjoy
    // LineEditorExit
    [bsr(rom, 0x8334)]: () => {
      throw new Left()
    },
    0x11318: (c) => {
      seen.push({ cursor: c.read(TEST_LIST, 2), drawn: [...drawn] })
      drawn = []
      if (next === presses.length) c.d[1] = START
      else c.d[1] = presses[next]
      next++
    },
  })
  const [nameAt, playerAt] = [0x861a, 0x8660]
  cpu.trace = (pc) => {
    if (pc === nameAt) {
      let at = cpu.a[1]
      for (let i = 0; i < cpu.d[0]; i++) at += cpu.read(at, 2)
      drawn.push({ name: String.fromCharCode(...[2, 3, 4].map((k) => cpu.read(at + k, 1))), x: cpu.read(0xffb028, 2), y: cpu.read(0xffb02a, 2), players: [] })
    } else if (pc === playerAt) drawn[drawn.length - 1].players.push(((cpu.d[0] << 16) >> 16) + 1)
  }
  cpu.a[7] = STACK
  cpu.a[2] = team
  try {
    cpu.call(0x82da, 5e6)
  } catch (error) {
    if (!(error instanceof Left)) throw error
  }
  return { cpu, seen }
}

// Team Roster's pages as the game draws them: the title, and each row's position and player.
function rosterPage(cpu: M68k, team: number, page: number) {
  const rows: number[] = []
  let title = ''
  cpu.trace = (pc) => {
    if (pc === 0x8bc4) title = String.fromCharCode(...Array.from({ length: 16 }, (_, k) => cpu.read(cpu.a[1] + 2 + k, 1)))
    if (pc === 0x8ca0) rows.push(((cpu.d[0] << 16) >> 16) + 1)
  }
  cpu.write(0xffd5b2, 2, page)
  cpu.a[7] = STACK
  cpu.a[2] = team
  cpu.call(0x8ba6, 5e6)
  expect(cpu.a[7]).toBe(STACK)
  expect(cpu.a[2]).toBe(team)
  return { title, rows }
}

const on = (choices: Partial<HackChoices>, name = 'nhl94.bin') => applyHacks(open(name), { ...detectHacks(open(name).bytes).choices, ...choices }).bytes

describe.skipIf(!existsSync(path('nhl94.bin')))('NLC in Edit Lines and Team Roster', () => {
  it('go in, are recognised, and come out byte for byte, in any order', () => {
    const before = open('nhl94.bin')
    const wants: Partial<HackChoices>[] = [
      { nlcRoster: true },
      { nlcDefault: true, nlcEdit: true },
      { nlcDefault: true, nlcEdit: true, nlcRoster: true, offPlaysSc1: true, lineNames: 'L1|L2|L3|P1|P2|K1|K2|Def' },
    ]
    for (const want of wants) {
      const rom = applyHacks(before, { ...NO_HACKS, ...want })
      const state = detectHacks(rom.bytes)
      expect(state.unknown).toEqual([])
      expect(state.choices).toEqual({ ...NO_HACKS, ...want })
      expect(Buffer.compare(applyHacks({ ...before, bytes: rom.bytes }, { ...NO_HACKS, ...want }).bytes, rom.bytes)).toBe(0)
      expect(Buffer.compare(applyHacks({ ...before, bytes: rom.bytes }, NO_HACKS).bytes, before.bytes)).toBe(0)
    }
    // Edit Lines needs the NLC line when no line is chosen: alone it stays out, and goes when that does.
    expect(Buffer.compare(applyHacks(before, { ...NO_HACKS, nlcEdit: true }).bytes, before.bytes)).toBe(0)
    const both = on({ nlcDefault: true, nlcEdit: true, nlcRoster: true })
    const roster = applyHacks({ ...before, bytes: both }, { ...NO_HACKS, nlcEdit: true, nlcRoster: true }).bytes
    expect(Buffer.compare(roster, on({ nlcRoster: true }))).toBe(0)
  })

  it('Edit Lines draws NLC to the left of PP1 and PP2, and the cursor goes there', () => {
    const rom = on({ nlcDefault: true, nlcEdit: true })
    for (const team of [HOME, AWAY]) {
      const { cpu, seen } = editLines(rom, 0, team, [DOWN, DOWN, DOWN, DOWN, DOWN, DOWN, UP, UP, DOWN, RIGHT, RIGHT, RIGHT, LEFT, LEFT, LEFT, LEFT])
      expect(seen.map((s) => s.cursor)).toEqual([1, 2, 3, 4, 5, 57, 58, 57, 5, 57, 25, 33, 41, 33, 25, 57, 17])
      const page = seen[5].drawn
      expect(page.map((l) => [l.name, l.x, l.y])).toEqual([['NLC', 4, 12], ['PP2', 28, 12], ['PP1', 16, 12]])
      expect(page[0].players).toEqual(teamLine(cpu, team, 0).slice(1))
      expect(page[1].players).toEqual(teamLine(cpu, team, 5).slice(1))
      expect(page[2].players).toEqual(teamLine(cpu, team, 4).slice(1))
      expect(seen[0].drawn.map((l) => [l.name, l.x])).toEqual([['Chk', 28], ['Sc2', 16], ['Sc1', 4]])
      expect(seen[12].drawn.map((l) => [l.name, l.x, l.players.length])).toEqual([['PK2', 16, 4], ['PK1', 4, 4]])
    }
  })

  it('every move in Edit Lines stays on a place that is drawn, and comes back', () => {
    const rom = on({ nlcDefault: true, nlcEdit: true })
    const base = u32(rom, 0x8380)
    const cpu = new M68k(rom)
    const move = (from: number, step: number) => {
      cpu.write(TEST_LIST, 2, from)
      cpu.d[0] = (from + step) & 0xffff
      cpu.a[7] = STACK
      cpu.call(base, 1000)
      expect(cpu.a[7]).toBe(STACK)
      return cpu.read(TEST_LIST, 2)
    }
    const places = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((n) => Array.from({ length: n === 5 || n === 6 ? 4 : 5 }, (_, k) => 8 * n + k + 1))
    for (const from of places) for (const step of [1, -1, 8, -8]) expect(places, `${from} ${step}`).toContain(move(from, step))
    // Right goes through all eight lines in order, left back.
    const lines = [0, 8, 16, 56, 24, 32, 40, 48]
    lines.slice(1).forEach((to, i) => {
      expect(move(lines[i] + 2, 8)).toBe(to + 2)
      expect(move(to + 2, -8)).toBe(lines[i] + 2)
    })
    expect([move(2, -8), move(50, 8), move(1, -1), move(44, 1), move(52, 1)]).toEqual([2, 50, 1, 44, 52])
    // Down and up keep to the column; the penalty kill has no RW.
    expect([move(5, 1), move(13, 1), move(21, 1), move(61, 1), move(29, 1), move(37, 1)]).toEqual([57, 25, 33, 41, 41, 49])
    expect([move(57, -1), move(25, -1), move(33, -1), move(41, -1), move(49, -1)]).toEqual([5, 13, 21, 29, 37])
    expect([move(37, 8), move(29, 8)]).toEqual([44, 37])
  })

  it('a player put in NLC plays there, in Team Roster too, and Set Original lines puts it back', () => {
    const rom = on({ nlcDefault: true, nlcEdit: true, nlcRoster: true })
    for (const [team, other] of [[HOME, AWAY], [AWAY, HOME]]) {
      const cpu = game(rom, 0)
      const lines = line(cpu, team + 0x16a)
      const was = teamLine(cpu, team, 0)
      const run = (at: number, a2: number, d0 = 0, d2 = 0) => {
        cpu.a[7] = STACK
        cpu.a[2] = a2
        cpu.d[0] = d0
        cpu.d[2] = d2
        cpu.call(at, 1e5)
      }
      const put = (player: number, place: number) => run(0x8898, team, player, 56 + place)
      // The line SetPlList (its hook at $1584C) and the energy bar (getlinee's, line 7) take for a team on NLC.
      const plays = (a2: number) => {
        cpu.write(a2 + 0x16, 2, 0)
        cpu.write(a2 + 0x30, 1, 0x20)
        run(u32(rom, 0x1584e), a2)
        const list = line(cpu, cpu.a[1])
        run(u32(rom, 0x12eba), a2, 7)
        expect(line(cpu, cpu.a[1])).toEqual(list)
        return list
      }
      expect(plays(team)).toEqual(was)
      const spare = Array.from({ length: 20 }, (_, i) => i + 4).find((n) => !was.includes(n))!
      put(spare, 3)
      const edited = was.map((n, i) => (i === 3 ? spare : n))
      expect(plays(team)).toEqual(edited)
      expect(plays(other)).toEqual(teamLine(cpu, other, 0))
      expect(rosterPage(cpu, team, 4).rows).toEqual(edited.slice(1))
      // Someone already on the line changes places.
      put(edited[5], 4)
      expect(plays(team)).toEqual([edited[0], edited[1], edited[2], edited[3], edited[5], edited[4]])
      expect(line(cpu, team + 0x16a)).toEqual(lines)
      run(0x171ce, team)
      expect(plays(team)).toEqual(was)
    }
  })

  // Match Viewer, 2026-12-29: from the second period on NLC had the last highlight's teams' places.
  it("keeps both teams' NLC through another game's highlight, as the game keeps their other lines", () => {
    const rom = on({ nlcDefault: true, nlcEdit: true, nlcRoster: true })
    for (const setting of [0, 1, 2]) {
      const cpu = game(rom, setting)
      const run = (at: number) => {
        cpu.a[7] = STACK
        cpu.call(at, 1e6)
        expect(cpu.a[7]).toBe(STACK)
      }
      cpu.write(0xffc330, 2, 3)
      cpu.write(0xffc332, 2, 17)
      // An edit in each team's NLC line.
      cpu.write(0xfff843, 1, 21)
      cpu.write(0xfff84c, 1, 22)
      const lines = () => [HOME, AWAY].flatMap((team, i) => [line(cpu, 0xfff840 + 8 * i), ...Array.from({ length: 7 }, (_, n) => line(cpu, team + 0x16a + 8 * n))])
      const before = lines()
      // StartHL2: the state kept (.sv), the highlight's teams, their setup, and the state put back (.lo).
      run(0x13848)
      cpu.write(0xffc330, 2, 8)
      cpu.write(0xffc332, 2, 11)
      expect(u16(rom, 0x135d2)).toBe(0x4eb9)
      run(u32(rom, 0x135d4))
      expect(line(cpu, HOME + 0x172)).toEqual(teamLine(cpu, HOME, 2))
      expect(line(cpu, HOME + 0x172)).not.toEqual(before[2])
      expect([line(cpu, 0xfff840), line(cpu, 0xfff848)]).toEqual([before[0], before[8]])
      run(0x13862)
      expect(lines()).toEqual(before)
    }
  })

  it('Team Roster has the NLC page before Power Play 1, and the others as before', () => {
    const plain = open('nhl94.bin').bytes
    const rom = on({ nlcRoster: true })
    for (const team of [HOME, AWAY]) {
      const [a, b] = [game(plain, 0), game(rom, 0)]
      for (let page = 0; page < 8; page++) expect(rosterPage(b, team, page < 4 ? page : page + 1)).toEqual(rosterPage(a, team, page))
      expect(rosterPage(b, team, 4)).toEqual({ title: '{No Line Change}', rows: teamLine(b, team, 0).slice(1) })
    }
    // It opens on the line the team is on, NLC too (flag 5, on line 0 only).
    const opens = (bytes: Uint8Array, tmline: number, flags: number) => {
      const cpu = game(bytes, 0)
      cpu.write(HOME + 0x16, 2, tmline)
      cpu.write(HOME + 0x30, 1, flags)
      cpu.a[2] = HOME
      cpu.a[7] = STACK
      cpu.call(u32(bytes, 0x89b6), 100)
      expect(cpu.a[7]).toBe(STACK)
      return cpu.d[0]
    }
    expect(u16(rom, 0x89b4)).toBe(0x4eb9)
    expect([0, 1, 2, 3, 4, 5, 6].map((n) => opens(rom, n, 0))).toEqual([1, 2, 3, 5, 6, 7, 8])
    expect([0, 1, 3].map((n) => opens(rom, n, 0x20))).toEqual([4, 2, 5])
    // The scroll goes on past the original's last page, and stops at the new one's.
    const cpu = game(rom, 0)
    const scroll = (from: number, by: number) => {
      cpu.write(0xffd5ae, 2, from)
      cpu.write(0xffd5b0, 2, by)
      cpu.a[7] = STACK
      cpu.a[2] = HOME
      cpu.call(0x8b04, 5e6)
      return [cpu.read(0xffd5ae, 2), cpu.read(0xffd5b0, 2), cpu.read(0xffd5b2, 2)]
    }
    expect(scroll(0x380, 2)).toEqual([0x382, 2, 8])
    expect(scroll(0x3fe, 2)[0]).toBe(0x400)
    expect(scroll(0x400, 2).slice(0, 2)).toEqual([0x400, 0])
  })

  it("the NLC page's title is the league's, centred", () => {
    const before = open('nhl94.bin')
    for (const [title, shown] of [
      ['NLC', '{     NLC      }'],
      ['Even Strength', '{Even Strength }'],
      ['A', '{      A       }'],
      ['Our 5-on-5 men', '{Our 5-on-5 men}'],
    ]) {
      const rom = on({ nlcDefault: true, nlcEdit: true, nlcRoster: true, nlcRosterTitle: title })
      expect(rosterPage(game(rom, 0), HOME, 4).title).toBe(shown)
      expect(detectHacks(rom)).toMatchObject({ unknown: [], choices: { nlcEdit: true, nlcRoster: true, nlcRosterTitle: title } })
      expect(Buffer.compare(applyHacks({ ...before, bytes: rom }, NO_HACKS).bytes, before.bytes)).toBe(0)
    }
    for (const title of ['', '   ', 'No Line Changes', 'Line #4']) expect(() => on({ nlcRoster: true, nlcRosterTitle: title })).toThrow('1 to 14 letters')
  })

  it('a ROM with the first version, NLC last, is recognised, brought up to date, and can have it taken out', () => {
    const before = open('nhl94.bin')
    for (const others of [{}, { nlcDefault: true, nlcEdit: true }]) {
      // As it went in: its code in the room the current one has, its three hooks, the limit and PK2's arrow.
      const now = on({ nlcRoster: true, ...others })
      const old = now.slice()
      const base = u32(now, 0x8bbc)
      const jmp = now.slice(base + 0x5a, base + 0x64)
      old.fill(0xff, base, base + 118)
      old.set(NLC_ROSTER_LAST_CODE, base)
      old.set(before.bytes.subarray(0x89b4, 0x89ba), 0x89b4)
      for (const [at, entry] of [[0x8c66, 0x18], [0x8c78, 0x32]]) old.set([0x4e, 0xb9, 0, (base + entry) >> 16, ((base + entry) >> 8) & 255, (base + entry) & 255], at)
      old[0x8d4d] = 0x7d
      const get = NLC_ROSTER_LAST_CODE.findIndex((_, i) => u32(NLC_ROSTER_LAST_CODE, i) === 0x226a001e)
      old.set(jmp, base + get)
      expect(rosterPage(game(old, 0), HOME, 8).title).toBe('{No Line Changes')
      expect(detectHacks(old)).toEqual(detectHacks(now))
      const wanted = { ...NO_HACKS, nlcRoster: true, ...others }
      expect(Buffer.compare(applyHacks({ ...before, bytes: old }, wanted).bytes, now)).toBe(0)
      expect(Buffer.compare(applyHacks({ ...before, bytes: old }, NO_HACKS).bytes, before.bytes)).toBe(0)
    }
  })

  it('works from the first game with line changes On, Off or Auto', () => {
    const rom = on({ nlcDefault: true, nlcEdit: true, nlcRoster: true, offPlaysSc1: true })
    for (const setting of [0, 1, 2]) {
      const cpu = game(rom, setting)
      for (const [team, at] of [[HOME, 0xfff840], [AWAY, 0xfff848]]) {
        expect(line(cpu, at)).toEqual(teamLine(cpu, team, 0))
        expect(line(cpu, team + 0x16a)).toEqual(teamLine(cpu, team, 1))
        expect(line(cpu, team + 0x172)).toEqual(teamLine(cpu, team, 2))
        expect(rosterPage(cpu, team, 4).rows).toEqual(teamLine(cpu, team, 0).slice(1))
      }
    }
    // With Off, Edit Lines keeps to its one line.
    const { seen } = editLines(rom, 1, HOME, [DOWN, RIGHT, DOWN, DOWN, DOWN, DOWN, UP])
    expect(seen.map((s) => s.cursor)).toEqual([1, 2, 2, 3, 4, 5, 5, 4])
    expect(seen[0].drawn.map((l) => l.name)).toEqual(['Sc1'])
  })

  it('picks a player for NLC on the screen itself', () => {
    const rom = on({ nlcDefault: true, nlcEdit: true, anyPosition: true })
    // Left wing of NLC, two down in the list, C, then back in Edit Lines.
    const { cpu, seen } = editLines(rom, 0, HOME, [RIGHT, RIGHT, RIGHT, DOWN, DOWN, C, DOWN, C])
    expect(seen[seen.length - 1].cursor).toBe(59)
    const [was, now] = [teamLine(cpu, HOME, 0), line(cpu, 0xfff840)]
    expect(now[3]).not.toBe(was[3])
    const last = seen[seen.length - 1].drawn.find((l) => l.name === 'NLC')!
    expect(last.players).toEqual(now.slice(1))
  })
})

describe.skipIf(!existsSync(path('2on2_update.bin')))('NLC screens with fewer skaters', () => {
  it('the cursor and the pages keep to the places the ROM plays', () => {
    const rom = on({ nlcDefault: true, nlcEdit: true, nlcRoster: true }, '2on2_update.bin')
    const state = detectHacks(rom)
    expect(state.choices).toMatchObject({ nlcDefault: true, nlcEdit: true, nlcRoster: true })
    const [first, count] = [u16(rom, 0x82f2), u16(rom, 0x879c) + 1]
    const { cpu, seen } = editLines(rom, 0, HOME, [RIGHT, RIGHT, RIGHT, DOWN, DOWN, DOWN, DOWN, UP])
    for (const { cursor } of seen) {
      expect(cursor & 7).toBeGreaterThanOrEqual(first)
      expect(cursor & 7).toBeLessThan(first + count)
    }
    expect(seen[3].cursor).toBe(56 + first)
    expect(rosterPage(cpu, HOME, 4).rows).toEqual(teamLine(cpu, HOME, 0).slice(first, first + count))
    // Out again: the ROM as its own hacks put in afresh make it.
    const before = open('2on2_update.bin')
    const own = detectHacks(before.bytes).choices
    expect(Buffer.compare(buildRom(applyHacks({ ...before, bytes: rom }, own)), buildRom(applyHacks(before, own)))).toBe(0)
  })
})
