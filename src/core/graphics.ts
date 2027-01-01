import { readU16, readU32, reorderEntries, writeU16, writeU32 } from './bytes'
import { colorRgb, GENESIS_COLORS, nearestColorWord } from './color'
import { isGenesis94, type GameConfig } from './games'
import { treeBannerColours, treeBannerMost } from './playofftree'
import { claimSpace, claimSpace95 } from './space'

// Team pictures: the logo at centre ice, the logo on the main menu, and the
// name banners shown on the menus and during play.
//
// The game stores a picture as a block:
//   +0  offset of the palette        (4 bytes, 0 if the block has none)
//   +4  offset of the tile map       (4 bytes, 0 if the block has none)
//   +8  number of tiles              (2 bytes)
//   +10 the tiles, 32 bytes each: 8x8 pixels, 4 bits per pixel
//   ... the palette, then the map: width and height in tiles, then one
//       word per position giving a tile number, with bits for mirroring
//       and for which of the screen's four palettes to use.
// Identical tiles are stored once and shared, which is why a picture's size
// in the ROM depends on what it shows.

const TILE_BYTES = 32
const HEADER_BYTES = 10
const TILE_NUMBER = 0x07ff
const FLIP_H = 0x0800
const FLIP_V = 0x1000

const RINK_LOGO = { tilesWide: 6, tilesHigh: 4 }
const BANNER_TILES_HIGH = 2
const LOGO_PALETTE_BYTES = 0x40
// A team's menu colours are kept in two tables. One holds the banner's two
// stripes, as colours 1 and 2 (or 3 and 4, when the team is listed second).
// The other holds the 16 colours its logo is drawn with: colours 5 and 6 are
// white and black for every team, which the banner's lettering uses too, so a
// logo may use them but must not redefine them; its own colours are 7 to 15.
// The first table has places for the logo's colours as well, kept in step
// here, though the game does not draw the logo from them.
const LOGO_COLOR_BYTES = 0x20
// A team's menu colours: 32 in NHL 94, 16 in NHL '95 (games.ts).
const paletteColors = (game: GameConfig) => game.graphics.menuPaletteColors ?? LOGO_PALETTE_BYTES / 2
const paletteBytes = (game: GameConfig) => paletteColors(game) * 2
const BANNER_COLOR_SLOTS = [1, 2]
const BANNER_COLOR_SLOTS_SECOND = [3, 4]
const WHITE = 0x0eee
const BLACK = 0x0000
const LOGO_FIXED_COLORS = [
  { slot: 5, word: WHITE },
  { slot: 6, word: BLACK },
]
export const LOGO_FIRST_COLOR = 7
// How many colours of its own a menu logo has, besides white and black.
export const LOGO_COLORS = 16 - LOGO_FIRST_COLOR

// A picture as rows of palette numbers, 0 to 15. Colour 0 is see-through.
export interface Picture {
  width: number
  height: number
  pixels: Uint8Array
}

// 'pause': NHL '95's pause screen nickname banners.
export type BannerKind = 'menu' | 'visitor' | 'game' | 'pause'

// Pictures the user has replaced, by team. Anything not listed is left
// exactly as it is in the ROM.
export interface GraphicsEdits {
  rinkLogos: Record<number, Picture>
  menuLogos: Record<number, Picture>
  // A team's 32 menu colours: the logo's and the banner stripes'.
  menuPalettes: Record<number, number[]>
  menuBanners: Record<number, Picture>
  // Only for ROMs that keep a separate set of banners for the visiting team.
  visitorBanners: Record<number, Picture>
  gameBanners: Record<number, Picture>
  pauseBanners: Record<number, Picture>
}

const BANNER_EDITS = { menu: 'menuBanners', visitor: 'visitorBanners', game: 'gameBanners', pause: 'pauseBanners' } as const

export const NO_GRAPHICS_EDITS: GraphicsEdits = {
  rinkLogos: {},
  menuLogos: {},
  menuPalettes: {},
  menuBanners: {},
  visitorBanners: {},
  gameBanners: {},
  pauseBanners: {},
}

interface Block {
  at: number
  tileCount: number
  // How many tiles there is room for before whatever follows them. A block
  // that has been given more room holds fewer tiles than this.
  capacity: number
  paletteAt: number
  mapAt: number
  mapWidth: number
  mapHeight: number
  entries: number[]
  end: number
}

function readBlock(rom: Uint8Array, at: number): Block {
  const paletteOffset = readU32(rom, at)
  const mapOffset = readU32(rom, at + 4)
  const tileCount = readU16(rom, at + 8)
  if (mapOffset === 0) {
    const end = at + HEADER_BYTES + tileCount * TILE_BYTES
    return { at, tileCount, capacity: tileCount, paletteAt: 0, mapAt: 0, mapWidth: 0, mapHeight: 0, entries: [], end }
  }
  const mapAt = at + mapOffset
  if (mapOffset < HEADER_BYTES + tileCount * TILE_BYTES || mapAt + 4 > rom.length) throw new Error('bad picture block')
  const mapWidth = readU16(rom, mapAt)
  const mapHeight = readU16(rom, mapAt + 2)
  if (mapWidth === 0 || mapHeight === 0 || mapWidth > 64 || mapHeight > 256) throw new Error('bad picture map')
  const entries: number[] = []
  for (let i = 0; i < mapWidth * mapHeight; i++) entries.push(readU16(rom, mapAt + 4 + i * 2))
  if (entries.some((entry) => (entry & TILE_NUMBER) >= tileCount)) throw new Error('bad picture map')
  const capacity = Math.floor((Math.min(paletteOffset || mapOffset, mapOffset) - HEADER_BYTES) / TILE_BYTES)
  return { at, tileCount, capacity, paletteAt: at + paletteOffset, mapAt, mapWidth, mapHeight, entries, end: mapAt + 4 + entries.length * 2 }
}

