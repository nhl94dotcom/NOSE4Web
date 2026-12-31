import { readAscii, readText, readU16, readU32, writeAscii, writeU16, writeU32 } from './bytes'
import { readTeamSongs, writeTeamSongs } from './teamsongs'
import { shownTeamRatings, writeShownTeamRatings } from './shownrating'
import { readSnesTeamSongs, writeSnesTeamSongs } from './snessongs'
import { findGame, isGenesis94, snesGame, type GameConfig } from './games'
import { graphicsSupported, NO_GRAPHICS_EDITS, writeGraphics, type GraphicsEdits } from './graphics'
import { refreshGreyFloor } from './greyfloor'
import { createIps } from './ips'
import { NO_LEAGUE_RULES, type LeagueRules } from './leaguerules'
import { cannotSave, MovedCodeError } from './movedcode'
import { ownTreeBackground } from './playofftree'
import type { Baseline } from './season'
import { NO_SETTINGS, parseSettings, writeSettings, type Settings } from './settings'
import { findSnesTeamTable, fixSnesChecksum, snesCodeInPlace, splitSnesFile } from './snes'
import { readSnesPlaceNames } from './snesplacenames'
import { parseSnesSettings, writeSnesSettings } from './snessettings'
import { readSnesRinkPalette, writeSnesRinkPalette } from './snesrink'
import { NO_SNES_PICTURE_EDITS, writeSnesPictures, type SnesPictureEdits } from './snespictures'
import { refreshSpeedUp } from './speedup'
import { parseTeams, writeTeams, type Team, type TeamLayout } from './team'
import type { FreeAgent } from './trade'

const HEADER_CONSOLE = 0x100
const HEADER_PRODUCT_CODE = 0x180
const PRODUCT_CODE_LENGTH = 14
const HEADER_CHECKSUM = 0x18e
const HEADER_ROM_END = 0x1a4
const CHECKSUM_START = 0x200

const SMD_HEADER = 512
const SMD_BLOCK = 16384

const OP_JSR = 0x4eb9
const OP_NOP = 0x4e71
const OP_LOOP = 0x60fe
const OP_MOVEA_A1 = 0x227c
const CHECKSUM_ROUTINE_START = 0x700091c8
// The most bytes the self-check routine may have, its end mark included.
const SELF_CHECK_MOST = 0x100

export interface RomProject {
  game: GameConfig
  // The ROM exactly as opened (converted from SMD if need be), for making patches.
  source: Uint8Array
  // The ROM as loaded, with the game's self-check switched off. For the SNES
  // game, without the copier header some copies start with.
  bytes: Uint8Array
  // That header, put back on the finished ROM; null where there is none.
  copierHeader?: Uint8Array | null
  teams: Team[]
  layout: TeamLayout
  // Sixteen ice colours, then sixteen arena colours. Empty for the SNES game.
  rinkPalette: number[]
  settings: Settings
  // Team pictures the user has replaced, and whether this ROM keeps its
  // pictures in the way the editor can read.
  graphics: GraphicsEdits
  graphicsSupported: boolean
  // The SNES game's team pictures the user has replaced; see snespictures.ts.
  snesPictures?: SnesPictureEdits
  // Players the user is holding who are on no team. They are part of the
  // work, but are not written to the ROM.
  freeAgents: FreeAgent[]
  // The league's own limits on its teams, which Check ROM holds the work to.
  leagueRules: LeagueRules
  // The teams as they stood when the user marked the start of a season, to
  // say what has changed since. Null until a season is started.
  baseline: Baseline | null
  // Where teams have been moved since the ROM was opened: team n is the team
  // that was team teamOrder[n] (see teamorder.ts). Absent while none has.
  teamOrder?: number[]
  wasSmd: boolean
}

const RINK_COLORS = 32

function isBin(b: Uint8Array): boolean {
  return b.length > 0x200 && readAscii(b, HEADER_CONSOLE, 4) === 'SEGA'
}

