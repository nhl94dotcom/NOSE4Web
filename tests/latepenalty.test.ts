import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FIGHT_START_AT } from '../src/core/fight'
import { nhl94Rules } from '../src/hackdraft'
import { detectHacks, hackRom, LATE_PENALTY_LENGTH, NO_HACKS, type HackChoices } from '../src/core/hacks'
import { M68k } from './m68k'
import { expectSameBytes } from './samebytes'

// Late checks can fight a player whose penalty is waiting (NHL 94 with chaos's fighting, a league's request
// 2026-12-29): the player skates to the box once, both penalties are called, and a player on the bench serves the first.
// The game's own AddPenalty2, checkfornewpen and InProgress run here in the small 68000 interpreter, with the late
// check code.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))
const LATE_AT = 0x13d0a
const [ADD_PENALTY, NEW_PENALTIES, IN_PROGRESS] = [0x11f62, 0x12418, 0x1221c]
const [SONG, SET_PA, SCOREBOARD, ASSREPLACE] = [0x11156, 0x12638, 0x12da6, 0x10662]
const [GOALIES, PLAYERS] = [0x9f40, 0x9f9a]
const HOME = 0xffc6ce
const VISITORS = HOME + 0x364
const PENBUF = 0xffc3a4
const TRIPPING = 0x20
const [MAJOR, MAJOR_LOSER, INSTIGATOR] = [0x26, 0x28, 0x2a]
const [BENCH, ICE] = [0xfffe, 0xffff]
const slotAt = (slot: number) => 0xffb04a + 0x80 * slot
const long = (at: number) => (at | 0xff000000) >>> 0

describe('late checks can fight a penalized player', () => {
  it('is off to start with, and goes off on the page with late checks', () => {
    expect(NO_HACKS.latePenalty).toBe(false)
    expect(LATE_PENALTY_LENGTH).toBe(330)
    const on = { ...NO_HACKS, fighting: 'on' as const, lateCheckFights: true, latePenalty: true }
    expect(nhl94Rules(on, on, {}).latePenalty).toBe(true)
    expect(nhl94Rules(on, { ...on, lateCheckFights: false }, { lateCheckFights: false }).latePenalty).toBe(false)
    expect(nhl94Rules(on, { ...on, fighting: 'none' }, { fighting: 'none' }).latePenalty).toBe(false)
  })
})

