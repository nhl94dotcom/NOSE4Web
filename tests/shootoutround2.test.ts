import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { readU16LE, readU32 } from '../src/core/bytes'
import { checkProject } from '../src/core/check'
import { isRound2Draw, playoffsFromRound2, playoffsRound2Offered, round2Draws } from '../src/core/menuteams'
import { applyNhl95Hacks, detectNhl95Hacks } from '../src/core/nhl95hacks'
import { buildRom, openRom, type RomProject } from '../src/core/rom'
import { findCodeAll } from '../src/core/snes'
import { applySnesHacks, detectSnesHacks } from '../src/core/sneshacks'
import { SettingsEditor } from '../src/SettingsEditor'
import { Genesis, Snes } from './cpus'
import { expectSameBytes } from './samebytes'
import { isSa1 } from './sneshelp'

// Shootout shooters from Sc1 and Playoffs start in round 2 on the SNES and NHL '95 (the Genesis game's are in
// hacks.test.ts): the bytes, and the games' own playoff and shootout code run from the ROMs.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { snesRoms?: string[]; nhl95Roms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const SNES = ['NHL94.smc', ...(local.snesRoms ?? [])].filter((name) => existsSync(path(name)))
const NHL95 = ['NHL95/NHL_95.bin', ...(local.nhl95Roms ?? [])].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (rom: Uint8Array, at: number, n: number) => Buffer.from(rom.subarray(at, at + n)).toString('hex')
const changed = (a: Uint8Array, b: Uint8Array) => [...a.keys()].filter((i) => a[i] !== b[i])
let seed = 1
const random = () => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) / 0x1000000
// The same games in each test, whichever others run.
beforeEach(() => {
  seed = 1
})

const TEAMS = 10
const withDraws = (project: RomProject, draws: number[][]): RomProject => openRom(buildRom({ ...project, settings: { ...project.settings, playoffDraws: draws } }))
const leagueTen = (project: RomProject) => withDraws(project, round2Draws([...Array(TEAMS).keys()], project.settings.playoffDraws.length, random))

// One playoffs as the game's code has them, whichever game.
interface Playoffs {
  // Starts new playoffs for the team, best of 7 or not.
  start: (team: number, best: boolean) => void
  // Ends the game being played, the other scores drawn, and goes on from the password or the saved playoffs.
  end: (won: boolean) => void
  round: () => number
  slot: () => number
  // The user's game, or -1; the round's games, by team.
  game: () => number
  games: () => number[][]
  mode: () => number
}

function playThrough(po: Playoffs, team: number, best: boolean, firstRound: number) {
  po.start(team, best)
  expect(po.round()).toBe(firstRound)
  if (firstRound === 1) expect(po.slot() % 2).toBe(0)
  let field = new Set(po.games().flat())
  expect(field.size).toBe(16 >> firstRound)
  let played = 0
  for (let round = firstRound; round < 4; round++) {
    let losses = 0
    for (let game = 0; po.round() === round; game++) {
      const games = po.games()
      expect(games.length).toBe(8 >> round)
      // Every team once, those of the round before that won.
      expect(new Set(games.flat()).size).toBe(games.length * 2)
      expect(games.flat().every((each) => field.has(each))).toBe(true)
      expect(games[po.game()]).toContain(team)
      const lose = best && losses < 3 && random() < 0.4
      if (lose) losses++
      po.end(!lose)
      played++
      expect(game).toBeLessThan(best ? 7 : 1)
    }
    expect(po.round()).toBe(round + 1)
    if (round < 3) field = new Set(po.games().flat())
  }
  return played
}

// ------------------------------------------------------------------- SNES
const long = (rom: Uint8Array, at: number) => readU16LE(rom, at) | (rom[at + 2] << 16)
const one = (rom: Uint8Array, pattern: string) => {
  const found = findCodeAll(rom, pattern)
  expect(found.length, pattern).toBe(1)
  return found[0].at
}

