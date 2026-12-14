// The box-score code: what a game's box score holds when it is put in a QR code at the end of a game, and reading it
// back. The game's own code (68000 for NHL 94 and NHL '95, 65816 for the SNES) copies parts of its RAM as a list of
// sections that NOSE4Web writes into the ROM (BoxSpec); the same list collects them here from a picture of RAM (for
// the tests) and says what each holds when the code is read.
//
// The code's bytes: 'B' 'S', the format (1), then, packed (a 0 byte followed by n: n zero bytes, 1-255; any other
// byte as it is): the game (0 NHL 94, 1 NHL '95, 2 the SNES), the ROM's checksum word (high byte first), the home
// and visiting teams, then the sections. A section: its tag, its length (a word, high byte first; unpacked bytes),
// then its bytes, as in RAM (home team first). A log section (the scoring and penalty summaries): a count of entries
// (a byte), then the entries. A section with no room left is left out; a log keeps the entries that fit, oldest first.

export type BoxGame = 'nhl94' | 'nhl95' | 'snes'
export const BOX_GAMES: BoxGame[] = ['nhl94', 'nhl95', 'snes']
export const BOX_FORMAT = 1

export const TAG = {
  goals: 0x01,
  assists: 0x02,
  shots: 0x03,
  pim: 0x04,
  checks: 0x05,
  toi: 0x06,
  giveaways: 0x07,
  takeaways: 0x08,
  blocks: 0x09,
  // NHL 94 with bodycheck statistics: the game's checks array counts the checks each player took.
  checksTaken: 0x0a,
  teamStats: 0x10,
  periods: 0x11,
  teamExtras: 0x12,
  // Each team's shots off the post or the crossbar: a word each, home first.
  posts: 0x13,
  scoring: 0x20,
  penalties: 0x21,
} as const
export type BoxTag = keyof typeof TAG

// A section the game copies. `fixed`: `length` bytes from `home`, then as many from `away`. `log`: entries of
// `entry` bytes from `data`, as many as the word at `count` says (bytes, or entries where `countIsEntries`), at most
// `most`.
export type BoxSection =
  | { tag: BoxTag; kind: 'fixed'; home: number; away: number; length: number; words?: boolean }
  | { tag: BoxTag; kind: 'log'; data: number; count: number; countIsEntries: boolean; entry: number; most: number }

export interface BoxSpec {
  game: BoxGame
  // RAM (as the CPU addresses it) little-endian: the SNES.
  littleEndian: boolean
  homeTeam: number
  awayTeam: number
  // The most bytes the code holds (the QR code's byte capacity).
  capacity: number
  sections: BoxSection[]
}

// ------------------------------------------------------------------------------------------ the text

// The QR code holds text, in alphanumeric mode: BOX_PREFIX, then the bytes in base45 (RFC 9285: two bytes, n = a *
// 256 + b, as n % 45, n / 45 % 45, n / 2025; a last byte alone as n % 45, n / 45). Text, so a phone's camera (which
// hands web pages a QR code as text) and a copy and paste carry it whole.
export const BOX_PREFIX = 'NOSE4WEB:'
const B45 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:'

export function toBase45(bytes: Uint8Array): string {
  let out = ''
  for (let i = 0; i < bytes.length; i += 2) {
    if (i + 1 < bytes.length) {
      const n = bytes[i] * 256 + bytes[i + 1]
      out += B45[n % 45] + B45[Math.floor(n / 45) % 45] + B45[Math.floor(n / 2025)]
    } else out += B45[bytes[i] % 45] + B45[Math.floor(bytes[i] / 45)]
  }
  return out
}

export function fromBase45(text: string): Uint8Array {
  const codes = [...text].map((c) => {
    const code = B45.indexOf(c)
    if (code < 0) throw new Error(`"${c}" is not part of a box score`)
    return code
  })
  if (codes.length % 3 === 1) throw new Error('the box score is cut short')
  const out: number[] = []
  for (let i = 0; i < codes.length; i += 3) {
    if (i + 2 < codes.length) {
      const n = codes[i] + codes[i + 1] * 45 + codes[i + 2] * 2025
      if (n > 0xffff) throw new Error('the box score is damaged')
      out.push(n >> 8, n & 0xff)
    } else {
      const n = codes[i] + codes[i + 1] * 45
      if (n > 0xff) throw new Error('the box score is damaged')
      out.push(n)
    }
  }
  return Uint8Array.from(out)
}

