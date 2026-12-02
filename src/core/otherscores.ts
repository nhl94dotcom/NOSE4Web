import type { GameConfig } from './games'
import { findCodeAll, loRomAddress, loRomBank } from './snes'

// The other games of the day, whose scores the ticker and Other Scores show in regular games, for a league of fewer
// than 18 teams. The game makes 8 games of 16 teams, none twice and none of the two playing, so with fewer teams to
// pick from it would look for an unused team forever. With this it makes as many games as the league has teams for,
// and shows only those: InitializeGameStructures makes fewer, and GetShifter, which says how many games the round has
// (8, 4, 2, 1 by the saved playoffs' round, in a regular game too), says no more than that outside the playoffs.
// Nothing is added to the ROM: on the Genesis the new step takes the place of the start of PickStartingGoalie, which
// nothing uses; on the SNES, InitializeGameStructures' marking of teams is written shorter and the step goes after it.

export const FEWEST_FOR_OTHER_SCORES = 4
// From this many teams on, the game's own 8 games have enough.
export const TEAMS_FOR_EIGHT_GAMES = 18

export const otherScoresChoice = (offered: number) => offered >= FEWEST_FOR_OTHER_SCORES && offered < TEAMS_FOR_EIGHT_GAMES

// How many other games a league of so many teams has.
const gamesFor = (teams: number) => Math.min(8, Math.floor((teams - 2) / 2))

const bytes = (hex: string) => Uint8Array.from(hex.replace(/ /g, '').match(/../g)!.map((b) => parseInt(b, 16)))
const is = (rom: Uint8Array, at: number, hex: string) => bytes(hex).every((byte, i) => rom[at + i] === byte)
const byte = (n: number) => n.toString(16).padStart(2, '0')
const word = (n: number) => byte(n & 0xff) + byte((n >> 8) & 0xff) // low byte first

// One place: the game's own code, and what it becomes for `games` games.
interface Place {
  at: number
  original: string
  hacked: (games: number) => string
}

// ---- Genesis
// InitializeGameStructures' moveq #7,d2 (8 games).
const G_GAMES = 0x18018
const G_GAMES_AROUND = '327C CE66 7407 6100 0016 3280 6100 0010 3340 0002 D2FC 0010 51CA FFEC 4E75'
// GetShifter's end: subq.w #1,d1 / move.l (sp)+,d0 / rts.
const G_SHIFTER_END = 0x1829c
// PickStartingGoalie: no branch, call or pointer goes to it.
const G_UNUSED = 0x17be4
const G_UNUSED_CODE = '48E7 8080 426A 0026 6100 0254 B4FC C6CE 57C0'
// subq.w #1,d1 / tst.w (OptPlayMode).w / bne.s .x / cmp.w #games-1,d1 / ble.s .x / moveq #games-1,d1 /
// .x move.l (sp)+,d0 / rts. A regular game, a demo and a shootout are all play mode 0.
const gStep = (games: number) => `5341 4A78 D048 6608 B27C 00${byte(games - 1)} 6F02 72${byte(games - 1)} 201F 4E75`

function genesisPlaces(rom: Uint8Array): Place[] | null {
  const step = gStep(1).replace(/ /g, '').length / 2
  const around = bytes(G_GAMES_AROUND)
  if (!around.every((b, i) => i === 5 || rom[G_GAMES - 4 + i] === b)) return null
  return [
    { at: G_GAMES, original: '7407', hacked: (games) => `74${byte(games - 1)}` },
    { at: G_SHIFTER_END, original: '5341 201F 4E75', hacked: () => `6000 ${((G_UNUSED - G_SHIFTER_END - 2) & 0xffff).toString(16)} 4E75` },
    { at: G_UNUSED, original: `${G_UNUSED_CODE}4880 5440`.replace(/ /g, '').slice(0, step * 2), hacked: gStep },
  ]
}

// ---- SNES
// InitializeGameStructures from its first jsr (to the marking of a team) to the marking, with the number of games
// (twice: an offset of words) in cpx #.
const S_INIT = 'a9ffff8f......64b164b3ad....85a520(....)ad....85a520....a2000020....a5a59f......20....a5a59f......e8e8e0....d0e76b'
const S_INIT_GAMES = 51
const S_INIT_MARK = 77
// GetShifter, the game's own and ours.
const S_SHIFTER = 'a9f0ff85ada9100085a9af......a8a5ad1865a985ad46a98810f4c6a96b'
const S_SHIFTER_OURS = 'af......a8a910008830034a80fa85a9a9100038e5a985ad46a95c......'
const hexAt = (rom: Uint8Array, at: number, length: number) => Array.from(rom.subarray(at, at + length), byte).join('')

