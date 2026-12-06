import type { GameConfig } from './games'
import { fillGaps, type LineGap } from './linegaps'
import { LINE_SLOTS } from './lines'
import { goalieCount, type Player, type Team } from './team'

// Limits NOSE enforces because of the game engine.
export const MAX_ROSTER = 26
export const MIN_ROSTER = 5
const MAX_COUNT = 15
export const MAX_FORWARDS = MAX_COUNT

// Fits the forward and defence counts to the roster, keeping `forwards` if it can.
export function withSkaterCounts(team: Team, forwards: number): Team {
  const skaters = team.players.length - goalieCount(team)
  const clamped = Math.max(0, Math.min(forwards, skaters, MAX_COUNT))
  return { ...team, forwards: clamped, defense: Math.min(MAX_COUNT, skaters - clamped) }
}

function mapLines(team: Team, map: (position: number) => number): number[][] {
  return team.lines.map((line) => line.map(map))
}

// Swaps a player with a neighbour. Lines keep pointing at the same people.
export function movePlayer(team: Team, index: number, delta: -1 | 1): Team {
  const target = index + delta
  if (target < 0 || target >= team.players.length) return team
  const players = team.players.slice()
  ;[players[index], players[target]] = [players[target], players[index]]
  const a = index + 1
  const b = target + 1
  return { ...team, players, lines: mapLines(team, (v) => (v === a ? b : v === b ? a : v)) }
}

// Moves a player to place `to`, those in between moving one place to make room (a drag in the roster). Lines keep
// pointing at the same people.
export function movePlayerTo(team: Team, from: number, to: number): Team {
  const last = team.players.length - 1
  if (from < 0 || from > last) return team
  const target = Math.max(0, Math.min(last, to))
  const step = target > from ? 1 : -1
  let moved = team
  for (let at = from; at !== target; at += step) moved = movePlayer(moved, at, step)
  return moved
}

// A new player's place: F after the last forward, D at the end of the roster, G after the last goalie.
export type NewPlayerKind = 'F' | 'D' | 'G'

export function canAddPlayer(team: Team, kind: NewPlayerKind = 'D'): boolean {
  if (team.players.length >= MAX_ROSTER) return false
  if (kind === 'F') return team.forwards < MAX_COUNT
  if (kind === 'D') return team.defense < MAX_COUNT
  return goalieCount(team) < MAX_GOALIES
}

// Adds a blank player where `kind` puts them, named with their roster number once placed (# 19). Lines keep pointing
// at the same people.
export function addPlayer(team: Team, kind: NewPlayerKind = 'D'): Team {
  if (!canAddPlayer(team, kind)) return team
  const at = kind === 'G' ? goalieCount(team) : kind === 'F' ? goalieCount(team) + team.forwards : team.players.length
  const player = { name: `# ${String(at + 1).padStart(2, '0')}`, jersey: 0, attributes: new Array<number>(14).fill(0) }
  return kind === 'G' ? insertGoalie(team, player) : insertSkater(team, player, kind === 'F')
}

export function canDeletePlayer(team: Team, index: number): boolean {
  return index >= goalieCount(team) && team.players.length > MIN_ROSTER
}

// Removes a skater. Their places on the lines go to others (fillGaps), and
// later players move up one position.
export function deletePlayer(team: Team, index: number, game?: GameConfig): Team {
  return canDeletePlayer(team, index) ? exchangeSkaters(team, [index], [], game) : team
}

