import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { crc32 } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import { applyNhl95Hacks, detectNhl95Hacks, nhl95HackStateChanges, NHL95_HACK_SECTIONS, NHL95_HACK_TITLES, NO_NHL95_HACKS, Nhl95HackError } from '../src/core/nhl95hacks'
import { INTERMISSION_REPORT_CODE95 } from '../src/core/nhl95intreportcode'
import { buildRom, openRom } from '../src/core/rom'
import { goalieCount, type Team } from '../src/core/team'
import { M68k } from './m68k'
import { expectSameBytes } from './samebytes'

// The intermission report in NHL '95: where it goes in and comes out, and its code run over made-up games, every screen
// held to the rules written again here.
const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const localPath = fileURLToPath(new URL('./local.json', import.meta.url))
const local: { nhl95Roms?: string[] } = existsSync(localPath) ? JSON.parse(readFileSync(localPath, 'utf8')) : {}
const roms = ['NHL95/NHL_95.bin', ...(local.nhl95Roms ?? [])].filter((name) => existsSync(path(name)))
const open = (name: string) => openRom(new Uint8Array(readFileSync(path(name))))
const hex = (rom: Uint8Array, at: number, length: number) => Buffer.from(rom.subarray(at, at + length)).toString('hex')

const HOOK = 0x7e3d2
const STEP = '21fc00000708dbb4'
const LENGTH = INTERMISSION_REPORT_CODE95.length / 2

describe("the intermission report in NHL '95", () => {
  it('is a Statistics option, off at first', () => {
    expect(NO_NHL95_HACKS.intermissionReport).toBe(false)
    expect(NHL95_HACK_TITLES.intermissionReport).toBe('Intermission report')
    expect(NHL95_HACK_SECTIONS.find((section) => section.id === 'statistics')!.hacks.at(-1)).toBe('intermissionReport')
    expect(crc32(Uint8Array.from(Buffer.from(INTERMISSION_REPORT_CODE95, 'hex')))).toBe(0x590055ee)
  })

  it.each(roms)('goes in and comes out of %s, with other hacks too', (name) => {
    const rom = open(name)
    const base = detectNhl95Hacks(rom.bytes)
    expect(base.unknown).toEqual([])
    expect(base.choices.intermissionReport).toBe(false)
    expect(hex(rom.bytes, HOOK, 8)).toBe(STEP)

    const on = applyNhl95Hacks(rom, { intermissionReport: true })
    const at = parseInt(hex(on.bytes, HOOK + 2, 4), 16)
    expect(hex(on.bytes, HOOK, 8)).toBe(`4eb9${at.toString(16).padStart(8, '0')}4e71`)
    expect(hex(on.bytes, at, LENGTH)).toBe(INTERMISSION_REPORT_CODE95)
    // It ends with the step it took the place of, and nothing else of the ROM changes.
    expect(INTERMISSION_REPORT_CODE95).toContain(`${STEP}4e75`)
    expect([...rom.bytes].filter((byte, i) => byte !== on.bytes[i] && (i < HOOK || i >= HOOK + 8) && (i < at || i >= at + LENGTH))).toEqual([])
    expect(rom.bytes.subarray(at, at + LENGTH).every((byte) => byte === 0xff)).toBe(true)
    expect(detectNhl95Hacks(buildRom(on))).toEqual({ choices: { ...base.choices, intermissionReport: true }, unknown: [] })
    expect(nhl95HackStateChanges(base, detectNhl95Hacks(on.bytes)).join(' ')).toContain('Intermission report')
    expectSameBytes(applyNhl95Hacks(on, { intermissionReport: false }).bytes, rom.bytes)

    // With the organ after a pause, which goes into the pause too, the season's shootouts, and fighting.
    const others = { organResume: true, seasonShootout: true, nhlShootout: true, threeOnThree: true, fighting: true, instigator: 'always', giveaways: true, timeOnIce: true } as const
    const without = applyNhl95Hacks(rom, others)
    for (const all of [applyNhl95Hacks(on, others), applyNhl95Hacks(without, { intermissionReport: true })]) {
      expect(detectNhl95Hacks(buildRom(all))).toEqual({ choices: { ...base.choices, ...others, intermissionReport: true }, unknown: [] })
      expectSameBytes(applyNhl95Hacks(all, { intermissionReport: false }).bytes, without.bytes)
      const back = Object.fromEntries(Object.keys(others).map((key) => [key, base.choices[key as keyof typeof others]]))
      expectSameBytes(applyNhl95Hacks(all, { ...back, intermissionReport: false }).bytes, rom.bytes)
    }
  })

  it.runIf(roms.length)('is not offered where the code around it, or the code it calls, is not the game’s', () => {
    const rom = open(roms[0])
    for (const at of [HOOK, HOOK + 3, 0x7e3c2, 0x7e3ce, 0x7e3dc, 0xa00e, 0x7a6aa, 0x7c6bf, 0x7c6e8, 0x7cb4e, 0x7cee3, 0x7e540, 0x7f027]) {
      const bytes = rom.bytes.slice()
      bytes[at] ^= 0x01
      expect(detectNhl95Hacks(bytes).unknown).toContain('intermissionReport')
      expect(() => applyNhl95Hacks({ ...rom, bytes }, { intermissionReport: true })).toThrow(Nhl95HackError)
    }
  })
})