// A banners' map that says fewer rows than the league has teams for, with the last teams' rows right after them, as the
// 34-team ROM's has (it says 60, for 30 teams, and the game goes by the team, not by that number): the block with all
// `height` rows. The number in the ROM is left as it is. Refused where what follows is not more of the same map.
function withLaterRows(rom: Uint8Array, block: Block, height: number): Block {
  const count = block.mapWidth * height
  if (block.mapAt + 4 + count * 2 > rom.length) throw new Error('too few banners')
  const entries = Array.from({ length: count }, (_, i) => readU16(rom, block.mapAt + 4 + i * 2))
  const drawnAs = (entry: number) => entry & ~(TILE_NUMBER | FLIP_H | FLIP_V)
  if (entries.some((entry) => (entry & TILE_NUMBER) >= block.tileCount || drawnAs(entry) !== drawnAs(entries[0]))) throw new Error('too few banners')
  return { ...block, mapHeight: height, entries, end: block.mapAt + 4 + count * 2 }
}

function drawTile(rom: Uint8Array, tileAt: number, flags: number, picture: Picture, left: number, top: number): void {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      const sx = flags & FLIP_H ? 7 - x : x
      const sy = flags & FLIP_V ? 7 - y : y
      const byte = rom[tileAt + sy * 4 + (sx >> 1)]
      picture.pixels[(top + y) * picture.width + left + x] = sx & 1 ? byte & 0x0f : byte >> 4
    }
  }
}

function newPicture(tilesWide: number, tilesHigh: number): Picture {
  return { width: tilesWide * 8, height: tilesHigh * 8, pixels: new Uint8Array(tilesWide * tilesHigh * 64) }
}

// A picture from a block's tiles, laid out by its own map or by another's.
function decodeMapped(rom: Uint8Array, block: Block, map: Block = block): Picture {
  const picture = newPicture(map.mapWidth, map.mapHeight)
  map.entries.forEach((entry, i) => {
    const tileAt = block.at + HEADER_BYTES + (entry & TILE_NUMBER) * TILE_BYTES
    drawTile(rom, tileAt, entry, picture, (i % map.mapWidth) * 8, Math.floor(i / map.mapWidth) * 8)
  })
  return picture
}

function tileBytes(picture: Picture, left: number, top: number, flipH: boolean, flipV: boolean): string {
  let bytes = ''
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x += 2) {
      const sy = top + (flipV ? 7 - y : y)
      const a = picture.pixels[sy * picture.width + left + (flipH ? 7 - x : x)]
      const b = picture.pixels[sy * picture.width + left + (flipH ? 6 - x : x + 1)]
      bytes += String.fromCharCode((a << 4) | b)
    }
  }
  return bytes
}

// Turns pictures of one size into tiles and a single map that lays out every
// one of them, storing each distinct tile once and reusing it mirrored where
// that works. With more than one picture, a tile number means the tile in
// that place of each picture's own set, so two places share a number only
// where every picture is the same there.
function encodeTogether(pictures: Picture[], flags: number): { tiles: string[][]; entries: number[] } {
  const tiles: string[][] = pictures.map(() => [])
  const known = new Map<string, number>()
  const entries: number[] = []
  const [first] = pictures
  const at = (left: number, top: number, h: boolean, v: boolean) => pictures.map((picture) => tileBytes(picture, left, top, h, v))
  for (let top = 0; top < first.height; top += 8) {
    for (let left = 0; left < first.width; left += 8) {
      const plain = at(left, top, false, false)
      let entry = known.get(plain.join('|'))
      if (entry === undefined) {
        entry = tiles[0].length
        plain.forEach((tile, i) => tiles[i].push(tile))
        known.set(plain.join('|'), entry)
        // Seen mirrored, this tile can stand in for its mirror images too.
        const mirrors: [boolean, boolean, number][] = [[true, false, FLIP_H], [false, true, FLIP_V], [true, true, FLIP_H | FLIP_V]]
        for (const [h, v, bits] of mirrors) {
          const mirrored = at(left, top, h, v).join('|')
          if (!known.has(mirrored)) known.set(mirrored, entry | bits)
        }
      }
      entries.push(entry | flags)
    }
  }
  return { tiles, entries }
}

function encodeMapped(picture: Picture, flags: number): { tiles: string[]; entries: number[] } {
  const { tiles, entries } = encodeTogether([picture], flags)
  return { tiles: tiles[0], entries }
}

function writeTiles(rom: Uint8Array, at: number, tiles: string[]): void {
  tiles.forEach((tile, t) => {
    for (let i = 0; i < TILE_BYTES; i++) rom[at + t * TILE_BYTES + i] = tile.charCodeAt(i)
  })
}

// Thrown when a picture is fine but the ROM has no room left for it.
export class NoRoomError extends Error {}

// ---------------------------------------------------------- where things are

interface Layout {
  rinkLogos: number[]
  menuLogos: Block[]
  menuPalettesAt: number
  menuLogoColorsAt: number
  // Null for a ROM whose banners the editor cannot follow. Where each set is
  // offered on its own (games.ts bannersPerKind), only those it can follow.
  banners: Partial<Record<BannerKind, Block>> | null
  // Whether the visiting team's menu banners are a set of their own.
  visitorBannersApart: boolean
  // The playoff tree's own set of the in-game banners, where a ROM has one.
  treeBanners?: Block
}

// The address a pointer place holds, where its instruction is the one expected (games.ts pointerOpcode).
function pointer(rom: Uint8Array, game: GameConfig, at: number, opcode = game.graphics.pointerOpcode): number {
  if (opcode !== undefined && readU16(rom, at - 2) !== opcode) throw new Error('unexpected code')
  const value = readU32(rom, at)
  if (value <= 0 || value >= rom.length) throw new Error('bad pointer')
  return value
}