describe.skipIf(roms.length === 0)('late checks can fight a penalized player, in NHL 94 ROMs', () => {
  it.each(roms)('%s: goes in with late checks only, and comes out again', (name) => {
    const before = new Uint8Array(readFileSync(path(name)))
    const { choices } = detectHacks(before)
    const late = hackRom(before, { ...choices, fighting: 'on', lateCheckFights: true, latePenalty: false })
    const on = hackRom(late, { ...choices, fighting: 'on', lateCheckFights: true, latePenalty: true })
    expect(detectHacks(on)).toEqual({ choices: { ...detectHacks(late).choices, latePenalty: true }, unknown: [] })
    expectSameBytes(hackRom(on, { ...choices, fighting: 'on', lateCheckFights: true, latePenalty: false }), late)
    expectSameBytes(hackRom(on, choices), hackRom(late, choices))
    const alone = hackRom(before, { ...choices, fighting: 'on', lateCheckFights: false, latePenalty: true })
    expectSameBytes(alone, hackRom(before, { ...choices, fighting: 'on', lateCheckFights: false, latePenalty: false }))
  })

  // A stoppage between the ROM's first two teams: the home checker in slot 2, the visitor in slot 9 (or the other way
  // round). The skater in slot n has roster place 5 + n, the goalies 0.
  const place = (slot: number) => (slot % 6 ? 5 + slot : 0)
  const game = (more: Partial<HackChoices> = {}, team = 1) => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const rom = hackRom(before, { ...detectHacks(before).choices, fighting: 'on', lateCheckFights: true, latePenalty: true, ...more })
    const skated: number[] = []
    const calls: { penalty: number; player: number; skates: number }[] = []
    let fights = 0
    const cpu = new M68k(rom, {
      // It takes the sound's number, a word under the return address, off the stack.
      [SONG]: (c) => {
        const back = c.read(c.a[7], 4)
        c.a[7] += 2
        c.write(c.a[7], 4, back)
      },
      // The referee's call: the penalty and the player named.
      [SET_PA]: (c) => void calls.push({ penalty: c.d[0] & 0xffff, player: c.read(0xffc470, 2), skates: skated.length }),
      [SCOREBOARD]: () => {},
      [ASSREPLACE]: (c) => {
        // The puck's assignment once all is done; else a player to the box.
        if ((c.d[0] & 0xffff) !== 0x0c) return
        skated.push(c.read(c.a[3] + 0x53, 1))
      },
      // checkfight from its fight-bit test: the fight on, then .exit.
      [FIGHT_START_AT]: (c) => {
        fights++
        c.write(0xffb7ad, 1, 1)
        for (const [i, r] of [0, 1, 2, 3, 4].entries()) c.d[r] = c.read(c.a[7] + 4 * i, 4)
        for (const [i, r] of [0, 1, 2, 3].entries()) c.a[r] = c.read(c.a[7] + 20 + 4 * i, 4)
        c.a[7] += 36
      },
    })
    // The instigator roll's HV counter: 1 gives none.
    let counter = 1
    cpu.ioRead = () => counter
    cpu.a[7] = 0xfffff0
    cpu.write(0xfff080, 2, 1) // fighting On
    cpu.write(0xffd056, 2, 1) // penalties On
    cpu.write(0xffc2ea, 1, 0x05) // gmclock, gmpen
    cpu.write(0xffc466, 2, 1) // gsp
    cpu.write(0xffb780, 2, 4) // the puck's assignment: pucknorm
    cpu.write(0xffb786, 1, 0x18)
    cpu.write(0xffc3f0, 2, 0xffff) // RefCnt, RefStep
    cpu.write(0xffc3f2, 2, 0xffff)
    const count: number[] = []
    const goalies: number[] = []
    for (const [i, at] of [HOME, VISITORS].entries()) {
      cpu.write(at + 0x1e, 4, cpu.read(0x30e + 4 * i, 4))
      cpu.a[2] = long(at)
      cpu.call(PLAYERS)
      count.push(cpu.d[0])
      cpu.call(GOALIES)
      goalies.push(cpu.d[0])
      expect(cpu.d[0]).toBeLessThan(5)
      for (let player = 0; player < 26; player++) cpu.write(at + 0x66 + 2 * player, 2, BENCH)
      cpu.write(at + 0x9a, 1, 0xff)
    }
    for (let slot = 0; slot < 12; slot++) {
      cpu.write(slotAt(slot) + 0x34, 2, slot % 6)
      cpu.write(slotAt(slot) + 0x52, 2, slot)
      cpu.write(slotAt(slot) + 0x62, 1, slot > 5 ? 0x40 : 0)
      cpu.write(slotAt(slot) + 0x66, 1, place(slot))
      cpu.write((slot > 5 ? VISITORS : HOME) + 0x66 + 2 * place(slot), 2, ICE)
    }
    const [checker, hit] = team ? [2, 9] : [9, 2]
    const penalty = (number: number, slot: number) => {
      cpu.d[0] = number
      cpu.a[3] = long(slotAt(slot))
      cpu.call(ADD_PENALTY)
    }
    const flags = (slot: number) => cpu.read(slotAt(slot) + 0x63, 1)
    const word = (at: number, player: number) => cpu.read(at + 0x66 + 2 * player, 2)
    return {
      cpu,
      skated,
      calls,
      penalty,
      flags,
      checker,
      hit,
      word,
      // Each team's last skater, who serves: the home team's, the visitors'.
      last: count.map((players) => players - 1),
      goalies,
      called: () => cpu.call(NEW_PENALTIES),
      instigator: () => (counter = 0),
      // One late check: whether a fight started. Registers and stack as CCStart needs them.
      check() {
        const had = fights
        cpu.a[3] = long(slotAt(checker))
        cpu.a[2] = long(slotAt(hit))
        const kept = [0, 1, 4, 5, 6]
        for (const r of kept) cpu.a[r] = 0x100 * r
        for (let r = 0; r < 8; r++) cpu.d[r] = 0x1111 * r
        const sp = cpu.a[7]
        cpu.push(0xfffffe)
        cpu.call(target(rom, LATE_AT))
        const fight = fights > had
        expect(cpu.a[7]).toBe(fight ? sp : sp - 4)
        cpu.a[7] = sp
        expect([...cpu.d]).toEqual(Array.from({ length: 8 }, (_, r) => 0x1111 * r))
        expect(kept.map((r) => cpu.a[r])).toEqual(kept.map((r) => 0x100 * r))
        expect([cpu.a[2], cpu.a[3]]).toEqual([long(slotAt(hit)), long(slotAt(checker))])
        return fight
      },
      // The fight's majors, as at its end, the one hit losing; then the referee's sequence.
      finish() {
        penalty(MAJOR, checker)
        penalty(MAJOR_LOSER, hit)
        cpu.call(NEW_PENALTIES)
        this.log()
      },
      buffer: () => {
        const entries: [number, number][] = []
        for (let at = PENBUF; cpu.read(at, 2); at += 2) entries.push([cpu.read(at, 1), cpu.read(at + 1, 1)])
        return entries
      },
      // The referee's calls until none is left: a player sent off leaves the ice before the next.
      log() {
        for (let i = 0; cpu.read(PENBUF, 2); i++) {
          if (i > 20) throw new Error('never done')
          const had = skated.length
          const [a5, a6, sp] = [cpu.a[5], cpu.a[6], cpu.a[7]]
          cpu.call(IN_PROGRESS)
          expect([cpu.a[5], cpu.a[6], cpu.a[7]]).toEqual([a5, a6, sp])
          if (skated.length > had) {
            cpu.write(slotAt(skated[had]) + 0x34, 2, 0xffff)
            cpu.write(slotAt(skated[had]) + 0x63, 1, flags(skated[had]) & ~0x10)
          }
        }
        // Both teams counted, the stoppage's penalties done.
        cpu.call(IN_PROGRESS)
      },
      summary: () =>
        Array.from({ length: cpu.read(0xffc5dc, 2) / 4 }, (_, i) => [cpu.read(0xffc5de + 4 * i + 2, 1), cpu.read(0xffc5de + 4 * i + 3, 1)]),
      minutes: (at: number) => Object.fromEntries(Array.from({ length: 26 }, (_, i) => [i, cpu.read(at + 0x102 + i, 1)] as const).filter(([, m]) => m)),
      boxed(at: number) {
        const list: number[] = []
        for (let i = at + 0x9a; cpu.read(i, 1) < 0x80; i++) list.push(cpu.read(i, 1) / 2)
        return list
      },
      onIce: (at: number) => cpu.read(at + 0x24, 2),
    }
  }
  const LEAGUE = { instigator: 'lateAlways', instigatorPims: true, instigatorMisconduct: true } as const

  it.each([
    ['a visitor', 1, {}],
    ['a home player', 0, {}],
    ['with the fight limit and the misconduct', 1, { fightLimit: 3, fightMisconduct: 1 }],
    ['with fights 4 on 4', 1, { fightsFour: true }],
    ['with one fight a game', 1, { fightOnce: true }],
    ['with a fight’s box time set', 1, { fightSeconds: 240 }],
  ] as [string, number, Partial<HackChoices>][])('%s: one skate, two penalties called, someone from the bench serves the first', (_, team, more) => {
    const g = game(more, team)
    const [own, other] = team ? [VISITORS, HOME] : [HOME, VISITORS]
    const bit = team ? 0x80 : 0
    const [player, server] = [place(g.hit), g.last[team]]
    g.penalty(TRIPPING, g.hit)
    g.called()
    expect(g.check()).toBe(false)
    expect(g.check()).toBe(true)
    // The penalty stays the player's; pf2pen is clear for the major, both fight bits set, no one else marked.
    expect(g.buffer()).toEqual([[TRIPPING, 0x80 | g.hit]])
    expect(Array.from({ length: 12 }, (_, slot) => g.flags(slot))).toEqual(Array.from({ length: 12 }, (_, slot) => Number(slot === g.hit || slot === g.checker)))
    g.finish()
    expect(g.skated).toEqual([g.hit, g.checker])
    const named = (slot: number) => (slot > 5 ? 0x8000 : 0) | place(slot)
    expect(g.calls.map(({ penalty, player }) => [penalty, player])).toEqual([[MAJOR_LOSER, named(g.hit)], [MAJOR, named(g.checker)], [TRIPPING, named(g.hit)]])
    expect(g.summary().at(-1)).toEqual([bit | TRIPPING, player])
    const misconduct = more.fightMisconduct ? 10 : 0
    expect(g.minutes(own)).toEqual({ [player]: 7 + misconduct })
    expect(g.minutes(other)).toEqual({ [place(g.checker)]: 5 + misconduct })
    expect([g.cpu.read(own + 8, 2), g.cpu.read(other + 8, 2)]).toEqual([7 + misconduct, 5 + misconduct])
    // The box: each once, the player with the major's time, the one from the bench with the minor's.
    expect(g.boxed(own)).toEqual([player, server])
    expect(g.boxed(other)).toEqual([place(g.checker)])
    expect(g.word(own, server) & 0x7fff).toBe(120)
    const major = more.fightSeconds ?? 300
    expect(g.word(own, player) & 0x7ff).toBe(major + 60 * misconduct)
    // One short for the minor (with fights 4 on 4, one more for the fight).
    const four = more.fightsFour ? 1 : 0
    expect([g.onIce(own), g.onIce(other)]).toEqual([Math.max(4, 5 - four), 6 - four])
    // No longer the player's place under a3's byte once the next penalty is an ordinary one.
    const third = g.hit === 9 ? 8 : 4
    g.cpu.write(0xffc2ea, 1, 0x05)
    g.penalty(TRIPPING, third)
    g.called()
    g.log()
    expect(g.skated.at(-1)).toBe(third)
    expect(g.word(own, place(third)) & 0x7ff).toBe(120)
  })

  // The league's own case (77, 2026-12-29): a player injures someone, and a teammate of the injured player fights them.
  it('gives the penalized player 2 and 5, and the one who starts the fight 2, 5 and 10, each with one skate', () => {
    const g = game(LEAGUE)
    g.penalty(TRIPPING, g.hit)
    g.called()
    g.check()
    expect(g.check()).toBe(true)
    // The instigator penalty waits with a teammate on the ice, slot 1.
    expect(g.buffer()).toEqual([[TRIPPING, 0x89], [INSTIGATOR, 1]])
    expect(g.flags(1)).toBe(0x10)
    g.finish()
    expect(g.skated).toEqual([g.hit, g.checker])
    expect(g.calls.map(({ penalty, player }) => [penalty, player])).toEqual([[MAJOR_LOSER, 0x8000 | 14], [MAJOR, 7], [INSTIGATOR, 7], [TRIPPING, 0x8000 | 14]])
    expect([g.minutes(HOME), g.minutes(VISITORS)]).toEqual([{ 7: 17 }, { 14: 7 }])
    expect(g.boxed(HOME)).toEqual([7, g.last[0]])
    expect(g.boxed(VISITORS)).toEqual([14, g.last[1]])
    // The teammate has no penalty and is still on the ice; the fighter's time is the major and the misconduct.
    expect([g.flags(1), g.word(HOME, place(1))]).toEqual([0, ICE])
    expect([g.word(HOME, 7) & 0x7ff, g.word(HOME, g.last[0]) & 0x7fff]).toEqual([900, 120])
    // A minor each: both teams one short.
    expect([g.onIce(HOME), g.onIce(VISITORS)]).toEqual([5, 5])
  })

  it('leaves the instigator penalty to the teammate without instigator minutes to the fighter', () => {
    const g = game({ instigator: 'lateAlways' })
    g.check()
    expect(g.check()).toBe(true)
    g.finish()
    expect(g.skated).toEqual([g.hit, g.checker, 1])
    expect(g.minutes(HOME)).toEqual({ 7: 5, 6: 2 })
  })

  it('leaves the minutes bytes alone where they count bodychecks', () => {
    const g = game({ bodychecks: 'on', ...LEAGUE, instigatorMisconduct: false })
    g.penalty(TRIPPING, g.hit)
    g.called()
    g.check()
    expect(g.check()).toBe(true)
    g.finish()
    expect(g.skated).toEqual([g.hit, g.checker])
    expect(g.summary().at(-1)).toEqual([0x80 | TRIPPING, 14])
    expect([g.minutes(HOME), g.minutes(VISITORS)]).toEqual([{}, {}])
  })

  it('takes the last skater on the bench, then one on the ice, never a goalie', () => {
    const g = game()
    // The bench after place 16 is in the box or hurt.
    for (let player = 17; player < 26; player++) g.cpu.write(VISITORS + 0x66 + 2 * player, 2, player % 2 ? 0x1000 : 0xfffc)
    g.penalty(TRIPPING, g.hit)
    g.called()
    g.check()
    expect(g.check()).toBe(true)
    // By the time it is logged no one is on the bench but the goalies.
    for (let player = g.goalies[1]; player < 26; player++) if (g.word(VISITORS, player) === BENCH) g.cpu.write(VISITORS + 0x66 + 2 * player, 2, 0xfffd)
    g.finish()
    const server = g.boxed(VISITORS)[1]
    expect([7, 8, 10, 11].map(place)).toContain(server)
    expect(g.word(VISITORS, server) & 0x7ff).toBe(120)
    expect(g.skated).toEqual([g.hit, g.checker])
  })

  it('starts no fight with no skater on the bench, for a penalty already logged, or one served for a fighter', () => {
    const none = game()
    none.penalty(TRIPPING, none.hit)
    none.called()
    for (let player = none.goalies[1]; player < 26; player++) if (none.word(VISITORS, player) === BENCH) none.cpu.write(VISITORS + 0x66 + 2 * player, 2, 0xfffc)
    none.check()
    expect(none.check()).toBe(false)
    expect(none.buffer()).toEqual([[TRIPPING, 0x89]])
    expect(none.flags(9)).toBe(0x10)
    // Logged: bit 7 clear, the player on the way to the box.
    const logged = game()
    logged.penalty(TRIPPING, logged.hit)
    logged.called()
    logged.cpu.call(IN_PROGRESS)
    logged.check()
    expect(logged.check()).toBe(false)
    expect(logged.buffer()).toEqual([[TRIPPING, 9]])
    const served = game()
    served.penalty(INSTIGATOR, served.hit)
    served.called()
    served.check()
    expect(served.check()).toBe(false)
    expect(served.buffer()).toEqual([[INSTIGATOR, 0x89]])
  })

  it('still leaves out a checker with a penalty and an injured player, and starts fights without a penalty as before', () => {
    const own = game()
    own.penalty(TRIPPING, own.checker)
    own.called()
    own.check()
    expect(own.check()).toBe(false)
    const hurt = game()
    hurt.cpu.write(slotAt(hurt.hit) + 0x63, 1, 0x04)
    hurt.check()
    expect(hurt.check()).toBe(false)
    const plain = game()
    plain.check()
    expect(plain.check()).toBe(true)
    expect(plain.buffer()).toEqual([])
    plain.finish()
    expect(plain.skated).toEqual([plain.hit, plain.checker])
    expect([plain.onIce(HOME), plain.onIce(VISITORS)]).toEqual([6, 6])
  })

  it('logs an ordinary penalty as the game does, with one for each of two players', () => {
    const g = game()
    g.penalty(TRIPPING, 9)
    g.penalty(TRIPPING, 2)
    g.called()
    g.log()
    expect(g.skated).toEqual([2, 9])
    expect([g.minutes(HOME), g.minutes(VISITORS)]).toEqual([{ 7: 2 }, { 14: 2 }])
    expect([g.boxed(HOME), g.boxed(VISITORS)]).toEqual([[7], [14]])
  })
})
