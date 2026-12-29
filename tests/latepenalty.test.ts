import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { FIGHT_START_AT } from '../src/core/fight'
import { nhl94Rules } from '../src/hackdraft'
import { detectHacks, hackRom, LATE_PENALTY, NO_HACKS, type HackChoices } from '../src/core/hacks'
import { M68k } from './m68k'
import { expectSameBytes } from './samebytes'

// Late checks can fight a player whose penalty is waiting (NHL 94 with chaos's fighting, a league's request
// 2026-12-29): a teammate takes the penalty over, and the fighter gets its minutes. The game's own AddPenalty2,
// checkfornewpen and InProgress run here in the small 68000 interpreter, with the late check code.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const target = (rom: Uint8Array, at: number) => Buffer.from(rom.buffer, rom.byteOffset).readUInt32BE(at + 2)
const roms = ['nhl94.bin', 'CDL_Season_12.bin'].filter((name) => existsSync(path(name)))
const LATE_AT = 0x13d0a
const DROP_AT = 0xfe40
const [ADD_PENALTY, NEW_PENALTIES, IN_PROGRESS] = [0x11f62, 0x12418, 0x1221c]
const [SONG, SET_PA, SCOREBOARD, ASSREPLACE] = [0x11156, 0x12638, 0x12da6, 0x10662]
const HOME = 0xffc6ce
const VISITORS = HOME + 0x364
const PENBUF = 0xffc3a4
const TRIPPING = 0x20
const slotAt = (slot: number) => 0xffb04a + 0x80 * slot
const long = (at: number) => (at | 0xff000000) >>> 0