function snesPlayoffs(rom: Uint8Array): Playoffs {
  const sa1 = isSa1(rom)
  const bankOf = (at: number) => ((0x80 | (at >> 15)) << 16) | (at % 0x8000) | 0x8000
  const newPo = one(rom, 'a5..8f......a9..008f......a907008d....af......c90200f0')
  const start = findCodeAll(rom, '22......291f0085').filter(({ at }) => at < newPo && at > newPo - 0x60).at(-1)!.at
  const encode = one(rom, 'af......d0034c....a901008f......22......22......af......c90400f0')
  const resolve = one(rom, 'af......0a85..64..aaad....9f......ad....9f......22')
  const treeCode = one(rom, 'a9..0085..a9....85..a9....1865..85..a9..0085..a00e0084')
  const figure = one(rom, 'af......d0034c....af......d0034c....c90400d0034c....22')
  const password = findCodeAll(rom, 'a980000f......8f......a90200')[0].at
  const at = {
    postarts: long(rom, newPo + 3),
    round: long(rom, newPo + 10),
    mode: long(rom, newPo + 20),
    slot: long(rom, newPo - 3),
    resolve: long(rom, encode + 17),
    makeTree: long(rom, encode + 21),
    encode: bankOf(encode),
    gamenum: long(rom, resolve + 1),
    score: readU16LE(rom, resolve + 11),
    gss1: long(rom, resolve + 14),
    gss2: long(rom, resolve + 21),
    potree: readU16LE(rom, treeCode + 6) | (rom[treeCode + 1] << 16),
    notdemo: long(rom, figure + 1),
    password: long(rom, password + 4),
  }
  expect(bankOf(resolve)).toBe(at.resolve)
  // The team: the first lda.l after NewPO's start.
  const team = long(rom, start + findCodeAll(rom.subarray(start, newPo), 'af......85..c9..00')[0].at + 1)
  // DecodePW: jsl PWtoBits / jml ReadPassBits, the one EncodePW's jsl ReadPassBits goes to.
  const back = findCodeAll(rom.subarray(encode, encode + 0xc0), '22......5c......').map((each) => each.at + encode).filter((each) => long(rom, each + 5) === at.makeTree)
  expect(back.length).toBe(1)
  const readBits = long(rom, back[0] + 1)
  const le = (value: number) => [value, value >> 8, value >> 16].map((byte) => (byte & 0xff).toString(16).padStart(2, '0')).join('')
  const decode = bankOf(one(rom, `22......5c${le(readBits)}`))
  // The teams of the round's games (gst1, gst2), from FigureJoy: cmp.l gst1,x / beq / cmp.l gst2,x.
  const games = figure + findCodeAll(rom.subarray(figure, figure + 0x80), 'df......f0..df......f0')[0].at
  const gst1 = long(rom, games + 1)
  const gst2 = long(rom, games + 7)

  let cpu = new Snes(rom, sa1)
  const fresh = () => {
    const next = new Snes(rom, sa1)
    next.setWord(at.notdemo, 0xffff)
    return next
  }
  const round = () => cpu.word(at.round)
  return {
    start(which, best) {
      cpu = fresh()
      cpu.setWord(at.mode, best ? 3 : 2)
      cpu.setWord(team, which)
      cpu.setWord(0xad5 + (sa1 ? 0x6000 : 0), Math.floor(random() * 0x4000))
      cpu.run(bankOf(start))
    },
    end(won) {
      const game = cpu.word(at.gamenum)
      const user = cpu.read(at.potree + cpu.word(at.slot))
      for (let g = 0; g < 8 >> round(); g++) {
        const [a, b] = random() < 0.5 ? [4, 2] : [1, 3]
        cpu.setWord(at.gss1 + g * 2, a)
        cpu.setWord(at.gss2 + g * 2, b)
      }
      const first = cpu.word(gst1 + game * 2) === user
      cpu.setWord(0x800000 | at.score, first === won ? 5 : 2)
      cpu.setWord(0x800000 | (at.score + 2), first === won ? 2 : 5)
      cpu.run(at.encode)
      if (cpu.word(at.round) === 4 || cpu.word(at.gamenum) & 0x8000) return
      // Power off, and the password typed in.
      const next = fresh()
      next.setWord(at.mode, cpu.word(at.mode))
      for (let i = 0; i < 0x40; i++) next.write(at.password + i, cpu.read(at.password + i))
      next.run(decode)
      next.run(at.makeTree)
      cpu = next
    },
    round,
    slot: () => cpu.word(at.slot),
    game: () => (cpu.word(at.gamenum) << 16) >> 16,
    games: () => Array.from({ length: 8 >> round() }, (_, g) => [cpu.word(gst1 + g * 2), cpu.word(gst2 + g * 2)]),
    mode: () => cpu.word(at.mode),
  }
}