// The QR code's text for a box score's bytes, and back (spaces and case as a scan or a paste may bring them).
export const boxScoreText = (code: Uint8Array) => BOX_PREFIX + toBase45(code)
export function boxScoreFromText(text: string): Uint8Array {
  const at = text.toUpperCase().indexOf(BOX_PREFIX)
  if (at < 0) throw new Error('this is not a NOSE4Web box score')
  // Line breaks and tabs a phone app may add, and spaces at the ends (a code never ends in a space: its last value
  // would be over 65,535).
  return fromBase45(text.slice(at + BOX_PREFIX.length).replace(/[\r\n\t]+/g, '').trim().toUpperCase())
}
// The most box-score bytes a QR code of this many characters holds.
export const boxBytesFor = (characters: number) => {
  const chars = characters - BOX_PREFIX.length
  return Math.floor(chars / 3) * 2 + (chars % 3 === 2 ? 1 : 0)
}

// --------------------------------------------------------------------------------------------- packing

export function packZeros(bytes: Uint8Array): Uint8Array {
  const out: number[] = []
  for (let i = 0; i < bytes.length; ) {
    if (bytes[i] !== 0) {
      out.push(bytes[i++])
      continue
    }
    let n = 0
    while (i < bytes.length && bytes[i] === 0 && n < 255) {
      i++
      n++
    }
    out.push(0, n)
  }
  return Uint8Array.from(out)
}

export function unpackZeros(bytes: Uint8Array): Uint8Array {
  const out: number[] = []
  for (let i = 0; i < bytes.length; i++) {
    if (bytes[i] !== 0) out.push(bytes[i])
    else {
      const n = bytes[++i]
      if (n === undefined || n === 0) throw new Error('the box score is cut short')
      for (let k = 0; k < n; k++) out.push(0)
    }
  }
  return Uint8Array.from(out)
}

// ------------------------------------------------------------------------------------------ collecting

// The code the game makes, from its RAM (`read(address)` a byte) and its ROM checksum: as the game's own code does it,
// packing as it goes. The room test is the same as the game's: a section goes in only if what is packed so far, a
// run of zeros not yet written (2), and the section packed at its worst (every byte twice) fit; a log keeps as many
// entries as fit that way.
export function collectBoxScore(spec: BoxSpec, checksum: number, read: (address: number) => number): Uint8Array {
  const word = (address: number) => (spec.littleEndian ? read(address) | (read(address + 1) << 8) : (read(address) << 8) | read(address + 1))
  const out: number[] = [0x42, 0x53, BOX_FORMAT]
  let zeros = 0
  const put = (byte: number) => {
    if (byte === 0) {
      if (++zeros === 255) {
        out.push(0, 255)
        zeros = 0
      }
      return
    }
    if (zeros) out.push(0, zeros)
    zeros = 0
    out.push(byte)
  }
  // Bytes left once a pending run is written, less a margin of 2.
  const left = () => spec.capacity - out.length - 2 - 2
  for (const byte of [BOX_GAME_CODE[spec.game], checksum >> 8, checksum & 0xff, read(spec.homeTeam), read(spec.awayTeam)]) put(byte)
  for (const section of spec.sections) {
    if (section.kind === 'fixed') {
      const length = 2 * section.length
      if (2 * (3 + length) > left()) continue
      put(TAG[section.tag])
      put(length >> 8)
      put(length & 0xff)
      for (let i = 0; i < section.length; i++) put(read(section.home + i))
      for (let i = 0; i < section.length; i++) put(read(section.away + i))
      continue
    }
    if (2 * 4 > left()) continue
    const counted = word(section.count)
    let entries = Math.min(section.countIsEntries ? counted : Math.floor(counted / section.entry), section.most)
    entries = Math.max(0, Math.min(entries, Math.floor((left() - 8) / (2 * section.entry))))
    const length = 1 + entries * section.entry
    put(TAG[section.tag])
    put(length >> 8)
    put(length & 0xff)
    put(entries)
    for (let i = 0; i < entries * section.entry; i++) put(read(section.data + i))
  }
  if (zeros) out.push(0, zeros)
  return Uint8Array.from(out)
}