function layout(rom: Uint8Array, game: GameConfig): Layout {
  const g = game.graphics
  const table = (pointerAt: number, opcode?: number) => {
    const at = pointer(rom, game, pointerAt, opcode)
    if (at + game.teamCount * 4 > rom.length) throw new Error('bad table')
    return Array.from({ length: game.teamCount }, (_, team) => readU32(rom, at + team * 4))
  }
  const rinkLogos = g.rinkLogoTablePointer === null ? [] : table(g.rinkLogoTablePointer, g.rinkLogoPointerOpcode ?? g.pointerOpcode)
  for (const at of rinkLogos) {
    const block = readBlock(rom, at)
    // Each has room for all its tiles even where a hack has set the count
    // of them lower, so the count is not relied on.
    const tiles = RINK_LOGO.tilesWide * RINK_LOGO.tilesHigh
    if (block.mapAt !== 0 || block.tileCount > tiles || at + HEADER_BYTES + tiles * TILE_BYTES > rom.length) throw new Error('bad rink logo')
  }
  const menuLogos = table(g.menuLogoTablePointer).map((at) => {
    if (at <= 0 || at + HEADER_BYTES > rom.length) throw new Error('bad logo')
    return readBlock(rom, at)
  })
  const bannerBlock = (kind: BannerKind) => {
    const ref = (g.bannerReferences[kind] ?? [])[0]
    if (ref.opcode !== undefined && readU16(rom, ref.at - 2) !== ref.opcode) throw new Error('unexpected code')
    return bannersAt(readU32(rom, ref.at) - ref.offset)
  }
  const bannersAt = (at: number) => {
    const block = readBlock(rom, at)
    if (block.mapAt === 0) throw new Error('picture has no map')
    const height = game.teamCount * BANNER_TILES_HIGH
    if (block.mapHeight >= height) return block
    if (!isGenesis94(game)) throw new Error('too few banners')
    return withLaterRows(rom, block, height)
  }
  let banners: Partial<Record<BannerKind, Block>> | null = null
  if (g.banners && g.bannersPerKind) {
    // Each set where it is kept as expected; the visitors' are the menu banners where they have no places of their own.
    banners = {}
    for (const kind of ['menu', 'visitor', 'game', 'pause'] as const) {
      if ((g.bannerReferences[kind] ?? []).length === 0) continue
      try {
        banners[kind] = bannerBlock(kind)
      } catch {
        // Not offered.
      }
    }
    if (g.bannerReferences.visitor.length === 0 && banners.menu) banners.visitor = banners.menu
  } else if (g.banners) {
    banners = { menu: bannerBlock('menu'), visitor: bannerBlock('visitor'), game: bannerBlock('game') }
  }
  // The playoff tree can have a set of the in-game banners of its own, as in Adam Catalyst's 2025 Edition: the same
  // pictures laid out by the same map, in the colours that screen has. Only then can the two be changed as one.
  let treeBanners: Block | undefined
  const treeRefs = g.bannerReferences.game.filter((ref) => g.treeBannerPlaces?.includes(ref.at))
  if (banners?.game && treeRefs.length > 0) {
    const game = banners.game
    const [at, ...others] = treeRefs.map((ref) => readU32(rom, ref.at) - ref.offset)
    if (at !== game.at && others.every((other) => other === at) && treeBannerColours(rom)) {
      try {
        const block = bannersAt(at)
        const apart = block.end <= game.at || game.end <= block.at
        if (apart && block.mapWidth === game.mapWidth && block.entries.length === game.entries.length && block.entries.every((entry, i) => entry === game.entries[i])) treeBanners = block
      } catch {
        // Not a set the editor can follow: the in-game banners are then shown only.
      }
    }
  }
  for (const block of menuLogos) if (block.mapAt === 0) throw new Error('picture has no map')
  return {
    treeBanners,
    rinkLogos,
    menuLogos,
    menuPalettesAt: pointer(rom, game, g.menuLogoPalettePointer),
    menuLogoColorsAt: pointer(rom, game, g.menuLogoColorsPointer),
    banners,
    visitorBannersApart: banners?.visitor !== undefined && banners.menu !== undefined && banners.visitor.at !== banners.menu.at,
  }
}

function bannersOf(where: Layout): Partial<Record<BannerKind, Block>> {
  if (!where.banners) throw new Error('This ROM keeps its banners in a way the editor cannot follow.')
  return where.banners
}

// One set of banners, which the ROM must have.
function bannerSet(where: Layout, kind: BannerKind): Block {
  const block = bannersOf(where)[kind]
  if (!block) throw new Error('This ROM keeps these banners in a way the editor cannot follow.')
  return block
}

// The sets of banners a ROM has that the editor can show: the visitors' only where they are a set of their own.
function bannerKindsOf(where: Layout): BannerKind[] {
  return (['menu', 'visitor', 'game', 'pause'] as const).filter((kind) => where.banners?.[kind] !== undefined && (kind !== 'visitor' || where.visitorBannersApart))
}

// Whether this game has centre-ice logos the editor reads.
export function rinkLogosSupported(project: Source): boolean {
  return project.game.graphics.rinkLogoTablePointer !== null
}

// Whether this ROM has banners the editor can show and replace at all.
export function bannersSupported(project: Source): boolean {
  return bannerKindsOf(layout(project.bytes, project.game)).length > 0
}

// Whether this ROM has one set of banners the editor can show.
export function bannerKindSupported(project: Source, kind: BannerKind): boolean {
  return bannerKindsSupported(project).includes(kind)
}

// Every set of banners this ROM has that the editor can show, from one reading of where its pictures are.
export function bannerKindsSupported(project: Source): BannerKind[] {
  return bannerKindsOf(layout(project.bytes, project.game))
}

// The places that hold the address of one set of banners. Where the visitors
// have no set of their own, theirs are the menu banners. Where the playoff tree
// has one of its own, its places are not the in-game banners'.
function bannerReferences(game: GameConfig, kind: BannerKind, where: Layout) {
  const refs = game.graphics.bannerReferences
  if (kind === 'game' && where.treeBanners) return refs.game.filter((ref) => !game.graphics.treeBannerPlaces?.includes(ref.at))
  return kind === 'menu' && !where.visitorBannersApart ? [...refs.menu, ...refs.visitor] : (refs[kind] ?? [])
}

// Whether every place known to use a set of banners points at the one block
// the editor reads.
function bannersAsExpected(rom: Uint8Array, game: GameConfig, kind: BannerKind, where: Layout): boolean {
  const block = where.banners?.[kind]
  return (
    block !== undefined &&
    bannerReferences(game, kind, where).every(
      (ref) => readU32(rom, ref.at) === block.at + ref.offset && (ref.opcode === undefined || readU16(rom, ref.at - 2) === ref.opcode),
    )
  )
}

