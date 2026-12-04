// The places on a team's lines left by skaters who have gone (a trade, a move, a release, a deletion): who takes each.

import type { GameConfig } from './games'
import { EXTRA_ATTACKER, LINE_SLOTS, playerRole, SKATER_LINE_SLOTS, suitsSlot } from './lines'
import { overallRating } from './rating'
import type { Team } from './team'

export interface LineGap {
  line: number
  slot: number
}

// Lines whose skaters take turns: a spare player is on none of them. Sc1, Sc2 and Chk; the power plays; the penalty
// kills; and NLC, the line that plays alone, by itself.
const unit = (label: string | undefined, line: number) =>
  label === undefined ? `${line}` : label.startsWith('PP') ? 'PP' : label.startsWith('PK') ? 'PK' : label === 'NLC' ? 'NLC' : 'even'

// A team's lines with each gap given the best player for it: of the position's own kind and not on the line; first
// those who are on no line that takes turns with it, then the highest overall. Any skater where the kind has none.
export function fillGaps(team: Team, gaps: LineGap[], game?: GameConfig): number[][] {
  const lines = team.lines.map((line) => line.slice())
  // Open until filled, so that no one waits for a place still empty.
  for (const { line, slot } of gaps) lines[line][slot] = 0
  const units = lines.map((_, l) => unit(game?.lineLabels[l], l))
  const skaters = team.players.map((_, i) => i + 1).filter((position) => playerRole(team, position) !== 'goalie')
  const overall = new Map(skaters.map((position) => [position, overallRating(team.players[position - 1].attributes, false, game)]))
  for (const { line, slot } of gaps) {
    const busy = new Set(lines.filter((_, l) => l !== line && units[l] === units[line]).flatMap((other) => SKATER_LINE_SLOTS.map((s) => other[s])))
    // The extra attacker comes on for the goalie, whatever lines they play on.
    const spare = (position: number) => slot === EXTRA_ATTACKER || !busy.has(position)
    const rank = (position: number) => [suitsSlot(team, slot, position) ? 0 : 1, spare(position) ? 0 : 1, -overall.get(position)!]
    const free = skaters
      .filter((position) => !lines[line].slice(0, LINE_SLOTS).includes(position))
      .map((position) => ({ position, rank: rank(position) }))
      .sort((a, b) => a.rank[0] - b.rank[0] || a.rank[1] - b.rank[1] || a.rank[2] - b.rank[2] || a.position - b.position)
    // A roster too short for the line: anyone not at another skater's place on it, as the extra attacker.
    const pick = free[0]?.position ?? skaters.find((position) => !SKATER_LINE_SLOTS.some((s) => s !== slot && lines[line][s] === position)) ?? skaters[0]
    lines[line][slot] = pick ?? 0
  }
  return lines
}

// Who took the places of skaters who have gone, as "Moger at NLC C and PP1 C; Hughes at Sc1 LD". '' if no one had to.
export function gapsFilledText(before: Team, after: Team, game: GameConfig): string {
  const now = new Set(after.players)
  const taken = new Map<string, string[]>()
  before.lines.forEach((line, l) => {
    for (let slot = 1; slot < LINE_SLOTS; slot++) {
      const was = before.players[line[slot] - 1]
      const is = after.players[(after.lines[l]?.[slot] ?? 0) - 1]
      if (!was || !is || now.has(was)) continue
      taken.set(is.name, [...(taken.get(is.name) ?? []), `${game.lineLabels[l]} ${game.linePositionLabels[slot]}`])
    }
  })
  const list = (places: string[]) => (places.length > 1 ? `${places.slice(0, -1).join(', ')} and ${places[places.length - 1]}` : places[0])
  return [...taken].map(([name, places]) => `${name} at ${list(places)}`).join('; ')
}