export const BOX_GAME_CODE: Record<BoxGame, number> = { nhl94: 0, nhl95: 1, snes: 2 }

// ------------------------------------------------------------------------------------------ reading

export interface BoxPlayerLine {
  team: 0 | 1
  // The roster place (goalies first).
  place: number
  goals: number
  assists: number
  shots: number
  pim?: number
  checks?: number
  checksTaken?: number
  // Seconds of game clock.
  toi?: number
  giveaways?: number
  takeaways?: number
  blocks?: number
}

export interface BoxGoal {
  period: number
  // Seconds into the period.
  seconds: number
  team: 0 | 1
  // 2 even strength; below, short-handed; above, a power play (as the game keeps it).
  strength: number
  scorer: number
  assists: number[]
}

export interface BoxPenalty {
  period: number
  seconds: number
  team: 0 | 1
  player: number
  code: number
}

export interface BoxScore {
  game: BoxGame
  checksum: number
  teams: [number, number]
  // Goals and shots by period (1st, 2nd, 3rd, overtime), each team.
  goalsByPeriod?: [number[], number[]]
  shotsByPeriod?: [number[], number[]]
  // The team stats the game keeps, by name, each team.
  teamStats: Record<string, [number, number]>
  players: BoxPlayerLine[]
  scoring?: BoxGoal[]
  penalties?: BoxPenalty[]
  // Sections this reader does not know (a newer format).
  unknownTags: number[]
  // What the code had no room for (a game with long summaries): the summaries' entries against the team totals.
  cut: string[]
  // The code's size in bytes, packed: near the most, a whole section may have been left out (BoxScorePage).
  bytes: number
}

const GAME_OF_CODE: BoxGame[] = ['nhl94', 'nhl95', 'snes']
const TAG_NAME = Object.fromEntries(Object.entries(TAG).map(([name, tag]) => [tag, name as BoxTag])) as Record<number, BoxTag>
export const ROSTER_PLACES = 26

// The team stats in each game's own order (Genesis: team struct +$00 to +$15; the SNES: word pairs from $1742).
const GENESIS_TEAM_STATS = ['shots', 'powerPlayGoals', 'powerPlays', 'penalties', 'penaltyMinutes', 'attackZoneSeconds', 'score', 'faceoffsWon', 'checks', 'passesCompleted', 'passes']
const SNES_TEAM_STATS: [string, number][] = [
  ['powerPlayGoals', 0x1742], ['powerPlays', 0x1746], ['penalties', 0x174a], ['penaltyMinutes', 0x174e], ['attackZoneSeconds', 0x1752],
  ['shots', 0x177a], ['score', 0x178e], ['faceoffsWon', 0x1792], ['checks', 0x17b6], ['passesCompleted', 0x17ba], ['passes', 0x17be],
  ['breakaways', 0x17c2], ['breakawayGoals', 0x17c6], ['penaltyShots', 0x17ca], ['penaltyShotGoals', 0x17ce], ['oneTimers', 0x17d6], ['oneTimerGoals', 0x17da],
]
// To the visitors' one-timer goals at $17DC.
export const SNES_TEAM_BLOCK = { from: 0x1742, to: 0x17de }