// ------------------------------------------------------------ the code run

interface Side {
  shots: number
  ppg: number
  chances: number
  zone: number
  score: number
  faceoffs: number
  checks: number
  passes: number
  completed: number
  shorthanded: number
  breakaways: number
  breakawayGoals: number
  oneTimers: number
  periodGoals: number[]
  periodShots: number[]
  goals: number[]
  // A goalie's: the shots they faced.
  playerShots: number[]
}
interface Game {
  sides: [Side, Side]
  gsp: number
  // sflags7 bit 1: an overtime was started, or the shootout straight after the 3rd.
  overtime: boolean
}
type Line = { x: number; y: number; colour: number; text: string }

const zeros = (count: number) => Array<number>(count).fill(0)
const side = (set: Partial<Side> = {}): Side => ({
  shots: 0, ppg: 0, chances: 0, zone: 0, score: 0, faceoffs: 0, checks: 0, passes: 0, completed: 0, shorthanded: 0, breakaways: 0, breakawayGoals: 0, oneTimers: 0,
  periodGoals: zeros(4), periodShots: zeros(4), goals: zeros(26), playerShots: zeros(26), ...set,
})
const goalsBy = (goals: Record<number, number>) => zeros(26).map((_, i) => goals[i] ?? 0)

const lastName = (name: string) => (name.includes(' ') ? name.slice(name.indexOf(' ') + 1) : name)
const PERIODS = ['the 1st', 'the 2nd', 'the 3rd', 'overtime']
const TITLES = ['1st Intermission', '2nd Intermission', 'Before Overtime', 'Final']