// Whether a ROM's banners of one kind can be replaced.
export function bannersEditable(project: Source, kind: BannerKind): boolean {
  return bannersAsExpected(project.bytes, project.game, kind, layout(project.bytes, project.game))
}

// Whether this ROM shows the visiting team a set of menu banners of its own.
export function visitorBannersApart(project: Source): boolean {
  return layout(project.bytes, project.game).visitorBannersApart
}

// Whether this ROM keeps its team pictures where and how the editor expects.
export function graphicsSupported(rom: Uint8Array, game: GameConfig): boolean {
  if (game.platform !== 'genesis') return false
  try {
    layout(rom, game)
    return true
  } catch {
    return false
  }
}

// Whether every place a ROM's banners are read from is one the editor can
// follow, so that moving teams moves their banners everywhere.
export function bannersFollowable(rom: Uint8Array, game: GameConfig): boolean {
  try {
    const where = layout(rom, game)
    const kinds = game.graphics.bannersPerKind ? bannerKindsOf(where) : (['menu', 'visitor', 'game'] as const)
    return where.banners !== null && kinds.length > 0 && kinds.every((kind) => bannersAsExpected(rom, game, kind, where))
  } catch {
    return false
  }
}

// Gives the teams' pictures new team numbers: team n's become those team
// order[n] has. The ROM's own tables are changed in `rom` (read from `from`,
// the ROM as it was): the centre-ice and menu logo tables, the menu colours,
// and each banner map's two rows a team. The edits not yet written go with
// their teams.
export function graphicsInTeamOrder(from: Uint8Array, rom: Uint8Array, game: GameConfig, edits: GraphicsEdits, order: number[]): GraphicsEdits {
  const where = layout(from, game)
  const g = game.graphics
  if (g.rinkLogoTablePointer !== null) reorderEntries(from, rom, readU32(from, g.rinkLogoTablePointer), 4, order)
  reorderEntries(from, rom, pointer(from, game, g.menuLogoTablePointer), 4, order)
  reorderEntries(from, rom, where.menuPalettesAt, paletteBytes(game), order)
  // In NHL '95 the logo colours are the same table, moved already.
  if (where.menuLogoColorsAt !== where.menuPalettesAt) reorderEntries(from, rom, where.menuLogoColorsAt, LOGO_COLOR_BYTES, order)
  const maps = new Map<number, Block>()
  for (const block of [...Object.values(where.banners ?? {}), ...(where.treeBanners ? [where.treeBanners] : [])]) maps.set(block.mapAt, block)
  for (const block of maps.values()) reorderEntries(from, rom, block.mapAt + 4, BANNER_TILES_HIGH * block.mapWidth * 2, order)
  const place = new Map(order.map((was, n) => [was, n]))
  const moved = <T>(record: Record<number, T>): Record<number, T> =>
    Object.fromEntries(Object.entries(record).map(([team, value]) => [place.get(Number(team)) ?? Number(team), value]))
  return {
    rinkLogos: moved(edits.rinkLogos),
    menuLogos: moved(edits.menuLogos),
    menuPalettes: moved(edits.menuPalettes),
    menuBanners: moved(edits.menuBanners),
    visitorBanners: moved(edits.visitorBanners),
    gameBanners: moved(edits.gameBanners),
    pauseBanners: moved(edits.pauseBanners ?? {}),
  }
}

// ------------------------------------------------------------------ reading

interface Source {
  game: GameConfig
  bytes: Uint8Array
  graphics: GraphicsEdits
  // The ice and arena colours, where the work has them (rom.ts).
  rinkPalette?: number[]
}

export function rinkLogo(project: Source, team: number): Picture {
  const edited = project.graphics.rinkLogos[team]
  if (edited) return edited
  const at = layout(project.bytes, project.game).rinkLogos[team]
  const picture = newPicture(RINK_LOGO.tilesWide, RINK_LOGO.tilesHigh)
  for (let t = 0; t < RINK_LOGO.tilesWide * RINK_LOGO.tilesHigh; t++) {
    const left = (t % RINK_LOGO.tilesWide) * 8
    drawTile(project.bytes, at + HEADER_BYTES + t * TILE_BYTES, 0, picture, left, Math.floor(t / RINK_LOGO.tilesWide) * 8)
  }
  return picture
}

// Teams that show the same centre-ice logo as this one, such as the two All
// Stars teams in the original game. Changing it changes it for all of them.
export function rinkLogoSharedWith(project: Source, team: number): number[] {
  const logos = layout(project.bytes, project.game).rinkLogos
  return logos.flatMap((at, other) => (at === logos[team] ? [other] : []))
}

// The edits with one centre-ice logo replaced, for every team that shows it.
export function withRinkLogo(project: Source, team: number, picture: Picture): GraphicsEdits {
  const rinkLogos = { ...project.graphics.rinkLogos }
  for (const other of rinkLogoSharedWith(project, team)) rinkLogos[other] = picture
  return { ...project.graphics, rinkLogos }
}

export function menuLogo(project: Source, team: number): Picture {
  return project.graphics.menuLogos[team] ?? decodeMapped(project.bytes, layout(project.bytes, project.game).menuLogos[team])
}

export function menuPalette(project: Source, team: number): number[] {
  const edited = project.graphics.menuPalettes[team]
  if (edited) return edited
  const at = layout(project.bytes, project.game).menuPalettesAt + team * paletteBytes(project.game)
  return Array.from({ length: paletteColors(project.game) }, (_, i) => readU16(project.bytes, at + i * 2))
}

// The two colours of a team's banner stripes on the menus.
export function bannerColors(project: Source, team: number): number[] {
  const palette = menuPalette(project, team)
  return BANNER_COLOR_SLOTS.map((slot) => palette[slot])
}

export function withBannerColors(palette: number[], colors: number[]): number[] {
  const next = palette.slice()
  colors.forEach((color, i) => {
    next[BANNER_COLOR_SLOTS[i]] = color
    if (next.length > 16) next[16 + BANNER_COLOR_SLOTS_SECOND[i]] = color
  })
  return next
}

