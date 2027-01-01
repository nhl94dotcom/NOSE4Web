// The Genesis game's Stanley Cup screen (PlayoffScreen, the playoff tree): where it loads its pictures, so how many
// tiles there are for a background of the league's own (cupscreen.ts), and how many are left for the in-game banners
// once it has one (graphics.ts). The code as the original game has it, with the addresses it holds left out.
//
// The tiles, in the order they load (PlayoffScreen; Match Viewer measured them in retail): the in-game banners
// ("team blocks") from tile 2, the small font, the bracket's arrows, the background, then the cup's 144. The window's
// map starts at tile 1408 ($B000). Retail's banners, font and arrows take 501, 94 and 6, so the background starts at
// 603 and can have 661; the 30-team ROMs' banners take 660, so theirs starts at 762 and can have 502.

const FIRST_TILE = 2
const WINDOW_TILE = 1408
export const CUP_TILES = 144

// Where the code holds the addresses.
export const TREE_BACKGROUND_AT = 0x173d8
export const TREE_CUP_AT = [0x173f6, 0xfed32]
const ARROWS_AT = 0x173c0
const FONT_AT = 0x11f0a
const BANNERS_AT = 0x11f24
// One of the six other screens that draw the same background: whatever it shows is the one the ROM came with.
const OTHER_SCREENS_AT = 0x870e

// The code around them; a dot is a byte of an address.
const CODE: [number, string][] = [
  // PlayoffScreen: the tiles loaded, the background drawn with its palette rows 0 and 1, the rows moved, the cup loaded.
  [
    0x173b6,
    '6100ab686100ab48247c........31c4b0266100a36e6100a7c40006ce000000207c........22482448d1dad3da42404241341136290002' +
      '7a036100a2a8227c........45e90008d3d17007307cbd682168ffc000202159ffc020e8ffe051c8fff031c4b0166100a31a',
  ],
  // DrawPlayoffSprite: the cup's frame 1.
  [0xfed2a, '3c7cc0187c01207c........3638b016004380003038b8ae3238b8b0343c0001'],
]
// The small font's and the banners' tiles loaded (AddSmallFont, AddTeamBlock).
const TILES_CODE: [number, string][] = [
  [0x11f04, '31c4b012247c........'],
  [0x11f20, '7802247c........'],
]

const u16 = (rom: Uint8Array, at: number) => (rom[at] << 8) | rom[at + 1]
const u32 = (rom: Uint8Array, at: number) => ((rom[at] << 24) | (rom[at + 1] << 16) | (rom[at + 2] << 8) | rom[at + 3]) >>> 0

const matches = (rom: Uint8Array, code: [number, string][]) =>
  code.every(([at, hex]) => {
    if (at + hex.length / 2 > rom.length) return false
    for (let i = 0; i < hex.length; i += 2) if (hex[i] !== '.' && rom[at + i / 2] !== parseInt(hex.slice(i, i + 2), 16)) return false
    return true
  })

// Whether the screen's code is as the original game has it.
export const treeCodeInPlace = (rom: Uint8Array): boolean => matches(rom, CODE)

// The tiles there are between the arrows' and the cup's, with the banners as they are in `rom`, or null where the
// screen loads its pictures in another way.
export function treeBackgroundRoom(rom: Uint8Array): number | null {
  const others = otherTiles(rom)
  const at = others === null ? 0 : u32(rom, BANNERS_AT)
  if (others === null || at + 2 > rom.length) return null
  return Math.max(0, others - (u16(rom, at) & 0x7fff))
}

// The tiles left for the banners and the background together.
function otherTiles(rom: Uint8Array): number | null {
  if (!treeCodeInPlace(rom) || !matches(rom, TILES_CODE)) return null
  let left = WINDOW_TILE - CUP_TILES - FIRST_TILE
  for (const operand of [FONT_AT, ARROWS_AT]) {
    const at = u32(rom, operand)
    if (at + 2 > rom.length) return null
    left -= u16(rom, at) & 0x7fff
  }
  return left
}

// The 16 colours the screen draws the in-game banners with (row 1 of its background's palette, cupscreen.ts), or null
// where the screen is not as the original game has it.
export function treeBannerColours(rom: Uint8Array): number[] | null {
  if (!matches(rom, CODE) || !matches(rom, TILES_CODE)) return null
  const background = u32(rom, TREE_BACKGROUND_AT)
  if (background + 4 > rom.length) return null
  const row = background + u32(rom, background) + 32
  return row + 32 > rom.length ? null : Array.from({ length: 16 }, (_, i) => u16(rom, row + i * 2))
}

// The background the other screens have: the one the screen has too, until it is given one of its own.
export function sharedBackground(rom: Uint8Array): number | null {
  return rom.length >= OTHER_SCREENS_AT + 4 && u16(rom, OTHER_SCREENS_AT - 2) === 0x227c ? u32(rom, OTHER_SCREENS_AT) : null
}

// Where the screen's own background is, or null where it has the other screens'.
export function ownTreeBackground(rom: Uint8Array): number | null {
  const shared = sharedBackground(rom)
  if (shared === null || !treeCodeInPlace(rom)) return null
  const at = u32(rom, TREE_BACKGROUND_AT)
  return at === shared || at + 10 > rom.length ? null : at
}

// The most tiles the in-game banners may have beside a background of the screen's own. The original background leaves
// room for a tile in every place of every banner, so there is no limit to keep with it.
export function treeBannerMost(rom: Uint8Array): number | undefined {
  const own = ownTreeBackground(rom)
  const left = own === null ? null : otherTiles(rom)
  return own === null || left === null ? undefined : Math.max(0, left - (u16(rom, own + 8) & 0x7fff))
}
