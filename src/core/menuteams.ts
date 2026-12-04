import { readU16, readU16LE, readU32, writeU16, writeU16LE } from './bytes'
import type { GameConfig } from './games'
import { otherGames, otherGamesMatch, otherScoresChoice, TEAMS_FOR_EIGHT_GAMES, writeOtherGames } from './otherscores'
import { findCodeAll } from './snes'
import { snesChoiceCountsPlace } from './snesmenu'

// How many teams the main menu offers: the first so many of the ROM's teams,
// for a league smaller than the ROM. The game keeps the number in its table of
// how many choices each menu line has, and counts the teams again where it
// picks two random teams after the demo, where it limits the team for new
// playoffs, and where it picks the teams of the other games of the day (whose
// scores the ticker shows). Each is found by the code around it, read from
// abdulahmad's disassemblies (NHL94Genesis optsetup94.asm and setup94.asm;
// NHL94SNES setoptions.asm, NewPO.asm and InitializeGameStructures.asm).

export interface MenuTeams {
  // The menu offers teams 0 to offered - 1.
  offered: number
  // With 4 to 17 teams: whether the other scores of regular games are of these teams only (otherscores.ts). Left out
  // where it does not apply, and where the number was just changed, which turns it on.
  otherScores?: boolean
}

// So many teams in the menu: as it was where the number is the same, and with the other scores of these teams only.
export function menuTeamsOf(offered: number, old: MenuTeams | null): MenuTeams {
  if (old && old.offered === offered) return old
  return otherScoresChoice(offered) ? { offered, otherScores: true } : { offered }
}

// A place the game keeps a team count, and what is kept there.
interface Place {
  at: number
  size: 1 | 2
  kind: 'menu' | 'demo' | 'playoffs' | 'lastPlayoff' | 'others'
}

// The fewest teams the menu may offer: the demo picks two different teams.
export const FEWEST_MENU_TEAMS = 2
// The game marks the teams the other games of the day have taken in 32 bits.
const MOST_MARKED_TEAMS = 32

// ---- Genesis (big-endian words; moveq keeps its byte in the second byte).
// ChangeOption: movea.l #OptionLimits,a3; tst.w FourWayPlay; beq.w; movea.l #OptionLimits4Way,a3; clr.w d5.
const G_LIMITS = '267c(........)4a78....6700....267c(........)4245'
const G_LIMITS_4WAY_AT = 14
// ChangeOption: cmp.w #4,d7; bne.w; moveq #NumPlayoffTeams,d4.
const G_PLAYOFFS = 'be7c00046600....78(..)'
// NewPO: cmp.w #NumPlayoffTeams-1,d2; bls.w; moveq #NumPlayoffTeams-1,d2; cmp.b (a0)+,d2.
const G_LAST_PLAYOFF = 'b47c(....)6300....74(..)b418'
// GetRandomUnusedTeam: moveq #NumPlayoffTeams,d0; bsr.w randomd0; bset d0,d3; bne.s back.
const G_OTHERS = '70(..)6100....01c366f6'
// GameSetUp after a demo: moveq #NumTeams,d0; jsr randomd0; move.w d0,Opt1team; the same for Opt2team.
const G_DEMO = '70(..)4eb9........31c0(....)70(..)4eb9........31c0(....)'
// The Home and Visitor lines' words in the tables.
const G_TEAM_LINES = [2, 3]

// ---- SNES (little-endian words, after the opcode).
// setoptions after the demo: lda #NumTeams; jsl randoma8; sta.l Opt1team; sta HomeTeam.
const S_DEMO_HOME = 'a9(....)22......8f......8d....'
// ... then lda #NumTeams; jsl randoma8; cmp.l Opt1team; beq; sta.l Opt2team; sta VisTeam.
const S_DEMO_VISITOR = 'a9(....)22......cf......f0..8f......8d....'
// setoptions: cmp #2; bcc; cmp #4; beq; cpy #2; bne; lda #playoff teams; sta d4.
const S_PLAYOFFS = 'c90200(90..)c90400f0..c00200d0..a9(....)85..'
const S_PLAYOFFS_AT = 15
// NewPO: cmp #playoff teams; bcc; lda #last playoff team; sta d2; lda [a0].
const S_LAST_PLAYOFF = 'c9(....)90..a9(....)85..a7..'
// InitializeGameStructures: lda #playoff teams; sta d0; jsl randomd0; jsr; lda teamtaken; cmp #0; bne.
const S_OTHERS = 'a9(....)85..22......20....ad....c90000d0'
const S_TEAM_LINES = [1, 2]