function snesPlaces(rom: Uint8Array): Place[] | null {
  const inits = findCodeAll(rom, S_INIT)
  const shifters = [...findCodeAll(rom, S_SHIFTER), ...findCodeAll(rom, S_SHIFTER_OURS)]
  if (inits.length !== 1 || shifters.length !== 1) return null
  const init = inits[0].at
  const mark = init + S_INIT_MARK
  // The marking is where its first jsr goes.
  const markAddress = loRomAddress(mark)
  if (inits[0].groups[0] !== markAddress) return null
  const shifter = shifters[0].at
  const ours = rom[shifter] === 0xaf
  const round = hexAt(rom, shifter + (ours ? 1 : 11), 3)
  // teamtaken from the marking's stz, which is first in the game's own and after phx / ldx #0 in ours; teambit from
  // the sta before its last rts (the game's own), or in ours.
  const shortened = rom[mark] === 0xda
  const taken = hexAt(rom, mark + (shortened ? 5 : 1), 2)
  const bit = hexAt(rom, mark + (shortened ? 30 : 68), 2)
  // The play mode's address, from the line of FigureJoy before it finds the round's game: lda OptPlayMode / bne / jmp /
  // cmp #4 / bne / jmp / jsl GetShifter.
  const modes = findCodeAll(rom, `af......d0034c....c90400d0034c....22${word(loRomAddress(shifter))}`)
  if (modes.length !== 1) return null
  const mode = hexAt(rom, modes[0].at + 1, 3)
  const shift = word(markAddress + 54)
  const marking =
    `9c${taken}a5a538e91000301320${shift}a5b32c${bit}f003ee${taken}0d${bit}85b360` +
    `a5a5290f0020${shift}a5b12c${bit}f003ee${taken}0d${bit}85b160` +
    `a8a90100c00000f0040a8880f78d${bit}60`
  // phx / ldx #0 / stz teamtaken / lda d0 / cmp #16 / bcc + / inx inx / + and #15 / tay / lda #1 / bra .c / .l asl /
  // .c dey / bpl .l / sta teambit / lda d3,x / bit teambit / beq + / inc teamtaken / + ora teambit / sta d3,x / plx / rts
  const shorter = `daa200009c${taken}a5a5c910009002e8e8290f00a8a9010080010a8810fc8d${bit}b5b12c${bit}f003ee${taken}0d${bit}95b1fa60`
  // After GetShifter's own work, d1 the number of games: lda OptPlayMode / dec / cmp #3 / bcc .x (1 to 3 are the
  // playoffs) / lda #games / cmp d1 / bcs .x / sta d1 / .x dec d1 / rtl.
  const step = (games: number) => `af${mode}3ac903009009a9${word(games)}c5a9b00285a9c6a96b`
  const stepAddress = loRomAddress(mark + shorter.length / 2)
  return [
    { at: init + S_INIT_GAMES, original: '1000', hacked: (games) => word(games * 2) },
    { at: mark, original: marking, hacked: (games) => shorter + step(games) },
    {
      at: shifter,
      original: `a9f0ff85ada9100085a9af${round}a8a5ad1865a985ad46a98810f4c6a96b`,
      // lda round / tay / lda #16 / .l dey / bmi .o / lsr / bra .l / .o sta d1 / lda #16 / sec / sbc d1 / sta d2 /
      // lsr d1 / jml the step.
      hacked: () => `af${round}a8a910008830034a80fa85a9a9100038e5a985ad46a95c${word(stepAddress)}${byte(loRomBank(mark, 0x80))}`,
    },
  ]
}

// The places, and how many games the ROM's regular games have by them (8 as the original game has it); null where the
// code is not the game's own or ours.
function read(rom: Uint8Array, game: GameConfig): { places: Place[]; games: number } | null {
  const places = game.platform === 'snes' ? snesPlaces(rom) : genesisPlaces(rom)
  if (!places) return null
  if (places.every((place) => is(rom, place.at, place.original))) return { places, games: 8 }
  for (let games = 1; games < 8; games++) if (places.every((place) => is(rom, place.at, place.hacked(games)))) return { places, games }
  return null
}

// How many other games regular games have; null where the editor cannot change it.
export function otherGames(rom: Uint8Array, game: GameConfig): number | null {
  return read(rom, game)?.games ?? null
}

// Makes the other games those a league of so many teams has, or the original 8. False, and nothing written, where the
// editor cannot change it.
export function writeOtherGames(rom: Uint8Array, game: GameConfig, teams: number): boolean {
  const now = read(rom, game)
  if (!now) return false
  const games = otherScoresChoice(teams) ? gamesFor(teams) : 8
  if (games !== now.games) for (const place of now.places) rom.set(bytes(games === 8 ? place.original : place.hacked(games)), place.at)
  return true
}

// Whether the other games keep to the league's teams by this.
export const otherGamesMatch = (rom: Uint8Array, game: GameConfig, teams: number) => otherGames(rom, game) === gamesFor(teams)
