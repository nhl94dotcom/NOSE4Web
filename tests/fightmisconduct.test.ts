import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { GENESIS_HACK_GROUPS } from '../src/core/hackgroups'
import { nhl94Rules } from '../src/hackdraft'
import { detectHacks, fightLimitOutdated, hackRom, HACK_RANGES, HACK_TITLES, NO_HACKS } from '../src/core/hacks'
import { M68k } from './m68k'
import { expectSameBytes } from './samebytes'

// The 10-minute misconduct for fights (NHL 94 with chaos's fighting, a league's request 2026-12-09): in the fight
// limit's code, which counts each fight at .Sa, where every fight's two majors are logged (draws too: Match Viewer,
// 2026-12-09). Its code runs here in the small 68000 interpreter, over made-up majors and whistles.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))
const CLEAR_AT = 0x77d2
const APPLY_AT = 0x123b2
const DISPLAY_AT = 0x9370
const SA_AT = 0x12316
const ENTRIES = { sa: 0, clear: 0x122, display: 0x178, apply: 0x1c0 }
const HOME = 0xffc6ce
const VISITORS = HOME + 0x364
const PENBUF = 0xffc390

describe('10-minute misconduct for fights, in NHL 94', () => {
  it('is off to start with, in the Fighting group after the fight limit', () => {
    expect(NO_HACKS.fightMisconduct).toBe(0)
    expect(HACK_RANGES.fightMisconduct).toEqual([0, 5])
    expect(HACK_TITLES.fightMisconduct).toBe('10-minute misconduct for fights')
    const hacks = GENESIS_HACK_GROUPS.find((group) => group.id === 'fighting')!.hacks
    expect(hacks.indexOf('fightMisconduct')).toBe(hacks.indexOf('fightLimit') + 1)
  })

  it('goes off on the page with fights 4 on 4, and instigator misconducts without instigator minutes', () => {
    const on = { ...NO_HACKS, fighting: 'on' as const, fightMisconduct: 2, instigatorPims: true, instigatorMisconduct: true }
    expect(nhl94Rules(on, { ...on, fightsFour: true }, { fightsFour: true })).toMatchObject({ fightsFour: true, fightMisconduct: 0, instigatorMisconduct: false })
    expect(nhl94Rules(on, { ...on, instigatorPims: false }, { instigatorPims: false })).toMatchObject({ fightMisconduct: 2, instigatorMisconduct: false })
    expect(nhl94Rules(on, on, {})).toEqual(on)
  })
})