// The one place a pattern is, or none where it is not found once.
function only(rom: Uint8Array, pattern: string, even: boolean): number | null {
  const all = findCodeAll(rom, pattern).filter((match) => !even || match.at % 2 === 0)
  return all.length === 1 ? all[0].at : null
}

// The Genesis game's two tables of how many choices each menu line has, one
// word a line (the second for 4-Way Play), or none where they are not found.
export function genesisOptionLimits(rom: Uint8Array): number[] {
  const limits = only(rom, G_LIMITS, true)
  if (limits === null) return []
  const tables = [readU32(rom, limits + 2), readU32(rom, limits + G_LIMITS_4WAY_AT + 2)]
  return tables.some((table) => table + 16 > rom.length) ? [] : tables
}

function genesisPlaces(rom: Uint8Array): Place[] {
  const tables = genesisOptionLimits(rom)
  if (tables.length === 0) return []
  const places: Place[] = tables.flatMap((table) => G_TEAM_LINES.map((line): Place => ({ at: table + line * 2, size: 2, kind: 'menu' })))
  const demo = only(rom, G_DEMO, true)
  if (demo !== null) places.push({ at: demo + 1, size: 1, kind: 'demo' }, { at: demo + 13, size: 1, kind: 'demo' })
  const playoffs = only(rom, G_PLAYOFFS, true)
  const last = only(rom, G_LAST_PLAYOFF, true)
  // Both or neither, so the limit and the clamp agree.
  if (playoffs !== null && last !== null) {
    places.push({ at: playoffs + 9, size: 1, kind: 'playoffs' }, { at: last + 2, size: 2, kind: 'lastPlayoff' }, { at: last + 9, size: 1, kind: 'lastPlayoff' })
  }
  const others = only(rom, G_OTHERS, true)
  if (others !== null) places.push({ at: others + 1, size: 1, kind: 'others' })
  return places
}

function snesPlaces(rom: Uint8Array): Place[] {
  const counts = snesChoiceCountsPlace(rom)
  if (counts < 0) return []
  const places: Place[] = S_TEAM_LINES.map((line): Place => ({ at: counts + line * 2, size: 2, kind: 'menu' }))
  const home = only(rom, S_DEMO_HOME, false)
  const visitor = only(rom, S_DEMO_VISITOR, false)
  if (home !== null && visitor !== null) places.push({ at: home + 1, size: 2, kind: 'demo' }, { at: visitor + 1, size: 2, kind: 'demo' })
  const playoffs = only(rom, S_PLAYOFFS, false)
  const last = only(rom, S_LAST_PLAYOFF, false)
  if (playoffs !== null && last !== null) {
    places.push({ at: playoffs + S_PLAYOFFS_AT + 1, size: 2, kind: 'playoffs' }, { at: last + 1, size: 2, kind: 'playoffs' }, { at: last + 6, size: 2, kind: 'lastPlayoff' })
  }
  const others = only(rom, S_OTHERS, false)
  if (others !== null) places.push({ at: others + 1, size: 2, kind: 'others' })
  return places
}

function placesFor(rom: Uint8Array, game: GameConfig): Place[] {
  return game.platform === 'snes' ? snesPlaces(rom) : genesisPlaces(rom)
}

function read(rom: Uint8Array, game: GameConfig, place: Place): number {
  if (place.size === 1) return rom[place.at]
  return game.platform === 'snes' ? readU16LE(rom, place.at) : readU16(rom, place.at)
}

function write(rom: Uint8Array, game: GameConfig, place: Place, value: number): void {
  if (place.size === 1) rom[place.at] = value
  else if (game.platform === 'snes') writeU16LE(rom, place.at, value)
  else writeU16(rom, place.at, value)
}

// How many teams the menu offers, or null where the editor cannot find where
// the game keeps it (or what it finds does not make sense).
export function parseMenuTeams(rom: Uint8Array, game: GameConfig): MenuTeams | null {
  const places = placesFor(rom, game)
  const menu = places.find((place) => place.kind === 'menu')
  if (!menu) return null
  const offered = read(rom, game, menu)
  if (offered < FEWEST_MENU_TEAMS || offered > game.teamCount) return null
  const others = places.find((place) => place.kind === 'others')
  if (!otherScoresChoice(offered) || !others || otherGames(rom, game) === null) return { offered }
  return { offered, otherScores: read(rom, game, others) === offered && otherGamesMatch(rom, game, offered) }
}

// How many teams new playoffs can start with, as the editor sets it when the
// menu's count changes: those the menu offers, as far as the playoff draws
// have them.
export function playoffTeamCount(offered: number, draws: number[][]): number {
  const highest = draws.flat().reduce((top, team) => Math.max(top, team), -1)
  return Math.min(offered, highest + 1)
}