// A roster after the skaters at `leaving` go and others come: forwards after the team's last forward, up to the most a
// team can have, and everyone else at the end as defencemen. Lines keep pointing at the same people; the places of
// those who go are filled once everyone has come (fillGaps). The caller keeps the roster's size within the limits.
export function exchangeSkaters(team: Team, leaving: number[], arriving: { player: Player; forward: boolean }[], game?: GameConfig): Team {
  if (leaving.length + arriving.length === 0) return team
  const goalies = goalieCount(team)
  const gone = new Set(leaving)
  const stay = team.players.map((_, i) => i).filter((i) => !gone.has(i))
  const front = stay.filter((i) => i < goalies + team.forwards)
  const forwards = front.length - goalies
  const asForwards = arriving.filter(({ forward }) => forward).slice(0, Math.max(0, MAX_FORWARDS - forwards))
  const asDefence = arriving.filter((each) => !asForwards.includes(each))
  const back = stay.slice(front.length)
  const players = [
    ...front.map((i) => team.players[i]),
    ...asForwards.map(({ player }) => player),
    ...back.map((i) => team.players[i]),
    ...asDefence.map(({ player }) => player),
  ]
  // Each one's new position, by the old, both counted from 1.
  const moved = new Map([...front.map((i, at) => [i + 1, at + 1] as const), ...back.map((i, at) => [i + 1, front.length + asForwards.length + at + 1] as const)])
  const gaps: LineGap[] = []
  const lines = team.lines.map((line, l) =>
    line.map((position, slot) => {
      if (!gone.has(position - 1)) return moved.get(position) ?? position
      if (slot === 0 || slot >= LINE_SLOTS) return slot === 0 ? 1 : 0
      gaps.push({ line: l, slot })
      return 0
    }),
  )
  const next = withSkaterCounts({ ...team, players, lines }, forwards + asForwards.length)
  return gaps.length > 0 ? { ...next, lines: fillGaps(next, gaps, game) } : next
}

// Puts a skater on a roster: after the last forward, or at the end as a
// defenceman. Lines keep pointing at the same people.
export function insertSkater(team: Team, player: Player, asForward: boolean): Team {
  if (!asForward || team.forwards >= MAX_COUNT) {
    return withSkaterCounts({ ...team, players: [...team.players, player] }, team.forwards)
  }
  const at = goalieCount(team) + team.forwards
  const players = [...team.players.slice(0, at), player, ...team.players.slice(at)]
  const lines = mapLines(team, (v) => (v > at && v <= team.players.length ? v + 1 : v))
  return withSkaterCounts({ ...team, players, lines }, team.forwards + 1)
}

// The most goalies a team has: one for each goalie byte value (setGoalieNibble).
export const MAX_GOALIES = 4

// Puts a goalie on a roster after the others; their goalie byte value is 1. Lines keep pointing at the same people.
export function insertGoalie(team: Team, player: Player): Team {
  const at = goalieCount(team)
  if (at >= MAX_GOALIES) return team
  const players = [...team.players.slice(0, at), player, ...team.players.slice(at)]
  const lines = mapLines(team, (v) => (v > at && v <= team.players.length ? v + 1 : v))
  const goalieNibbles = team.goalieNibbles.map((v, i) => (i === at ? 1 : v))
  return { ...team, players, lines, goalieNibbles }
}

// Takes a goalie off a roster; the goalies after them move up, with their goalie byte values. Line slots that used
// them fall to the first goalie, and later players move up one position. A team keeps at least one goalie.
export function deleteGoalie(team: Team, index: number): Team {
  const goalies = goalieCount(team)
  if (index < 0 || index >= goalies || goalies <= 1) return team
  const position = index + 1
  const values = team.goalieNibbles.slice(0, goalies)
  values.splice(index, 1)
  return {
    ...team,
    players: team.players.filter((_, i) => i !== index),
    lines: mapLines(team, (v) => (v === position ? 1 : v > position && v <= team.players.length ? v - 1 : v)),
    goalieNibbles: team.goalieNibbles.map((_, i) => (i < values.length ? values[i] || 1 : 0)),
  }
}