// The rules, as Match Viewer's for NHL 94 (version 3): the facts with their scores, the four with the most, two a page.
// "|" is where a fact of more than 18 characters breaks, the space after it dropped.
function pages({ sides, gsp, overtime }: Game, teams: [Team, Team]): Line[][] {
  const facts: { score: number; text: string }[] = []
  const fact = (score: number, text: string) => facts.push({ score, text })
  const slot = sides.some((s) => s.periodGoals[3] || s.periodShots[3])
  const tied = sides[0].score === sides[1].score
  const period = gsp < 3 ? gsp - 1 : overtime && (slot || tied) ? 3 : 2
  const initials = teams.map((team) => team.names[1])
  const most = (values: number[], from: number, to: number) => {
    let best = from
    for (let i = from; i < to; i++) if (values[i] > values[best]) best = i
    return best
  }
  for (const t of [0, 1]) {
    const [me, them, team, ab, cd] = [sides[t], sides[1 - t], teams[t], initials[t], initials[1 - t]]
    const goalies = goalieCount(team)
    const scorer = most(me.goals, goalies, 26)
    if (me.goals[scorer] >= 3) fact(110, `Hat trick for| ${lastName(team.players[scorer].name)}!`)
    else if (me.goals[scorer] === 2) fact(80, `${lastName(team.players[scorer].name)}| has 2 goals`)
    if (them.score === 0 && them.shots >= 8) fact(50 + 2 * them.shots, `${lastName(team.players[most(me.playerShots, 0, goalies)].name)}| stops all ${them.shots}`)
    const shots = me.shots - them.shots
    if (shots >= 5) fact(30 + 4 * shots + (me.score <= them.score ? 25 : 0), `${ab} outshooting| ${cd} ${me.shots}-${them.shots}`)
    if (me.ppg === 0 && me.chances >= 2) fact(35 + 6 * me.chances, `${ab} 0 for ${me.chances}| on the PP`)
    if (me.ppg >= 2) fact(75, `${ab} power play| ${me.ppg} for ${me.chances}`)
    if (me.faceoffs - them.faceoffs >= 4) fact(25 + 3 * (me.faceoffs - them.faceoffs), `${ab} wins draws| ${me.faceoffs}-${them.faceoffs}`)
    if (me.checks - them.checks >= 4) fact(25 + 3 * (me.checks - them.checks), `${ab} outhitting| ${cd} ${me.checks}-${them.checks}`)
    const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
    if (me.zone >= 60 && 2 * me.zone >= 3 * them.zone) fact(40, `${ab} zone time| ${clock(me.zone)}-${clock(them.zone)}`)
    if (me.breakawayGoals >= 2) fact(70, `${ab}:| ${me.breakawayGoals} breakaway goals`)
    else if (me.breakaways >= 3) fact(30 + 5 * me.breakaways, `${ab} has had| ${me.breakaways} breakaways`)
    if (me.oneTimers >= 2) fact(60, `${ab}:| ${me.oneTimers} one-timer goals`)
    if (me.shorthanded > 0) fact(65, `${ab} scored| shorthanded`)
    if (me.periodGoals[period] >= 2 && them.periodGoals[period] === 0) fact(45 + 10 * me.periodGoals[period], `${ab} scored ${me.periodGoals[period]}| in ${PERIODS[period]}`)
    if (me.passes >= 10 && them.passes >= 10) {
      const [mine, theirs] = [me, them].map((s) => Math.floor((s.completed * 100) / s.passes))
      if (mine - theirs >= 15) fact(mine - theirs + 10, `${ab} passing ${mine}%,| ${cd} ${theirs}%`)
    }
  }
  const [home, away] = sides.map((s) => s.score)
  const ahead = home > away ? 0 : 1
  const score = `${Math.max(home, away)}-${Math.min(home, away)}`
  if (tied) fact(12, `Tied ${home}-${away}| after ${PERIODS[period]}`)
  else if (gsp >= 4) fact(12, `${initials[ahead]} wins ${score}`)
  else fact(12, `${initials[ahead]} leads ${initials[1 - ahead]}| ${score}`)

  const chosen = facts.toSorted((a, b) => b.score - a.score).slice(0, 4).map((each) => each.text)
  const centred = (y: number, colour: number, text: string): Line => ({ x: 20 - Math.floor(text.length / 2), y, colour, text })
  return [chosen.slice(0, 2), chosen.slice(2)]
    .filter((page) => page.length)
    .map((page) => [
      centred(12, 2, TITLES[gsp - 1]),
      ...page.flatMap((text, i) => {
        const y = i ? 19 : 14
        const whole = text.replace('|', '')
        return whole.length <= 18 ? [centred(y, 0, whole)] : text.split('| ').map((row, r) => centred(y + 2 * r, 0, row))
      }),
    ])
}