// The last team new playoffs start with as the ROM has it: NewPO takes a team
// past it as this one. Null where the code is not found.
export function playoffLast(rom: Uint8Array, game: GameConfig): number | null {
  // NHL '95: the word of its cmp.w #n (B47C) after the move from Team 1; null where the code differs.
  const at = game.playoffLastAt
  if (at !== undefined) return rom[at - 2] === 0xb4 && rom[at - 1] === 0x7c ? (rom[at] << 8) | rom[at + 1] : null
  const last = placesFor(rom, game).find((place) => place.kind === 'lastPlayoff')
  return last ? read(rom, game, last) : null
}

// The last team new playoffs start with once the ROM is downloaded: the ROM's
// own, unless the menu's count changes, when the editor sets it (see
// writeMenuTeams); null where the editor cannot tell.
export function playoffLastWritten(rom: Uint8Array, game: GameConfig, menuTeams: MenuTeams | null, draws: number[][]): number | null {
  const now = parseMenuTeams(rom, game)
  if (menuTeams && now && menuTeams.offered !== now.offered && draws.length > 0) {
    const offered = Math.max(FEWEST_MENU_TEAMS, Math.min(game.teamCount, menuTeams.offered))
    const count = playoffTeamCount(offered, draws)
    if (count >= 1) return count - 1
  }
  return playoffLast(rom, game)
}

// The teams the menu offers that start new playoffs as a team no draw has,
// which freezes the game: NewPO takes a team past `last` as `last`, then looks
// through the draws for it. `last` is the ROM's (playoffLastWritten), or, where
// the editor cannot tell, as far as the draws have teams.
export function teamsMissingFromDraws(offered: number, draws: number[][], last: number | null = null): number[] {
  if (draws.length === 0) return []
  const drawn = new Set(draws.flat())
  const limit = last ?? playoffTeamCount(offered, draws) - 1
  return Array.from({ length: offered }, (_, team) => team).filter((team) => !drawn.has(Math.min(team, limit)))
}

// Writes the number only when it changed, so a ROM whose counts were set by
// another tool keeps them until the number is changed here.
export function writeMenuTeams(rom: Uint8Array, game: GameConfig, menuTeams: MenuTeams | null, draws: number[][]): void {
  if (!menuTeams) return
  const places = placesFor(rom, game)
  const menu = places.find((place) => place.kind === 'menu')
  if (!menu) return
  const now = parseMenuTeams(rom, game)
  const changed = read(rom, game, menu) !== menuTeams.offered
  const offered = Math.max(FEWEST_MENU_TEAMS, Math.min(game.teamCount, menuTeams.offered))
  if (changed || (menuTeams.otherScores !== undefined && now?.otherScores !== undefined && menuTeams.otherScores !== now.otherScores)) {
    writeOthers(rom, game, places, offered, menuTeams.otherScores ?? true, draws)
  }
  if (!changed) return
  const playoffs = draws.length > 0 ? playoffTeamCount(offered, draws) : 0
  for (const place of places) {
    if (place.kind === 'menu' || place.kind === 'demo') write(rom, game, place, offered)
    else if (playoffs < 1) continue
    else if (place.kind === 'playoffs') write(rom, game, place, playoffs)
    else if (place.kind === 'lastPlayoff') write(rom, game, place, playoffs - 1)
  }
}

// The teams of the other games of the day. With 4 to 17 teams, as many games as the league has teams for, where `own`
// and the editor can change it. Otherwise the original 8 games, of the league's teams where those are enough (18), and
// of the ROM's where not.
function writeOthers(rom: Uint8Array, game: GameConfig, places: Place[], offered: number, own: boolean, draws: number[][]): void {
  const others = places.find((place) => place.kind === 'others')
  if (!others) return
  if (own && otherScoresChoice(offered) && writeOtherGames(rom, game, offered)) {
    write(rom, game, others, offered)
    return
  }
  // The 8 games look for an unused team for ever where there are too few: back to enough before anything else.
  writeOtherGames(rom, game, TEAMS_FOR_EIGHT_GAMES)
  const league = draws.length > 0 ? playoffTeamCount(offered, draws) : 0
  if (league >= TEAMS_FOR_EIGHT_GAMES) write(rom, game, others, Math.min(MOST_MARKED_TEAMS, league))
  else if (read(rom, game, others) < TEAMS_FOR_EIGHT_GAMES) {
    write(rom, game, others, Math.max(TEAMS_FOR_EIGHT_GAMES, Math.min(MOST_MARKED_TEAMS, playoffTeamCount(game.teamCount, draws))))
  }
}