export function readBoxScore(code: Uint8Array): BoxScore {
  if (code.length < 3 || code[0] !== 0x42 || code[1] !== 0x53) throw new Error('this is not a NOSE4Web box score')
  if (code[2] !== BOX_FORMAT) throw new Error(`box score format ${code[2]}: this page reads format ${BOX_FORMAT} (reload the page for a newer one)`)
  const raw = unpackZeros(code.subarray(3))
  const game = GAME_OF_CODE[raw[0]]
  if (!game) throw new Error('unknown game in the box score')
  const le = game === 'snes'
  const result: BoxScore = { game, checksum: (raw[1] << 8) | raw[2], teams: [raw[3], raw[4]], teamStats: {}, players: [], unknownTags: [], cut: [], bytes: code.length }
  for (let team = 0 as 0 | 1; team < 2; team++) {
    for (let place = 0; place < ROSTER_PLACES; place++) result.players.push({ team, place, goals: 0, assists: 0, shots: 0 })
  }
  const word = (b: Uint8Array, i: number) => (le ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1])
  for (let i = 5; i < raw.length; ) {
    const tag = raw[i]
    const length = (raw[i + 1] << 8) | raw[i + 2]
    const body = raw.subarray(i + 3, i + 3 + length)
    if (body.length < length) throw new Error('the box score is cut short')
    i += 3 + length
    const name = TAG_NAME[tag]
    if (!name) {
      result.unknownTags.push(tag)
      continue
    }
    const half = length / 2
    // A byte a roster place, or a word (time on ice; the SNES's giveaways): by the section's length.
    const perPlayer = (key: keyof BoxPlayerLine) => {
      const words = half >= 2 * ROSTER_PLACES
      for (const line of result.players) {
        const at = line.team * half + line.place * (words ? 2 : 1)
        if (at + (words ? 1 : 0) < line.team * half + half) (line[key] as number) = words ? word(body, at) : body[at]
      }
    }
    switch (name) {
      case 'goals':
      case 'assists':
      case 'shots':
      case 'pim':
      case 'checks':
      case 'checksTaken':
      case 'giveaways':
      case 'takeaways':
      case 'blocks':
      case 'toi':
        perPlayer(name)
        break
      case 'teamStats':
        if (le) {
          for (const [key, at] of SNES_TEAM_STATS) {
            const o = (at - SNES_TEAM_BLOCK.from) / 2
            if (2 * o + 3 < length) result.teamStats[key] = [word(body, 2 * o), word(body, 2 * o + 2)]
          }
          // Shots and goals by period: four (home, visitors) pairs from $176A and $177E.
          const pairs = (from: number) => {
            const o = from - SNES_TEAM_BLOCK.from
            return [0, 1].map((t) => [0, 1, 2, 3].map((p) => word(body, o + 4 * p + 2 * t))) as [number[], number[]]
          }
          result.shotsByPeriod = pairs(0x176a)
          result.goalsByPeriod = pairs(0x177e)
        } else {
          GENESIS_TEAM_STATS.forEach((key, k) => {
            if (2 * k + 1 < half) result.teamStats[key] = [word(body, 2 * k), word(body, half + 2 * k)]
          })
        }
        break
      case 'periods':
        // Genesis: per team, goals by period (4 words), then shots by period (4 words).
        result.goalsByPeriod = [0, 1].map((t) => [0, 1, 2, 3].map((p) => word(body, t * half + 2 * p))) as [number[], number[]]
        result.shotsByPeriod = [0, 1].map((t) => [0, 1, 2, 3].map((p) => word(body, t * half + 8 + 2 * p))) as [number[], number[]]
        break
      case 'teamExtras':
        for (let k = 0; 2 * k + 1 < half; k++) result.teamStats[`extra${k}`] = [word(body, 2 * k), word(body, half + 2 * k)]
        break
      case 'posts':
        if (length >= 4) result.teamStats.posts = [word(body, 0), word(body, half)]
        break
      case 'scoring': {
        result.scoring = []
        for (let e = 0; e < body[0]; e++) {
          const o = 1 + 6 * e
          const time = word(body, o)
          const flags = body[o + 2]
          result.scoring.push({
            period: (time >> 14) + 1,
            seconds: time & 0x3fff,
            team: flags & 0x80 ? 1 : 0,
            strength: flags & 0x7f,
            scorer: body[o + 3],
            assists: [body[o + 4], body[o + 5]].filter((a) => a !== 0xff),
          })
        }
        break
      }
      case 'penalties': {
        result.penalties = []
        for (let e = 0; e < body[0]; e++) {
          const o = 1 + 4 * e
          const time = word(body, o)
          // Genesis: team/code byte (bit 7 visitors), then the player. The SNES: the player | $80, then the code.
          const [first, second] = [body[o + 2], body[o + 3]]
          const team = (first & 0x80 ? 1 : 0) as 0 | 1
          result.penalties.push(le ? { period: (time >> 14) + 1, seconds: time & 0x3fff, team, player: first & 0x7f, code: second } : { period: (time >> 14) + 1, seconds: time & 0x3fff, team, player: second, code: first & 0x7f })
        }
        break
      }
    }
  }
  // The code keeps a summary's first entries when the rest do not fit (and leaves out sections that do not fit at
  // all), its count then the entries kept: the team totals tell how many there were.
  const sum = (pair?: [number, number] | number[][]) => (pair ? (pair as (number | number[])[]).flat().reduce((a, b) => a + b, 0) : undefined)
  const goals = sum(result.goalsByPeriod)
  const penalties = sum(result.teamStats.penalties)
  if (goals !== undefined && (result.scoring?.length ?? 0) < goals) {
    result.cut.push(result.scoring ? `The scoring summary holds the first ${result.scoring.length} of the ${goals} goals.` : 'The scoring summary did not fit.')
  }
  if (penalties !== undefined && (result.penalties?.length ?? 0) < penalties) {
    result.cut.push(result.penalties ? `The penalty summary holds the first ${result.penalties.length} of the ${penalties} penalties.` : 'The penalty summary did not fit.')
  }
  if (!le && !result.players.some((p) => p.toi !== undefined)) result.cut.push('Time on ice did not fit.')
  return result
}