// The game's routines the code calls, as it leaves them: what is printed is kept, the pads are the test's.
const [X, Y, COLOUR] = [0xffac40, 0xffac42, 0xffac48]
const [HOME, AWAY] = [0xffc288, 0xffc5ee]

function machine(rom: Uint8Array, at: number) {
  let screen: Line[] = []
  let shown: (Line[] | 'menu')[] = []
  let presses: number[] = []
  let frames = 0
  // A season's rosters in the cartridge's memory: read through the game's own routine there ($9952: d0 from, d1 bytes, a0 to).
  const save = new Uint8Array(0x8000)
  const cpu = new M68k(rom, {
    0x9952: (c) => {
      const bytes = c.d[1] & 0xffff
      for (let i = 0; i < bytes; i++) c.write(c.a[0] + i, 1, save[c.d[0] + i])
    },
    0x7f020: (c) => {
      screen = []
      c.d.set([0xdead0000, 0xdead0001, 0xdead0002], 0)
      c.write(0xffac44, 2, 0x8000)
    },
    0x7c6e6: (c) => {
      const length = c.read(c.a[1], 2) - 2
      const text = Array.from({ length }, (_, i) => String.fromCharCode(c.read(c.a[1] + 2 + i, 1))).join('')
      screen.push({ x: c.read(X, 2), y: c.read(Y, 2), colour: c.read(COLOUR, 2), text })
      c.write(X, 2, c.read(X, 2) + length)
      c.a[1] += length + 2
    },
    0x7c6be: () => void frames++,
    0x7a6aa: (c) => {
      c.d.set([0xbeef0000, presses.shift() ?? 0, 0xbeef0002, 0xbeef0003], 0)
      if (screen.length && shown.at(-1) !== screen) shown.push(screen)
    },
    0x7e540: () => void shown.push('menu'),
  })
  const bytes = (to: number, values: number[]) => values.forEach((value, i) => cpu.write(to + i, 1, value))
  const words = (to: number, values: number[]) => values.forEach((value, i) => cpu.write(to + 2 * i, 2, value))
  const run = (game: Game, ids: [number, number], options: { presses?: number[]; flags?: Partial<Record<'sflags12' | 'gmode2' | 'sflags9' | 'season', number>> } = {}) => {
    const flags = { sflags12: 1, gmode2: 0, sflags9: 0, season: 0, ...options.flags }
    cpu.ram.fill(0)
    ;[HOME, AWAY].forEach((base, t) => {
      const s = game.sides[t]
      words(base, [s.shots, s.ppg, s.chances])
      words(base + 0xa, [s.zone, s.score, s.faceoffs, s.checks, s.passes, s.completed])
      cpu.write(base + 0x1e, 4, cpu.read(0x772 + 4 * ids[t], 4))
      cpu.write(base + 0x28, 2, ids[t])
      bytes(base + 0xb6, s.goals)
      bytes(base + 0xea, s.playerShots)
      words(base + 0x344, [...s.periodGoals, ...s.periodShots])
      words(base + 0x358, [s.shorthanded, s.breakaways, s.breakawayGoals])
      words(base + 0x360, [s.oneTimers])
    })
    cpu.write(0xffc020, 2, game.gsp)
    bytes(0xffbf00, [flags.gmode2, 0, game.overtime ? 2 : 0, 0, 0, 0, flags.sflags9])
    cpu.write(0xffbf0c, 1, flags.season ? 0 : 0x40)
    cpu.write(0xffbf0e, 1, flags.sflags12)
    screen = []
    shown = []
    presses = [...(options.presses ?? [])]
    frames = 0
    const kept = Array.from({ length: 15 }, (_, i) => 0x11110000 + i)
    cpu.d.set(kept.slice(0, 8))
    cpu.a.set([...kept.slice(8), 0xfffffdc0])
    cpu.call(at)
    // Every register and the stack as they were, and the step it took the place of done.
    expect([...cpu.d, ...cpu.a]).toEqual([...kept, 0xfffffdc0])
    expect(cpu.read(0xffdbb4, 4)).toBe(0x708)
    return { shown, frames, written: cpu.written, stack: 0xfffdc0 - cpu.lowestStack }
  }
  return { run, save }
}

