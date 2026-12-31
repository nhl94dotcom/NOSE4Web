import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { colorRgb } from '../src/core/color'
import { compareProjects } from '../src/core/compare'
import {
  cupBackgroundBytes,
  cupBackgroundFromImage,
  cupBackgroundRoom,
  cupBytes,
  cupFromImage,
  readCup,
  readCupBackground,
  sameShown,
  withCup,
  withCupBackground,
  withOriginalCup,
  withOriginalCupBackground,
} from '../src/core/cupscreen'
import { expandPictureSpace, gameBannerMost, pictureToImage } from '../src/core/graphics'
import { currentPicture, withPictureFromImage } from '../src/core/pictureset'
import { openProjectFile, saveProjectFile } from '../src/core/projectfile'
import { buildRom, openRom, type RomProject } from '../src/core/rom'

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const open = (name = 'nhl94.bin') => openRom(new Uint8Array(readFileSync(path(name))))
const u16 = (rom: Uint8Array, at: number) => (rom[at] << 8) | rom[at + 1]
const u32 = (rom: Uint8Array, at: number) => ((rom[at] << 24) | (rom[at + 1] << 16) | (rom[at + 2] << 8) | rom[at + 3]) >>> 0

// The seven places that hold EASportsBGMap's address; the Stanley Cup screen's is the fourth.
const BACKGROUNDS = [0x870e, 0x9c52, 0x9c84, 0x173d8, 0xfb0ea, 0xfc99c, 0xfcd4c]
const BACKGROUND = 0x173d8
const CUPS = [0x173f6, 0xfed32]
const SPLASH = 0xfedd4
const ORIGINAL = 0x54e24
const ORIGINAL_CUP = 0xf3098
const CUP_LENGTH = 0x12e0

type Rgb = [number, number, number]
// A picture as rgba, each pixel's colour from its place; null is see-through.
function drawn(width: number, height: number, at: (x: number, y: number) => Rgb | null): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const rgb = at(x, y)
      if (rgb) rgba.set([...rgb, 255], (y * width + x) * 4)
    }
  }
  return rgba
}
// A red field, a white square and a blue band.
const simple = drawn(320, 224, (x, y) => (x > 106 && x < 213 && y > 74 && y < 149 ? [255, 255, 255] : y < 44 ? [0, 0, 255] : [182, 0, 0]))
// Noise in a few colours, so that every square is different.
const busy = (colours = 8) => {
  let seed = 7
  const random = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff)
  return drawn(320, 224, () => colorRgb(Math.floor(random() * colours) * 0x22))
}
const trophy = drawn(64, 144, (x, y) => (Math.abs(x - 32) > 8 + y / 8 ? null : y % 16 < 8 ? [255, 219, 0] : [146, 73, 0]))

const makeBackground = (project: RomProject, rgba: Uint8ClampedArray) => {
  const { palette, room } = readCupBackground(project)!
  return cupBackgroundFromImage(rgba, 320, 224, palette, room)
}
// The busy picture made for the original game, once, as it is slow to make.
let busyKept: ReturnType<typeof makeBackground> | undefined
const busyMade = () => (busyKept ??= makeBackground(open(), busy()))
const withSimple = (project: RomProject) => withCupBackground(project, makeBackground(project, simple))
const withTrophy = (project: RomProject) => withCup(project, cupFromImage(trophy, 64, 144))
const differing = (a: Uint8Array, b: Uint8Array, end = a.length) => Array.from({ length: end }, (_, i) => i).filter((i) => a[i] !== b[i])