// Super Magic Drive dumps have a 512-byte header and store each 16 KB block
// with its odd bytes first, then its even bytes.
function isSmd(b: Uint8Array): boolean {
  if (b.length <= 0x2281) return false
  if (b[0x8] === 0xaa && b[0x9] === 0xbb && b[0xa] === 0x06) return true
  return b[0x2280] === 0x53 && b[0x280] === 0x45 && b[0x2281] === 0x47 && b[0x281] === 0x41
}

function smdToBin(smd: Uint8Array): Uint8Array {
  const blocks = Math.floor((smd.length - SMD_HEADER) / SMD_BLOCK)
  const bin = new Uint8Array(blocks * SMD_BLOCK)
  const half = SMD_BLOCK / 2
  for (let block = 0; block < blocks; block++) {
    const from = SMD_HEADER + block * SMD_BLOCK
    const to = block * SMD_BLOCK
    for (let i = 0; i < half; i++) {
      bin[to + i * 2] = smd[from + half + i]
      bin[to + i * 2 + 1] = smd[from + i]
    }
  }
  return bin
}

// The game refuses to run if its own checksum routine finds the ROM changed.
// Like NOSE, this removes the call to that routine and clears the routine out.
function disableSelfCheck(rom: Uint8Array, game: GameConfig): void {
  const call = game.checksumCallOffset - 2
  const instruction = readU16(rom, call)
  if (instruction === OP_NOP && readU16(rom, call + 2) === OP_NOP && readU16(rom, call + 4) === OP_NOP) return

  const routine = readU32(rom, game.checksumCallOffset)
  if (instruction !== OP_JSR || routine + 4 > rom.length || readU32(rom, routine) !== CHECKSUM_ROUTINE_START) {
    throw new Error('The ROM\'s self-check code is not where it is expected, so this ROM is not supported.')
  }
  // The routine ends in an endless loop (bra.s *), 80 bytes in in the original
  // game. Only the routine is cleared, so that anything after it is kept.
  let end = routine + 2
  while (end + 2 <= rom.length && end < routine + SELF_CHECK_MOST && readU16(rom, end) !== OP_LOOP) end += 2
  if (end >= routine + SELF_CHECK_MOST || end + 2 > rom.length) {
    throw new Error('The ROM\'s self-check code is not as expected, so this ROM is not supported.')
  }
  for (let i = 0; i < 3; i++) writeU16(rom, call + i * 2, OP_NOP)
  writeU16(rom, routine, OP_LOOP)
  rom.fill(0xff, routine + 2, end + 2)
}

function openSnesRom(file: Uint8Array, rom: Uint8Array, copierHeader: Uint8Array | null): RomProject {
  const table = findSnesTeamTable(rom)
  if (!table) throw new Error("This SNES ROM's team table could not be found, so this ROM is not supported.")
  const game = snesGame(table, snesCodeInPlace(rom))
  const { teams, layout } = parseTeams(rom, game)
  readSnesPlaceNames(rom, teams.length)?.forEach((name, i) => (teams[i].placeName = name))
  readSnesTeamSongs(rom, teams.length)?.forEach((songs, i) => (teams[i].snesSongs = songs))
  return {
    game,
    source: file.slice(),
    bytes: rom,
    copierHeader,
    teams,
    layout,
    rinkPalette: readSnesRinkPalette(rom),
    settings: parseSnesSettings(rom, game),
    graphics: NO_GRAPHICS_EDITS,
    graphicsSupported: false,
    snesPictures: NO_SNES_PICTURE_EDITS,
    freeAgents: [],
    leagueRules: NO_LEAGUE_RULES,
    baseline: null,
    wasSmd: false,
  }
}

