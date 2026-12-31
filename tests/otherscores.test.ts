import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { readU16LE } from '../src/core/bytes'
import { compareProjects } from '../src/core/compare'
import { menuTeamsOf } from '../src/core/menuteams'
import { otherGames } from '../src/core/otherscores'
import { openProjectFile, saveProjectFile } from '../src/core/projectfile'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { findCodeAll } from '../src/core/snes'
import { expectSameBytes } from './samebytes'

// The other scores of regular games from the league's teams only (otherscores.ts).

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { snesRoms?: string[]; otherRoms?: string[]; league30Rom?: string } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const there = (names: (string | undefined)[]) => [...new Set(names)].filter((name): name is string => !!name && existsSync(path(name)))
const GENESIS = there(['nhl94.bin', local.league30Rom, ...(local.otherRoms ?? [])]).filter((name) => !/EVO/.test(name))
const SNES = there(['NHL94.smc', ...(local.snesRoms ?? [])])
// The ROMs every number of teams is tried on: both originals, a 30-team league's and a rebuilt SNES one. The rest have two.
const EVERY_NUMBER = ['nhl94.bin', 'NHL94.smc', local.league30Rom, 'nhl94_2026.sfc']
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const withTeams = (project: RomProject, offered: number, otherScores?: boolean): RomProject => {
  const menuTeams = menuTeamsOf(offered, project.settings.menuTeams)
  return { ...project, settings: { ...project.settings, menuTeams: otherScores === undefined ? menuTeams : { ...menuTeams, otherScores } } }
}

describe.skipIf(GENESIS.length + SNES.length === 0)('other scores from the teams in the menu only', () => {
  for (const name of [...GENESIS, ...SNES]) {
    it(`${name}: goes in with the number, changes with it and comes out`, () => {
      const project = open(name)
      expect(project.settings.menuTeams).toBeDefined()
      expect(otherGames(project.bytes, project.game)).toBe(8)
      for (const [teams, games] of EVERY_NUMBER.includes(name) ? [[4, 1], [8, 3], [10, 4], [14, 6], [17, 7]] : [[4, 1], [10, 4]]) {
        // A number the ROM has already is not a change: its box is ticked.
        const built = openRom(buildRom(withTeams(project, teams, true)))
        expect(built.settings.menuTeams).toEqual({ offered: teams, otherScores: true })
        expect(otherGames(built.bytes, built.game)).toBe(games)
        const next = openRom(buildRom(withTeams(built, teams === 4 ? 12 : 4)))
        expect(otherGames(next.bytes, next.game)).toBe(teams === 4 ? 5 : 1)
        // Off again, and with enough teams: the game's own code.
        const off = openRom(buildRom(withTeams(built, teams, false)))
        expect(off.settings.menuTeams).toEqual({ offered: teams, otherScores: false })
        expect(otherGames(off.bytes, off.game)).toBe(8)
        expect(otherGames(openRom(buildRom(withTeams(built, 18))).bytes, built.game)).toBe(8)
      }
    })
  }

  it.skipIf(GENESIS.length === 0)('is in Compare ROMs and a project file, and the ROM as it was where nothing changes', () => {
    const project = open(GENESIS[0])
    const ten = openRom(buildRom(withTeams(project, 10)))
    const off = withTeams(ten, 10, false)
    expect(compareProjects(ten, off).find((section) => section.heading === 'Main menu')?.changes).toEqual(["Other scores from the menu's teams only: on to off."])
    expect(openProjectFile(ten, saveProjectFile(off, ten, 'Test')).project.settings.menuTeams).toEqual({ offered: 10, otherScores: false })
    expectSameBytes(buildRom(openRom(buildRom(off))), buildRom(off))
    // Back to all its teams, the ROM is as it was.
    expectSameBytes(buildRom(withTeams(ten, 28)), buildRom(project))
  })
})

