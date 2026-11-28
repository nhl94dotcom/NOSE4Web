import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { drawGenesisRink, importGenesisRink, readGenesisRink, type RinkView } from '../src/core/genesisrink'
import { pictureToImage } from '../src/core/graphics'
import { openRom } from '../src/core/rom'

// Putting an edited rink picture back into NHL '95's rink, whose reverse angle replay map shares its tiles
// (Match Viewer, 2026-11-27).

const path = (name: string) => fileURLToPath(new URL(`../../${name}`, import.meta.url))
const differing = (a: Uint8Array, b: Uint8Array) => a.reduce((n, v, i) => n + (v !== b[i] ? 1 : 0), 0)

describe.skipIf(!existsSync(path('NHL95/NHL_95.bin')))("putting an edited rink into NHL '95", () => {
  let opened: ReturnType<typeof openRom> | null = null
  const project = () => (opened ??= openRom(new Uint8Array(readFileSync(path('NHL95/NHL_95.bin')))))
  const teams = () => ({ home: project().teams[0].palette.slice(0, 16), away: project().teams[1].palette.slice(16, 32) })
  const drawn = (rom: Uint8Array, view: RinkView) => drawGenesisRink(rom, teams().home, teams().away, view)!

  it('finds the reverse angle replay map over the same tiles', () => {
    const [play, reverse] = [readGenesisRink(project().bytes, 'play')!, readGenesisRink(project().bytes, 'reverse')!]
    expect([play.width, play.height, play.tileCount]).toEqual([48, 85, 468])
    expect(reverse.mapAt).toBe(0x16060e)
    expect(reverse.tilesAt).toBe(play.tilesAt)
    expect(reverse.words.filter((w, i) => w !== play.words[i]).length).toBeGreaterThan(2000)
  })

  it('takes a stroke of new squares in Edit the rink, making room from its own nearly matching squares', () => {
    const rom = project().bytes
    const d = drawn(rom, 'play')
    const inPlay = { width: 384, height: 680, pixels: d.picture.pixels.slice(0, 384 * 680) }
    const rgba = pictureToImage(inPlay, d.palette)
    // A short red bar on the ice: a square the rink does not have, where there is no room at all.
    for (let x = 120; x < 124; x++) rgba.set([255, 0, 0, 255], (300 * 384 + x) * 4)
    expect(() => importGenesisRink(rom, 'play', { rgba, width: 384, height: 680 }, d.palette)).toThrow()
    const result = importGenesisRink(rom, 'play', { rgba, width: 384, height: 680 }, d.palette, 'keep-new')
    expect(result.swapped).toBeGreaterThan(0)
    // The stroke is exactly as drawn: its square's pixels are the picture's.
    const after = drawn(result.rom, 'play').picture.pixels
    const want = drawn(rom, 'play')
    let strokeOff = 0
    for (let x = 120; x < 124; x++) if (after[300 * 384 + x] === want.picture.pixels[300 * 384 + x]) strokeOff++
    expect(strokeOff).toBe(0)
    // Elsewhere, only the merged squares' few pixels change (`pixels` counts both maps, which share the tiles).
    let elsewhere = 0
    for (let i = 0; i < 384 * 680; i++) if (Math.floor(i / 384 / 8) !== 37 || Math.floor((i % 384) / 8) !== 15) if (after[i] !== want.picture.pixels[i]) elsewhere++
    expect(elsewhere).toBeGreaterThan(0)
    expect(elsewhere).toBeLessThanOrEqual(result.pixels)
    expect(result.pixels).toBeLessThan(80)
  })

  for (const view of ['play', 'reverse'] as const) {
    it(`gives both rinks back as they were for its own picture (${view}), and keeps the other's when one changes`, () => {
      const rom = project().bytes
      const d = drawn(rom, view)
      const image = { rgba: pictureToImage(d.picture, d.palette), width: d.picture.width, height: d.picture.height }
      const result = importGenesisRink(rom, view, image, d.palette)
      expect(result.used).toBeLessThanOrEqual(result.room)
      for (const v of ['play', 'reverse'] as const) expect(differing(drawn(result.rom, v).picture.pixels, drawn(rom, v).picture.pixels)).toBe(0)
      expect(readGenesisRink(result.rom, view)!.tileCount).toBe(468)

      // The rink has no room for new squares (all 444 in use), so an edit reuses its own: a piece of crowd copied, on
      // the grid, over the ice. It shows there, and the other rink is as it was.
      const edited = Uint8ClampedArray.from(image.rgba)
      for (let y = 0; y < 16; y++) for (let x = 0; x < 32; x++) edited.set(image.rgba.subarray(((8 + y) * 384 + 8 + x) * 4, ((8 + y) * 384 + 9 + x) * 4), ((296 + y) * 384 + 96 + x) * 4)
      const changed = importGenesisRink(rom, view, { ...image, rgba: edited }, d.palette)
      expect(() => importGenesisRink(rom, view, { ...image, rgba: edited.map((v, i) => (i % 4 === 3 ? v : (v + i) & 255)) }, d.palette)).toThrow(/more different squares/)
      const otherView = view === 'play' ? 'reverse' : 'play'
      expect(differing(drawn(changed.rom, otherView).picture.pixels, drawn(rom, otherView).picture.pixels)).toBe(0)
      // Make it fit with new squares in a block of this rink (noise in each cell's own colours, so the picture is
      // exactly what goes in where there is room): the least different squares anywhere are swapped, and `at` is
      // exactly where this rink differs from the picture.
      const rink = readGenesisRink(rom, view)!
      const noisy = Uint8ClampedArray.from(image.rgba)
      let seed = 5
      const inBlock = (x: number, y: number) => x >= 96 && x < 160 && y >= 296 && y < 328
      for (let y = 296; y < 328; y++) {
        for (let x = 96; x < 160; x++) {
          seed = (Math.imul(seed, 1103515245) + 12345) >>> 0
          const line = (rink.words[Math.floor(y / 8) * 48 + Math.floor(x / 8)] >> 13) & 3
          noisy.set(pictureToImage({ width: 1, height: 1, pixels: Uint8Array.of(line * 16 + 1 + ((seed >>> 16) % 15)) }, d.palette), (y * 384 + x) * 4)
        }
      }
      const picture = { ...image, rgba: noisy }
      const differ = (out: Uint8Array) => {
        const again = pictureToImage(drawn(out, view).picture, d.palette)
        const cells = new Set<string>()
        for (let y = 0; y < 680; y++) for (let x = 0; x < 384; x++) for (let k = 0; k < 3; k++) if (again[(y * 384 + x) * 4 + k] !== noisy[(y * 384 + x) * 4 + k]) cells.add(`${x & ~7},${y & ~7}`)
        return [...cells].sort()
      }
      const corners = (at: { x: number; y: number }[]) => at.map((p) => `${p.x},${p.y}`).sort()
      const fitted = importGenesisRink(rom, view, picture, d.palette, true)
      expect(fitted.swapped).toBeGreaterThan(0)
      expect(fitted.used).toBe(fitted.room)
      expect(differ(fitted.rom)).toEqual(corners(fitted.at))
      // A kept cell is never swapped, its pixels the picture's (the block is small: the swaps are the rink's own).
      const keep = fitted.at.slice(0, 2)
      expect(keep.length).toBeGreaterThan(0)
      const kept = importGenesisRink(rom, view, picture, d.palette, true, undefined, { keep })
      const keptDiffer = differ(kept.rom)
      expect(keptDiffer).toEqual(corners(kept.at))
      for (const p of keep) expect(keptDiffer).not.toContain(`${p.x},${p.y}`)
      // Only the block allowed: nothing outside it changes, on this rink or the other.
      const block: { x: number; y: number }[] = []
      for (let y = 296; y < 328; y += 8) for (let x = 96; x < 160; x += 8) block.push({ x, y })
      const allowed = importGenesisRink(rom, view, picture, d.palette, true, undefined, { allow: block })
      expect(allowed.at.every((p) => inBlock(p.x, p.y))).toBe(true)
      expect(differing(drawn(allowed.rom, otherView).picture.pixels, drawn(rom, otherView).picture.pixels)).toBe(0)
      // The block allowed but kept too: nothing may go, so it is refused.
      expect(() => importGenesisRink(rom, view, picture, d.palette, true, undefined, { allow: block, keep: block })).toThrow(/Choose \d+ more/)
      expect(differing(drawn(changed.rom, view).picture.pixels, drawn(rom, view).picture.pixels)).toBeGreaterThan(100)
    })
  }
})