describe.skipIf(SNES.length === 0)('the SNES', () => {
  for (const name of SNES) {
    it(`${name}: in, out, one byte each, with the shootout options and fighting`, () => {
      const project = open(name)
      const before = detectSnesHacks(project.bytes)
      expect(before.unknown).not.toContain('shootoutSc1')
      expect(before.unknown).not.toContain('playoffsRound2')
      expect([before.choices.shootoutSc1, before.choices.playoffsRound2]).toEqual([false, false])
      expect(playoffsRound2Offered(project.bytes, project.game)).toBe(true)
      expect(playoffsFromRound2(project.bytes, project.game)).toBe(false)
      const on = applySnesHacks(project, { shootoutSc1: true, playoffsRound2: true })
      const places = changed(project.bytes, on.bytes)
      expect(places.map((at) => [project.bytes[at], on.bytes[at]]).sort()).toEqual([[0, 1], [0x0c, 6]])
      expect(detectSnesHacks(on.bytes).choices).toMatchObject({ shootoutSc1: true, playoffsRound2: true })
      expect(playoffsFromRound2(on.bytes, on.game)).toBe(true)
      expectSameBytes(applySnesHacks(on, { shootoutSc1: false, playoffsRound2: false }).bytes, project.bytes)
      // With each other shootout option and fighting, where the ROM can have them, in either order.
      for (const other of ['seasonShootout', 'nhlShootout', 'shootoutInjuries', 'fighting', 'nlcDefault', 'offPlaysSc1'] as const) {
        if (before.unknown.includes(other) || before.notOffered?.[other] || before.choices[other]) continue
        const first = applySnesHacks(applySnesHacks(project, { [other]: true }), { shootoutSc1: true, playoffsRound2: true })
        expect(detectSnesHacks(first.bytes).choices).toMatchObject({ [other]: true, shootoutSc1: true, playoffsRound2: true })
        expectSameBytes(applySnesHacks(on, { [other]: true }).bytes, first.bytes, other)
        expectSameBytes(applySnesHacks(first, { [other]: false }).bytes, on.bytes, other)
      }
    })

    it(`${name}: the shootout's lists, run`, () => {
      const project = open(name)
      const on = applySnesHacks(project, { shootoutSc1: true })
      const list = one(project.bytes, 'a4..a9..0085..b9....85..a0..001877..85..a9070085..e220a7..87')
      const begin = list - 24
      expect(hex(project.bytes, begin, 3)).toBe('a90000')
      const homeList = readU16LE(project.bytes, begin + 6)
      const awayList = readU16LE(project.bytes, begin + 20)
      const table = readU16LE(project.bytes, list + 8)
      const bank = project.bytes[list + 3]
      for (const [rom, line] of [[project.bytes, 0], [on.bytes, 1]] as const) {
        for (let t = 0; t < project.teams.length; t++) {
          const side = t % 2 ? 2 : 0
          const cpu = new Snes(rom, isSa1(rom))
          // The team's address as the game has it: the table of pointers.
          const address = readU16LE(rom, (bank & 0x7f) * 0x8000 + (project.game.teamTableOffset % 0x8000) + t * 4)
          const low = isSa1(rom) ? 0x6000 : 0
          expect(table >= low).toBe(true)
          cpu.setWord(0x800000 | (table + side), address)
          cpu.setWord(rom[list + 1], side)
          cpu.run(((0x80 | (begin >> 15)) << 16) | (begin % 0x8000) | 0x8000)
          const to = side ? awayList : homeList
          expect(Array.from({ length: 8 }, (_, i) => cpu.read(0x800000 | (to + i))), `team ${t}`).toEqual(project.teams[t].lines[line].slice(0, 8))
        }
      }
    })

    it(`${name}: whole playoffs, run, with the password between games`, () => {
      const project = open(name)
      expect(project.settings.playoffDraws[0]).toHaveLength(16)
      // As the game is, 4 rounds of 16 teams: the run itself checked.
      const full = snesPlayoffs(project.bytes)
      const team = project.settings.playoffDraws[0][5]
      expect(playThrough(full, team, false, 0)).toBe(4)
      playThrough(full, team, true, 0)
      const league = leagueTen(project)
      const on = applySnesHacks(league, { playoffsRound2: true })
      const po = snesPlayoffs(on.bytes)
      for (let t = 0; t < TEAMS; t++) {
        for (let run = 0; run < (name === 'NHL94.smc' ? 2 : 1); run++) {
          expect(playThrough(po, t, false, 1)).toBe(3)
          playThrough(po, t, true, 1)
        }
        // A loss ends them, and new playoffs are next.
        po.start(t, false)
        po.end(false)
        expect([po.game(), po.mode()]).toEqual([-1, 2])
      }
    }, 120000)
  }

  it('Check ROM: the pairs only with the option on, and other draws not with it', () => {
    const project = open(SNES[0])
    const draws = (p: RomProject) => checkProject(p).filter((finding) => finding.where === 'Playoff draws').map((finding) => finding.message)
    const league = leagueTen(project)
    expect(league.settings.playoffDraws.every(isRound2Draw)).toBe(true)
    expect(draws(league).some((message) => /"Playoffs start in round 2" is off/.test(message))).toBe(true)
    expect(draws(applySnesHacks(league, { playoffsRound2: true })).filter((message) => /start in round 2|twice/.test(message))).toEqual([])
    expect(draws(applySnesHacks(project, { playoffsRound2: true })).some((message) => /is on, but the draws are not laid out/.test(message))).toBe(true)
    expect(draws(project).filter((message) => /round 2/.test(message))).toEqual([])
  })
})

