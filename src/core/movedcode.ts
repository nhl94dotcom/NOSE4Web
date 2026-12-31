// NHL 94 Genesis ROMs built anew from the disassembly with code added in the middle, such as Match Viewer's own ROM Bot
// ROMs up to 4.2: from about $F7538 to the end of the first 1 MB, the game's code lies up to 100 bytes later than in the
// original. The editor writes to the original's addresses there, so a save, even with nothing changed, damages it
// (the team names' redirects at $F7C96, the speed-up's calls). They open to be looked at and are not saved.
import { isGenesis94, type GameConfig } from './games'

const is = (rom: Uint8Array, at: number, wanted: Uint8Array) => at + wanted.length <= rom.length && wanted.every((byte, i) => rom[at + i] === byte)

export class MovedCodeError extends Error {}

// Part of UserNameEntry, near the end of the moved code. No option changes it (the ROM bot's place is just before it),
// and all the league ROMs checked have it where the original does.
const NAME_ENTRY_AT = 0xfbbc0
const NAME_ENTRY = new Uint8Array([0xb0, 0x78, 0xc3, 0x2a, 0x4c, 0x9f, 0x00, 0x01, 0x67, 0x00, 0x00, 0x12, 0x31, 0xf8, 0xc3, 0x2a, 0xd4, 0xee])
const FARTHEST = 1024

// Whether the code is not where the original has it but a little before or after.
export function codeMoved(rom: Uint8Array): boolean {
  if (is(rom, NAME_ENTRY_AT, NAME_ENTRY)) return false
  for (let by = 2; by <= FARTHEST; by += 2) {
    if (is(rom, NAME_ENTRY_AT + by, NAME_ENTRY) || is(rom, NAME_ENTRY_AT - by, NAME_ENTRY)) return true
  }
  return false
}

const BOT_MARKER = Uint8Array.from('ROMBOT94', (char) => char.charCodeAt(0))
function hasBot(rom: Uint8Array): boolean {
  for (let at = rom.indexOf(BOT_MARKER[0]); at >= 0; at = rom.indexOf(BOT_MARKER[0], at + 1)) {
    if (is(rom, at, BOT_MARKER)) return true
  }
  return false
}

// Why this ROM cannot be saved, in words for the page; null where it can.
export function cannotSave(rom: Uint8Array, game: GameConfig): string | null {
  if (!isGenesis94(game) || !codeMoved(rom)) return null
  const why = "You can look around in it, but NOSE4Web can't save it: part of its code is in a different place than in the original game, and saving would damage it."
  return hasBot(rom)
    ? `This is one of the NHL94 Match Viewer project's own ROM Bot ROMs. ${why} To use the bot with your own teams, open your league's ROM or the original game and turn on ROM bot on the Hacks page.`
    : `This ROM was built from the game's source code with some code added. ${why} To make changes, open your league's ROM or the original game instead.`
}