function bannerSlice(all: Picture, team: number): Picture {
  const height = BANNER_TILES_HIGH * 8
  const start = team * height * all.width
  return { width: all.width, height, pixels: all.pixels.slice(start, start + height * all.width) }
}

export function banner(project: Source, kind: BannerKind, team: number): Picture {
  const edited = project.graphics[BANNER_EDITS[kind]][team]
  if (edited) return edited
  const where = layout(project.bytes, project.game)
  return bannerSlice(decodeMapped(project.bytes, bannerSet(where, kind), bannerMap(where, kind)), team)
}

// The 16 colours a banner is drawn with. On the menus, two of them are the
// team's own stripe colours; during play the colours are the same for all.
export function bannerPalette(project: Source, kind: BannerKind, team: number): number[] {
  const block = bannerSet(layout(project.bytes, project.game), kind)
  const line = (block.entries[0] >> 13) & 3
  const palette = Array.from({ length: 16 }, (_, i) => readU16(project.bytes, block.paletteAt + (line * 16 + i) * 2))
  if (kind === 'menu' || kind === 'visitor') bannerColors(project, team).forEach((color, i) => (palette[BANNER_COLOR_SLOTS[i]] = color))
  if (gameBannersOnArena(project, kind, line)) return [palette[0], ...project.rinkPalette!.slice(17)]
  return palette
}

// Whether NHL 94's in-game banners are drawn in the arena colours: during play
// their palette line, 1, holds the arena's 16 (setupIceRinkPal copies the
// rink's lines 0 and 1), not the block's own copy of them, which the game
// never loads. So a change to the arena colours changes the banners too.
function gameBannersOnArena(project: Source, kind: BannerKind, line: number): boolean {
  return kind === 'game' && line === 1 && isGenesis94(project.game) && project.rinkPalette?.length === 32
}

// The palette line every in-game banner is drawn in, or null where the ROM has none the editor can show.
export function gameBannerLine(project: Source): number | null {
  const block = layout(project.bytes, project.game).banners?.game
  return block ? (block.entries[0] >> 13) & 3 : null
}

// The block whose map lays out a set of banners. The game draws the visiting
// team's menu banner from tiles of its own but by the home banner's map, so
// where the visitors have their own tiles, they still have no map of their own.
const bannerMap = (where: Layout, kind: BannerKind) => bannerSet(where, kind === 'visitor' ? 'menu' : kind)

const bannerRows = (block: Block, team: number) =>
  block.entries.slice(team * BANNER_TILES_HIGH * block.mapWidth, (team + 1) * BANNER_TILES_HIGH * block.mapWidth).join()

// Teams that show the same banner as this one because the ROM has room for
// only one, as in hacks whose menu banners say just "Home" and "Visitor".
// Changing it changes it for all of them, until the banners are given room.
export function bannerSharedWith(project: Source, kind: BannerKind, team: number): number[] {
  const where = layout(project.bytes, project.game)
  const map = bannerMap(where, kind)
  const capacity = Math.min(bannerSet(where, kind).capacity, map.capacity)
  if (capacity >= 2 * BANNER_TILES_HIGH * map.mapWidth) return [team]
  const rows = bannerRows(map, team)
  return Array.from({ length: project.game.teamCount }, (_, other) => other).filter((other) => bannerRows(map, other) === rows)
}

// The edits with one banner replaced, for every team that shows it.
export function withBanner(project: Source, kind: BannerKind, team: number, picture: Picture): GraphicsEdits {
  const banners = { ...project.graphics[BANNER_EDITS[kind]] }
  for (const other of bannerSharedWith(project, kind, team)) banners[other] = picture
  return { ...project.graphics, [BANNER_EDITS[kind]]: banners }
}

// The 16 colours a menu logo is drawn with.
export function menuLogoPalette(project: Source, team: number): number[] {
  const edited = project.graphics.menuPalettes[team]
  if (edited && project.graphics.menuLogos[team]) return edited.slice(0, 16)
  const at = layout(project.bytes, project.game).menuLogoColorsAt + team * LOGO_COLOR_BYTES
  return Array.from({ length: 16 }, (_, i) => readU16(project.bytes, at + i * 2))
}

// A menu logo with its colours, `logoPalette` being its 16 as menuLogoPalette
// gives them: its own colours go into both halves of the team's menu colours,
// and white and black stay as every team has them.
export function withMenuLogo(project: Source, team: number, picture: Picture, logoPalette: number[]): GraphicsEdits {
  const palette = (project.graphics.menuLogos[team] && project.graphics.menuPalettes[team]?.slice()) || menuLogoStart(project, team)
  const both = (i: number, word: number) => {
    palette[i] = word
    if (palette.length > 16) palette[16 + i] = word
  }
  for (let i = LOGO_FIRST_COLOR; i < 16; i++) both(i, logoPalette[i])
  for (const { slot, word } of LOGO_FIXED_COLORS) both(slot, word)
  return {
    ...project.graphics,
    menuLogos: { ...project.graphics.menuLogos, [team]: picture },
    menuPalettes: { ...project.graphics.menuPalettes, [team]: palette },
  }
}

// A team's menu colours as an imported logo should start from them.
export function menuLogoStart(project: Source, team: number): number[] {
  const palette = menuPalette(project, team).slice()
  menuLogoPalette(project, team).forEach((word, i) => {
    if (i < LOGO_FIRST_COLOR) return
    palette[i] = word
    if (palette.length > 16) palette[16 + i] = word
  })
  return palette
}

// ------------------------------------------------------- pictures from files

const distance = (a: number[], b: number[]) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

// Matches each pixel of an image to the nearest of the allowed colours.
// `rgba` is four bytes per pixel. Mostly see-through pixels become colour 0.
// Where two allowed colours look the same, a pixel keeps the one it has in
// `like`, the picture being replaced, so that an untouched part of it still
// follows the same colour when the colours are changed later.
export function pictureFromImage(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  palette: number[],
  allowed: number[],
  like?: Picture,
): Picture {
  const colors = allowed.map((index) => ({ index, rgb: colorRgb(palette[index]) }))
  const pixels = new Uint8Array(width * height)
  for (let i = 0; i < pixels.length; i++) {
    if (rgba[i * 4 + 3] < 128) continue
    const rgb = [rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]
    let best = colors[0]
    for (const color of colors) if (distance(color.rgb, rgb) < distance(best.rgb, rgb)) best = color
    const kept = like && colors.find((color) => color.index === like.pixels[i])
    pixels[i] = kept && distance(kept.rgb, rgb) === distance(best.rgb, rgb) ? kept.index : best.index
  }
  return { width, height, pixels }
}