it.each([...SNES.slice(0, 1), ...NHL95.slice(0, 1)])('%s: Game settings has the button for round 2, where the option can go in', (name) => {
  const { game, settings, teams, bytes } = open(name)
  const page = (round2Offered: boolean) =>
    renderToStaticMarkup(createElement(SettingsEditor, { game, settings, original: settings, teamNames: teams.map((team) => team.names[0]), onChange: () => {}, round2Offered }))
  expect(page(playoffsRound2Offered(bytes, game))).toContain('Fill the draws for round 2</button>')
  expect(page(false)).not.toContain('Fill the draws for round 2</button>')
})

// --------------------------------------------------------------- NHL '95
const R95 = {
  bosgames: 0xffcaa8, round: 0xffcaaa, slot: 0xffcaac, winBits: 0xffcab0, potree: 0xffcab2, games: 0xffca24, gamenum: 0xffcaa4, mode: 0xffcc4c, players: 0xffcc4e, team: 0xffcc50,
  demo: 0xffcc68, saved: 0xffcc8c, home: 0xffc294, away: 0xffc5fa, seed: 0, homeTeam: 0xffbf54, visTeam: 0xffbf56, shootoutTeam: 0xffd1a0, homeList: 0xffd192,
}
const NEW_PO95 = 0x879f2
const ENCODE95 = 0x8756e
const CONTINUE95 = 0x8797c
const SHOOTERS95 = 0x9da94