// Moves players from one team to another, as in a trade. Skaters keep their role as forward or defenceman, goalies
// go after the other team's goalies, and both teams' lines are kept in step. Each team keeps 1 to MAX_GOALIES
// goalies and MIN_ROSTER to MAX_ROSTER players. Forwards past MAX_FORWARDS play defence (forwardsNowDefence says who).
export function transferPlayers(teams: Team[], from: number, indexes: number[], to: number, game?: GameConfig): Team[] {
  let source = teams[from]
  let target = teams[to]
  if (from === to) throw new Error('Choose a different team to move the players to.')
  if (indexes.length === 0) throw new Error('Select the players to move first.')
  const goalies = goalieCount(source)
  const goaliesMoving = indexes.filter((i) => i < goalies).length
  if (goalies - goaliesMoving < 1) throw new Error('A team needs at least one goalie, so that many cannot leave.')
  if (goalieCount(target) + goaliesMoving > MAX_GOALIES) {
    throw new Error(`The other team would have more than ${MAX_GOALIES} goalies.`)
  }
  if (source.players.length - indexes.length < MIN_ROSTER) {
    throw new Error(`A team needs at least ${MIN_ROSTER} players, so that many cannot leave.`)
  }
  if (target.players.length + indexes.length > MAX_ROSTER) {
    throw new Error(`The other team would have more than ${MAX_ROSTER} players.`)
  }

  // Goalies go after the other team's goalies (insertGoalie); skaters keep their role.
  const ordered = [...indexes].sort((a, b) => a - b)
  const goaliesOut = ordered.filter((i) => i < goalies)
  const skatersOut = ordered.filter((i) => i >= goalies)
  const skaters = skatersOut.map((i) => ({ player: source.players[i], forward: i - goalies < source.forwards }))
  for (const i of goaliesOut) target = insertGoalie(target, source.players[i])
  for (const i of goaliesOut.slice().reverse()) source = deleteGoalie(source, i)
  source = exchangeSkaters(source, skatersOut.map((i) => i - goaliesOut.length), [], game)
  target = exchangeSkaters(target, [], skaters, game)
  return teams.map((team, i) => (i === from ? source : i === to ? target : team))
}

// Forwards who have changed teams and play defence on the new one, as it has all the forwards a team can: a line for
// each team, or ''. `would`: before it is done.
export function forwardsNowDefence(before: { teams: Team[]; freeAgents: { player: Player; role: string }[] }, after: { teams: Team[] }, names: string[], would: boolean): string {
  const wasForward = new Set(before.freeAgents.filter((agent) => agent.role === 'F').map((agent) => agent.player))
  for (const team of before.teams) for (const player of team.players.slice(goalieCount(team), goalieCount(team) + team.forwards)) wasForward.add(player)
  return after.teams
    .flatMap((team, t) => {
      const had = new Set(before.teams[t].players)
      const who = team.players.slice(goalieCount(team) + team.forwards).filter((player) => wasForward.has(player) && !had.has(player))
      if (who.length === 0) return []
      const list = who.length > 1 ? `${who.slice(0, -1).map((p) => p.name).join(', ')} and ${who[who.length - 1].name}` : who[0].name
      return [`${names[t]} ${would ? 'would have' : 'has'} ${MAX_FORWARDS} forwards, the most a team can: ${list} ${would ? 'would play' : who.length > 1 ? 'play' : 'plays'} defence there.`]
    })
    .join(' ')
}

// Sets how many skaters, counted from the top, are forwards. The rest are defence.
export function setForwards(team: Team, forwards: number): Team {
  return withSkaterCounts(team, forwards)
}

// The goalie bytes hold four values; the game treats the roster's first
// players as goalies up to the last value that is not zero. The values were
// meant as weights for picking a computer team's starting goalie, but the
// Genesis game never calls the routine that would (PickStartingGoalie in the
// disassembly), so only whether each is zero matters.
export function setGoalieNibble(team: Team, index: number, value: number): Team {
  const goalieNibbles = team.goalieNibbles.map((v, i) => (i === index ? value & 0x0f : v))
  if (goalieNibbles.every((v) => v === 0)) return team
  return withSkaterCounts({ ...team, goalieNibbles }, team.forwards)
}
