import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'
import { Snes } from './cpus'
import { expectSameBytes } from './samebytes'

// Replay after a goal (2026-12-30): Goal marks the goal, the whistle's end asks for the replay, and the game loop plays it.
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
// Whether the variables are the SA-1 builds' ($6000 on), from Goal's sta replaydelay.
const isSa1 = (rom: Uint8Array) => rom[find(rom, 'a91e008d....64..a9020085') + 5] >= 0x60
const long = (rom: Uint8Array, at: number) => rom[at] | (rom[at + 1] << 8) | (rom[at + 2] << 16)

describe.skipIf(BUILDS.length === 0)('SNES: replay after a goal', () => {
  it.each(BUILDS)('%s: in, found, out', (name) => {
    const rom = open(name)
    const before = detectSnesHacks(rom.bytes)
    expect(before.unknown).not.toContain('goalReplay')
    expect(before.choices.goalReplay).toBe(false)
    const on = reopen(applySnesHacks(rom, { goalReplay: true }))
    expect(detectSnesHacks(on.bytes)).toEqual({ ...before, choices: { ...before.choices, goalReplay: true } })
    expectSameBytes(buildRom(applySnesHacks(on, { goalReplay: true })), buildRom(on))
    expectSameBytes(buildRom(applySnesHacks(on, { goalReplay: false })), buildRom(rom))
  })

  it.each(BUILDS)('%s: the first version reads as on, is replaced, and comes out', (name) => {
    const rom = open(name)
    const on = reopen(applySnesHacks(rom, { goalReplay: true }))
    const loopAt = find(on.bytes, `22......22......ad${isSa1(rom.bytes) ? 'd875' : 'd815'}890100d0`) + 4
    const at = long(on.bytes, loopAt + 1)
    const block = ((at >> 16) & 0x7f) * 0x8000 + (at & 0x7fff)
    // The exit's look at the shootout (lda shootoutmode / bne), the only one straight after the mark's test: gone, and that test's bne 5 less.
    const shootout = block + Buffer.from(on.bytes.subarray(block, block + 600)).indexOf(Buffer.from(isSa1(rom.bytes) ? 'c95247d027ad817d' : 'c95247d027ad811d', 'hex')) + 5
    expect(shootout).toBeGreaterThan(block + 5)
    const end = shootout + 5 + 41
    const was = on.bytes.slice()
    was.copyWithin(shootout, shootout + 5, end)
    was[shootout - 1] -= 5
    was.fill(0xff, end - 5, end)
    const state = detectSnesHacks(was)
    expect(state.choices.goalReplay).toBe(true)
    expect(state.vaultVersions).toContain('goalReplay')
    expect(detectSnesHacks(on.bytes).vaultVersions).not.toContain('goalReplay')
    const project = openRom(buildRom({ ...on, bytes: was }))
    // As the page's Put in NOSE4Web's version does it; any other change leaves it as it is.
    expectSameBytes(buildRom(applySnesHacks(project, { goalReplay: true }, true)), buildRom(on))
    expectSameBytes(buildRom(applySnesHacks(project, { goalReplay: true })), buildRom(project))
    expectSameBytes(buildRom(applySnesHacks(project, { goalReplay: false })), buildRom(rom))
  })

  it.each(BUILDS)('%s: its code run', (name) => {
    const source = open(name).bytes
    const low = find(source, 'a91e008d....64..a9020085')
    const sa1 = source[low + 5] >= 0x60
    const moved = sa1 ? 0x6000 : 0
    const v = (address: number) => address + moved
    const exitAt = find(source, 'a904001c....a21c0086..a91b0085..22')
    const loopAt = find(source, `22......22......ad${sa1 ? 'd875' : 'd815'}890100d0`) + 4
    // The game's own routines, from ReplayMode.
    const back = find(source, 'a900004822......681a48a5c1d0f5684a48a301f0..22')
    const draw = find(source, `a5c18d${sa1 ? 'db6a' : 'db0a'}22......22......22......22......9c`)
    const pads = find(source, 'a0000022......22......22......a9010085c1a5..890800')
    const start = find(source, `a900080c${sa1 ? 'd875' : 'd815'}22......a9ffff8d....9c`)
    const end = find(source, `a920001c${sa1 ? 'd875' : 'd815'}ad....859bad....859922......a90008`)
    const wait = source[pads + 4] | (source[pads + 5] << 8)
    const waitFrame = long(source, (source[pads + 6] & 0x7f) * 0x8000 + wait - 0x8000 + 2)
    const R = {
      demoread: long(source, loopAt + 1), suba4: long(source, back + 5), adda4: long(source, back + 23), restore: long(source, end + 17),
      clrHor: long(source, start + 7), readPads: long(source, pads + 8), waitFrame,
      sprSort: long(source, draw + 6), frameStart: long(source, draw + 10), setvideo: long(source, draw + 14), frameEnd: long(source, draw + 18),
    }
    const bytes = applySnesHacks(open(name), { goalReplay: true }).bytes.slice()
    const call = (at: number) => {
      expect(bytes[at]).toBe(0x22)
      return long(bytes, at + 1)
    }
    expect([bytes[low + 4], bytes[low + 5], bytes[exitAt + 4], bytes[exitAt + 5]]).toEqual([0xea, 0xea, 0xea, 0xea])
    // Where InProgress goes on after its exit (InProgress_coin), and the exit's own next instruction: an rtl each, to see which it takes.
    const coin = exitAt + 20
    const mark = sa1 ? 0x40a004 : 0x7eeff4
    const fresh = () => {
      const cpu = new Snes(bytes, sa1)
      cpu.dbr = 0x80
      return cpu
    }
    const score = (cpu: Snes, home: number, away: number) => {
      cpu.setWord(v(0x178e), home)
      cpu.setWord(v(0x1790), away)
    }
    const goal = (cpu: Snes) => cpu.run(call(low))

    // A goal is marked, with the goals there will be; not in a highlight, a shootout or on a penalty shot.
    const cpu = fresh()
    score(cpu, 2, 1)
    goal(cpu)
    expect([cpu.word(v(0x0ca9)), cpu.word(mark), cpu.word(mark + 2)]).toEqual([30, 0x4752, 4])
    for (const [address, value] of [[0x15d4, 0x10], [0x1d81, 1], [0x163a, 1], [0x1e9b, 1]]) {
      const other = fresh()
      other.setWord(v(address), value)
      goal(other)
      expect([other.word(v(0x0ca9)), other.word(mark)]).toEqual([30, 0])
    }

    // The whistle's end: "play it" and the exit skipped, or the exit as it was.
    const exits = (which: Snes) => {
      const keep = [bytes[coin], bytes[exitAt + 6]]
      let next = 0
      bytes[coin] = 0x6b
      bytes[exitAt + 6] = 0x1a // inc a: the exit was taken
      bytes[exitAt + 7] = 0x6b
      const after = source[exitAt + 7]
      which.a = 0
      which.run((0x80 | (exitAt >> 15)) * 0x10000 + (exitAt & 0x7fff) + 0x8000)
      next = which.a & 0xffff
      ;[bytes[coin], bytes[exitAt + 6]] = keep
      bytes[exitAt + 7] = after
      return next
    }
    cpu.setWord(v(0x15d4), 0x0104)
    score(cpu, 3, 1)
    // InProgress goes on at InProgress_coin (A still has that address from the code).
    expect(exits(cpu)).toBe((coin & 0x7fff) + 0x8000)
    expect([cpu.word(mark), cpu.word(v(0x15d4))]).toEqual([0x4753, 0x0104])
    // No mark, and a mark left by another game: the exit goes on.
    for (const left of [0, 0x4752]) {
      const other = fresh()
      other.setWord(mark, left)
      other.setWord(mark + 2, 9)
      other.setWord(v(0x15d4), 0x0104)
      expect(exits(other)).toBe(5)
      expect([other.word(mark), other.word(v(0x15d4))]).toEqual([0, 0x0100])
    }

    // A shootout's first goal, with the mark of a game quit after its own first: the mark goes, the exit goes on.
    const shootout = fresh()
    shootout.setWord(mark, 0x4752)
    shootout.setWord(mark + 2, 1)
    shootout.setWord(v(0x1d81), 1)
    shootout.setWord(v(0x15d4), 0x0104)
    score(shootout, 1, 0)
    expect(exits(shootout)).toBe(5)
    expect([shootout.word(mark), shootout.word(v(0x15d4))]).toEqual([0, 0x0100])

    // The game loop: nothing asked for, only demoread; else the replay, once.
    const play = (which: Snes, records: number, pressAt = -1) => {
      const calls: string[] = []
      let at = records
      let shown = 0
      const d7 = 0xc1
      const hooks = new Map<number, () => void>()
      const note = (address: number, key: string, work: () => void = () => {}) =>
        hooks.set(address, () => {
          calls.push(key)
          work()
        })
      note(R.demoread, 'demoread')
      note(R.suba4, 'suba4', () => {
        // As the game's: the oldest record, or the pointer's own, is the end.
        if (at > 0) at--
        which.setWord(d7, at === 0 ? 0 : 2)
        which.setWord(v(0x0f43), 0xffff)
        which.setWord(v(0x13c3), 99)
      })
      note(R.adda4, 'adda4', () => {
        which.setWord(d7, at >= records ? 0 : 2)
        if (at < records) at++
      })
      note(R.restore, 'restore')
      note(R.clrHor, 'clrHor')
      note(R.waitFrame, 'wait', () => which.setWord(0x83, (which.word(0x83) + 1) & 0xffff))
      note(R.readPads, 'readPads', () => {
        which.setWord(v(0x0ac0), shown > 0 && shown === pressAt ? 0x1000 : 0)
      })
      for (const key of ['sprSort', 'frameStart', 'setvideo'] as const) note(R[key], key)
      note(R.frameEnd, 'frameEnd', () => shown++)
      which.run(call(loopAt), hooks)
      return { calls, shown, at }
    }
    expect(play(fresh(), 300).calls).toEqual(['demoread'])
    const objects = Array.from({ length: 12 }, (_, i) => i)
    const ready = () => {
      const other = fresh()
      other.setWord(mark, 0x4753)
      other.setWord(0x83, 0xffc0)
      other.setWord(v(0x15d8), 0x0020)
      other.setWord(v(0x0ceb), 11)
      other.setWord(v(0x0d37), 22)
      other.setWord(v(0x0adb), 3)
      other.setWord(v(0x0d1f), 0x1234)
      other.setWord(v(0x0d21), 0x7e)
      for (const i of objects) {
        other.setWord(v(0x13c3) + i * 2, 20 + i)
        other.setWord(v(0x0f43) + i * 2, i % 6)
      }
      return other
    }
    // 300 records of 2 frames: the last 264 frames or a little over (133 records), then all put back.
    const long300 = ready()
    const all = play(long300, 300)
    expect(all.calls.filter((c) => c === 'suba4').length).toBe(133)
    expect(all.shown).toBe(133)
    expect(all.calls.filter((c) => c === 'clrHor').length).toBe(2)
    expect(all.calls.filter((c) => c === 'wait').length).toBe(266)
    expect(all.calls.slice(-2)).toEqual(['restore', 'clrHor'])
    expect([0x0ceb, 0x0d37, 0x0adb].map((a) => long300.word(v(a)))).toEqual([11, 22, 3])
    for (const i of objects) expect([long300.word(v(0x13c3) + i * 2), long300.word(v(0x0f43) + i * 2)]).toEqual([20 + i, i % 6])
    expect([long300.word(0x99), long300.word(0x9b)]).toEqual([0x1234, 0x7e])
    expect([long300.word(mark), long300.word(v(0x15d8)), long300.word(v(0x0cad)), long300.word(v(0x0cb3))]).toEqual([0, 0, 0xffff, 0xffff])
    expect([long300.word(v(0x0d35)), long300.word(v(0x0d01))]).toEqual([long300.word(0x83), long300.word(0x83)])
    // It plays once only.
    expect(play(long300, 300).calls).toEqual(['demoread'])
    // A goal early in the game: only what there is. And a press ends it.
    expect(play(ready(), 40).shown).toBe(40)
    expect(play(ready(), 300, 10).shown).toBe(10)
  })
})