function playoffs95(rom: Uint8Array): Playoffs {
  expect(hex(rom, NEW_PO95, 4)).toBe('70204eb9')
  expect(hex(rom, ENCODE95, 4)).toBe('4a78cc4e')
  expect(hex(rom, CONTINUE95, 6)).toBe('48e7fff0367c')
  const random0 = readU32(rom, NEW_PO95 + 4)
  const save = readU32(rom, one(rom, '367ccc8c6100....4eb9........083800') + 10)
  let cpu = new Genesis(rom)
  const hooks = new Map([
    [random0, () => void (cpu.d[0] = Math.floor(random() * (cpu.d[0] & 0xffff)))],
    [save, () => {}],
  ])
  const fresh = () => {
    const next = new Genesis(rom)
    next.a[7] = 0xfffff0
    next.write(R95.demo, 1, 2)
    next.write(R95.players, 1, 2)
    return next
  }
  const round = () => cpu.read(R95.round, 2)
  return {
    start(which, best) {
      cpu = fresh()
      cpu.write(R95.mode, best ? 3 : 2, 2)
      cpu.write(R95.team, which, 2)
      cpu.write(R95.winBits, Math.floor(random() * 0x4000), 2)
      cpu.run(NEW_PO95, hooks)
    },
    end(won) {
      const game = cpu.read(R95.gamenum, 2)
      const user = cpu.read(R95.potree + cpu.read(R95.slot, 2), 1)
      for (let g = 0; g < 8 >> round(); g++) {
        const [a, b] = random() < 0.5 ? [4, 2] : [1, 3]
        cpu.write(R95.games + g * 16 + 10, a, 2)
        cpu.write(R95.games + g * 16 + 12, b, 2)
      }
      const first = cpu.read(R95.games + game * 16, 2) === user
      cpu.write(R95.home, first === won ? 5 : 2, 2)
      cpu.write(R95.away, first === won ? 2 : 5, 2)
      cpu.run(ENCODE95, hooks)
      if (round() === 4 || cpu.read(R95.gamenum, 2) & 0x8000) return
      // Power off, and Continue Playoffs.
      const next = fresh()
      next.write(R95.mode, cpu.read(R95.mode, 2), 2)
      for (let i = 0; i < 10; i++) next.write(R95.saved + i, cpu.read(R95.saved + i, 1), 1)
      cpu = next
      cpu.run(CONTINUE95, hooks)
    },
    round,
    slot: () => cpu.read(R95.slot, 2),
    game: () => (cpu.read(R95.gamenum, 2) << 16) >> 16,
    games: () => Array.from({ length: 8 >> round() }, (_, g) => [cpu.read(R95.games + g * 16, 2), cpu.read(R95.games + g * 16 + 2, 2)]),
    mode: () => cpu.read(R95.mode, 2),
  }
}