describe('late checks can fight a penalized player', () => {
  it('is off to start with, and goes off on the page with late checks', () => {
    expect(NO_HACKS.latePenalty).toBe(false)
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

  // A stoppage: the home checker in slot 2, the visitor in slot 9 with a tripping penalty called.
  const game = (more: Partial<HackChoices> = {}, team = 1) => {
    const before = new Uint8Array(readFileSync(path(roms[0])))
    const rom = hackRom(before, { ...detectHacks(before).choices, fighting: 'on', lateCheckFights: true, latePenalty: true, ...more })
    const sent: number[] = []
    let fights = 0
    const cpu = new M68k(rom, {
      // It takes the sound's number, a word under the return address, off the stack.
      [SONG]: (c) => {
        const back = c.read(c.a[7], 4)
        c.a[7] += 2
        c.write(c.a[7], 4, back)
      },
      [SET_PA]: () => {},
      [SCOREBOARD]: () => {},
      [ASSREPLACE]: (c) => {
        // The player goes to the box: off the ice.
        expect(c.d[0] & 0xffff).toBe(0x0c)
        sent.push(c.read(c.a[3] + 0x53, 1))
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
    for (let slot = 0; slot < 12; slot++) {
      cpu.write(slotAt(slot) + 0x34, 2, slot % 6)
      cpu.write(slotAt(slot) + 0x52, 2, slot)
      cpu.write(slotAt(slot) + 0x62, 1, slot > 5 ? 0x40 : 0)
      cpu.write(slotAt(slot) + 0x66, 1, 10 + slot)
    }
    const [checker, hit] = team ? [2, 9] : [9, 2]
    const penalty = (number: number, slot: number) => {
      cpu.d[0] = number
      cpu.a[3] = long(slotAt(slot))
      cpu.call(ADD_PENALTY)
    }
    const flags = (slot: number) => cpu.read(slotAt(slot) + 0x63, 1)
    return {
      cpu,
      rom,
      sent,
      penalty,
      flags,
      checker,
      hit,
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
      buffer: () => {
        const entries: [number, number][] = []
        for (let at = PENBUF; cpu.read(at, 2); at += 2) entries.push([cpu.read(at, 1), cpu.read(at + 1, 1)])
        return entries
      },
      // The referee's calls until none is left: each logs a penalty, then its player leaves the ice.
      log() {
        const calls: number[] = []
        for (let i = 0; cpu.read(PENBUF, 2); i++) {
          if (i > 20) throw new Error('never done')
          const before = sent.length
          cpu.call(IN_PROGRESS)
          if (sent.length > before) {
            calls.push(cpu.read(0xffc470, 2))
            cpu.write(slotAt(sent[before]) + 0x34, 2, 0xffff)
          }
        }
        return calls
      },
      summary: () =>
        Array.from({ length: cpu.read(0xffc5dc, 2) / 4 }, (_, i) => [cpu.read(0xffc5de + 4 * i + 2, 1), cpu.read(0xffc5de + 4 * i + 3, 1)]),
      minutes: (at: number, slot: number) => cpu.read(at + 0x102 + 10 + slot, 1),
      box: (at: number, slot: number) => cpu.read(at + 0x66 + 2 * (10 + slot), 2) & 0x7ff,
    }
  }

  it.each([
    ['a visitor', 1, {}],
    ['a home player', 0, {}],
    ['with instigator minutes to the fighter, the fight limit and misconducts', 1, { instigatorPims: true, fightLimit: 3, fightMisconduct: 1, instigatorMisconduct: true }],
    ['with fights 4 on 4', 1, { fightsFour: true }],
    ['with one fight a game', 1, { fightOnce: true }],
  ] as [string, number, Partial<HackChoices>][])('%s: a teammate serves the penalty, the fighter gets the minutes and the major', (_, team, more) => {
    const g = game(more, team)
    const [own, other, mate] = team ? [VISITORS, HOME, 7] : [HOME, VISITORS, 1]
    const bit = team ? 0x80 : 0
    g.penalty(TRIPPING, g.hit)
    g.called()
    expect(g.buffer()).toEqual([[TRIPPING, 0x80 | g.hit]])
    expect(g.check()).toBe(false)
    expect(g.check()).toBe(true)
    // The first teammate who is not the goalie; the fighter's pf2pen clear, both fight bits set.
    expect(g.buffer()).toEqual([[TRIPPING, 0x80 | mate]])
    expect([g.flags(mate), g.flags(g.hit), g.flags(g.checker)]).toEqual([0x10, 0x01, 0x01])
    // The fight's majors, as at its end.
    g.penalty(0x26, g.checker)
    g.penalty(0x28, g.hit)
    g.called()
    expect(g.buffer().length).toBe(3)
    const calls = g.log()
    expect(g.sent).toEqual([g.hit, g.checker, mate])
    expect(calls.at(-1)).toBe((team ? 0x8000 : 0) | (10 + g.hit))
    expect(g.summary().at(-1)).toEqual([bit | TRIPPING, 10 + g.hit])
    const misconduct = more.fightMisconduct ? 10 : 0
    expect([g.minutes(own, g.hit), g.minutes(own, mate), g.minutes(other, g.checker)]).toEqual([7 + misconduct, 0, 5 + misconduct])
    expect([g.cpu.read(own + 8, 2), g.cpu.read(other + 8, 2)]).toEqual([7 + misconduct, 5 + misconduct])
    expect(g.box(own, mate)).toBe(120)
    expect(g.box(own, g.hit)).toBeGreaterThanOrEqual(300)
    expect(g.cpu.read(0xfff07d, 1)).toBe(0)
  })

  it('leaves the minutes byte alone where it counts bodychecks', () => {
    const g = game({ bodychecks: 'on' })
    g.penalty(TRIPPING, g.hit)
    g.called()
    g.check()
    expect(g.check()).toBe(true)
    g.log()
    expect(g.summary()).toEqual([[0x80 | TRIPPING, 10 + g.hit]])
    expect([g.minutes(VISITORS, g.hit), g.minutes(VISITORS, 7)]).toEqual([0, 0])
  })

  it('gives the instigator minor to the checker’s teammate as before', () => {
    const g = game({ instigatorPims: true })
    g.instigator()
    g.penalty(TRIPPING, g.hit)
    g.called()
    g.check()
    expect(g.check()).toBe(true)
    expect(g.buffer()).toEqual([[TRIPPING, 0x87], [0x2a, 1]])
    g.called()
    g.log()
    expect(g.summary()).toEqual([[0x2a, 10 + g.checker], [0x80 | TRIPPING, 10 + g.hit]])
  })

  // The league's own case (77, 2026-12-29): a player injures someone, and a teammate of the injured player fights them.
  it('gives the penalized player 2 and 5, and the one who starts the fight 2, 5 and 10, with the instigator settings', () => {
    const g = game({ instigator: 'lateAlways', instigatorPims: true, instigatorMisconduct: true })
    g.penalty(TRIPPING, g.hit)
    g.called()
    g.check()
    expect(g.check()).toBe(true)
    g.penalty(0x26, g.checker)
    g.penalty(0x28, g.hit)
    g.called()
    g.log()
    expect([g.minutes(VISITORS, g.hit), g.minutes(HOME, g.checker)]).toEqual([7, 17])
    // Everyone else on the ice has none.
    for (const slot of [0, 1, 3, 4, 5]) expect(g.minutes(HOME, slot)).toBe(0)
    for (const slot of [6, 7, 8, 10, 11]) expect(g.minutes(VISITORS, slot)).toBe(0)
    // Each serves one penalty: the majors their own, the minors a teammate each.
    expect([...g.sent].sort((x, y) => x - y)).toEqual([1, g.checker, 7, g.hit])
    expect(g.summary()).toContainEqual([0x2a, 10 + g.checker])
    expect(g.summary()).toContainEqual([0x80 | TRIPPING, 10 + g.hit])
  })

  it('starts no fight without a teammate to serve it, for a penalty already logged, or one served for a fighter', () => {
    const none = game()
    none.penalty(TRIPPING, none.hit)
    none.called()
    for (const [slot, bits] of [[7, 0x01], [8, 0x04], [10, 0x10]]) none.cpu.write(slotAt(slot) + 0x63, 1, bits)
    none.cpu.write(slotAt(11) + 0x34, 2, 0xffff)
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
    served.penalty(0x2a, served.hit)
    served.called()
    served.check()
    expect(served.check()).toBe(false)
    expect(served.buffer()).toEqual([[0x2a, 0x89]])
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
    expect([plain.buffer(), plain.cpu.read(0xfff07d, 1)]).toEqual([[], 0])
  })

  it('takes one penalty over a stoppage, and forgets it at the drop', () => {
    const g = game()
    g.penalty(TRIPPING, g.hit)
    g.called()
    g.check()
    expect(g.check()).toBe(true)
    expect([0xfff07d, 0xfff07e, 0xfff07f].map((at) => g.cpu.read(at, 1))).toEqual([8, 20, TRIPPING])
    g.cpu.call(target(g.rom, DROP_AT))
    expect([0xfff07d, 0xfff07e, 0xfff07f].map((at) => g.cpu.read(at, 1))).toEqual([0, 0, 0])
    expect(LATE_PENALTY.code.length).toBe(288)
  })
})
