import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { applyHacks, detectHacks, RECOMMENDED_FIXES, TEAM_RECORDS_CARDS, TEAM_RECORDS_CARDS_32, TEAM_RECORDS_CODE, teamRecordsOutdated } from '../src/core/hacks'
import { buildRom, openRom } from '../src/core/rom'
import { M68k, type Size } from './m68k'
import { expectSameBytes } from './samebytes'

// User Records for every team: the game's own save routines run with the save memory watched.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const read = (name: string) => new Uint8Array(readFileSync(path(name)))
const here = ['nhl94.bin', 'CDL_Season_12.bin', 'NHL 94 - 34 Team by slapshot67 v1.0.bin', 'NHL 94 - 34 Team by slapshot67 v1.1.bin', 'NHL 94 [h] 2025 AC v3.9 - 2026 02 25.bin'].filter((name) => existsSync(path(name)))
const STACK = 0xffeff0
const BUFFER = 0xffcf36
const TEAMS = 34

class Cart extends M68k {
  save = new Uint8Array(0x2000)
  outside = 0
  mapped = false
  private readonly big: boolean
  constructor(rom: Uint8Array, save?: Uint8Array) {
    super(rom, { 0x11340: (c) => (c.d[3] = 0), 0x80ba: () => {} })
    this.big = rom.length > 0x200000
    if (save) this.save = save.slice()
    this.io = () => {}
    this.ioRead = () => 0
  }
  override read(at: number, size: Size): number {
    at &= 0xffffff
    if (at < 0x200000 || at >= 0x204000 || (this.big && !this.mapped)) return super.read(at, size)
    let value = 0
    for (let i = 0; i < size; i++) value = value * 256 + ((at + i) & 1 ? this.save[(at + i - 0x200000) >> 1] : 0)
    return value
  }
  override write(at: number, size: Size, value: number): void {
    at &= 0xffffff
    if (at === 0xa130f1) this.mapped = (value & 1) === 1
    else if (at >= 0x200000 && at < 0x204000) {
      for (let i = 0; i < size; i++) if ((at + i) & 1) this.save[(at + i - 0x200000) >> 1] = (value >>> (8 * (size - 1 - i))) & 0xff
    } else if (at < 0xa00000) this.outside++
    else super.write(at, size, value)
  }
  run(at: number, d0 = 0, d1 = 0) {
    this.a[7] = STACK
    this.a[0] = BUFFER
    this.d[0] = d0
    this.d[1] = d1
    this.call(at, 5e6)
    expect(this.a[7]).toBe(STACK)
  }
  put(values: number[]) {
    values.forEach((value, i) => this.write(BUFFER + i, 1, value))
  }
  got(length: number) {
    return Array.from({ length }, (_, i) => this.read(BUFFER + i, 1))
  }
}
const PLAYER = { read: 0xf9b94, write: 0xf9bda }
const CROWD = { read: 0xf9be2, write: 0xf9c18 }
const player = (team: number, place: number) => [team + 1, place + 1, team ^ 0x55, 7]
const crowd = (team: number) => Array.from({ length: 16 }, (_, i) => (team * 16 + i + 3) & 0xff)
const on = (rom: Uint8Array) => applyHacks(openRom(rom), { ...detectHacks(openRom(rom).bytes).choices, teamRecords: true })

