import { convertAttributes, type AttributeKind } from './attributes'
import { isPlayerPhoto, type PlayerPhoto } from './playerphotos'
import { goalieCount, type Player, type Team } from './team'

// Copying players as text lets them travel through the system clipboard, so
// they can be pasted into another team or into another ROM open in a second tab.

const MARKER = 'nose-web players'

// The kinds of attribute of the game players are copied from or pasted into, so that a paste into another game
// (NHL 94 and NHL '95 keep the shooting hand and stick handling differently) brings them as they played.
export interface CopyKinds {
  playerAttributeKinds: AttributeKind[]
  goalieAttributeKinds: AttributeKind[]
}

interface CopiedPlayer extends Player {
  goalie: boolean
  // Their own photo, or null for a player with none; left out by copies made
  // before photos came along, or from a ROM whose photos the editor cannot read.
  photo?: PlayerPhoto | null
}

// `photoOf` gives each player's own photo, where the ROM's photos can be read.
export function copyPlayers(team: Team, indexes: number[], photoOf?: (index: number) => PlayerPhoto | null, game?: CopyKinds): string {
  const goalies = goalieCount(team)
  const players: CopiedPlayer[] = indexes.map((i) => ({ ...team.players[i], goalie: i < goalies, ...(photoOf ? { photo: photoOf(i) } : {}) }))
  const kinds = game ? { player: game.playerAttributeKinds, goalie: game.goalieAttributeKinds } : undefined
  return JSON.stringify({ format: MARKER, players, ...(kinds ? { kinds } : {}) })
}

// Players from several teams in one copy (the League page's search), as copyPlayers makes it for one team.
export function copyPlayersOf(picks: { team: Team; index: number; photo?: PlayerPhoto | null }[], game?: CopyKinds): string {
  const players: CopiedPlayer[] = picks.map(({ team, index, photo }) => ({
    ...team.players[index],
    goalie: index < goalieCount(team),
    ...(photo !== undefined ? { photo } : {}),
  }))
  const kinds = game ? { player: game.playerAttributeKinds, goalie: game.goalieAttributeKinds } : undefined
  return JSON.stringify({ format: MARKER, players, ...(kinds ? { kinds } : {}) })
}

// The kinds the copy was made from, where it says.
function copiedKinds(text: string): { player: AttributeKind[]; goalie: AttributeKind[] } | null {
  try {
    const kinds = (JSON.parse(text) as { kinds?: { player?: unknown; goalie?: unknown } }).kinds
    return kinds && Array.isArray(kinds.player) && Array.isArray(kinds.goalie) ? (kinds as { player: AttributeKind[]; goalie: AttributeKind[] }) : null
  } catch {
    return null
  }
}

function readCopied(text: string): CopiedPlayer[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    data = null
  }
  const players = (data as { format?: string; players?: CopiedPlayer[] } | null)?.players
  const valid =
    (data as { format?: string } | null)?.format === MARKER &&
    Array.isArray(players) &&
    players.length > 0 &&
    players.every(
      (p) =>
        typeof p.name === 'string' &&
        /^[\x20-\x7d]*$/.test(p.name) &&
        Number.isInteger(p.jersey) &&
        Array.isArray(p.attributes) &&
        p.attributes.length === 14 &&
        p.attributes.every((v) => Number.isInteger(v) && v >= 0 && v <= 15) &&
        (p.photo === undefined || p.photo === null || isPlayerPhoto(p.photo)),
    )
  if (!valid) throw new Error('The clipboard does not hold copied players.')
  return players
}

// Pastes over the players at `indexes`, in order. As in NOSE, copied players
// repeat if more rows are selected than were copied, and "attributes only"
// leaves each row's name and jersey number alone.
// With `game`, values copied from another game are converted to this one's kinds of attribute.
export function pastePlayers(team: Team, indexes: number[], text: string, attributesOnly: boolean, game?: CopyKinds): Team {
  const copied = readCopied(text)
  const from = game ? copiedKinds(text) : null
  if (indexes.length === 0) throw new Error('Select the players to paste over first.')
  const goalies = goalieCount(team)
  const players = team.players.slice()
  indexes.forEach((index, n) => {
    const source = copied[n % copied.length]
    if (source.goalie !== index < goalies) {
      // Goalies and skaters use the attribute slots for different things.
      throw new Error('Goalies can only be pasted over goalies, and skaters over skaters.')
    }
    const { name, jersey } = source
    const attributes = from && game ? convertAttributes(source.attributes, source.goalie ? from.goalie : from.player, source.goalie ? game.goalieAttributeKinds : game.playerAttributeKinds).values : source.attributes
    players[index] = attributesOnly ? { ...players[index], attributes } : { name, jersey, attributes }
  })
  return { ...team, players }
}

