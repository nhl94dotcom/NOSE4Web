import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { expandTeamSpace } from '../src/core/expand'
import { hackValueText, NO_HACKS, REFEREE_TEXTS, SEASON_TIES_TEXTS, THREE_ON_THREE_TEXTS, type HackChoices } from '../src/core/hacks'
import { gapsFilledText } from '../src/core/linegaps'
import { playerRole, repeatedLineSlots } from '../src/core/lines'
import { overallRating } from '../src/core/rating'
import { openRom, type RomProject } from '../src/core/rom'
import { deletePlayer, forwardsNowDefence, insertSkater, MAX_FORWARDS, transferPlayers } from '../src/core/roster'
import { goalieCount, teamLabels, type Team } from '../src/core/team'
import { FREE_AGENTS, trade } from '../src/core/trade'

const romPath = fileURLToPath(new URL('../../nhl94.bin', import.meta.url))
const hasRom = existsSync(romPath)
const open = () => expandTeamSpace(openRom(new Uint8Array(readFileSync(romPath))))

const [ANAHEIM, BOSTON, MONTREAL] = [0, 1, 11]
const [NLC, SC1, SC2, CHK, PP1, PP2, PK1, PK2] = [0, 1, 2, 3, 4, 5, 6, 7]
const EA = 6
const overall = (project: RomProject, team: Team, position: number) => overallRating(team.players[position - 1].attributes, false, project.game)
const withTeam = (project: RomProject, t: number, team: Team) => ({ ...project, teams: project.teams.map((old, i) => (i === t ? team : old)) })
const forwardsOf = (team: Team) => team.players.slice(goalieCount(team), goalieCount(team) + team.forwards)

describe.skipIf(!hasRom)('the places on the lines of a skater who has gone', () => {
  it('go to the best spare player of the same kind', () => {
    const project = open()
    expect(project.game.lineLabels).toEqual(['NLC', 'Sc1', 'Sc2', 'Chk', 'PP1', 'PP2', 'PK1', 'PK2'])
    const team = project.teams[BOSTON]
    for (let i = goalieCount(team); i < team.players.length; i++) {
      const next = deletePlayer(team, i, project.game)
      next.lines.forEach((line, l) => {
        expect(repeatedLineSlots(line)).toEqual([])
        for (let slot = 1; slot <= EA; slot++) {
          if (team.lines[l][slot] !== i + 1) continue
          // As good as anyone of the kind who is not on the line, nor on another that takes turns with it.
          const role = slot === 1 || slot === 2 ? 'defence' : 'forward'
          expect(playerRole(next, line[slot])).toBe(role)
          const turns = (slot !== EA && [[SC1, SC2, CHK], [PP1, PP2], [PK1, PK2]].find((unit) => unit.includes(l))) || [l]
          const taken = new Set(turns.flatMap((t) => next.lines[t].slice(1, t === l ? 7 : 6)))
          const spare = next.players.map((_, p) => p + 1).filter((p) => playerRole(next, p) === role && !taken.has(p))
          for (const p of spare) expect(overall(project, next, p)).toBeLessThanOrEqual(overall(project, next, line[slot]))
        }
      })
    }
  })

  it('go to the star who comes in the trade, and the page can say so', () => {
    const project = open()
    const [boston, montreal] = [project.teams[BOSTON], project.teams[MONTREAL]]
    const centre = boston.lines[NLC][4] - 1
    const theirs = montreal.lines[NLC][4] - 1
    // Better than anyone.
    const star = { ...montreal.players[theirs], attributes: montreal.players[theirs].attributes.map((v, a) => (a === 0 ? v : 6)) }
    const ready = withTeam(project, MONTREAL, { ...montreal, players: montreal.players.map((p, i) => (i === theirs ? star : p)) })
    const after = trade(ready, { team: BOSTON, picks: [centre] }, { team: MONTREAL, picks: [theirs] })
    const next = after.teams[BOSTON]
    expect(next.players[next.lines[NLC][4] - 1]).toBe(star)
    const text = gapsFilledText(boston, next, project.game)
    expect(text).toContain(`${star.name} at NLC C`)
    expect(text).not.toContain(boston.players[centre].name)
    expect(gapsFilledText(boston, boston, project.game)).toBe('')
    // Both teams' forwards and defence as many as before, everyone else on the lines where they were.
    expect([next.forwards, next.defense]).toEqual([boston.forwards, boston.defense])
    boston.lines.forEach((line, l) => line.forEach((p, slot) => slot < 7 && p !== centre + 1 && expect(next.players[next.lines[l][slot] - 1]).toBe(boston.players[p - 1])))
  })

  it('stay filled by someone on a short roster', () => {
    const project = open()
    let team = project.teams[ANAHEIM]
    while (team.players.length > 8) {
      team = deletePlayer(team, team.players.length > 10 ? team.players.length - 1 : goalieCount(team), project.game)
      for (const line of team.lines) for (const position of line.slice(0, 7)) expect(position >= 1 && position <= team.players.length).toBe(true)
      for (const line of team.lines) if (team.players.length - goalieCount(team) >= 6) expect(repeatedLineSlots(line)).toEqual([])
    }
  })
})