describe.skipIf(NHL95.length === 0)("NHL '95", () => {
  for (const name of NHL95) {
    it(`${name}: in, out, with the shootout options and fighting`, () => {
      const project = open(name)
      const before = detectNhl95Hacks(project.bytes)
      expect([before.choices.shootoutSc1, before.choices.playoffsRound2]).toEqual([false, false])
      expect(before.unknown).not.toContain('shootoutSc1')
      expect(before.unknown).not.toContain('playoffsRound2')
      expect(hex(project.bytes, 0x9dab0, 6)).toBe('227c00207c28')
      expect(hex(project.bytes, 0x87a30, 10)).toBe('4278caaa31fc0007caa8')
      expect(playoffsRound2Offered(project.bytes, project.game)).toBe(true)
      const on = applyNhl95Hacks(project, { shootoutSc1: true, playoffsRound2: true })
      expect(hex(on.bytes, 0x9dab0, 6)).toBe('227c00207c38')
      expect(hex(on.bytes, 0x87a30, 10)).toBe('21fc00070001caa84e71')
      expect(changed(project.bytes, on.bytes).every((at) => at === 0x9dab5 || (at >= 0x87a30 && at < 0x87a3a) || (at >= 0x18e && at < 0x190))).toBe(true)
      expect(detectNhl95Hacks(on.bytes).choices).toMatchObject({ shootoutSc1: true, playoffsRound2: true })
      expect(playoffsFromRound2(on.bytes, on.game)).toBe(true)
      expectSameBytes(applyNhl95Hacks(on, { shootoutSc1: false, playoffsRound2: false }).bytes, project.bytes)
      for (const other of ['seasonShootout', 'nhlShootout', 'shootoutInjuries', 'fighting'] as const) {
        if (before.unknown.includes(other) || before.choices[other]) continue
        const first = applyNhl95Hacks(applyNhl95Hacks(project, { [other]: true }), { shootoutSc1: true, playoffsRound2: true })
        expect(detectNhl95Hacks(first.bytes).choices).toMatchObject({ [other]: true, shootoutSc1: true, playoffsRound2: true })
        expectSameBytes(applyNhl95Hacks(on, { [other]: true }).bytes, first.bytes, other)
        expectSameBytes(applyNhl95Hacks(first, { [other]: false }).bytes, on.bytes, other)
      }
      // Not where the code around is another's.
      const otherCode = project.bytes.slice()
      otherCode[0x9dabb] ^= 1
      otherCode[0x87a29] ^= 1
      expect(detectNhl95Hacks(otherCode).unknown).toEqual(expect.arrayContaining(['shootoutSc1', 'playoffsRound2']))
    })

    it(`${name}: the shootout's lists, run`, () => {
      const project = open(name)
      for (const [rom, line] of [[project.bytes, 0], [applyNhl95Hacks(project, { shootoutSc1: true }).bytes, 1]] as const) {
        for (const [home, visitors, away] of [[0, 9, false], [27, 3, false], [0, 9, true], [5, 27, true]] as const) {
          const cpu = new Genesis(rom)
          cpu.a[7] = 0xfffff0
          // Save RAM's lines, 8 lines of 8 a team: the team, line and place can be told from each number.
          for (let t = 0; t < 28; t++) for (let i = 0; i < 64; i++) cpu.save[0x7c28 + t * 0x82 + i * 2 + 1] = 1 + ((t * 64 + i) % 251)
          cpu.write(R95.homeTeam, home, 2)
          cpu.write(R95.visTeam, visitors, 2)
          cpu.write(R95.shootoutTeam, away ? 1 : 0, 2)
          cpu.run(SHOOTERS95)
          const end = away ? R95.shootoutTeam : R95.homeList
          const list = Array.from({ length: 6 }, (_, i) => cpu.read(end - 2 - i * 2, 2))
          expect(list).toEqual(Array.from({ length: 6 }, (_, i) => ((away ? visitors : home) * 64 + line * 8 + i) % 251))
        }
      }
    })

    it(`${name}: whole playoffs, run, with Continue Playoffs between games`, () => {
      const project = open(name)
      const full = playoffs95(project.bytes)
      const team = project.settings.playoffDraws[0][5]
      expect(playThrough(full, team, false, 0)).toBe(4)
      playThrough(full, team, true, 0)
      const league = leagueTen(project)
      const on = applyNhl95Hacks(league, { playoffsRound2: true })
      const po = playoffs95(on.bytes)
      for (let t = 0; t < TEAMS; t++) {
        for (let run = 0; run < 3; run++) {
          expect(playThrough(po, t, false, 1)).toBe(3)
          playThrough(po, t, true, 1)
        }
        po.start(t, false)
        po.end(false)
        expect([po.game() < 0, po.mode()]).toEqual([true, 2])
      }
      const messages = checkProject(league).filter((finding) => finding.where === 'Playoff draws').map((finding) => finding.message)
      expect(messages.some((message) => /"Playoffs start in round 2" is off/.test(message))).toBe(true)
      expect(checkProject(on).filter((finding) => finding.where === 'Playoff draws' && /start in round 2|twice/.test(finding.message))).toEqual([])
    }, 60000)
  }
})