describe.skipIf(here.length === 0)('User Records for every team', () => {
  it.each(here)('%s: goes in, reads back and comes out again; not in the recommended fixes', (name) => {
    const project = openRom(read(name))
    const before = detectHacks(project.bytes)
    expect([before.choices.teamRecords, before.unknown.includes('teamRecords')]).toEqual([false, false])
    const added = on(read(name))
    const after = detectHacks(openRom(buildRom(added)).bytes)
    expect(after.choices).toEqual({ ...before.choices, teamRecords: true })
    expect(after.unknown).toEqual(before.unknown)
    // Any Apply can bring a league ROM's older hacks up to date, so against an Apply without it.
    expectSameBytes(buildRom(applyHacks(added, before.choices)), buildRom(applyHacks(project, before.choices)))
    expect(RECOMMENDED_FIXES.teamRecords ?? false).toBe(false)
    // Code changed by something else is left alone.
    const other = added.bytes.slice()
    other[0xfec65]++
    expect(detectHacks(other).unknown).toContain('teamRecords')
  })

  it.each(here)('%s: player records are shown on the cards with it, as in the original, and as they were without it', (name) => {
    const was = openRom(read(name)).bytes
    const added = on(read(name))
    // slapshot67's ROMs hide them in seven places, the 2025 Edition in nine.
    const hides = name.includes('slapshot67') ? { parts: TEAM_RECORDS_CARDS, mark: 'CARD' } : name.includes('2025 AC') ? { parts: TEAM_RECORDS_CARDS_32, mark: 'CRD9' } : null
    for (const part of hides?.parts ?? TEAM_RECORDS_CARDS_32) {
      const bytes = (rom: Uint8Array) => Array.from(rom.subarray(part.at, part.at + part.original.length))
      expect(bytes(was)).toEqual(Array.from(hides ? part.hidden : part.original))
      expect(bytes(added.bytes)).toEqual(Array.from(part.original))
      expect(bytes(applyHacks(added, { ...detectHacks(added.bytes).choices, teamRecords: false }).bytes)).toEqual(bytes(was))
    }
    expect(teamRecordsOutdated(added.bytes)).toBe(false)
    expectSameBytes(applyHacks(added, detectHacks(added.bytes).choices).bytes, added.bytes)
    // The version live on 2026-12-29 (on 2027-01-01 for the 2025 Edition) left them hidden: it reads as on, and any
    // Apply brings it up to date.
    if (hides) {
      const first = added.bytes.slice()
      for (const part of hides.parts) first.set(part.hidden, part.at)
      const code = ((first[0xf9bf2] << 24) | (first[0xf9bf3] << 16) | (first[0xf9bf4] << 8) | first[0xf9bf5]) + TEAM_RECORDS_CODE.length
      expect(String.fromCharCode(...first.subarray(code, code + 4))).toBe(hides.mark)
      first.fill(0xff, code, code + 4)
      expect([teamRecordsOutdated(first), detectHacks(first).choices.teamRecords]).toEqual([true, true])
      expectSameBytes(applyHacks({ ...added, bytes: first }, detectHacks(first).choices).bytes, added.bytes)
    }
  })

  it.each(here)('%s: every team keeps its own records, clear of the users, the names and the rest', (name) => {
    const cpu = new Cart(on(read(name)).bytes)
    // The users' records and names, and everything past the later teams' records, marked.
    for (let at = 0xd20; at < 0xe20; at++) cpu.save[at] = 0xa5
    for (let at = 0x10f0; at < 0x2000; at++) cpu.save[at] = 0x5a
    for (let team = 0; team < TEAMS; team++) {
      for (let place = 0; place < 26; place++) {
        cpu.put(player(team, place))
        cpu.run(PLAYER.write, place, team)
      }
      cpu.put(crowd(team))
      cpu.run(CROWD.write, 0, team)
    }
    for (let team = 0; team < TEAMS; team++) {
      for (let place = 0; place < 26; place++) {
        cpu.run(PLAYER.read, place, team)
        expect(cpu.got(4), `team ${team}, player ${place}`).toEqual(player(team, place))
      }
      cpu.run(CROWD.read, 0, team)
      expect(cpu.got(16), `team ${team}`).toEqual(crowd(team))
    }
    expect(cpu.outside).toBe(0)
    expect(cpu.save.subarray(0xd20, 0xe20).every((byte) => byte === 0xa5)).toBe(true)
    expect(cpu.save.subarray(0x10f0).every((byte) => byte === 0x5a)).toBe(true)
  })

  it.each(here)("%s: the first 28 teams' records are where the ROM had them", (name) => {
    const cpus = [new Cart(openRom(read(name)).bytes), new Cart(on(read(name)).bytes)]
    for (const cpu of cpus)
      for (let team = 0; team < 28; team++) {
        for (let place = 0; place < 26; place++) {
          cpu.put(player(team, place))
          cpu.run(PLAYER.write, place, team)
        }
        cpu.put(crowd(team))
        cpu.run(CROWD.write, 0, team)
      }
    expectSameBytes(cpus[1].save, cpus[0].save)
  })

  it.each(here)("%s: a replaced user's name leaves every team's records, and only those", (name) => {
    const cpu = new Cart(on(read(name)).bytes)
    // User 3 holds a record of every player and team, against user 4.
    for (let team = 0; team < TEAMS; team++) {
      for (let place = 0; place < 26; place++) {
        cpu.put([9, 3, 1, 4])
        cpu.run(PLAYER.write, place, team)
      }
      cpu.put(Array.from({ length: 16 }, (_, i) => (i % 2 ? 3 : 9)))
      cpu.run(CROWD.write, 0, team)
    }
    for (let at = 0xd20; at < 0xe20; at++) cpu.save[at] = 3
    for (let at = 0x10f0; at < 0x1ff6; at++) cpu.save[at] = 3
    cpu.write(0xffd4ea, 2, 3)
    cpu.run(0xfba76)
    const player0 = Array.from(cpu.save.subarray(0, 4))
    const crowd0 = Array.from(cpu.save.subarray(0xb60, 0xb70))
    expect(player0).not.toEqual([9, 3, 1, 4])
    expect(crowd0).not.toEqual(Array.from({ length: 16 }, (_, i) => (i % 2 ? 3 : 9)))
    for (let team = 0; team < TEAMS; team++) {
      for (let place = 0; place < 26; place++) {
        cpu.run(PLAYER.read, place, team)
        expect(cpu.got(4), `team ${team}, player ${place}`).toEqual(player0)
      }
      cpu.run(CROWD.read, 0, team)
      expect(cpu.got(16), `team ${team}`).toEqual(crowd0)
    }
    // Of the rest, only user 3's own record is cleared.
    for (let at = 0xd20; at < 0xe20; at++) expect(cpu.save[at], at.toString(16)).toBe(at >= 0xd50 && at < 0xd60 ? 0 : 3)
    for (let at = 0x10f0; at < 0x1ff6; at++) if (cpu.save[at] !== 3) expect.fail(at.toString(16))
    expect(cpu.outside).toBe(0)
    // The save memory still passes the game's check at power-on.
    const sum = cpu.save.subarray(0, 0x1ffe).reduce((a, b) => (a + b) & 0xff, 0)
    expect([cpu.save[0x1fff], cpu.save[0x1ffe]]).toEqual([sum, ~sum & 0xff])
  })

  it.each(here)('%s: the loudest crowd is found whichever team has it', (name) => {
    const cpu = new Cart(on(read(name)).bytes)
    for (const team of [0, 27, 28, 29, 33]) {
      cpu.save.fill(0)
      const record = Array.from({ length: 16 }, () => 0)
      record[8] = 120
      cpu.put(record)
      cpu.run(CROWD.write, 0, team)
      cpu.run(0xfec5e)
      expect(cpu.d[0] & 0xffff).toBe(team)
    }
  })

  it('shows what the ROM did without it: team 28 over the crowds, its crowd over a user', () => {
    const cpu = new Cart(openRom(read(here[0])).bytes)
    cpu.put([1, 2, 3, 4])
    cpu.run(PLAYER.write, 0, 28)
    expect(Array.from(cpu.save.subarray(0xb60, 0xb64))).toEqual([1, 2, 3, 4])
    cpu.put(crowd(28))
    cpu.run(CROWD.write, 0, 28)
    expect(Array.from(cpu.save.subarray(0xd20, 0xd30))).toEqual(crowd(28))
  })
})

it("the code's table is 34 teams, the later ones after the names", () => {
  const table = Array.from({ length: TEAMS }, (_, i) => (TEAM_RECORDS_CODE[0x3a + 2 * i] << 8) | TEAM_RECORDS_CODE[0x3b + 2 * i])
  expect(TEAM_RECORDS_CODE).toHaveLength(0x3a + 2 * TEAMS)
  expect(table).toEqual(Array.from({ length: TEAMS }, (_, i) => (i < 28 ? i * 26 : 0xe20 / 4 + (i - 28) * 26)))
})