describe.skipIf(!existsSync(path('nhl94.bin')))('the Stanley Cup screen', () => {
  it("has the other screens' background and the original's cup in retail", () => {
    const project = open()
    expect(BACKGROUNDS.map((at) => u32(project.bytes, at))).toEqual(BACKGROUNDS.map(() => ORIGINAL))
    expect(CUPS.map((at) => u32(project.bytes, at))).toEqual([ORIGINAL_CUP, ORIGINAL_CUP])
    const background = readCupBackground(project)!
    expect([background.original, background.tiles, background.room]).toEqual([true, 64, 661])
    const cup = readCup(project.bytes)!
    expect([cup.original, cup.picture.width, cup.picture.height]).toEqual([true, 64, 144])
    // The cup is in the middle, see-through at its top corners.
    expect([cup.picture.pixels[0], cup.picture.pixels[63]]).toEqual([0, 0])
    expect(cup.picture.pixels.some((p) => p !== 0)).toBe(true)
    expect(cupBackgroundBytes(project.bytes)).toBeNull()
    expect(cupBytes(project.bytes)).toBeNull()
  })

  it("shows see-through parts of the background in the cup's colour 0, not the picture's", () => {
    const project = open()
    const background = readCupBackground(project)!
    expect(background.palette[0]).toBe(0x400)
    expect(readCup(project.bytes)!.palette[0]).toBe(0x600)
    expect(background.palette[64]).toBe(0x600)
    expect(background.picture.pixels).not.toContain(0)
    // With another colour 0 in the cup, what is see-through in the picture shows that one, in the preview and the PNG.
    const changed = { ...project, bytes: project.bytes.slice() }
    changed.bytes.set([0x00, 0x0e], ORIGINAL_CUP + 0x120a)
    // An imported picture uses it as it is there: its red costs none of the 13 colours, and is drawn see-through; so are
    // the parts see-through in the picture.
    const red = makeBackground(changed, drawn(320, 224, (x) => (x < 80 ? null : x < 160 ? [255, 0, 0] : [0, 255, 0])))
    expect(red.palette.slice(3, 16).filter((c) => c !== 0)).toEqual([0x0e0])
    expect(red.tiles.some((tile) => tile.every((b) => b === 0))).toBe(true)
    const shownAt = (project: RomProject, x: number) => {
      const now = readCupBackground(project)!
      return [...pictureToImage(now.picture, now.palette).subarray(x * 4, x * 4 + 4)]
    }
    const own = withCupBackground(changed, red)
    expect([10, 100, 200].map((x) => shownAt(own, x))).toEqual([[255, 0, 0, 255], [255, 0, 0, 255], [0, 255, 0, 255]])
    // The same picture over a blue colour 0 shows blue there.
    const blue = { ...own, bytes: own.bytes.slice() }
    blue.bytes.set([0x0e, 0x00], ORIGINAL_CUP + 0x120a)
    expect([10, 100, 200].map((x) => shownAt(blue, x))).toEqual([[0, 0, 255, 255], [0, 0, 255, 255], [0, 255, 0, 255]])
  })

  it('takes its own pictures back as they are', () => {
    const project = open()
    const background = readCupBackground(project)!
    const made = makeBackground(project, pictureToImage(background.picture, background.palette))
    expect(made.distinct).toBe(made.tiles.length)
    const next = withCupBackground(project, made)
    expect(sameShown(readCupBackground(next)!, background)).toBe(true)
    expect(readCupBackground(next)!.original).toBe(false)
    const cup = readCup(project.bytes)!
    const cupped = withCup(project, cupFromImage(pictureToImage(cup.picture, cup.palette), 64, 144))
    expect(sameShown(readCup(cupped.bytes)!, cup)).toBe(true)
    expect(readCup(cupped.bytes)!.original).toBe(false)
  })

  it('puts a background in free room, for this screen only, and keeps the colours the screen needs', () => {
    const project = open()
    const made = makeBackground(project, simple)
    const next = withCupBackground(project, made)
    expect(BACKGROUNDS.filter((at) => u32(next.bytes, at) !== ORIGINAL)).toEqual([BACKGROUND])
    const at = u32(next.bytes, BACKGROUND)
    // Nothing of the game's own but the pointer is changed, and the room was unused.
    expect(differing(project.bytes, next.bytes, Math.min(at, project.bytes.length)).every((i) => i >= BACKGROUND && i < BACKGROUND + 4)).toBe(true)
    expect(at % 2).toBe(0)
    // (NOSE's end mark, where the ROM has one, is moved to after the picture.)
    expect(project.bytes.subarray(at + 2).every((b) => b === 0xff)).toBe(true)
    // Row 1 is the banners', font's and arrows'; row 0's colours 1 and 2 the page text's.
    const palette = at + u32(next.bytes, at)
    const was = ORIGINAL + u32(project.bytes, ORIGINAL)
    expect(next.bytes.slice(palette + 32, palette + 64)).toEqual(project.bytes.slice(was + 32, was + 64))
    expect(next.bytes.slice(palette, palette + 6)).toEqual(project.bytes.slice(was, was + 6))
    // The map draws in row 0 only, and its tiles are there, not packed.
    expect(made.map.every((entry) => (entry & 0xe000) === 0 && (entry & 0x7ff) < made.tiles.length)).toBe(true)
    expect(u16(next.bytes, at + 8)).toBe(made.tiles.length)
    const shown = readCupBackground(openRom(buildRom(next)))!
    const colour = (x: number, y: number) => colorRgb(shown.palette[shown.picture.pixels[y * 320 + x]])
    expect([colour(160, 112), colour(10, 10), colour(10, 200)]).toEqual([[255, 255, 255], [0, 0, 255], [182, 0, 0]])
  })

  it('has room for 661 squares: the most alike are merged, and more are refused', () => {
    const project = open()
    const made = busyMade()
    expect(made.distinct).toBe(1120)
    expect(made.tiles.length).toBeLessThanOrEqual(661)
    expect(made.tiles.length).toBeGreaterThan(600)
    expect(readCupBackground(withCupBackground(project, made))!.tiles).toBe(made.tiles.length)
    const { palette } = readCupBackground(project)!
    const tooMany = cupBackgroundFromImage(busy(), 320, 224, palette, 662)
    if (tooMany.tiles.length < 662) tooMany.tiles.push(...Array.from({ length: 662 - tooMany.tiles.length }, () => new Uint8Array(32)))
    expect(() => withCupBackground(project, tooMany)).toThrow('The background has 662 different squares; the Stanley Cup screen has room for 661.')
    expect(withCupBackground(project, { ...tooMany, tiles: tooMany.tiles.slice(0, 661) }).bytes).not.toBe(project.bytes)
  })

  it('cuts a picture to 13 colours of its own', () => {
    const project = open()
    const made = makeBackground(project, drawn(320, 224, (x, y) => [(x * 255) / 320, (y * 255) / 224, 128]))
    expect(made.colours).toBeGreaterThan(16)
    expect(made.kept).toBeLessThanOrEqual(16)
    expect(made.palette.slice(0, 3)).toEqual(readCupBackground(project)!.palette.slice(0, 3))
  })

  it("counts the in-game banners' squares, which load first: bigger banners leave fewer, and a background limits them", () => {
    const project = open()
    expect(gameBannerMost(project.bytes, project.game)).toBeUndefined()
    // The 30-team ROMs' banners are 660 squares.
    const bigger = { ...project, bytes: project.bytes.slice() }
    const banners = u32(project.bytes, 0x11f24)
    expect(u16(project.bytes, banners)).toBe(501)
    bigger.bytes.set([660 >> 8, 660 & 0xff], banners)
    expect(cupBackgroundRoom(bigger)).toBe(502)
    expect(() => withCupBackground(bigger, busyMade())).toThrow('room for 502')
    // With a background of the league's own, the banners may have what it leaves.
    const full = withCupBackground(project, busyMade())
    const tiles = readCupBackground(full)!.tiles
    expect(gameBannerMost(full.bytes, full.game)).toBe(501 + 661 - tiles)
  })

  it('keeps the arena colour a banner may change the same in its copy', () => {
    const next = withSimple(open())
    const rinkPalette = next.rinkPalette.slice()
    rinkPalette[16 + 11] = 0x0ae
    const built = buildRom({ ...next, rinkPalette })
    const at = u32(built, BACKGROUND)
    expect(u16(built, 0x55270)).toBe(0x0ae)
    expect(u16(built, at + u32(built, at) + 32 + 22)).toBe(0x0ae)
  })

  it("puts a cup in free room, with both its pointers, and leaves the original's bytes and the splash screen", () => {
    const project = open()
    const next = withTrophy(project)
    const at = u32(next.bytes, CUPS[0])
    expect(at).not.toBe(ORIGINAL_CUP)
    expect(u32(next.bytes, CUPS[1])).toBe(at)
    expect(differing(project.bytes, next.bytes, Math.min(at, project.bytes.length)).every((i) => CUPS.some((p) => i >= p && i < p + 4))).toBe(true)
    expect(next.bytes.slice(ORIGINAL_CUP, ORIGINAL_CUP + CUP_LENGTH)).toEqual(project.bytes.slice(ORIGINAL_CUP, ORIGINAL_CUP + CUP_LENGTH))
    expect(u32(next.bytes, SPLASH)).toBe(ORIGINAL_CUP + CUP_LENGTH)
    expect(next.bytes.slice(SPLASH, SPLASH + 4)).toEqual(project.bytes.slice(SPLASH, SPLASH + 4))
    // The layout is the original's, tiles and colours apart.
    expect(next.bytes.slice(at, at + 10)).toEqual(project.bytes.slice(ORIGINAL_CUP, ORIGINAL_CUP + 10))
    expect(next.bytes.slice(at + 0x122a, at + CUP_LENGTH)).toEqual(project.bytes.slice(ORIGINAL_CUP + 0x122a, ORIGINAL_CUP + CUP_LENGTH))
    const shown = readCup(openRom(buildRom(next)).bytes)!
    const want = cupFromImage(trophy, 64, 144)
    expect(shown.picture.pixels).toEqual(want.pixels)
    expect(colorRgb(shown.palette[shown.picture.pixels[2 * 64 + 32]])).toEqual([255, 219, 0])
    // A sprite's tiles run down its columns: the second tile is the one under the first.
    const second = Array.from({ length: 64 }, (_, i) => want.pixels[(8 + (i >> 3)) * 64 + (i & 7)])
    expect(Array.from({ length: 64 }, (_, i) => (next.bytes[at + 10 + 32 + (i >> 1)] >> (i & 1 ? 0 : 4)) & 15)).toEqual(second)
  })

  it('leaves the colour behind the background alone when a cup goes in, in either order', () => {
    const project = open()
    const cupFirst = withSimple(withTrophy(project))
    const cupLast = withTrophy(withSimple(project))
    for (const next of [withTrophy(project), cupFirst, cupLast]) {
      expect(readCup(next.bytes)!.palette[0]).toBe(0x600)
      expect(readCupBackground(next)!.palette[64]).toBe(0x600)
    }
    expect(sameShown(readCupBackground(withTrophy(project))!, readCupBackground(project)!)).toBe(true)
    expect(sameShown(readCupBackground(cupFirst)!, readCupBackground(cupLast)!)).toBe(true)
    expect(sameShown(readCup(cupFirst.bytes)!, readCup(cupLast.bytes)!)).toBe(true)
    // Both back, in either order, leave the ROM as it was before them.
    for (const next of [withOriginalCup(withOriginalCupBackground(cupFirst)), withOriginalCupBackground(withOriginalCup(cupFirst))]) {
      expect(differing(project.bytes, next.bytes, project.bytes.length)).toEqual([])
      expect(next.bytes.subarray(project.bytes.length).every((b) => b === 0xff)).toBe(true)
    }
  })

  it('cuts a cup to 15 colours, and fits another shape inside with see-through sides', () => {
    const many = cupFromImage(drawn(200, 450, (x, y) => [(x * 255) / 200, (y * 255) / 450, 60]), 200, 450)
    expect(many.colours).toBeGreaterThan(15)
    expect(many.kept).toBeLessThanOrEqual(15)
    expect(many.pixels.every((p) => p >= 1 && p <= 15)).toBe(true)
    const square = cupFromImage(drawn(100, 100, () => [255, 255, 255]), 100, 100)
    expect(square.pixels.subarray(0, 80 * 64).every((p) => p === 0)).toBe(true)
    expect(square.pixels.subarray(80 * 64).every((p) => p === 1)).toBe(true)
    expect(() => cupFromImage(new Uint8ClampedArray(64 * 144 * 4), 64, 144)).toThrow('see-through all over')
  })

  it('uses no more room for a second picture, and gives it all back', () => {
    const project = open()
    const plain = drawn(320, 224, () => [0, 146, 0])
    const free = (p: RomProject) => p.bytes.filter((b) => b === 0xff).length
    // A big background, a small one in its place, a big one again: the same room each time.
    const big = withCupBackground(project, busyMade())
    const small = withCupBackground(big, makeBackground(big, plain))
    const again = withCupBackground(small, makeBackground(small, busy()))
    const at = u32(big.bytes, BACKGROUND)
    expect([small, again].map((p) => u32(p.bytes, BACKGROUND))).toEqual([at, at])
    expect(Buffer.compare(again.bytes, big.bytes)).toBe(0)
    // A small one first and then a bigger one: the small one's room is taken back first.
    const grown = withCupBackground(withCupBackground(project, makeBackground(project, plain)), busyMade())
    expect(Buffer.compare(grown.bytes, big.bytes)).toBe(0)
    for (const next of [small, again, grown]) {
      const back = withOriginalCupBackground(next)
      expect(BACKGROUNDS.map((p) => u32(back.bytes, p))).toEqual(BACKGROUNDS.map(() => ORIGINAL))
      expect(differing(project.bytes, back.bytes, project.bytes.length)).toEqual([])
      expect(back.bytes.subarray(project.bytes.length).every((b) => b === 0xff)).toBe(true)
    }
    const cup = withTrophy(project)
    const twice = withTrophy(cup)
    expect(u32(twice.bytes, CUPS[0])).toBe(u32(cup.bytes, CUPS[0]))
    expect(free(twice)).toBe(free(cup))
    expect(differing(project.bytes, withOriginalCup(twice).bytes, project.bytes.length)).toEqual([])
  })

  it('keeps both in a project file, and Compare names them', () => {
    const project = open()
    const edited = withTrophy(withSimple(project))
    const text = saveProjectFile(edited, project, 'test')
    for (const target of [open(), { ...open(), bytes: withCupBackground(project, busyMade()).bytes }]) {
      const reopened = openProjectFile(target, text).project
      expect(readCupBackground(reopened)!.original).toBe(false)
      expect(sameShown(readCupBackground(reopened)!, readCupBackground(edited)!)).toBe(true)
      expect(sameShown(readCup(reopened.bytes)!, readCup(edited.bytes)!)).toBe(true)
    }
    // Over the ROM it came from, nothing is written twice; and the originals put back are kept too.
    expect(Buffer.compare(openProjectFile(edited, text).project.bytes, edited.bytes)).toBe(0)
    const back = saveProjectFile(withOriginalCup(withOriginalCupBackground(edited)), edited, 'test')
    const restored = openProjectFile(edited, back).project
    expect([readCupBackground(restored)!.original, readCup(restored.bytes)!.original]).toEqual([true, true])
    const said = (before: RomProject, after: RomProject) => compareProjects(before, after).find((d) => d.heading === 'Stanley Cup screen')?.changes
    expect(said(project, edited)).toEqual(['A background of its own.', 'A cup of its own.'])
    expect(said(project, withTrophy(project))).toEqual(['A cup of its own.'])
    expect(said(edited, project)).toEqual(['The same background as the other screens.', "The original game's cup again."])
    expect(said(project, open())).toBeUndefined()
  })

  // The project file's patch is for the ROM it was made on; another copy takes the pictures from their bytes.
  it('goes from a project file into a ROM with other work in it', () => {
    const project = open()
    const text = saveProjectFile(withTrophy(withSimple(project)), project, 'test')
    const other = open()
    other.bytes.set([0x12], other.bytes.length - 0x20)
    const changed = openRom(buildRom(other))
    const reopened = openProjectFile(changed, text).project
    expect(sameShown(readCupBackground(reopened)!, readCupBackground(withSimple(project))!)).toBe(true)
    expect(sameShown(readCup(reopened.bytes)!, readCup(withTrophy(project).bytes)!)).toBe(true)
  })

  it('refuses a ROM whose screen is drawn another way', () => {
    const project = open()
    const made = makeBackground(project, simple)
    const other = { ...project, bytes: project.bytes.slice() }
    other.bytes[0x173f1] = 0x0f // moveq #3,d5 and what follows
    expect(readCupBackground(other)).toBeNull()
    expect(readCup(other.bytes)).toBeNull()
    expect(() => withCupBackground(other, made)).toThrow("This ROM's Stanley Cup screen is not as the original game has it, so its background cannot be changed.")
    expect(() => withCup(other, cupFromImage(trophy, 64, 144))).toThrow("This ROM's Stanley Cup screen is not as the original game has it, so its cup cannot be changed.")
  })

  it('counts banners not yet written to the ROM, and holds new ones to what a background leaves', () => {
    const project = expandPictureSpace(open())
    expect(cupBackgroundRoom(project)).toBe(661)
    // A banner with every square different from any other.
    const noisy = (from: RomProject): RomProject => {
      const { picture, palette } = currentPicture(from, 2, 'gameBanner')
      let seed = 3
      const noise = drawn(picture.width, picture.height, () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff
        return colorRgb(palette[1 + ((seed >> 16) % 10)])
      })
      return { ...from, graphics: withPictureFromImage(from, 2, 'gameBanner', { rgba: noise, width: picture.width, height: picture.height }).graphics }
    }
    const edited = noisy(project)
    const room = cupBackgroundRoom(edited)!
    expect(room).toBeLessThan(661)
    expect(room).toBe(cupBackgroundRoom(openRom(buildRom(edited))))
    const full = withCupBackground(project, { ...busyMade(), tiles: Array.from({ length: 661 }, () => new Uint8Array(32)) })
    expect(() => buildRom(noisy(full))).toThrow('as many as the playoff tree has room for')
  })
})