// Builds a menu logo and its colours from an image. White and black are
// always available; the image's other most used colours become the logo's
// own, and the rest are matched to the nearest. Returns how many colours the
// image had besides white and black, after rounding to what the console can
// show, so the caller can say when some were merged.
export function menuLogoFromImage(
  rgba: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  palette: number[],
): { picture: Picture; palette: number[]; colorsFound: number } {
  const counts = new Map<number, number>()
  for (let i = 0; i < width * height; i++) {
    if (rgba[i * 4 + 3] < 128) continue
    const hexColor = '#' + [0, 1, 2].map((c) => rgba[i * 4 + c].toString(16).padStart(2, '0')).join('')
    const word = nearestColorWord(hexColor)
    if (word !== WHITE && word !== BLACK) counts.set(word, (counts.get(word) ?? 0) + 1)
  }
  const chosen = [...counts].sort((a, b) => b[1] - a[1]).slice(0, LOGO_COLORS).map(([word]) => word)
  const next = palette.slice()
  // Places the image has no colour for keep whatever they held. NHL 94's second set of 16 (for a team listed
  // second) takes the same; NHL '95 has the one set.
  const second = palette.length > 16
  chosen.forEach((word, i) => {
    next[LOGO_FIRST_COLOR + i] = word
    if (second) next[16 + LOGO_FIRST_COLOR + i] = word
  })
  for (const { slot, word } of LOGO_FIXED_COLORS) {
    next[slot] = word
    if (second) next[16 + slot] = word
  }
  const allowed = [...LOGO_FIXED_COLORS.map((fixed) => fixed.slot), ...chosen.map((_, i) => LOGO_FIRST_COLOR + i)]
  const picture = pictureFromImage(rgba, width, height, next, allowed)
  return { picture, palette: next, colorsFound: counts.size }
}

// A picture as image data, four bytes per pixel, with colour 0 see-through.
export function pictureToImage(picture: Picture, palette: number[], format = GENESIS_COLORS): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(picture.pixels.length * 4)
  picture.pixels.forEach((index, i) => {
    if (index === 0) return
    rgba.set([...colorRgb(palette[index], format), 255], i * 4)
  })
  return rgba
}

// ------------------------------------------------------------------ writing

const mapFlags = (block: Block) => block.entries[0] & ~(TILE_NUMBER | FLIP_H | FLIP_V)
const isFullSize = (block: Block) => block.tileCount === block.entries.length

// A menu logo as a block of its own. Sharing tiles makes it smaller; without
// sharing, every logo is the same size and can be replaced in place.
function logoBlock(picture: Picture, like: Block, shareTiles: boolean): Uint8Array {
  let { tiles, entries } = encodeMapped(picture, mapFlags(like))
  if (!shareTiles) {
    tiles = []
    for (let top = 0; top < picture.height; top += 8) {
      for (let left = 0; left < picture.width; left += 8) tiles.push(tileBytes(picture, left, top, false, false))
    }
    entries = tiles.map((_, i) => i | mapFlags(like))
  }
  const mapOffset = HEADER_BYTES + tiles.length * TILE_BYTES
  const bytes = new Uint8Array(mapOffset + 4 + entries.length * 2)
  writeU32(bytes, 0, mapOffset)
  writeU32(bytes, 4, mapOffset)
  writeU16(bytes, 8, tiles.length)
  writeTiles(bytes, HEADER_BYTES, tiles)
  writeU16(bytes, mapOffset, like.mapWidth)
  writeU16(bytes, mapOffset + 2, like.mapHeight)
  entries.forEach((entry, i) => writeU16(bytes, mapOffset + 4 + i * 2, entry))
  return bytes
}

function writeMenuLogos(rom: Uint8Array, game: GameConfig, blocks: Block[], edits: Record<number, Picture>): void {
  const teams = Object.keys(edits).map(Number)
  if (teams.length === 0) return
  // Logos sit one after another and share whatever room there is, so a
  // logo that needs more tiles can use room another gives up.
  const distinct = [...new Map(blocks.map((block) => [block.at, block])).values()].sort((a, b) => a.at - b.at)
  const start = distinct[0].at
  const end = distinct[distinct.length - 1].end
  // Space between two logos is fine as long as it is empty; anything else
  // there is something the editor does not know about and must not move over.
  const occupied = distinct.some((block, i) => {
    if (i === 0) return false
    const gap = rom.subarray(distinct[i - 1].end, block.at)
    return block.at < distinct[i - 1].end || !(gap.every((byte) => byte === 0) || gap.every((byte) => byte === 0xff))
  })
  if (occupied) throw new Error('The menu logos are not stored together in this ROM, so they cannot be replaced.')

  // Where every logo already has a tile for each position, as in ROMs given
  // more room, a logo is simply written in place at full size.
  if (distinct.every(isFullSize)) {
    for (const team of teams) rom.set(logoBlock(edits[team], blocks[team], false), blocks[team].at)
    return
  }

  const contents = new Map<number, Uint8Array>()
  for (const block of distinct) contents.set(block.at, rom.slice(block.at, block.end))
  for (const team of teams) contents.set(blocks[team].at, logoBlock(edits[team], blocks[team], true))

  const needed = [...contents.values()].reduce((sum, bytes) => sum + bytes.length, 0)
  if (needed > end - start) {
    throw new NoRoomError(
      `The menu logos share a space of their own in this ROM, and with this change they need ${needed - (end - start)} bytes more than it holds. ` +
        'Plain areas of one colour and less fine detail make a logo take less room.',
    )
  }
  const movedTo = new Map<number, number>()
  let at = start
  for (const block of distinct) {
    const bytes = contents.get(block.at)!
    rom.set(bytes, at)
    movedTo.set(block.at, at)
    at += bytes.length
  }
  rom.fill(0xff, at, end)
  const tableAt = readU32(rom, game.graphics.menuLogoTablePointer)
  blocks.forEach((block, team) => writeU32(rom, tableAt + team * 4, movedTo.get(block.at)!))
}