// Where randomd0 is in each ROM run, found once.
const randomAt = new WeakMap<Uint8Array, number>()
// Just enough of the 65816 (16-bit throughout) to run the SNES game's InitializeGameStructures and GetShifter.
function runSnes(rom: Uint8Array, start: number, ram: Map<number, number>, random: () => number) {
  const bankOf = (at: number) => 0x80 | (at >> 15)
  let pc = start
  let [a, x, y, c, nz] = [0, 0, 0, 0, 0]
  const stack: number[] = []
  const get = (at: number) => ram.get(at) ?? 0
  const put = (at: number, value: number) => ram.set(at, value & 0xffff)
  const set = (value: number) => (nz = value & 0xffff)
  const compare = (left: number, right: number) => {
    c = left >= right ? 1 : 0
    set(left - right)
  }
  // Bank $7E's and $40's low 8 KB are what direct and absolute addresses read.
  const long = (at: number) => rom[at] | (rom[at + 1] << 8)
  const randomd0 = randomAt.get(rom) ?? findCodeAll(rom, 'a9(....)85..22(....)..20....ad....c90000d0')[0].groups[1]
  randomAt.set(rom, randomd0)
  for (let steps = 0; steps < 200000; steps++) {
    const op = rom[pc]
    const b = rom[pc + 1]
    const w = readU16LE(rom, pc + 1)
    const branch = (taken: boolean) => (pc += 2 + (taken ? (b << 24) >> 24 : 0))
    switch (op) {
      case 0xa9: set((a = w)); pc += 3; break
      case 0xa5: set((a = get(b))); pc += 2; break
      case 0xb5: set((a = get(b + x))); pc += 2; break
      case 0xad: set((a = get(w))); pc += 3; break
      case 0xaf: set((a = get(long(pc + 1)))); pc += 4; break
      case 0x85: put(b, a); pc += 2; break
      case 0x95: put(b + x, a); pc += 2; break
      case 0x8d: put(w, a); pc += 3; break
      case 0x8f: put(long(pc + 1), a); pc += 4; break
      case 0x9f: put(long(pc + 1) + x, a); pc += 4; break
      case 0x64: put(b, 0); pc += 2; break
      case 0x9c: put(w, 0); pc += 3; break
      case 0xee: put(w, get(w) + 1); set(get(w)); pc += 3; break
      case 0xc6: put(b, get(b) - 1); set(get(b)); pc += 2; break
      case 0x46: c = get(b) & 1; put(b, get(b) >> 1); set(get(b)); pc += 2; break
      case 0x2c: nz = a & get(w) ? 1 : 0; pc += 3; break
      case 0x0d: set((a |= get(w))); pc += 3; break
      case 0x29: set((a &= w)); pc += 3; break
      case 0x38: c = 1; pc += 1; break
      case 0x18: c = 0; pc += 1; break
      case 0xe9: case 0xe5: case 0x65: {
        const value = op === 0xe9 ? w : get(b)
        const sum = a + (op === 0x65 ? value : value ^ 0xffff) + c
        c = sum > 0xffff ? 1 : 0
        set((a = sum & 0xffff))
        pc += op === 0xe9 ? 3 : 2
        break
      }
      case 0xc9: compare(a, w); pc += 3; break
      case 0xc5: compare(a, get(b)); pc += 2; break
      case 0xc0: compare(y, w); pc += 3; break
      case 0xe0: compare(x, w); pc += 3; break
      case 0x0a: c = a >> 15; set((a = (a << 1) & 0xffff)); pc += 1; break
      case 0x4a: c = a & 1; set((a >>= 1)); pc += 1; break
      case 0x3a: set((a = (a - 1) & 0xffff)); pc += 1; break
      case 0xa8: set((y = a)); pc += 1; break
      case 0x88: set((y = (y - 1) & 0xffff)); pc += 1; break
      case 0xa2: set((x = w)); pc += 3; break
      case 0xe8: set((x = (x + 1) & 0xffff)); pc += 1; break
      case 0xda: stack.push(x); pc += 1; break
      case 0xfa: set((x = stack.pop()!)); pc += 1; break
      case 0xd0: branch(nz !== 0); break
      case 0xf0: branch(nz === 0); break
      case 0x30: branch(nz >= 0x8000); break
      case 0x10: branch(nz < 0x8000); break
      case 0x90: branch(c === 0); break
      case 0xb0: branch(c === 1); break
      case 0x80: branch(true); break
      case 0x20: stack.push(pc + 3); pc = (pc & ~0x7fff) | (w & 0x7fff); break
      case 0x60: pc = stack.pop()!; break
      case 0x5c: expect(rom[pc + 3]).toBe(bankOf((rom[pc + 3] & 0x7f) << 15)); pc = ((rom[pc + 3] & 0x7f) << 15) | (w & 0x7fff); break
      case 0x22: expect(w).toBe(randomd0); set((a = random() % get(0xa5))); put(0xa5, a); pc += 4; break
      case 0x6b: expect(stack).toEqual([]); return { a, y }
      default: throw new Error(`op ${op.toString(16)} at ${pc.toString(16)}`)
    }
  }
  throw new Error('never ends')
}