describe.skipIf(!hasRom)('a forward for a team with all the forwards it can have', () => {
  // Anaheim with 15 forwards.
  const full = () => {
    const project = open()
    let team = project.teams[ANAHEIM]
    while (team.forwards < MAX_FORWARDS) team = insertSkater(team, { ...team.players[5], name: `Forward ${team.forwards}` }, true)
    return withTeam(project, ANAHEIM, team)
  }

  it('plays defence there, and a message says who', () => {
    const project = full()
    const labels = teamLabels(project.teams, project.game)
    const boston = project.teams[BOSTON]
    const first = goalieCount(boston)
    const [a, b] = [boston.players[first], boston.players[first + 1]]
    const one = { ...project, teams: transferPlayers(project.teams, BOSTON, [first], ANAHEIM, project.game) }
    expect(one.teams[ANAHEIM].forwards).toBe(MAX_FORWARDS)
    expect(one.teams[ANAHEIM].players.at(-1)).toBe(a)
    expect(forwardsNowDefence(project, one, labels, true)).toBe(`${labels[ANAHEIM]} would have 15 forwards, the most a team can: ${a.name} would play defence there.`)
    const two = { ...project, teams: transferPlayers(project.teams, BOSTON, [first, first + 1], ANAHEIM, project.game) }
    expect(forwardsNowDefence(project, two, labels, false)).toBe(`${labels[ANAHEIM]} has 15 forwards, the most a team can: ${a.name} and ${b.name} play defence there.`)
    // Not a defenceman, nor a move to a team with room.
    const defender = boston.players.length - 1
    expect(forwardsNowDefence(project, { teams: transferPlayers(project.teams, BOSTON, [defender], ANAHEIM) }, labels, true)).toBe('')
    expect(project.teams[MONTREAL].forwards).toBeLessThan(MAX_FORWARDS)
    expect(forwardsNowDefence(project, { teams: transferPlayers(project.teams, ANAHEIM, [goalieCount(project.teams[ANAHEIM])], MONTREAL) }, labels, true)).toBe('')
  })

  it('stays a forward in a trade for one of theirs, or for fewer than leave', () => {
    const project = full()
    const labels = teamLabels(project.teams, project.game)
    const [from, to] = [goalieCount(project.teams[BOSTON]), goalieCount(project.teams[ANAHEIM])]
    const player = project.teams[BOSTON].players[from]
    const after = trade(project, { team: BOSTON, picks: [from] }, { team: ANAHEIM, picks: [to] })
    expect(forwardsOf(after.teams[ANAHEIM])).toContain(player)
    expect(forwardsNowDefence(project, after, labels, true)).toBe('')
    // Two forwards for one: one of them plays defence. A free agent too.
    const two = trade(project, { team: BOSTON, picks: [from, from + 1] }, { team: ANAHEIM, picks: [to] })
    expect(forwardsNowDefence(project, two, labels, true)).toContain(`${project.teams[BOSTON].players[from + 1].name} would play defence`)
    const released = trade(project, { team: BOSTON, picks: [from] }, { team: FREE_AGENTS, picks: [] })
    expect(forwardsNowDefence(released, trade(released, { team: ANAHEIM, picks: [] }, { team: FREE_AGENTS, picks: [0] }), labels, true)).toContain(player.name)
  })
})

describe('a hack choice in words', () => {
  it('tells every choice of a menu from the others', () => {
    const menus: Partial<Record<keyof HackChoices, string[]>> = {
      seasonTies: Object.keys(SEASON_TIES_TEXTS),
      threeOnThree: Object.keys(THREE_ON_THREE_TEXTS),
      referees: Object.keys(REFEREE_TEXTS),
      threeStars: ['original', 'linesOff', 'linesOn'],
      weightFix: ['off', 'simple', 'on'],
      checkFix: ['off', 'all120', 'all240'],
      bodychecks: ['off', 'earlier', 'on'],
      puckColours: ['rink', 'crowd', 'home', 'away'],
      netColours: ['rink', 'crowd', 'home', 'away'],
      lineNames: [NO_HACKS.lineNames, 'A|B|C|D|E|F|G|H'],
      cardLineTitle: [NO_HACKS.cardLineTitle, 'Top Line'],
      nlcRosterTitle: [NO_HACKS.nlcRosterTitle, 'NLC'],
    }
    for (const [key, values] of Object.entries(menus) as [keyof HackChoices, string[]][]) {
      const texts = values.map((value) => hackValueText(key, { ...NO_HACKS, [key]: value } as HackChoices))
      expect([key, new Set(texts).size]).toEqual([key, values.length])
    }
    // No choice that is words falls through to "off".
    for (const key of Object.keys(NO_HACKS) as (keyof HackChoices)[]) {
      const value = NO_HACKS[key]
      if (typeof value === 'string' && value !== 'off' && value !== 'none') expect([key, hackValueText(key, NO_HACKS)]).not.toEqual([key, 'off'])
    }
  })
})