// Writes sets of banners that are laid out by one map: a single set, or the
// home and visiting teams' menu banners together. The first block's map is
// the one the game reads; the others are given the same, to stay readable.
function writeBanners(rom: Uint8Array, blocks: Block[], edits: Record<number, Picture>[], name: string, most?: number): void {
  if (edits.every((set) => Object.keys(set).length === 0)) return
  const pictures = blocks.map((block, i) => {
    const all = decodeMapped(rom, block, blocks[0])
    for (const [team, picture] of Object.entries(edits[i])) all.pixels.set(picture.pixels, Number(team) * picture.height * all.width)
    return all
  })
  const { tiles, entries } = encodeTogether(pictures, 0)
  // A screen that has room for fewer than the block holds sets the limit.
  if (most !== undefined && tiles[0].length > most && tiles[0].length > blocks[0].tileCount) {
    const over = tiles[0].length - most
    throw new NoRoomError(
      `The ${name} banners can have ${most} different squares of 8 by 8 pixels between them, as many as the playoff tree has room for, and this change needs ${over} more. ` +
        'A square that is an exact copy of another, in any team’s banner, costs nothing extra: lettering that repeats shapes takes less room.',
    )
  }
  // Each block keeps its size and layout, so nothing that points into it moves.
  const capacity = Math.min(...blocks.map((block) => block.capacity))
  if (tiles[0].length > capacity) {
    const over = tiles[0].length - capacity
    throw new NoRoomError(
      `The ${name} banners share room for a set number of different squares of 8 by 8 pixels, and this change needs ${over} more ${over === 1 ? 'square' : 'squares'}. ` +
        'A square that is an exact copy of another, in any team’s banner, costs nothing extra: lettering that repeats shapes takes less room.',
    )
  }
  blocks.forEach((block, i) => {
    rom.fill(0, block.at + HEADER_BYTES, block.at + HEADER_BYTES + block.capacity * TILE_BYTES)
    writeTiles(rom, block.at + HEADER_BYTES, tiles[i])
    // The game is told about more tiles only when more are really in use.
    writeU16(rom, block.at + 8, Math.max(tiles[i].length, block.tileCount))
    entries.forEach((entry, e) => writeU16(rom, block.mapAt + 4 + e * 2, entry | mapFlags(block)))
  })
}

// The most tiles the in-game banners may have, where a screen loads other graphics after them (games.ts
// gameBannerRoom); 0, so that they cannot grow, where the code that finds those graphics is not as expected. In NHL 94
// there is only a limit beside a Stanley Cup screen background of the league's own (playofftree.ts).
export function gameBannerMost(rom: Uint8Array, game: GameConfig): number | undefined {
  const room = game.graphics.gameBannerRoom
  if (!room) return isGenesis94(game) ? treeBannerMost(rom) : undefined
  let used = 0
  for (const other of room.others) {
    if (readU16(rom, other.at - 2) !== other.opcode) return 0
    const at = readU32(rom, other.at) + other.countAt
    if (at + 2 > rom.length) return 0
    used += readU16(rom, at) & 0x7fff
  }
  return Math.max(0, room.endChar - room.firstChar - used)
}

// The replaced in-game banners as the playoff tree's own set has them: each colour the nearest that screen has (which
// is how 26 of the 32 in Adam Catalyst's 2025 Edition are made). One that is the same as in the ROM is left out, so
// that the tree's keeps the colours picked for it.
function forPlayoffTree(rom: Uint8Array, game: GameConfig, block: Block, edits: Record<number, Picture>): Record<number, Picture> {
  const colours = treeBannerColours(rom)
  if (!colours) throw new Error('This ROM keeps its in-game banners in a way the editor cannot change.')
  const arena = game.rinkPaletteOffset + 16 * 2
  const allowed = Array.from({ length: 15 }, (_, i) => i + 1)
  const nearest = Array.from({ length: 16 }, (_, i) => {
    if (i === 0) return 0
    const rgb = colorRgb(readU16(rom, arena + i * 2))
    const away = (other: number) => distance(colorRgb(colours[other]), rgb)
    return allowed.reduce((best, other) => (away(other) < away(best) ? other : best))
  })
  const all = decodeMapped(rom, block)
  const changed = Object.entries(edits).filter(([team, picture]) => {
    const now = bannerSlice(all, Number(team)).pixels
    return picture.pixels.some((pixel, i) => pixel !== now[i])
  })
  return Object.fromEntries(changed.map(([team, picture]) => [team, { ...picture, pixels: picture.pixels.map((pixel) => nearest[pixel]) }]))
}