// --------------------------------------------------------------------------------------------- specs

// NHL 94 and NHL '95 on the Genesis (Match Viewer's reading, 2026-12-12): team structs, per-player bytes at an offset
// (26 a team, goalies first), time on ice in words; the two summaries.
interface GenesisRam {
  home: number
  away: number
  homeTeam: number
  awayTeam: number
  goals: number
  assists: number
  shots: number
  pim: number
  checks: number
  toi: number
  periods: number
  extras: number
  scoringLength: number
  penaltyLength: number
}
const NHL94_RAM: GenesisRam = { home: 0xffc6ce, away: 0xffca32, homeTeam: 0xffc330, awayTeam: 0xffc332, goals: 0xb4, assists: 0xce, shots: 0xe8, pim: 0x102, checks: 0x11c, toi: 0x136, periods: 0x342, extras: 0x352, scoringLength: 0xffc472, penaltyLength: 0xffc5dc }
const NHL95_RAM: GenesisRam = { home: 0xffc288, away: 0xffc5ee, homeTeam: 0xffbf54, awayTeam: 0xffbf56, goals: 0xb6, assists: 0xd0, shots: 0xea, pim: 0x104, checks: 0x11e, toi: 0x138, periods: 0x344, extras: 0x354, scoringLength: 0xffc02c, penaltyLength: 0xffc196 }

export interface BoxExtras {
  // Counts kept by NOSE4Web's options, where the ROM has them: a byte (Genesis) or a word (SNES giveaways) a roster
  // place, home first, the visitors `away` on.
  giveaways?: { home: number; away: number; words?: boolean }
  takeaways?: { home: number; away: number; words?: boolean }
  blocks?: { home: number; away: number }
  toi?: { home: number; away: number }
  checks?: { home: number; away: number }
  // Each team's posts, a word (NHL 94 Genesis, the posts option).
  posts?: { home: number; away: number }
  // The PIM array holds checks (the bodychecks options): no PIM section (the penalty summary has them).
  pimIsChecks?: boolean
}