export function openRom(file: Uint8Array): RomProject {
  const snes = splitSnesFile(file)
  if (snes) return openSnesRom(file, snes.rom, snes.copierHeader)
  const wasSmd = isSmd(file)
  const bytes = wasSmd ? smdToBin(file) : file.slice()
  if (!isBin(bytes)) throw new Error('This file is not a Sega Genesis ROM or NHL 94 for the SNES.')
  const source = bytes.slice()

  let productCode = readAscii(bytes, HEADER_PRODUCT_CODE, PRODUCT_CODE_LENGTH).trimEnd()
  // ROMs saved by NOSE before version 1.2 were marked H0, H1 or H2 instead of GM.
  if (/^H[012]/.test(productCode)) {
    productCode = 'GM' + productCode.slice(2)
    writeAscii(bytes, HEADER_PRODUCT_CODE, 'GM')
  }
  const game = findGame(productCode, bytes)
  if (!game) throw new Error(`This game is not supported yet (product code "${productCode}").`)

  disableSelfCheck(bytes, game)
  const { teams, layout } = parseTeams(bytes, game)
  // The organ songs' table, NHL 94's and NHL '95's alike (ChooseSong's code is the same).
  if (game.platform === 'genesis') readTeamSongs(bytes, teams.length)?.forEach((songs, i) => (teams[i].songs = songs))
  // Tables of NHL 94's, and of hacks made for it.
  if (isGenesis94(game)) {
    shownTeamRatings(bytes, teams.length)?.forEach((rating, i) => (teams[i].shownOverall = rating))
  }
  const rinkPalette: number[] = []
  for (let i = 0; i < RINK_COLORS; i++) rinkPalette.push(readU16(bytes, game.rinkPaletteOffset + i * 2))
  return {
    game,
    source,
    bytes,
    teams,
    layout,
    rinkPalette,
    settings: game.settingsSupported ? parseSettings(bytes, game) : NO_SETTINGS,
    graphics: NO_GRAPHICS_EDITS,
    graphicsSupported: graphicsSupported(bytes, game),
    freeAgents: [],
    leagueRules: NO_LEAGUE_RULES,
    baseline: null,
    wasSmd,
  }
}

// Points the game's built-in team text at the right place. While a redirected
// team's location still begins the built-in text ("New York" in "New York
// Rangers") the built-in text is used; once renamed, the team's own name is.
// The team a built-in name is for: the number PrintOptTeamName compares with
// (cmp.w #team,d3 eight bytes before the address, moved with the team when
// teams are moved; see teamorder.ts), or the game's own where that is not there.
const OP_CMP_D3 = 0xb67c
export function redirectedTeam(rom: Uint8Array, game: GameConfig, redirect: GameConfig['teamNameRedirects'][number]): number {
  const team = readU16(rom, redirect.pointerOffset - 8)
  return readU16(rom, redirect.pointerOffset - 10) === OP_CMP_D3 && team < game.teamCount ? team : redirect.team
}

function updateTeamNameRedirects(rom: Uint8Array, game: GameConfig): void {
  for (const redirect of game.teamNameRedirects) {
    if (readU16(rom, redirect.pointerOffset - 2) !== OP_MOVEA_A1) continue // removed by a hack
    const team = readU32(rom, game.teamTableOffset + redirectedTeam(rom, game, redirect) * 4)
    const names = team + readU16(rom, team + 4)
    const usesBuiltIn = readText(rom, redirect.defaultTextOffset).text.startsWith(readText(rom, names).text)
    writeU32(rom, redirect.pointerOffset, usesBuiltIn ? redirect.defaultTextOffset : names)
  }
}

function headerChecksum(rom: Uint8Array): number {
  const end = readU32(rom, HEADER_ROM_END)
  let sum = 0
  for (let o = CHECKSUM_START; o < end; o += 2) sum = (sum + readU16(rom, o)) & 0xffff
  return sum
}

// A patch that turns the ROM as opened into the finished ROM.
export function buildPatch(project: RomProject): Uint8Array {
  return createIps(project.source, buildRom(project))
}