// "Playoffs start in round 2" (playoffsRound2 in hacks.ts, nhl95hacks.ts and sneshacks.ts), and whether it is in: the
// place in NewPO that sets the first round, with the original's bytes and the option's.
export interface Round2Place {
  at: number
  off: number[]
  on: number[]
}
// The Genesis games: move.l #$00070001,(bosgames).w / nop for clr.w (gamelevel).w / move.w #7,(bosgames).w.
const ROUND2_94: Round2Place = {
  at: 0x17d52,
  off: [0x42, 0x78, 0xce, 0xec, 0x31, 0xfc, 0x00, 0x07, 0xce, 0xea],
  on: [0x21, 0xfc, 0x00, 0x07, 0x00, 0x01, 0xce, 0xea, 0x4e, 0x71],
}
export const ROUND2_95: Round2Place = {
  at: 0x87a30,
  off: [0x42, 0x78, 0xca, 0xaa, 0x31, 0xfc, 0x00, 0x07, 0xca, 0xa8],
  on: [0x21, 0xfc, 0x00, 0x07, 0x00, 0x01, 0xca, 0xa8, 0x4e, 0x71],
}
// The SNES: lda d0 / sta.l postarts / lda #round / sta.l playoffRoundIdx / lda #7 / sta bosgames / lda.l OptPlayMode /
// cmp #2 / beq. The round is 0, or 1 with the option.
const S_ROUND2 = 'a5..8f......a9..008f......a907008d....af......c90200f0'
const S_ROUND2_AT = 7
export function snesRound2Place(rom: Uint8Array): Round2Place | null {
  const at = only(rom, S_ROUND2, false)
  return at === null ? null : { at: at + S_ROUND2_AT, off: [0], on: [1] }
}
const round2Place = (rom: Uint8Array, game: GameConfig) => (game.platform === 'snes' ? snesRound2Place(rom) : game.edition === 95 ? ROUND2_95 : ROUND2_94)
const bytesAt = (rom: Uint8Array, at: number, bytes: number[]) => bytes.every((byte, i) => rom[at + i] === byte)
export function playoffsFromRound2(rom: Uint8Array, game: GameConfig): boolean {
  const place = round2Place(rom, game)
  return place !== null && bytesAt(rom, place.at, place.on)
}
// Whether the option can go into this ROM: NewPO as the original game has it, or with the option in.
export function playoffsRound2Offered(rom: Uint8Array, game: GameConfig): boolean {
  const place = round2Place(rom, game)
  return place !== null && (bytesAt(rom, place.at, place.off) || bytesAt(rom, place.at, place.on))
}

// A draw laid out for playoffs from round 2: 16 places, 8 different teams, each twice side by side.
export function isRound2Draw(draw: number[]): boolean {
  return draw.length === 16 && draw.every((team, i) => i % 2 === 1 || draw[i + 1] === team) && new Set(draw).size === 8
}

// Draws for playoffs from round 2: 8 of the league's teams in each, each twice side by side (round 1's pairs, whose
// winner is the team either way), every team in at least one draw.
export function round2Draws(teams: number[], drawCount: number, random: () => number = Math.random): number[][] {
  return leagueDraws(teams, drawCount, 8, random).map((draw) => draw.flatMap((team) => [team, team]))
}

// Playoff draws of the first `teams` teams only, each team in at least one
// draw: for a league smaller than the ROM. `random` returns 0 <= x < 1.
export function leagueDraws(teams: number[], drawCount: number, slots: number, random: () => number = Math.random): number[][] {
  if (teams.length < slots) throw new Error(`A playoff draw needs ${slots} different teams; the league has ${teams.length}.`)
  const shuffled = () => {
    const out = teams.slice()
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[out[i], out[j]] = [out[j], out[i]]
    }
    return out.slice(0, slots)
  }
  const draws = Array.from({ length: drawCount }, shuffled)
  // Put any team no draw has in place of a team that more than one draw has, in
  // the first draw from its own on that has such a place; a team no draw has
  // would freeze new playoffs started with it.
  const times = new Map<number, number>()
  draws.flat().forEach((team) => times.set(team, (times.get(team) ?? 0) + 1))
  teams.forEach((team, i) => {
    if (times.has(team)) return
    for (let k = 0; k < drawCount; k++) {
      const draw = draws[(i + k) % drawCount]
      const slot = draw.findIndex((other) => (times.get(other) ?? 0) > 1)
      if (slot < 0) continue
      times.set(draw[slot], times.get(draw[slot])! - 1)
      draw[slot] = team
      times.set(team, 1)
      return
    }
  })
  const missing = teams.filter((team) => !times.has(team))
  if (missing.length > 0) throw new Error(`${drawCount} draws of ${slots} have no room for all ${teams.length} teams.`)
  return draws
}