export function genesisBoxSpec(game: 'nhl94' | 'nhl95', capacity: number, extras: BoxExtras = {}): BoxSpec {
  const r = game === 'nhl94' ? NHL94_RAM : NHL95_RAM
  const team = (offset: number, length: number): Omit<Extract<BoxSection, { kind: 'fixed' }>, 'tag' | 'kind'> => ({ home: r.home + offset, away: r.away + offset, length })
  const sections: BoxSection[] = [
    { tag: 'teamStats', kind: 'fixed', ...team(0, 0x16) },
    { tag: 'periods', kind: 'fixed', ...team(r.periods, 0x10) },
    // Small: before the long sections, which may not fit.
    ...(extras.posts ? [{ tag: 'posts', kind: 'fixed', ...extras.posts, length: 2 } as BoxSection] : []),
    { tag: 'goals', kind: 'fixed', ...team(r.goals, ROSTER_PLACES) },
    { tag: 'assists', kind: 'fixed', ...team(r.assists, ROSTER_PLACES) },
    { tag: 'shots', kind: 'fixed', ...team(r.shots, ROSTER_PLACES) },
    { tag: 'scoring', kind: 'log', data: r.scoringLength + 2, count: r.scoringLength, countIsEntries: false, entry: 6, most: 60 },
    { tag: 'penalties', kind: 'log', data: r.penaltyLength + 2, count: r.penaltyLength, countIsEntries: false, entry: 4, most: 59 },
    ...(extras.pimIsChecks ? [] : [{ tag: 'pim', kind: 'fixed', ...team(r.pim, ROSTER_PLACES) } as BoxSection]),
    { tag: 'checks', kind: 'fixed', ...(extras.pimIsChecks ? team(r.pim, ROSTER_PLACES) : team(r.checks, ROSTER_PLACES)) },
    // NHL 94's bodycheck statistics count the player hit where the game counted the checker (Match Viewer, 2026-12-12).
    ...(extras.pimIsChecks && game === 'nhl94' ? [{ tag: 'checksTaken', kind: 'fixed', ...team(r.checks, ROSTER_PLACES) } as BoxSection] : []),
    { tag: 'toi', kind: 'fixed', ...team(r.toi, 2 * ROSTER_PLACES) },
    ...custom(extras),
  ]
  return { game, littleEndian: false, homeTeam: r.homeTeam + 1, awayTeam: r.awayTeam + 1, capacity, sections }
}

// The SNES (retail addresses; `shift` $6000 in the SA-1 builds' low RAM): per-player arrays, the visitors $1A on.
export function snesBoxSpec(capacity: number, shift = 0, extras: BoxExtras = {}): BoxSpec {
  const pair = (home: number, length = ROSTER_PLACES): Omit<Extract<BoxSection, { kind: 'fixed' }>, 'tag' | 'kind'> => ({ home: home + shift, away: home + shift + length, length })
  const sections: BoxSection[] = [
    { tag: 'teamStats', kind: 'fixed', home: SNES_TEAM_BLOCK.from + shift, away: SNES_TEAM_BLOCK.from + shift + (SNES_TEAM_BLOCK.to - SNES_TEAM_BLOCK.from) / 2, length: (SNES_TEAM_BLOCK.to - SNES_TEAM_BLOCK.from) / 2 },
    { tag: 'goals', kind: 'fixed', ...pair(0x18ee) },
    { tag: 'assists', kind: 'fixed', ...pair(0x1922) },
    { tag: 'shots', kind: 'fixed', ...pair(0x1956) },
    // The SA-1 builds keep this part of bank $7E in bank $40 (!GameRam7E).
    { tag: 'scoring', kind: 'log', data: shift ? 0x40313c : 0x7e313c, count: shift ? 0x40313a : 0x7e313a, countIsEntries: false, entry: 6, most: 100 },
    { tag: 'penalties', kind: 'log', data: 0x163e + shift, count: 0x163c + shift, countIsEntries: true, entry: 4, most: 65 },
    ...(extras.pimIsChecks ? [] : [{ tag: 'pim', kind: 'fixed', ...pair(0x198a) } as BoxSection]),
    ...custom(extras),
  ]
  return { game: 'snes', littleEndian: true, homeTeam: 0x1c98 + shift, awayTeam: 0x1c9a + shift, capacity, sections }
}

function custom(extras: BoxExtras): BoxSection[] {
  const out: BoxSection[] = []
  if (extras.checks) out.push({ tag: 'checks', kind: 'fixed', ...extras.checks, length: ROSTER_PLACES })
  if (extras.toi) out.push({ tag: 'toi', kind: 'fixed', ...extras.toi, length: 2 * ROSTER_PLACES })
  for (const tag of ['giveaways', 'takeaways'] as const) {
    const at = extras[tag]
    if (at) out.push({ tag, kind: 'fixed', home: at.home, away: at.away, length: at.words ? 2 * ROSTER_PLACES : ROSTER_PLACES })
  }
  if (extras.blocks) out.push({ tag: 'blocks', kind: 'fixed', ...extras.blocks, length: ROSTER_PLACES })
  return out
}