// Produces the finished ROM file from the project's current state.
// NHL 94's playoff tree draws the team blocks, and so the in-game banners, with its own copy of the arena's colours
// (EASportsBGMap's palette, line 1, at $5523A + $20; Match Viewer found it). The one arena colour the Graphics page
// may change for a banner (gamebannercolours.ts: colour 11) is written there too: where the ROM's copy is the
// arena's, or, once the colour is changed here, where the copy's other colours (1-10, 12-15) are the arena's (a
// league ROM whose arena colour 11 was changed before, its tree's left as it was). The tree's other colours are left
// as they are, and a ROM rebuilt unchanged keeps its own.
const TREE_ARENA_LINE = 0x55270 - 11 * 2
function writePlayoffTreeArenaColour(rom: Uint8Array, project: RomProject): void {
  const arena = project.game.rinkPaletteOffset + 16 * 2
  if (project.rinkPalette.length !== 32 || TREE_ARENA_LINE + 32 > rom.length) return
  const same = (colour: number) => readU16(project.bytes, TREE_ARENA_LINE + colour * 2) === readU16(project.bytes, arena + colour * 2)
  const changed = project.rinkPalette[16 + 11] !== readU16(project.bytes, arena + 11 * 2)
  const others = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 13, 14, 15].every(same)
  if (same(11) || (changed && others)) writeU16(rom, TREE_ARENA_LINE + 11 * 2, project.rinkPalette[16 + 11])
  // A background of the tree's own (cupscreen.ts) has a copy of that line: where its colour 11 was the same, it stays so.
  const own = ownTreeBackground(rom)
  if (own === null) return
  const line = own + readU32(rom, own) + 16 * 2
  if (line + 32 > rom.length || readU16(project.bytes, line + 11 * 2) !== readU16(project.bytes, TREE_ARENA_LINE + 11 * 2)) return
  writeU16(rom, line + 11 * 2, readU16(rom, TREE_ARENA_LINE + 11 * 2))
}

export function buildRom(project: RomProject): Uint8Array {
  const refused = cannotSave(project.source, project.game)
  if (refused) throw new MovedCodeError(refused)
  const rom = project.bytes.slice()
  writeTeams(rom, project.game, project.teams, project.layout)
  if (project.game.platform === 'snes') {
    writeSnesPictures(rom, project.teams.length, project.snesPictures ?? NO_SNES_PICTURE_EDITS)
    writeSnesTeamSongs(rom, project.teams.map((team) => team.snesSongs))
    writeSnesSettings(rom, project.game, project.settings)
    writeSnesRinkPalette(rom, project.rinkPalette)
    fixSnesChecksum(rom)
    if (!project.copierHeader) return rom
    const file = new Uint8Array(project.copierHeader.length + rom.length)
    file.set(project.copierHeader)
    file.set(rom, project.copierHeader.length)
    return file
  }
  updateTeamNameRedirects(rom, project.game)
  if (project.game.platform === 'genesis') writeTeamSongs(rom, project.teams.map((team) => team.songs))
  if (isGenesis94(project.game)) writeShownTeamRatings(rom, project.teams)
  project.rinkPalette.forEach((word, i) => writeU16(rom, project.game.rinkPaletteOffset + i * 2, word))
  if (isGenesis94(project.game)) writePlayoffTreeArenaColour(rom, project)
  // The benches' floor colour, made again from the rink as it is now (greyfloor.ts).
  if (isGenesis94(project.game)) refreshGreyFloor(rom)
  if (project.game.settingsSupported) writeSettings(rom, project.game, project.settings)
  // NHL 94's pictures, and NHL '95's menu logos; nothing where none were edited.
  writeGraphics(rom, project.game, project.graphics)
  // Last: the speed-up's copies of the game's routines, made again from the ROM as it is now (speedup.ts).
  if (isGenesis94(project.game)) refreshSpeedUp(rom)
  writeU32(rom, HEADER_ROM_END, rom.length - 1)
  writeU16(rom, HEADER_CHECKSUM, headerChecksum(rom))
  return rom
}