// Numbers that come out the same each time.
function random(seed: number) {
  let state = seed
  return (from: number, to: number) => {
    state = (Math.imul(state, 1103515245) + 12345) >>> 0
    return from + (Math.floor(state / 65536) % (to - from + 1))
  }
}

// What the code may write to outside the stack: the print place, font, colour, the menu's repeat delay, pausetimeout; and
// with a season's rosters the game's own buffers for them.
const PRINTING = [0xac40, 0xac42, 0xac44, 0xac48, 0xac5a, 0xdbb4]

describe.each(roms)("the intermission report's code run in %s", (name) => {
  const rom = open(name)
  const on = applyNhl95Hacks(rom, { intermissionReport: true })
  const at = parseInt(hex(on.bytes, HOOK + 2, 4), 16)
  const { run, save } = machine(on.bytes, at)
  const teams = rom.teams
  const usable = teams.flatMap((team, i) => (team.players.length > goalieCount(team) ? [i] : []))
  const check = (game: Game, ids: [number, number], options: Parameters<typeof run>[2] = {}, as: [Team, Team] = [teams[ids[0]], teams[ids[1]]]) => {
    const want = pages(game, as)
    const got = run(game, ids, options)
    expect(got.shown).toEqual([...want, 'menu'])
    for (const line of want.flat()) {
      // In the menu's box: characters $B to $1C, rows $C to $15 with one between.
      expect(line.text).toMatch(/^[!-~](.{0,16}[!-~])?$/)
      expect(line.x).toBeGreaterThanOrEqual(0xb)
      expect(line.x + line.text.length - 1).toBeLessThanOrEqual(0x1c)
    }
    return { ...got, text: want.map((page) => page.map((line) => line.text).join(' / ')) }
  }

  it('shows the games it was made for', () => {
    const [a, b] = [usable[0], usable[1]]
    const ab = teams[a].names[1]
    const skater = (team: number, n = 0) => goalieCount(teams[team]) + n
    const name = (team: number, player: number) => lastName(teams[team].players[player].name)
    const of = (sides: [Side, Side], gsp: number, overtime = false) => check({ sides, gsp, overtime }, [a, b]).text

    // Nothing has happened.
    expect(of([side(), side()], 1)).toEqual(['1st Intermission / Tied 0-0 / after the 1st'])
    // A hat trick and a shutout.
    const hatTrick = side({ shots: 12, score: 3, goals: goalsBy({ [skater(a, 3)]: 3 }), periodGoals: [1, 2, 0, 0], playerShots: goalsBy({ 0: 9 }) })
    const [first] = of([hatTrick, side({ shots: 9 })], 2)
    expect(first.replace(' / ', ': ').replaceAll(' / ', ' ')).toBe(`2nd Intermission: Hat trick for ${name(a, skater(a, 3))}! ${name(a, 0)} stops all 9`)
    // A comeback in the 3rd, tied: before overtime, in a playoff's second one too, and won in it.
    const back = (overtime: number) => side({ score: 3 + overtime, shots: 20 + overtime, periodGoals: [0, 0, 3, overtime], periodShots: [5, 5, 10, overtime] })
    const ahead = side({ score: 3, shots: 20, periodGoals: [2, 1, 0, 0], periodShots: [8, 8, 4, 0] })
    expect(of([back(0), ahead], 3)).toEqual([`Before Overtime / ${ab} scored 3 / in the 3rd / Tied 3-3 / after the 3rd`])
    expect(of([back(0), { ...ahead, shots: 21, periodShots: [8, 8, 4, 1] }], 3, true)).toEqual(['Before Overtime / Tied 3-3 / after overtime'])
    expect(of([back(1), ahead], 4, true)).toEqual([`Final / ${ab} wins 4-3`])
    // Not one shot or goal in overtime: tied, so it was overtime; a goal up, so a shootout straight after the 3rd.
    expect(of([back(0), ahead], 4, true)).toEqual(['Final / Tied 3-3 / after overtime'])
    expect(of([{ ...back(0), score: 4 }, ahead], 4, true)[0]).toContain('in the 3rd')
    // Won in the 3rd, with no overtime.
    expect(of([{ ...back(0), score: 4, periodGoals: [0, 0, 4, 0] }, ahead], 4)[0]).toContain(`${ab} scored 4`)
  })

  it('shows every made-up game as the rules have it', () => {
    const pick = random(95)
    let deepest = 0
    let most = 0
    for (let n = 0; n < 1500; n++) {
      // Every team, then any two.
      const ids: [number, number] = n < usable.length ? [usable[n], usable[usable.length - 1 - n]] : [usable[pick(0, usable.length - 1)], usable[pick(0, usable.length - 1)]]
      const gsp = pick(1, 4)
      const overtime = gsp >= 3 && pick(0, 1) === 1
      const played = overtime ? 4 : Math.min(gsp, 3)
      const goals = [1, 3, 8][pick(0, 2)]
      const sides = ids.map((id): Side => {
        const [first, last] = [goalieCount(teams[id]), Math.min(26, teams[id].players.length) - 1]
        const periodGoals = zeros(4).map((_, p) => (p < played && pick(0, 3) ? pick(0, goals) : 0))
        const periodShots = periodGoals.map((count, p) => (p < played ? count + pick(0, 1) * pick(0, 14) : 0))
        const sum = (values: number[]) => values.reduce((total, value) => total + value, 0)
        const scorers = zeros(26)
        for (let i = sum(periodGoals); i > 0; i--) scorers[pick(0, 2) ? pick(first, last) : last]++
        const chances = pick(0, 12)
        const passes = [pick(0, 12), pick(10, 250)][pick(0, 1)]
        return side({
          shots: sum(periodShots), score: sum(periodGoals), periodGoals, periodShots, goals: scorers, chances, ppg: pick(0, 1) * pick(0, chances),
          zone: [pick(0, 90), pick(0, 3599)][pick(0, 1)], faceoffs: pick(0, 60), checks: pick(0, 120), passes, completed: pick(0, passes), shorthanded: pick(0, 3) ? 0 : pick(1, 3),
          breakaways: pick(0, 12), breakawayGoals: pick(0, 3), oneTimers: pick(0, 11), playerShots: zeros(26).map((_, i) => (i < first ? pick(0, 60) : pick(0, 9))),
        })
      }) as [Side, Side]
      // Overtime ahead: tied.
      if (gsp === 3) {
        const [one, two] = sides[0].score < sides[1].score ? sides : [sides[1], sides[0]]
        one.periodGoals[0] += two.score - one.score
        one.score = two.score
      }
      const got = check({ sides, gsp, overtime }, ids)
      expect(got.frames).toBe(192 * (got.shown.length - 1))
      expect([...got.written].map((to) => to & 0xffff).filter((to) => !PRINTING.includes(to))).toEqual([])
      deepest = Math.max(deepest, got.stack)
      most = Math.max(most, got.shown.length)
    }
    expect(most).toBe(3)
    // The code's own frame, registers and calls (the game's routines it prints with are the test's here).
    expect(deepest).toBeLessThan(0x200)
  })

  it("fits every player's name, and a season's rosters", () => {
    for (const id of usable) {
      const team = teams[id]
      const goalies = goalieCount(team)
      const other = usable.find((each) => each !== id)!
      team.players.slice(0, 26).forEach((player, i) => {
        const last = lastName(player.name)
        const texts = []
        if (i < goalies) texts.push(check({ sides: [side({ playerShots: goalsBy({ [i]: 23 }) }), side({ shots: 23 })], gsp: 2, overtime: false }, [id, other]).text[0])
        else for (const goals of [2, 3]) texts.push(check({ sides: [side({ score: goals, goals: goalsBy({ [i]: goals }) }), side()], gsp: 2, overtime: false }, [id, other]).text[0])
        for (const text of texts) expect(text).toContain(last)
      })
    }
    // A season in which every roster is the next team's, backwards from the first skater, and one player was made with
    // Create Player: 28 rosters of 56 bytes from $1B4C (the goalies' count at $34), made players of 32 from $5AA0.
    const season = teams.slice(0, 28).map((_, i): Team => {
      const from = teams[(i + 1) % 28]
      const goalies = goalieCount(from)
      const order = from.players.map((_, n) => (n < goalies ? n : from.players.length - 1 - (n - goalies)))
      order.forEach((n, spot) => {
        save[0x1b4c + 56 * i + 2 * spot] = (i + 1) % 28
        save[0x1b4c + 56 * i + 2 * spot + 1] = n
      })
      save[0x1b80 + 56 * i] = goalies
      return { ...from, names: teams[i].names, players: order.map((n) => from.players[n]) }
    })
    const made = 'Wolfeschlegelst'
    const spot = goalieCount(season[3])
    save.set([0x1e, 2], 0x1b4c + 56 * 3 + 2 * spot)
    save.set([0, 4 + made.length, 0x41, 0x20, ...Buffer.from(made)], 0x5aa0 + 64)
    season[3] = { ...season[3], players: season[3].players.with(spot, { ...season[3].players[spot], name: `A ${made}` }) }
    for (let id = 0; id < 28; id++) {
      const other = (id + 5) % 28
      const first = goalieCount(season[id])
      const game: Game = { sides: [side({ score: 2, goals: goalsBy({ [first]: 2 }) }), side({ score: 3, goals: goalsBy({ [goalieCount(season[other]) + 1]: 3 }) })], gsp: 4, overtime: false }
      const { text } = check(game, [id, other], { flags: { season: 1 } }, [season[id], season[other]])
      expect(text[0]).toContain(lastName(season[id].players[first].name))
    }
  })

  it('turns its pages, and leaves other pauses alone', () => {
    const ids: [number, number] = [usable[0], usable[1]]
    const game: Game = { sides: [side({ shots: 20, score: 2, faceoffs: 20, checks: 30, ppg: 2, chances: 4, shorthanded: 1 }), side({ shots: 5, zone: 100 })], gsp: 1, overtime: false }
    const want = pages(game, [teams[ids[0]], teams[ids[1]]])
    expect(want.length).toBe(2)
    const [START, A, B, C] = [0x80, 0x40, 0x10, 0x20]
    const after = (frames: number, press: number) => [...zeros(frames), press]
    // The first read, before the first page, is of a button already down.
    for (const [presses, count, frames] of [
      [[], 2, 384],
      [[START], 2, 384],
      [after(10, START), 1, 10],
      [after(10, A), 2, 202],
      [after(10, B), 2, 202],
      [after(10, C), 2, 202],
      [[...after(10, C), ...after(4, START)], 2, 15],
      [after(10, 0x01), 2, 384],
    ] as const) {
      const got = run(game, ids, { presses: [...presses] })
      expect(got.shown).toEqual([...want.slice(0, count), 'menu'])
      expect(got.frames).toBe(frames)
    }
    for (const flags of [{ sflags12: 0 }, { gmode2: 1 }, { sflags9: 0x80 }]) {
      const got = run(game, ids, { flags })
      expect([got.shown, [...got.written].map((to) => to & 0xffff)]).toEqual([[], [0xdbb4]])
    }
    expect(run({ ...game, gsp: 0 }, ids).shown).toEqual([])
  })
})