// The photos for the rows a paste over `indexes` fills, in the same order:
// each the photo of the player pasted there, or null for one with none.
// Null altogether where the copy holds no photos, so the rows are left alone.
export function copiedPhotos(text: string, indexes: number[]): (PlayerPhoto | null)[] | null {
  const copied = readCopied(text)
  if (copied.some((p) => p.photo === undefined)) return null
  return indexes.map((_, n) => copied[n % copied.length].photo ?? null)
}

// What a paste into `game` changes on the way, as a sentence, or ''.
export function pasteConversionNote(text: string, game: CopyKinds): string {
  const from = copiedKinds(text)
  if (!from) return ''
  const done = readCopied(text).map((p) =>
    convertAttributes(p.attributes, p.goalie ? from.goalie : from.player, p.goalie ? game.goalieAttributeKinds : game.playerAttributeKinds),
  )
  const changes = [
    ...(done.some((d) => d.weights) ? ['weights moved to the nearest here'] : []),
    ...(done.some((d) => d.hands) ? ['shooting hands turned, as the two games keep them the other way round from each other'] : []),
    ...(done.some((d) => d.stickHandling) ? ['stick handling restated between 7 steps and 16'] : []),
  ]
  const stored = done.some((d) => d.unconverted.length > 0) ? ' Some attributes the two ROMs keep on different scales came across as stored: check them.' : ''
  return (changes.length > 0 ? ` Changed to suit this ROM: ${changes.join(', ')}, so they play as they did.` : '') + stored
}

export function copiedPlayerCount(text: string): number {
  return readCopied(text).length
}

// Lines and playoff draws are copied as rows of numbers: roster positions for
// a line, team numbers for a draw.

const ROW_KINDS = {
  lines: { marker: 'nose-web lines', name: 'lines', width: 7 },
  draws: { marker: 'nose-web draws', name: 'playoff draws', width: 16 },
}
type RowKind = keyof typeof ROW_KINDS

function copyRows(kind: RowKind, rows: number[][]): string {
  return JSON.stringify({ format: ROW_KINDS[kind].marker, rows: rows.map((row) => row.slice(0, ROW_KINDS[kind].width)) })
}

function readRows(kind: RowKind, text: string): number[][] {
  const { marker, name, width } = ROW_KINDS[kind]
  let data: { format?: string; rows?: number[][] } | null
  try {
    data = JSON.parse(text)
  } catch {
    data = null
  }
  const rows = data?.rows
  const valid =
    data?.format === marker &&
    Array.isArray(rows) &&
    rows.length > 0 &&
    rows.every((row) => Array.isArray(row) && row.length === width && row.every((v) => Number.isInteger(v) && v >= 0 && v <= 255))
  if (!valid) throw new Error(`The clipboard does not hold copied ${name}.`)
  return rows!
}

export function copyLines(team: Team, indexes: number[]): string {
  return copyRows('lines', indexes.map((i) => team.lines[i]))
}

// A line is copied as roster positions, so it suits a team whose roster is in
// the same order. Positions the target team does not have are refused.
export function pasteLines(team: Team, indexes: number[], text: string): Team {
  const copied = readRows('lines', text)
  if (indexes.length === 0) throw new Error('Select the lines to paste over first.')
  const highest = Math.max(...copied.flat())
  if (highest > team.players.length) {
    throw new Error(`A copied line uses roster position ${highest}, but this team has ${team.players.length} players.`)
  }
  const lines = team.lines.slice()
  indexes.forEach((index, n) => {
    // Only the seven positions are replaced; the line's unused last byte stays.
    lines[index] = [...copied[n % copied.length], ...lines[index].slice(ROW_KINDS.lines.width)]
  })
  return { ...team, lines }
}

export function copyDraws(draws: number[][], indexes: number[]): string {
  return copyRows('draws', indexes.map((i) => draws[i]))
}

export function pasteDraws(draws: number[][], indexes: number[], text: string, teamCount: number): number[][] {
  const copied = readRows('draws', text)
  if (indexes.length === 0) throw new Error('Select the draws to paste over first.')
  const highest = Math.max(...copied.flat())
  if (highest >= teamCount) {
    throw new Error(`A copied draw uses team ${highest + 1}, but this ROM has ${teamCount} teams.`)
  }
  const next = draws.slice()
  indexes.forEach((index, n) => (next[index] = copied[n % copied.length].slice()))
  return next
}