describe.skipIf(SNES.length === 0)('the SNES code, run', () => {
  for (const name of SNES) {
    it(name, () => {
      const project = open(name)
      const find = (rom: Uint8Array) => {
        const init = findCodeAll(rom, 'a9ffff8f(....)..64b164b3ad(....)85a520')[0]
        const shifter = [...findCodeAll(rom, 'a9f0ff85ada9100085a9af(....)'), ...findCodeAll(rom, 'af(....)..a8a91000883003')][0]
        const mode = findCodeAll(rom, 'af(....)..d0034c....c90400d0034c....22')[0].groups[0]
        return { init: init.at, home: init.groups[1], gst1: readU16LE(rom, init.at + 36), gst2: readU16LE(rom, init.at + 45), shifter: shifter.at, round: shifter.groups[0], mode }
      }
      let seed = 7
      const random = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8)
      const shifted = (rom: Uint8Array, p: ReturnType<typeof find>, round: number, mode: number) => {
        const ram = new Map([[p.round, round], [p.mode, mode]])
        const { a, y } = runSnes(rom, p.shifter, ram, random)
        return { last: ram.get(0xa9), bit: ram.get(0xad), a, y }
      }
      // Without the copier header some files start with.
      const build = (made: RomProject) => openRom(buildRom(made)).bytes
      const original = build(withTeams(project, 18))
      const originalPlaces = find(original)
      for (const teams of [4, 5, 8, 10, 17, 18]) {
        const rom = build(withTeams(project, teams, teams < 18 ? true : undefined))
        const games = Math.floor((teams - 2) / 2)
        const p = find(rom)
        for (let run = 0; run < 40; run++) {
          const [home, away] = [run % teams, (run * 3 + 1) % teams]
          const ram = new Map([[p.home, home], [p.home + 2, away]])
          runSnes(rom, p.init, ram, random)
          const picked = Array.from({ length: 8 }, (_, g) => [ram.get(p.gst1 + g * 2), ram.get(p.gst2 + g * 2)])
          expect(picked.slice(games).flat().every((team) => team === undefined)).toBe(true)
          const others = picked.slice(0, games).flat() as number[]
          expect(others.every((team) => team >= 0 && team < teams && team !== home && team !== away)).toBe(true)
          expect(new Set(others).size).toBe(games * 2)
        }
        // Rounds 1 to 4 and after the last, in each play mode: the playoffs (1 to 3) as the original.
        for (let round = 0; round <= 4; round++) {
          for (let mode = 0; mode <= 4; mode++) {
            const was = shifted(original, originalPlaces, round, mode)
            const now = shifted(rom, p, round, mode)
            expect(was.last).toBe(((8 >> round) - 1) & 0xffff)
            const capped = mode === 0 || mode === 4 ? Math.min(8 >> round, games) - 1 : (8 >> round) - 1
            expect([now.last, now.bit, now.y]).toEqual([capped & 0xffff, was.bit, was.y])
          }
        }
      }
    })
  }
})