// Writes the replaced pictures into `rom`. With no edits it changes nothing.
export function writeGraphics(rom: Uint8Array, game: GameConfig, edits: GraphicsEdits): void {
  const hasEdits = Object.values(edits).some((group) => Object.keys(group).length > 0)
  if (!hasEdits) return
  const where = layout(rom, game)

  for (const [team, picture] of Object.entries(edits.rinkLogos)) {
    const tiles: string[] = []
    for (let top = 0; top < picture.height; top += 8) {
      for (let left = 0; left < picture.width; left += 8) tiles.push(tileBytes(picture, left, top, false, false))
    }
    writeTiles(rom, where.rinkLogos[Number(team)] + HEADER_BYTES, tiles)
  }
  for (const [team, palette] of Object.entries(edits.menuPalettes)) {
    palette.forEach((word, i) => writeU16(rom, where.menuPalettesAt + Number(team) * paletteBytes(game) + i * 2, word))
    // The colours the game really draws the logo with change only with the logo.
    if (!edits.menuLogos[Number(team)]) continue
    const at = where.menuLogoColorsAt + Number(team) * LOGO_COLOR_BYTES
    for (let i = LOGO_FIRST_COLOR; i < 16; i++) writeU16(rom, at + i * 2, palette[i])
    for (const { slot, word } of LOGO_FIXED_COLORS) writeU16(rom, at + slot * 2, word)
  }
  // Where the visiting team has menu banners of its own, they are written
  // together with the home team's, whose map the game draws both by.
  const visitors = where.visitorBannersApart ? edits.visitorBanners : {}
  const sets: { kinds: BannerKind[]; pictures: Record<number, Picture>[]; name: string }[] = [
    where.visitorBannersApart
      ? { kinds: ['menu', 'visitor'], pictures: [edits.menuBanners, visitors], name: 'menu' }
      : { kinds: ['menu'], pictures: [edits.menuBanners], name: 'menu' },
    { kinds: ['game'], pictures: [edits.gameBanners], name: 'in-game' },
    { kinds: ['pause'], pictures: [edits.pauseBanners ?? {}], name: 'pause screen' },
  ]
  for (const { kinds, pictures, name } of sets) {
    if (pictures.every((set) => Object.keys(set).length === 0)) continue
    if (!kinds.every((kind) => bannersAsExpected(rom, game, kind, where))) {
      throw new Error(`This ROM keeps its ${name} banners in a way the editor cannot change.`)
    }
    const blocks = kinds.map((kind) => bannerSet(where, kind))
    if (kinds[0] === 'game' && where.treeBanners) {
      pictures.push(forPlayoffTree(rom, game, blocks[0], pictures[0]))
      blocks.push(where.treeBanners)
    }
    writeBanners(rom, blocks, pictures, name, kinds[0] === 'game' ? gameBannerMost(rom, game) : undefined)
  }
  // Last, because it can move the logos and so change where things are.
  writeMenuLogos(rom, game, where.menuLogos, edits.menuLogos)
}

// ---------------------------------------------------------------- more room
// In the original game the menu logos and the banners are packed tight, so a
// replacement with more detail may not fit. This moves them to unused space
// at the end of the ROM, each with room for a tile in every position, and
// repoints the game at them. The ROM file grows if it has to.

interface SpacePlan {
  banners: BannerKind[]
  logos: boolean
  size: number
}

const roomyBannerSize = (block: Block) =>
  HEADER_BYTES + block.entries.length * TILE_BYTES + (block.mapAt - block.paletteAt) + 4 + block.entries.length * 2
const roomyLogoSize = (block: Block) => HEADER_BYTES + block.entries.length * TILE_BYTES + 4 + block.entries.length * 2
const distinctBlocks = (blocks: Block[]) => [...new Map(blocks.map((block) => [block.at, block])).values()].sort((a, b) => a.at - b.at)

function planSpace(rom: Uint8Array, game: GameConfig): SpacePlan | null {
  const where = layout(rom, game)
  const banners = bannerKindsOf(where).filter((kind) => {
    const block = bannerSet(where, kind)
    // In-game banners in two sets stay where they are: one map lays out both.
    if (kind === 'game' && where.treeBanners) return false
    return bannersAsExpected(rom, game, kind, where) && block.capacity < block.entries.length
  })
  const logoBlocks = distinctBlocks(where.menuLogos)
  const logos = !logoBlocks.every(isFullSize)
  if (banners.length === 0 && !logos) return null
  const size =
    banners.reduce((sum, kind) => sum + roomyBannerSize(bannerSet(where, kind)), 0) +
    (logos ? logoBlocks.reduce((sum, block) => sum + roomyLogoSize(block), 0) : 0)
  return { banners, logos, size }
}

// Room for the pictures' new place: in NHL '95, clear of the fighting patch's place (and, as before, not before
// the data the WN95HL's ROMs keep at the end).
const claimPictureSpace = (rom: Uint8Array, game: GameConfig, size: number) =>
  game.edition === 95 ? claimSpace95(rom, size, false, false) : claimSpace(rom, size)

// What giving the pictures more room would do, or null if they have it already.
export function pictureSpace(project: Source): { romSize: number; grows: boolean } | null {
  const plan = planSpace(project.bytes, project.game)
  const claimed = plan && claimPictureSpace(project.bytes, project.game, plan.size)
  return claimed ? { romSize: claimed.rom.length, grows: claimed.rom.length > project.bytes.length } : null
}

export function expandPictureSpace<P extends Source>(project: P): P {
  const { game } = project
  const plan = planSpace(project.bytes, game)
  const claimed = plan && claimPictureSpace(project.bytes, game, plan.size)
  if (!plan || !claimed) return project
  const where = layout(project.bytes, game)
  const rom = claimed.rom
  let at = claimed.at

  for (const kind of plan.banners) {
    const block = bannerSet(where, kind)
    const paletteOffset = HEADER_BYTES + block.entries.length * TILE_BYTES
    const mapOffset = paletteOffset + (block.mapAt - block.paletteAt)
    rom.fill(0, at, at + roomyBannerSize(block))
    writeU32(rom, at, paletteOffset)
    writeU32(rom, at + 4, mapOffset)
    writeU16(rom, at + 8, block.tileCount)
    rom.set(project.bytes.subarray(block.at + HEADER_BYTES, block.at + HEADER_BYTES + block.tileCount * TILE_BYTES), at + HEADER_BYTES)
    rom.set(project.bytes.subarray(block.paletteAt, block.mapAt), at + paletteOffset)
    rom.set(project.bytes.subarray(block.mapAt, block.end), at + mapOffset)
    for (const ref of bannerReferences(game, kind, where)) writeU32(rom, ref.at, at + ref.offset)
    at += roomyBannerSize(block)
  }

  if (plan.logos) {
    const movedTo = new Map<number, number>()
    for (const block of distinctBlocks(where.menuLogos)) {
      rom.set(logoBlock(decodeMapped(project.bytes, block), block, false), at)
      movedTo.set(block.at, at)
      at += roomyLogoSize(block)
    }
    const tableAt = pointer(rom, game, game.graphics.menuLogoTablePointer)
    where.menuLogos.forEach((block, team) => writeU32(rom, tableAt + team * 4, movedTo.get(block.at)!))
  }
  return { ...project, bytes: rom }
}

export const RINK_LOGO_SIZE = { width: RINK_LOGO.tilesWide * 8, height: RINK_LOGO.tilesHigh * 8 }