describe.skipIf(roms.length === 0)('10-minute misconduct for fights, in NHL 94 ROMs', () => {
  it.each(roms)('%s: goes in with or without the limit, and comes out again', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    const fights = hackRom(before, { ...choices, fighting: 'on' })
    const limit = hackRom(fights, { ...choices, fighting: 'on', fightLimit: 3 })
    for (const [fightLimit, fightMisconduct] of [[0, 2], [3, 2], [5, 1], [2, 5]]) {
      const on = hackRom(fights, { ...choices, fighting: 'on', fightLimit, fightMisconduct })
      expect(detectHacks(on)).toEqual({ choices: { ...detectHacks(fights).choices, fightLimit, fightMisconduct }, unknown: [] })
      expect(fightLimitOutdated(on)).toBe(false)
      const base = target(on, CLEAR_AT) - ENTRIES.clear
      expect([on[base + 0x39], on[base + 0x41]]).toEqual([fightLimit || 0xff, fightMisconduct])
      expect(target(on, SA_AT)).toBe(base + ENTRIES.sa)
      expect(target(on, APPLY_AT)).toBe(base + ENTRIES.apply)
      expect(target(on, DISPLAY_AT)).toBe(base + ENTRIES.display)
      expectSameBytes(hackRom(on, { ...choices, fighting: 'on', fightLimit: 0, fightMisconduct: 0 }), fights)
      expectSameBytes(hackRom(on, { ...choices, fighting: 'on', fightLimit: 3, fightMisconduct: 0 }), limit)
      expectSameBytes(hackRom(on, choices), hackRom(fights, choices))
    }
    // The limit alone is the same code, with no misconduct's fight.
    expect(limit[target(limit, CLEAR_AT) - ENTRIES.clear + 0x41]).toBe(0xff)
    expect(hex(limit, APPLY_AT, 2)).toBe('4eb9')
    // Not with fights 4 on 4; nothing without fighting.
    expect(() => hackRom(fights, { ...choices, fighting: 'on', fightsFour: true, fightMisconduct: 2 })).toThrow(/Fights 4 on 4/)
    expectSameBytes(hackRom(before, { ...choices, fightMisconduct: 2 }), hackRom(before, choices))
  })

  describe('its code', () => {
    const before = roms.length ? new Uint8Array(readFileSync(path(roms[0]))) : new Uint8Array()
    const { choices } = roms.length ? detectHacks(before) : { choices: NO_HACKS }
    const build = (fightLimit: number, fightMisconduct: number, penaltySeconds = 60, instigatorMisconduct = false) =>
      hackRom(before, { ...choices, fighting: 'on', fightLimit, fightMisconduct, penaltySeconds, instigatorPims: true, instigatorMisconduct })
    const game = (rom: Uint8Array) => {
      const cpu = new M68k(rom)
      const base = target(rom, CLEAR_AT) - ENTRIES.clear
      cpu.a[7] = 0xfffff0
      cpu.write(0xffc466, 2, 1) // gsp
      cpu.write(0xffc46c, 2, 300) // PerTimeTotal
      cpu.write(0xffc468, 2, 100) // gameclock
      // .Sa logging a penalty for a team's player: what d2 (a 5:00 major's time, with bit 13) comes back as.
      // d1 as the caller left it: the game's can be a fighter's count index.
      const major = (team: number, player: number, penalty: number, second = 0, d1 = 0xabcd) => {
        cpu.write(PENBUF, 1, penalty)
        cpu.write(PENBUF + 1, 1, second)
        cpu.a[0] = PENBUF
        // As .Sa has it, from movea.w #tmstruct: sign-extended.
        const a2 = (team | 0xff000000) >>> 0
        cpu.a[2] = a2
        cpu.a[1] = 0x1234
        cpu.a[5] = 0x5678
        cpu.d[0] = player * 2
        cpu.d[1] = d1
        cpu.d[2] = 0x2000 | 300
        cpu.d[3] = 0x3333
        cpu.d[4] = 0x4444
        cpu.call(base + ENTRIES.sa)
        expect([cpu.d[0], cpu.d[1], cpu.d[3], cpu.d[4], cpu.a[0], cpu.a[1], cpu.a[2], cpu.a[5]]).toEqual([player * 2, d1, 0x3333, 0x4444, PENBUF, 0x1234, a2, 0x5678])
        return cpu.d[2]
      }
      return {
        cpu,
        major,
        // A fight between home player 4 and visitor 7: $28 for the one who fell, or $26 for both (a draw).
        fight(draw = false) {
          return [major(HOME, 4, 0x26), major(VISITORS, 7, draw ? 0x26 : 0x28)]
        },
        whistle() {
          cpu.call(base + ENTRIES.apply)
        },
        summary: () => Array.from({ length: cpu.read(0xffc5dc, 2) / 4 }, (_, i) => hex(cpu.ram, 0xc5de + 4 * i + 2, 2)),
        display(penalty: number) {
          cpu.d[0] = penalty
          cpu.call(base + ENTRIES.display)
          return cpu.a[3]
        },
      }
    }

    it.skipIf(roms.length === 0)('marks the fight from the set one on, then adds the time at the whistle', () => {
      const g = game(build(0, 2))
      // A draw counts as a fight too; other penalties do not.
      expect(g.fight(true)).toEqual([0x2000 | 300, 0x2000 | 300])
      expect(g.major(HOME, 4, 0x0c)).toBe(0x2000 | 300)
      expect(g.summary()).toEqual([])
      expect([g.cpu.read(0xfff764, 1), g.cpu.read(0xfff760 + 0x27, 1)]).toEqual([1, 1])
      expect([g.cpu.read(0xfff7b4, 1), g.cpu.read(0xfff7b0 + 0x27, 1)]).toEqual([0, 0])
      g.fight()
      // Both fighters: penalty $0A, the visitor's with bit 7, their roster places.
      expect(g.summary()).toEqual(['0a04', '8a07'])
      expect([g.cpu.read(0xfff7b4, 1), g.cpu.read(0xfff7b0 + 0x27, 1)]).toEqual([0xff, 0xff])
      for (const team of [HOME, VISITORS]) expect([g.cpu.read(team + 8, 2), g.cpu.read(team + 6, 2)]).toEqual([10, 1])
      expect([g.cpu.read(HOME + 0x102 + 4, 1), g.cpu.read(VISITORS + 0x102 + 7, 1)]).toEqual([10, 10])
      // At the whistle: the home fighter's major paired (coincidental), the visitor's not.
      g.cpu.write(HOME + 0x66 + 8, 2, 0x6000 | 300)
      g.cpu.write(VISITORS + 0x66 + 14, 2, 0x2000 | 300)
      g.cpu.write(0xffc2ea, 1, 0x04)
      g.whistle()
      expect(g.cpu.read(HOME + 0x66 + 8, 2)).toBe(0x6000 | 900)
      expect(g.cpu.read(VISITORS + 0x66 + 14, 2)).toBe(0x2000 | 300)
      expect([g.cpu.read(0xfff7b4, 1), g.cpu.read(0xfff7b0 + 0x27, 1), g.cpu.read(0xffc2ea, 1)]).toEqual([0, 0, 0])
      // A third fight: another.
      g.fight()
      expect(g.summary()).toEqual(['0a04', '8a07', '0a04', '8a07'])
      // Hurt (bit 12): left as it is.
      g.cpu.write(HOME + 0x66 + 8, 2, 0x5000 | 300)
      g.whistle()
      expect(g.cpu.read(HOME + 0x66 + 8, 2)).toBe(0x5000 | 300)
    })

    it.skipIf(roms.length === 0)('gives the game misconduct at the limit as well', () => {
      const g = game(build(3, 2))
      g.fight()
      g.fight(true)
      g.whistle()
      // The third, a draw: the 10 minutes and the game misconduct, out for the game (bit 12 into the time), and any
      // later penalty of theirs too.
      expect(g.fight(true)).toEqual([0x3000 | 300, 0x3000 | 300])
      expect(g.summary()).toEqual(['0a04', '8a07', '0a04', '1404', '8a07', '9407'])
      expect([g.cpu.read(0xfff7b4, 1), g.cpu.read(HOME + 8, 2)]).toEqual([0xff, 30])
      expect(g.major(HOME, 4, 0x0c)).toBe(0x3000 | 300)
      expect(g.summary()).toHaveLength(6)
    })

    // Home player 2 serves the instigator minor ($2A) of home player 4, who started the fight: instigatorPims keeps 4's
    // roster place + 1 at $FFF7A0 + the PenBuf entry's second byte (here 3). d1 the fighter's count index, as Match
    // Viewer's games had it: the minor must not take the fighter's bit 12.
    const instigated = (g: ReturnType<typeof game>) => {
      g.cpu.write(0xfff7a3, 1, 5)
      const minor = g.major(HOME, 2, 0x2a, 3, 4)
      return [minor, ...g.fight()]
    }

    it.skipIf(roms.length === 0)('gives the instigator 10 minutes, and at the second a game misconduct', () => {
      const g = game(build(0, 0, 60, true))
      // The teammate's minor as before; the fighter's 10 minutes once (their fight is no misconduct's); the counts.
      expect(instigated(g)).toEqual([0x2000 | 300, 0x2000 | 300, 0x2000 | 300])
      expect(g.summary()).toEqual(['0a04'])
      expect([g.cpu.read(0xfff7b4, 1), g.cpu.read(0xfff7f4, 1), g.cpu.read(0xfff764, 1), g.cpu.read(0xfff762, 1)]).toEqual([0xff, 1, 1, 0])
      expect([g.cpu.read(HOME + 8, 2), g.cpu.read(HOME + 0x102 + 4, 1), g.cpu.read(HOME + 0x102 + 2, 1)]).toEqual([10, 10, 0])
      g.cpu.write(HOME + 0x66 + 8, 2, 0x6000 | 300)
      g.whistle()
      expect(g.cpu.read(HOME + 0x66 + 8, 2)).toBe(0x6000 | 900)
      // The second: the 10 minutes and the game misconduct; their major then counts no more, and they are out.
      expect(instigated(g)).toEqual([0x2000 | 300, 0x3000 | 300, 0x2000 | 300])
      expect(g.summary()).toEqual(['0a04', '0a04', '1404'])
      expect([g.cpu.read(0xfff7f4, 1), g.cpu.read(0xfff764, 1), g.cpu.read(HOME + 8, 2)]).toEqual([2, 0xff, 30])
      expect(g.major(HOME, 4, 0x0c)).toBe(0x3000 | 300)
      // The teammate is not out.
      expect(g.major(HOME, 2, 0x0c)).toBe(0x2000 | 300)
    })

    it.skipIf(roms.length === 0)('gives one misconduct a fight with both on, and none for instigators when off', () => {
      const g = game(build(3, 1, 60, true))
      instigated(g)
      expect(g.summary()).toEqual(['0a04', '8a07'])
      const off = game(build(3, 1))
      instigated(off)
      expect(off.summary()).toEqual(['0a04', '8a07'])
      expect(off.cpu.read(0xfff7f4, 1)).toBe(0)
      // No fighter kept (0): nothing.
      const none = game(build(0, 0, 60, true))
      expect(none.major(HOME, 2, 0x2a, 3)).toBe(0x2000 | 300)
      expect(none.summary()).toEqual([])
    })

    it.skipIf(roms.length === 0)('needs instigator minutes to the fighter, and not fights 4 on 4', () => {
      const on = { ...choices, fighting: 'on' as const, instigatorMisconduct: true }
      expect(() => hackRom(before, on)).toThrow(/Instigator minutes to the fighter/)
      expect(() => hackRom(before, { ...on, instigatorPims: true, fightsFour: true })).toThrow(/Fights 4 on 4/)
      const rom = hackRom(before, { ...on, instigatorPims: true })
      expect(detectHacks(rom)).toEqual({ choices: { ...choices, fighting: 'on', instigatorPims: true, instigatorMisconduct: true }, unknown: [] })
      expect(rom[target(rom, CLEAR_AT) - ENTRIES.clear + 0x5b]).toBe(1)
      expectSameBytes(hackRom(rom, { ...choices, fighting: 'on', instigatorPims: true }), hackRom(before, { ...choices, fighting: 'on', instigatorPims: true }))
    })

    it.skipIf(roms.length === 0)('with the limit alone: the game misconduct only', () => {
      const g = game(build(2, 0))
      expect(g.fight(true)).toEqual([0x2000 | 300, 0x2000 | 300])
      expect(g.summary()).toEqual([])
      expect(g.fight()).toEqual([0x3000 | 300, 0x3000 | 300])
      expect(g.summary()).toEqual(['1404', '9407'])
      for (const team of [HOME, VISITORS]) expect([g.cpu.read(team + 8, 2), g.cpu.read(team + 6, 2)]).toEqual([10, 1])
      expect(g.cpu.read(0xfff7b4, 1)).toBe(0)
    })

    it.skipIf(roms.length === 0)('follows the penalty time, at most $7FF', () => {
      for (const [seconds, time] of [[30, 300 + 300], [200, 0x7ff]]) {
        const g = game(build(0, 1, seconds))
        g.fight()
        g.cpu.write(HOME + 0x66 + 8, 2, 0x4000 | 300)
        g.whistle()
        expect(g.cpu.read(HOME + 0x66 + 8, 2)).toBe(0x4000 | time)
      }
    })

    it.skipIf(roms.length === 0)("shows the summary's lines", () => {
      const rom = build(0, 2)
      const g = game(rom)
      const text = (at: number) => [hex(rom, at, 2), Buffer.from(rom.subarray(at + 4, at + 3 + rom[at + 3] - 2)).toString('latin1')]
      expect(text(g.display(0x0a))).toEqual(['010a', 'Misconduct'])
      expect(text(g.display(0x14))).toEqual(['010a', 'Game Misconduct'])
      // Others: Penaltylist's own.
      expect(g.display(0x26)).toBe(0x18e0c + Buffer.from(rom).readUInt16BE(0x18e0c + 0x26))
    })
  })
})
